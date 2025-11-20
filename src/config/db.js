// src/config/connectDB.js (updated)
const mongoose = require('mongoose');
require('dotenv').config();

const { seedPermissions } = require('../seed/seedPermissions'); // keep your path if that's the file name
const { seedAdmin } = require('../seed/seedAdmin');

// IMPORTANT: use the correct case to match the actual filename: "SeedRoles.js"
const SeedRoles = require('../seed/seedRoles');

const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) throw new Error('❌ MONGO_URI not found in .env');

    // 1) Single, app-wide connection (do not disconnect in seeders)
    const conn = await mongoose.connect(uri, { autoIndex: true });
    console.log(`🔌 MongoDB Connected: ${conn.connection.host}`);

    // 2) Seed permissions (bootstrap; idempotent)
    if (typeof seedPermissions === 'function') {
      await seedPermissions();
    }

    // 3) Seed roles from live Permission collection (do NOT open/close inside)
    const rolesSeeder = new SeedRoles({
      manageConnection: false,        // <- critical: reuse existing connection
      attachToAdminUser: true,        // ensure SA attached to admin@moot.com
      // adminEmail: 'admin@moot.com', // override if needed
    });
    await rolesSeeder.run();          // will not connect/disconnect because manageConnection=false

    // 4) Ensure admin user exists (connection already open)
    if (typeof seedAdmin === 'function') {
      await seedAdmin();
    }

    console.log('✅ Seeding finished (permissions, roles, admin). DB ready.');
  } catch (err) {
    console.error('❌ MongoDB connection error:', err?.message || err);
    // Do NOT disconnect here if the app should keep running/retry connection logic.
    process.exit(1);
  }
};

module.exports = connectDB;
