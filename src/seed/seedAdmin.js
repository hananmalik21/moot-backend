// src/seed/seedAdmin.js
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const User = require('../models/user');
const Role = require('../models/role');
const Permission = require('../models/permission');

const SALT_ROUNDS = 12;

/**
 * Seed or update the Super Admin user:
 * - Ensures admin@moot.com exists
 * - Attaches Super Admin role
 * - Grants ALL permissions from DB
 * - Generates permissionFlags for UI
 */
async function seedAdmin() {
  try {
    const superAdminRole = await Role.findOne({ name: 'Super Admin' });
    if (!superAdminRole) {
      console.error('❌ "Super Admin" role not found. Run SeedRoles first.');
      return;
    }

    // Fetch all permission keys
    const allPerms = await Permission.find({ isActive: true }, { key: 1 }).lean();
    const allKeys = allPerms.map((p) => p.key);

    // Helper: convert key -> flag (like canViewWorkforce_structure_job)
    const buildFlag = (key) => {
      if (!key) return null;
      const parts = key.split('.');
      const action = parts.pop();
      const resource = parts.join('_');
      const actionName = action === '*' ? 'All' : action.charAt(0).toUpperCase() + action.slice(1);
      return `can${actionName}${resource.charAt(0).toUpperCase() + resource.slice(1)}`;
    };

    const permissionFlags = {};
    for (const key of allKeys) {
      const flag = buildFlag(key);
      if (flag) permissionFlags[flag] = true;
    }

    // Check for existing admin
    let admin = await User.findOne({ email: 'admin@moot.com' }).select('+roles +userRoles');

    if (!admin) {
      const rawPassword = process.env.SUPER_ADMIN_PASSWORD || 'Admin@123';
      const passwordHash = await bcrypt.hash(rawPassword, SALT_ROUNDS);

      admin = await User.create({
        firstName: 'Super',
        lastName: 'Admin',
        email: 'admin@moot.com',
        passwordHash,
        designation: 'System Administrator',
        roles: [superAdminRole._id],
        role: superAdminRole._id,
        permissions: allKeys,
        permissionFlags,
        userRoles: [], // Super Admin has no dept restrictions
        status: 'ACTIVE',
        emailVerified: true,
        emailVerificationToken: uuidv4(),
      });

      console.log('✅ Super Admin created: admin@moot.com');
      if (!process.env.SUPER_ADMIN_PASSWORD)
        console.log('🔑 Default password: Admin@123');
      return;
    }

    // Update existing admin to full Super Admin
    admin.roles = [superAdminRole._id];
    admin.role = superAdminRole._id;
    admin.permissions = allKeys;
    admin.permissionFlags = permissionFlags;
    admin.userRoles = []; // unrestricted
    admin.status = 'ACTIVE';
    admin.emailVerified = true;

    await admin.save({ validateModifiedOnly: true });

    console.log('🔒 Super Admin updated with full roles & permissions');
  } catch (error) {
    console.error('❌ seedAdmin error:', error.message || error);
  }
}

module.exports = { seedAdmin };
