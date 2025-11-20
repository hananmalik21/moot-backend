const mongoose = require("mongoose");

// Helper to normalize names for true case-insensitive uniqueness
function normalizeName(name) {
  return (name || "")
    .trim()
    .replace(/\s+/g, " ") // collapse multiple spaces
    .toLowerCase();
}

const departmentSchema = new mongoose.Schema(
  {
    // 🔹 Company reference
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },

    // 🔹 Business Unit reference
    businessUnit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BusinessUnit",
      required: [true, "Business Unit is required"],
      index: true,
    },

    // 🔹 Department name
    departmentName: {
      type: String,
      required: [true, "Department name is required"],
      trim: true,
      minlength: [1, "Department name cannot be empty"],
      maxlength: [200, "Department name is too long"],
    },

    // 🔹 Shadow field for case-insensitive uniqueness
    departmentNameNormalized: {
      type: String,
      required: true,
      select: false,
    },

    // 🔹 Manager reference (as before)
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // 🔹 Location reference (as before)
    location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Location",
      default: null,
    },

    // 🔹 Created date (as before)
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Keep normalized name in sync automatically
departmentSchema.pre("validate", function (next) {
  this.departmentNameNormalized = normalizeName(this.departmentName);
  next();
});

// Composite unique index scoped to (company, businessUnit)
departmentSchema.index(
  { company: 1, businessUnit: 1, departmentNameNormalized: 1 },
  { unique: true, name: "uniq_company_bu_department_normalized" }
);

const Department = mongoose.model("Department", departmentSchema);
module.exports = Department;
module.exports.normalizeDeptName = normalizeName;
