// src/seed/runAll.js
require('dotenv').config();
const mongoose = require('mongoose');

// Register models once
require('../models/permission');
require('../models/company');
require('../models/businessUnits'); // ensure this matches your file
require('../models/location');
require('../models/grade');
require('../models/job');
require('../models/department');
require('../models/role');
require('../models/user');

const { seedPermissions } = require('./seedPermissions'); // bootstrap set (optional)
const SeedRoles = require('./seedRoles');
const { seedAdmin } = require('./seedAdmin');

(async () => {
  try {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) throw new Error('❌ MONGO_URI not found in .env');

    await mongoose.connect(uri, { autoIndex: true });
    console.log('🔌 Connected to MongoDB');

    // 1) Ensure base permissions exist (idempotent)
    if (seedPermissions) await seedPermissions();

    // 2) Roles from live permissions (use existing connection)
    const rolesSeeder = new SeedRoles({ manageConnection: false, attachToAdminUser: true });
    await rolesSeeder.run();

    // 3) Ensure admin user present and attached to SA
    if (seedAdmin) await seedAdmin();

    console.log('✅ Seeding complete');
  } catch (err) {
    console.error('❌ Mongo error:', err?.message || err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB');
  }
})();
