// models/permission.model.js
const mongoose = require('mongoose');

const permissionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    description: { type: String, trim: true },
    group: { type: String, trim: true },
    module: { type: String, trim: true },

    isActive: {
      type: Boolean,
      default: true,
    },

    // 🚫 System permissions: cannot be deleted
    isSystemPermission: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Permission', permissionSchema);
