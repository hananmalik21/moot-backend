const mongoose = require('mongoose');
const { Schema } = mongoose;

const positionSchema = new Schema({
  // Required fields
  positionTitle: { type: String, required: true }, // 🔹 no `unique` here
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },

  // Optional fields
  job: { type: Schema.Types.ObjectId, ref: 'Job' },
  grade: { type: Schema.Types.ObjectId, ref: 'Grade' },

  // Auto-derived from department (optional but recommended)
  businessUnit: { type: Schema.Types.ObjectId, ref: 'BusinessUnit' },
  company: { type: Schema.Types.ObjectId, ref: 'Company' },

  positionStatus: {
    type: String,
    enum: ['ACTIVE', 'INACTIVE'],
    default: 'ACTIVE',
  },
  createdDate: { type: Date, default: Date.now },
}, { timestamps: true });

// ✅ Case-insensitive unique within a department using collation
//   - strength: 2 => case-insensitive, diacritic-sensitive by default
positionSchema.index(
  { department: 1, positionTitle: 1 },
  { unique: true, name: 'uniq_dept_title_ci', collation: { locale: 'en', strength: 2 } }
);

module.exports = mongoose.model('Position', positionSchema);
