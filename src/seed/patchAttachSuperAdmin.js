// src/seed/patchAttachSuperAdmin.js
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/user');
const Role = require('../models/role');

async function main() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) throw new Error('Missing MONGO_URI / MONGODB_URI');

  await mongoose.connect(uri, { autoIndex: true });

  const admin = await User.findOne({ email: 'admin@moot.com' });
  if (!admin) throw new Error('admin@moot.com not found');

  const superAdmin = await Role.findOne({ name: 'Super Admin' });
  if (!superAdmin) throw new Error('Role "Super Admin" not found — seed roles first');

  // Ensure array + add role (idempotent)
  const set = new Set((admin.roles || []).map(String));
  set.add(String(superAdmin._id));
  admin.roles = Array.from(set);

  // If you keep legacy single-role field too:
  if ('role' in admin) admin.role = superAdmin._id;

  admin.status = 'ACTIVE';
  admin.emailVerified = true;
  await admin.save({ validateModifiedOnly: true });

  // Log summary with populated roles
  const populated = await User.findById(admin._id).populate('roles', 'name permissions');
  console.log('✅ Patched admin:', {
    email: populated.email,
    roles: populated.roles.map(r => r.name),
    permissionsViaRoles: [...new Set(populated.roles.flatMap(r => r.permissions || []))].length,
  });

  await mongoose.disconnect();
}
main().catch(async (e) => {
  console.error('❌ Patch error:', e.message || e);
  try { await mongoose.disconnect(); } catch (_) {}
  process.exit(1);
});
