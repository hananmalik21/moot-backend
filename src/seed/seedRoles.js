// src/seed/SeedRoles.js
require('dotenv').config();
const mongoose = require('mongoose');

// ---- Register models in dependency-safe order ----
require('../models/permission');
require('../models/company');
require('../models/businessUnits'); // <-- make sure filename matches
require('../models/location');
require('../models/grade');
require('../models/job');
require('../models/department');
require('../models/role');
require('../models/user');

// ---- Pull models after registration ----
const Permission = require('../models/permission');
const Role = require('../models/role');
const User = require('../models/user');

class SeedRoles {
  /**
   * @param {Object} opts
   * @param {string} [opts.mongoUri]             Mongo URI (default env)
   * @param {string} [opts.superAdminName]       Role name for Super Admin
   * @param {string} [opts.hrAdminName]          Role name for HR Admin
   * @param {boolean}[opts.attachToAdminUser]    Attach SA to admin@moot.com
   * @param {string} [opts.adminEmail]           Admin email
   * @param {boolean}[opts.manageConnection]     If false, do not connect/disconnect
   */
  constructor(opts = {}) {
    this.mongoUri =
      opts.mongoUri || process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!this.mongoUri) throw new Error('Missing MONGO_URI / MONGODB_URI');

    this.superAdminName = opts.superAdminName || 'Super Admin';
    this.hrAdminName = opts.hrAdminName || 'HR Admin';

    this.attachToAdminUser = opts.attachToAdminUser ?? true;
    this.adminEmail = opts.adminEmail || 'admin@moot.com';

    this.manageConnection = opts.manageConnection ?? true;
  }

  async connect() {
    if (!this.manageConnection) return;
    await mongoose.connect(this.mongoUri, { autoIndex: true });
    console.log('🔌 Connected to MongoDB (SeedRoles)');
  }

  async disconnect() {
    if (!this.manageConnection) return;
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB (SeedRoles)');
  }

  // --- helpers ---------------------------------------------------------------
  async upsertRole(name, description, newPermissionKeys, { strict = false } = {}) {
    const unique = Array.from(new Set(newPermissionKeys));
    let role = await Role.findOne({ name });

    if (role) {
      role.description = description;
      role.permissions = strict
        ? unique
        : Array.from(new Set([...(role.permissions || []), ...unique]));
      role.isSystemRole = true;
      await role.save();
      console.log(`🔄 Role updated: ${name}`);
    } else {
      role = await Role.create({
        name,
        description,
        permissions: unique,
        isSystemRole: true,
      });
      console.log(`➕ Role created: ${name}`);
    }
    return role;
  }

  // --- seeding ---------------------------------------------------------------
  async seedRolesFromPermissions() {
    // HR Admin → minimal scope
    await this.upsertRole(
      this.hrAdminName,
      'Full access to Workforce Structure',
      ['workforce_structure.*'],
      { strict: false }
    );

    // Super Admin → ALL permissions from DB (prefer active)
    let all = await Permission.find({ isActive: true }, { key: 1, _id: 0 }).lean();
    if (!all.length) all = await Permission.find({}, { key: 1, _id: 0 }).lean();
    const allKeys = all.map(p => p.key);

    const sa = await this.upsertRole(
      this.superAdminName,
      'Full platform access (ALL permissions)',
      allKeys,
      { strict: true }
    );

    // Keep SA fully synced (adds new + removes stale)
    const fresh = await Permission.find({}, { key: 1, _id: 0 }).lean();
    const freshKeys = new Set(fresh.map(p => p.key));
    const currentKeys = new Set(sa.permissions || []);
    let changed = false;

    for (const k of freshKeys) if (!currentKeys.has(k)) { currentKeys.add(k); changed = true; }
    for (const k of [...currentKeys]) if (!freshKeys.has(k)) { currentKeys.delete(k); changed = true; }

    if (changed) {
      sa.permissions = Array.from(currentKeys);
      await sa.save();
      console.log('🔁 Super Admin permissions synchronized with Permission schema');
    }

    console.log('✅ Roles seeded/updated');
    return sa;
  }

  // Atomic update so select:false fields aren’t a problem
  async attachSuperAdminToAdminUser(superAdminRole) {
    if (!this.attachToAdminUser) return;

    const res = await User.updateOne(
      { email: this.adminEmail },
      {
        $addToSet: { roles: superAdminRole._id },
        $pull:     { userRoles: { role: superAdminRole._id } }, // SA has no dept pairs
        $set: {
          status: 'ACTIVE',
          emailVerified: true,
          role: superAdminRole._id, // legacy single role if present
        },
      }
    );

    if (res.matchedCount === 0) {
      console.log(`ℹ️ Admin user (${this.adminEmail}) not found — skipping attach.`);
      return;
    }

    // Optional: fetch for verification log
    const admin = await User.findOne({ email: this.adminEmail }).select('+roles +userRoles').lean();
    const remainingPairs = (admin?.userRoles || []).filter(ur => String(ur.role) === String(superAdminRole._id)).length;
    console.log(`🎯 Ensured Super Admin on ${this.adminEmail}; remaining SA dept pairs: ${remainingPairs}`);
  }

  async verify(superAdminRole) {
    const admin = await User.findOne({ email: this.adminEmail })
      .select('+roles +userRoles')
      .lean();

    const sa = superAdminRole || (await Role.findOne({ name: this.superAdminName }).lean());
    const hasSA = !!admin && (admin.roles || []).map(String).includes(String(sa?._id));
    const saPairs = !!admin && (admin.userRoles || []).filter(ur => String(ur.role) === String(sa?._id));
    const permCount = (sa?.permissions || []).length;

    console.table([
      { check: 'Super Admin role exists', ok: !!sa },
      { check: `Admin (${this.adminEmail}) has Super Admin role`, ok: !!admin && hasSA },
      { check: 'Super Admin department pairs on admin (should be 0)', ok: !admin || (saPairs.length === 0), count: saPairs ? saPairs.length : 0 },
      { check: 'Super Admin permissions count', ok: permCount > 0, count: permCount }
    ]);
  }

  async run() {
    try {
      await this.connect();
      const sa = await this.seedRolesFromPermissions();
      await this.attachSuperAdminToAdminUser(sa);
      await this.verify(sa);
    } catch (e) {
      console.error('❌ SeedRoles error:', e.message || e);
      process.exitCode = 1;
    } finally {
      await this.disconnect();
    }
  }
}

module.exports = SeedRoles;
