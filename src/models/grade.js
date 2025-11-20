const mongoose = require('mongoose');

const gradeSchema = new mongoose.Schema({
  gradeName: { type: String, required: true, unique: true, trim: true },
  minSalary: { type: Number, min: 0 },
  maxSalary: { type: Number, min: 0 },
  description: { type: String, trim: true },
  createdDate: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Grade', gradeSchema);


