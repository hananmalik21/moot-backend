const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,                  // e.g. 'HR Admin'
    },
    description: {
      type: String,
      trim: true,
    },

    // Store permission KEYS (strings), not ObjectId references.
    // Example: ['workforce_structure.*', 'workforce_structure.job.view']
    permissions: [
      {
        type: String,
        trim: true,
      },
    ],

    // If true, protect from accidental delete/change (e.g. Super Admin)
    isSystemRole: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Optional: small cleanup / normalization
roleSchema.pre('save', function (next) {
  if (Array.isArray(this.permissions)) {
    this.permissions = [
      ...new Set(
        this.permissions
          .filter(Boolean)
          .map((p) => p.trim())
      ),
    ];
  }
  next();
});

module.exports = mongoose.model('Role', roleSchema);
