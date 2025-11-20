// controllers/permission.controller.js
const Permission = require('../models/permission');
const Role = require('../models/role'); // ⬅️ add this

/**
 * Keep Super Admin role in sync with ALL permissions.
 * - Pulls every permission key from the DB
 * - Upserts the "Super Admin" role with that full list
 * - Never throws up to callers (logs only), so your CRUD responses aren't blocked
 */
async function syncSuperAdminPermissions() {
  try {
    const allPermDocs = await Permission.find({}, { key: 1, _id: 0 });
    const allKeys = allPermDocs.map(p => p.key);

    await Role.findOneAndUpdate(
      { name: 'Super Admin' },
      {
        $set: {
          description: 'Full access to all modules and actions in the system',
          permissions: Array.from(new Set(allKeys)),
          isSystemRole: true,
        },
      },
      { upsert: true, new: true }
    );

    console.log(`🔁 Super Admin synced with ${allKeys.length} permissions`);
  } catch (err) {
    console.error('Super Admin sync failed:', err.message);
  }
}

/**
 * Create a new permission
 * body: { key, label, description?, group?, module? }
 */
exports.createPermission = async (req, res) => {
  try {
    let { key, label, description, group, module } = req.body;

    if (!key || !label) {
      return res.status(400).json({
        message: 'key and label are required',
      });
    }

    key = key.trim();

    const existing = await Permission.findOne({ key });
    if (existing) {
      return res.status(409).json({
        message: 'Permission with this key already exists',
        key,
      });
    }

    const permission = await Permission.create({
      key,
      label,
      description,
      group,
      module,
    });

    // ⬇️ Auto-sync Super Admin
    await syncSuperAdminPermissions();

    return res.status(201).json({
      message: 'Permission created successfully',
      data: permission,
    });
  } catch (error) {
    console.error('Create Permission Error:', error);
    return res.status(500).json({
      message: 'Failed to create permission',
      error: error.message,
    });
  }
};

/**
 * Get all permissions
 * query:
 *   isActive (optional)
 */
exports.getAllPermissions = async (req, res) => {
  try {
    const filter = {};

    // 🔹 Optional active filter
    if (req.query.isActive === 'true') filter.isActive = true;
    if (req.query.isActive === 'false') filter.isActive = false;

    // 🔹 Optional group filter (case-insensitive)
    if (req.query.group) {
      filter.group = new RegExp(`^${req.query.group}$`, 'i'); 
      // e.g. /Workforce Structure/i
    }

    const permissions = await Permission.find(filter).sort({ key: 1 });

    return res.status(200).json({
      message: 'Permissions fetched successfully',
      count: permissions.length,
      data: permissions,
    });
  } catch (error) {
    console.error('Get Permissions Error:', error);
    return res.status(500).json({
      message: 'Failed to fetch permissions',
      error: error.message,
    });
  }
};


/**
 * Get single permission by ID
 */
exports.getPermissionById = async (req, res) => {
  try {
    const { id } = req.params;

    const permission = await Permission.findById(id);
    if (!permission) {
      return res.status(404).json({
        message: 'Permission not found',
      });
    }

    return res.status(200).json({
      message: 'Permission fetched successfully',
      data: permission,
    });
  } catch (error) {
    console.error('Get Permission Error:', error);
    return res.status(500).json({
      message: 'Failed to fetch permission',
      error: error.message,
    });
  }
};

/**
 * Update permission
 * body: { label?, description?, group?, module?, isActive?, key? }
 * (We usually do NOT allow changing "key" after creation in production)
 */
exports.updatePermission = async (req, res) => {
  try {
    const { id } = req.params;
    const { label, description, group, module, isActive, key } = req.body;

    const permission = await Permission.findById(id);
    if (!permission) {
      return res.status(404).json({ message: 'Permission not found' });
    }

    // 🚫 Prevent key change for system permissions
    if (permission.isSystemPermission && key && key !== permission.key) {
      return res.status(403).json({
        message: 'System permission key cannot be changed',
      });
    }

    if (key !== undefined && !permission.isSystemPermission) {
      permission.key = String(key).trim();
    }
    if (label !== undefined) permission.label = label;
    if (description !== undefined) permission.description = description;
    if (group !== undefined) permission.group = group;
    if (module !== undefined) permission.module = module;
    if (typeof isActive === 'boolean') permission.isActive = isActive;

    await permission.save();

    // ⬇️ Auto-sync Super Admin
    await syncSuperAdminPermissions();

    return res.status(200).json({
      message: 'Permission updated successfully',
      data: permission,
    });
  } catch (error) {
    console.error('Update Permission Error:', error);
    return res.status(500).json({
      message: 'Failed to update permission',
      error: error.message,
    });
  }
};


/**
 * Delete permission (hard delete)
 * In a real enterprise you might prefer soft delete (set isActive=false).
 */
exports.deletePermission = async (req, res) => {
  try {
    const { id } = req.params;

    const permission = await Permission.findById(id);
    if (!permission) {
      return res.status(404).json({ message: 'Permission not found' });
    }

    // 🚫 Block delete for system permissions
    if (permission.isSystemPermission) {
      return res.status(403).json({
        message: 'System permission cannot be deleted',
        key: permission.key,
      });
    }

    await Permission.findByIdAndDelete(id);

    // ⬇️ Auto-sync Super Admin
    await syncSuperAdminPermissions();

    return res.status(200).json({
      message: 'Permission deleted successfully',
    });
  } catch (error) {
    console.error('Delete Permission Error:', error);
    return res.status(500).json({
      message: 'Failed to delete permission',
      error: error.message,
    });
  }
};
