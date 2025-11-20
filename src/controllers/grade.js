const mongoose = require('mongoose');
const Grade = require('../models/grade');

/**
 * 🟢 Create Grade
 */
exports.createGrade = async (req, res) => {
  try {
    const { gradeName, minSalary, maxSalary, description } = req.body;

    if (!gradeName) {
      return res.status(400).json({ message: "Grade name is required" });
    }

    const existingGrade = await Grade.findOne({ gradeName });
    if (existingGrade) {
      return res.status(409).json({ message: "Grade name already exists" });
    }

    const grade = new Grade({ gradeName, minSalary, maxSalary, description });
    const savedGrade = await grade.save();

    res.status(201).json({ message: "Grade created successfully", grade: savedGrade });
  } catch (error) {
    console.error("Error creating grade:", error);
    res.status(500).json({ message: "Server error while creating grade" });
  }
};

/**
 * 🟢 Get All Grades
 */
exports.getGrades = async (req, res) => {
  try {
    const grades = await Grade.find();
    res.status(200).json({ message: "Grades fetched successfully", total: grades.length, grades });
  } catch (error) {
    console.error("Error fetching grades:", error);
    res.status(500).json({ message: "Server error while fetching grades" });
  }
};

/**
 * 🟢 Get Grade by ID
 */
exports.getGradeById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid grade ID" });
    }

    const grade = await Grade.findById(id);
    if (!grade) return res.status(404).json({ message: "Grade not found" });

    res.status(200).json({ message: "Grade fetched successfully", grade });
  } catch (error) {
    console.error("Error fetching grade:", error);
    res.status(500).json({ message: "Server error while fetching grade" });
  }
};

/**
 * ✏️ Update Grade
 */
exports.updateGrade = async (req, res) => {
  try {
    const { id } = req.params;
    let { gradeName, minSalary, maxSalary, description } = req.body;

    // ✅ 1️⃣ Validate Grade ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid grade ID format" });
    }
    const idObj = new mongoose.Types.ObjectId(id);

    const grade = await Grade.findById(idObj);
    if (!grade) {
      return res.status(404).json({ message: "Grade not found" });
    }

    // ✅ 2️⃣ Grade Name Uniqueness Logic (case-insensitive)
    if (gradeName !== undefined) {
      gradeName = String(gradeName).trim();
      if (!gradeName) {
        return res.status(400).json({ message: "Grade name cannot be empty" });
      }

      // Check if same as current name (case-insensitive)
      const sameAsCurrent =
        (grade.gradeName || "").localeCompare(gradeName, undefined, { sensitivity: "accent" }) === 0 ||
        (grade.gradeName || "").toLowerCase() === gradeName.toLowerCase();

      if (!sameAsCurrent) {
        // Only check other docs if name actually changed
        const existingGrade = await Grade.findOne({
          _id: { $ne: idObj },
          gradeName: gradeName,
        }).collation({ locale: "en", strength: 2 }); // case-insensitive match

        if (existingGrade) {
          return res.status(409).json({ message: "Grade name already exists" });
        }
      }

      grade.gradeName = gradeName;
    }

    // ✅ 3️⃣ Update other fields
    if (minSalary !== undefined) grade.minSalary = minSalary;
    if (maxSalary !== undefined) grade.maxSalary = maxSalary;
    if (description !== undefined) grade.description = description;

    // ✅ 4️⃣ Save
    const updatedGrade = await grade.save();

    res.status(200).json({
      message: "Grade updated successfully",
      grade: updatedGrade,
    });
  } catch (error) {
    console.error("❌ Error updating grade:", error);

    if (error.name === "ValidationError") {
      return res.status(400).json({ message: "Invalid data", error: error.message });
    }

    if (error.code === 11000 && error.keyPattern?.gradeName) {
      return res.status(409).json({ message: "Grade name already exists" });
    }

    res.status(500).json({ message: "Server error while updating grade" });
  }
};


/**
 * ❌ Delete Grade
 */
exports.deleteGrade = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid grade ID" });
    }

    const grade = await Grade.findByIdAndDelete(id);
    if (!grade) return res.status(404).json({ message: "Grade not found" });

    res.status(200).json({ message: "Grade deleted successfully" });
  } catch (error) {
    console.error("Error deleting grade:", error);
    res.status(500).json({ message: "Server error while deleting grade" });
  }
};
