const mongoose = require("mongoose");
const Department = require("../models/department");
const User = require("../models/user");
const Location = require("../models/location");
const Company = require("../models/company");
const BusinessUnit = require("../models/businessUnits");
const { normalizeDeptName } = require("../models/department");

const isId = (id) => mongoose.Types.ObjectId.isValid(id);
const bad = (res, m) => res.status(400).json({ message: m });
const notfound = (res, m) => res.status(404).json({ message: m });
const conflict = (res, m = "Department name already exists for this business unit") =>
  res.status(409).json({ message: m });

/**
 * 🟢 Create Department
 */
exports.createDepartment = async (req, res) => {
  try {
    let { company, businessUnit, departmentName, location, manager } = req.body;

    // 1️⃣ Validate IDs
    if (!company || !isId(company)) return bad(res, "Valid company id is required");
    if (!businessUnit || !isId(businessUnit)) return bad(res, "Valid business unit id is required");

    // 2️⃣ Validate name
    if (!departmentName || !String(departmentName).trim())
      return bad(res, "Department name is required");

    departmentName = departmentName.trim();
    const normalized = normalizeDeptName(departmentName);

    // 3️⃣ Ensure company exists
    const companyExists = await Company.exists({ _id: company });
    if (!companyExists) return notfound(res, "Company not found");

    // 4️⃣ Ensure business unit belongs to company
    const bu = await BusinessUnit.findById(businessUnit).lean();
    if (!bu) return notfound(res, "Business unit not found");
    if (String(bu.company) !== String(company))
      return bad(res, "Business unit does not belong to this company");

    // 5️⃣ Optional validation
    if (location && !isId(location)) return bad(res, "Invalid location id");
    if (manager && !isId(manager)) return bad(res, "Invalid manager id");

    // 6️⃣ Check duplicate (case-insensitive)
    const dup = await Department.findOne({
      company,
      businessUnit,
      departmentNameNormalized: normalized,
    }).lean();
    if (dup) return conflict(res);

    // 7️⃣ Create
    const dept = await Department.create({
      company,
      businessUnit,
      departmentName,
      location: location || null,
      manager: manager || null,
    });

    // 8️⃣ Update manager’s managedDepartments
    if (manager) {
      const mDoc = await User.findById(manager);
      if (!mDoc) return bad(res, "Manager not found");
      if (!mDoc.managedDepartments?.includes(dept._id)) {
        mDoc.managedDepartments.push(dept._id);
      }
      if (mDoc.role !== "manager") mDoc.role = "manager";
      await mDoc.save();
    }

    // 9️⃣ Populate & respond
    const populated = await Department.findById(dept._id)
      .populate("company", "companyName")
      .populate("businessUnit", "businessUnitName")
      .populate("location")
      .populate(
        "manager",
        "_id firstName lastName email designation employeeId role"
      );

    res.status(201).json({
      message: "Department created successfully",
      department: populated,
    });
  } catch (error) {
    console.error("❌ Error creating department:", error);
    if (error?.code === 11000) return conflict(res);
    res.status(500).json({ message: "Server error while creating department" });
  }
};

exports.getDepartments = async (req, res) => {
  try {
    const { companyId, businessUnitId } = req.query;
    const filter = {};

    if (companyId) {
      if (!isId(companyId)) return bad(res, "Invalid companyId");
      filter.company = companyId;
    }
    if (businessUnitId) {
      if (!isId(businessUnitId)) return bad(res, "Invalid businessUnitId");
      filter.businessUnit = new mongoose.Types.ObjectId(businessUnitId);
      // Exclude legacy rows that don't have businessUnit:
      filter.businessUnit = { $eq: new mongoose.Types.ObjectId(businessUnitId) };
    }

    const departments = await Department.find(filter)
      .populate("company", "companyName")
      .populate("businessUnit", "businessUnitName")
      .populate("location")
      .populate("manager", "_id firstName lastName email designation employeeId role")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      message: "Departments fetched successfully",
      total: departments.length,
      data: departments,
    });
  } catch (error) {
    console.error("❌ Error fetching departments:", error);
    return res.status(500).json({ message: "Server error while fetching departments", error: error.message });
  }
};


/**
 * 🟢 Get Department by ID
 */
