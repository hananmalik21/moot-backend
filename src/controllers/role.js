// controllers/role.controller.js
const Role = require('../models/role');
const Permission = require('../models/permission');

/**
 * Validate that all provided permission keys exist in Permission collection.
 * Returns { valid: boolean, missing: string[] }
 */
async function validatePermissionKeys(permissionKeys = []) {
  const uniqueKeys = [...new Set(permissionKeys.filter(Boolean).map((k) => k.trim()))];
  if (uniqueKeys.length === 0) {
    return { valid: true, missing: [] };
  }

  const found = await Permission.find({
    key: { $in: uniqueKeys },
    isActive: true,
  }).select('key');

  const foundKeys = new Set(found.map((p) => p.key));
  const missing = uniqueKeys.filter((k) => !foundKeys.has(k));

  return {
    valid: missing.length === 0,
    missing,
  };
}

/**
 * Create Role
 * body: { name, description?, permissions: [keys], isSystemRole? }
 */
exports.createRole = async (req, res) => {
  try {
    let { name, description, permissions = [], isSystemRole = false } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Role name is required' });
    }

    name = name.trim();

    const existing = await Role.findOne({ name });
    if (existing) {
      return res.status(409).json({
        message: 'Role with this name already exists',
      });
    }

    // Normalize permissions
    permissions = (permissions || [])
      .filter(Boolean)
      .map((p) => p.trim());

    // Validate permissions exist
    const { valid, missing } = await validatePermissionKeys(permissions);
    if (!valid) {
      return res.status(400).json({
        message: 'Some permissions do not exist',
        missingPermissions: missing,
      });
    }

    const role = await Role.create({
      name,
      description,
      permissions,
      isSystemRole,
    });

    return res.status(201).json({
      message: 'Role created successfully',
      data: role,
    });
  } catch (error) {
    console.error('Create Role Error:', error);
    return res.status(500).json({
      message: 'Failed to create role',
      error: error.message,
    });
  }
};

/**
 * Get all roles
 */
exports.getAllRoles = async (req, res) => {
  try {
    const roles = await Role.find().sort({ createdAt: -1 });

    return res.status(200).json({
      message: 'Roles fetched successfully',
      data: roles,
    });
  } catch (error) {
    console.error('Get Roles Error:', error);
    return res.status(500).json({
      message: 'Failed to fetch roles',
      error: error.message,
    });
  }
};

/**
 * Get single role by ID
 */
exports.getRoleById = async (req, res) => {
  try {
    const { id } = req.params;

    const role = await Role.findById(id);
    if (!role) {
      return res.status(404).json({
        message: 'Role not found',
      });
    }

    return res.status(200).json({
      message: 'Role fetched successfully',
      data: role,
    });
  } catch (error) {
    console.error('Get Role Error:', error);
    return res.status(500).json({
      message: 'Failed to fetch role',
      error: error.message,
    });
  }
};

/**
 * Update Role
 * body: { name?, description?, permissions? }
 * - Prevent name duplication
 * - Validate permissions
 * - Block core system roles (isSystemRole) from name/permission changes
 */
exports.updateRole = async (req, res) => {
  try {
    const { id } = req.params;
    let { name, description, permissions } = req.body;

    const role = await Role.findById(id);
    if (!role) {
      return res.status(404).json({
        message: 'Role not found',
      });
    }

    // Protect system roles from structural edits
    if (role.isSystemRole && (name || permissions)) {
      return res.status(403).json({
        message: 'System role cannot be renamed or have permissions replaced',
      });
    }

    if (name) {
      name = name.trim();
      if (name !== role.name) {
        const existing = await Role.findOne({ name });
        if (existing) {
          return res.status(409).json({
            message: 'Another role with this name already exists',
          });
        }
        role.name = name;
      }
    }

    if (description !== undefined) {
      role.description = description;
    }

    if (permissions !== undefined && !role.isSystemRole) {
      const normalized = (permissions || [])
        .filter(Boolean)
        .map((p) => p.trim());

      const { valid, missing } = await validatePermissionKeys(normalized);
      if (!valid) {
        return res.status(400).json({
          message: 'Some permissions do not exist',
          missingPermissions: missing,
        });
      }

      role.permissions = [...new Set(normalized)];
    }

    await role.save();

    return res.status(200).json({
      message: 'Role updated successfully',
      data: role,
    });
  } catch (error) {
    console.error('Update Role Error:', error);
    return res.status(500).json({
      message: 'Failed to update role',
      error: error.message,
    });
  }
};

/**
 * Delete Role
 * - Block delete if isSystemRole = true
 */
exports.deleteRole = async (req, res) => {
  try {
    const { id } = req.params;

    const role = await Role.findById(id);
    if (!role) {
      return res.status(404).json({
        message: 'Role not found',
      });
    }

    if (role.isSystemRole) {
      return res.status(403).json({
        message: 'System role cannot be deleted',
      });
    }

    await Role.findByIdAndDelete(id);

    return res.status(200).json({
      message: 'Role deleted successfully',
    });
  } catch (error) {
    console.error('Delete Role Error:', error);
    return res.status(500).json({
      message: 'Failed to delete role',
      error: error.message,
    });
  }
};

/**
 * Add permissions to a role (incremental)
 * body: { permissions: [keys] }
 * - Validates keys
 * - Merges with existing
 * - Blocks system roles
 */
exports.addPermissionsToRole = async (req, res) => {
  try {
    const { id } = req.params;
    let { permissions } = req.body;

    if (!Array.isArray(permissions) || permissions.length === 0) {
      return res.status(400).json({
        message: 'permissions must be a non-empty array',
      });
    }

    const role = await Role.findById(id);
    if (!role) {
      return res.status(404).json({ message: 'Role not found' });
    }

    if (role.isSystemRole) {
      return res.status(403).json({
        message: 'System role permissions cannot be modified via this endpoint',
      });
    }

    permissions = permissions.filter(Boolean).map((p) => p.trim());

    const { valid, missing } = await validatePermissionKeys(permissions);
    if (!valid) {
      return res.status(400).json({
        message: 'Some permissions do not exist',
        missingPermissions: missing,
      });
    }

    const merged = new Set([
      ...(role.permissions || []),
      ...permissions,
    ]);

    role.permissions = Array.from(merged);
    await role.save();

    return res.status(200).json({
      message: 'Permissions added to role successfully',
      data: role,
    });
  } catch (error) {
    console.error('Add Permissions To Role Error:', error);
    return res.status(500).json({
      message: 'Failed to add permissions to role',
      error: error.message,
    });
  }
};

/**
 * Remove permissions from a role (incremental)
 * body: { permissions: [keys] }
 * - Blocks system roles
 */
exports.removePermissionsFromRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { permissions } = req.body;

    if (!Array.isArray(permissions) || permissions.length === 0) {
      return res.status(400).json({
        message: 'permissions must be a non-empty array',
      });
    }

    const role = await Role.findById(id);
    if (!role) {
      return res.status(404).json({ message: 'Role not found' });
    }

    if (role.isSystemRole) {
      return res.status(403).json({
        message: 'System role permissions cannot be modified via this endpoint',
      });
    }

    const toRemove = new Set(
      permissions.filter(Boolean).map((p) => p.trim())
    );

    role.permissions = (role.permissions || []).filter(
      (key) => !toRemove.has(key)
    );

    await role.save();

    return res.status(200).json({
      message: 'Permissions removed from role successfully',
      data: role,
    });
  } catch (error) {
    console.error('Remove Permissions From Role Error:', error);
    return res.status(500).json({
      message: 'Failed to remove permissions from role',
      error: error.message,
    });
  }
};
