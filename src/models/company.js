const mongoose = require('mongoose');

function normalizeName(name) {
  return (name || '')
    .trim()
    .replace(/\s+/g, ' ') // collapse multiple spaces
    .toLowerCase();
}

const companySchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [1, 'Company name cannot be empty'],
      maxlength: [200, 'Company name is too long'],
    },
    // Shadow field used to enforce true case-insensitive uniqueness
    companyNameNormalized: {
      type: String,
      required: true,
      unique: true,
      index: true,
      select: false, // keep responses clean
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description is too long'],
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
companySchema.pre('validate', function (next) {
  this.companyNameNormalized = normalizeName(this.companyName);
  next();
});

module.exports = mongoose.model('Company', companySchema);
module.exports.normalizeCompanyName = normalizeName;