exports.getDepartmentById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isId(id)) return bad(res, "Invalid department ID");

    const department = await Department.findById(id)
      .populate("company", "companyName")
      .populate("businessUnit", "businessUnitName")
      .populate("location")
      .populate(
        "manager",
        "_id firstName lastName email designation employeeId role"
      );

    if (!department) return notfound(res, "Department not found");

    res.status(200).json({
      message: "Department fetched successfully",
      department,
    });
  } catch (error) {
    console.error("❌ Error fetching department:", error);
    res.status(500).json({ message: "Server error while fetching department" });
  }
};

/**
 * 🟢 Update Department
 */
exports.updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    let { company, businessUnit, departmentName, location, manager } = req.body;

    if (!isId(id)) return bad(res, "Invalid department ID");
    const dept = await Department.findById(id);
    if (!dept) return notfound(res, "Department not found");

    // 🔸 Update hierarchy if changed
    if (company) {
      if (!isId(company)) return bad(res, "Invalid company id");
      const exists = await Company.exists({ _id: company });
      if (!exists) return notfound(res, "Company not found");
      dept.company = company;
    }
    if (businessUnit) {
      if (!isId(businessUnit)) return bad(res, "Invalid business unit id");
      const bu = await BusinessUnit.findById(businessUnit).lean();
      if (!bu) return notfound(res, "Business unit not found");
      if (String(bu.company) !== String(dept.company))
        return bad(res, "Business unit does not belong to this company");
      dept.businessUnit = businessUnit;
    }

    // 🔸 Update department name (case-insensitive uniqueness)
    if (departmentName !== undefined) {
      const trimmed = String(departmentName).trim();
      if (!trimmed) return bad(res, "Department name cannot be empty");

      const normalized = normalizeDeptName(trimmed);
      const dup = await Department.findOne({
        _id: { $ne: dept._id },
        company: dept.company,
        businessUnit: dept.businessUnit,
        departmentNameNormalized: normalized,
      }).lean();
      if (dup) return conflict(res);

      dept.departmentName = trimmed;
      dept.departmentNameNormalized = normalized;
    }

    // 🔸 Update location
    if (location !== undefined) {
      if (location && !isId(location)) return bad(res, "Invalid location id");
      if (location) {
        const existsLoc = await Location.exists({ _id: location });
        if (!existsLoc) return notfound(res, "Location not found");
      }
      dept.location = location || null;
    }

    // 🔸 Manager logic
    if (manager !== undefined) {
      const oldManagerId = dept.manager ? String(dept.manager) : null;

      if (!manager) {
        if (oldManagerId) {
          await User.findByIdAndUpdate(oldManagerId, {
            $pull: { managedDepartments: dept._id },
          });
        }
        dept.manager = null;
      } else {
        if (!isId(manager)) return bad(res, "Invalid manager id");
        const newManager = await User.findById(manager);
        if (!newManager) return notfound(res, "Manager not found");

        if (oldManagerId && oldManagerId !== String(manager)) {
          await User.findByIdAndUpdate(oldManagerId, {
            $pull: { managedDepartments: dept._id },
          });
        }

        await User.findByIdAndUpdate(manager, {
          $addToSet: { managedDepartments: dept._id },
          $set: { role: "manager" },
        });

        dept.manager = manager;
      }
    }

    await dept.save();

    const populated = await Department.findById(dept._id)
      .populate("company", "companyName")
      .populate("businessUnit", "businessUnitName")
      .populate("location")
      .populate(
        "manager",
        "_id firstName lastName email designation employeeId role"
      );

    res
      .status(200)
      .json({ message: "Department updated successfully", department: populated });
  } catch (error) {
    console.error("❌ Error updating department:", error);
    if (error?.code === 11000) return conflict(res);
    res.status(500).json({ message: "Server error while updating department" });
  }
};

/**
 * 🟢 Delete Department
 */
exports.deleteDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isId(id)) return bad(res, "Invalid department ID");

    const dept = await Department.findById(id);
    if (!dept) return notfound(res, "Department not found");

    if (dept.manager) {
      await User.findByIdAndUpdate(dept.manager, {
        $pull: { managedDepartments: dept._id },
      });
    }

    await dept.deleteOne();
    res.status(200).json({ message: "Department deleted successfully" });
  } catch (error) {
    console.error("❌ Error deleting department:", error);
    res.status(500).json({ message: "Server error while deleting department" });
  }
};
