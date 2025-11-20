const mongoose = require('mongoose');

function normalizeName(name) {
  return (name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const businessUnitSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company is required'],
      index: true,
    },
    businessUnitName: {
      type: String,
      required: [true, 'Business unit name is required'],
      trim: true,
      minlength: [1, 'Business unit name cannot be empty'],
      maxlength: [200, 'Business unit name is too long'],
    },
    // Shadow field for case-insensitive uniqueness within a company
    businessUnitNameNormalized: {
      type: String,
      required: true,
      select: false,
    },
    address: {
      type: String,
      trim: true,
      maxlength: [500, 'Address is too long'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Keep normalized name in sync
businessUnitSchema.pre('validate', function (next) {
  this.businessUnitNameNormalized = normalizeName(this.businessUnitName);
  next();
});

// Composite unique index: (company, normalized BU name)
businessUnitSchema.index(
  { company: 1, businessUnitNameNormalized: 1 },
  { unique: true, name: 'uniq_company_bu_normalized' }
);

module.exports = mongoose.model('BusinessUnit', businessUnitSchema);
module.exports.normalizeBUName = normalizeName;
