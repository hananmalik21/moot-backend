const mongoose = require("mongoose");

const jobSchema = new mongoose.Schema({
  jobTitle: { type: String, required: true, unique: true }, // ✅ unique added
  minSalary: Number,
  maxSalary: Number,
  description: String,
  createdDate: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Job", jobSchema);
