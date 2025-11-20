const mongoose = require('mongoose');
const Position = require('../models/position');
const Job = require('../models/job');
const Grade = require('../models/grade');
const Department = require('../models/department');

function ensureValidObjectId(id, label) {
  if (id && !mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error(`Invalid ${label} ID`);
    err.code = 400;
    throw err;
  }
}

async function deriveOrgFromDepartment(departmentId) {
  if (!departmentId) {
    const err = new Error('Department is required');
    err.code = 400;
    throw err;
  }
  ensureValidObjectId(departmentId, 'Department');

  const dept = await Department.findById(departmentId)
    .select('company businessUnit')
    .lean();

  if (!dept) {
    const err = new Error('Department not found');
    err.code = 404;
    throw err;
  }

  return {
    company: dept.company || undefined,
    businessUnit: dept.businessUnit || undefined,
  };
}

function populatePosition(q) {
  return q
    .collation({ locale: 'en', strength: 2 }) // ensure queries obey CI semantics
    .populate('department')
    .populate('job')
    .populate('grade')
    .populate('businessUnit')
    .populate('company');
}

// ===============================
// CREATE  (required: positionTitle, department)
// ===============================
exports.createPosition = async (req, res) => {
  try {
    const { positionTitle, department, job, grade, positionStatus } = req.body;

    if (!positionTitle) return res.status(400).json({ message: 'Position title is required' });
    if (!department) return res.status(400).json({ message: 'Department is required' });

    // Validate optional refs if provided
    if (job) {
      ensureValidObjectId(job, 'Job');
      const jobExists = await Job.findById(job).lean();
      if (!jobExists) return res.status(404).json({ message: 'Job not found' });
    }
    if (grade) {
      ensureValidObjectId(grade, 'Grade');
      const gradeExists = await Grade.findById(grade).lean();
      if (!gradeExists) return res.status(404).json({ message: 'Grade not found' });
    }

    // Derive org from department
    let company, businessUnit;
    try {
      ({ company, businessUnit } = await deriveOrgFromDepartment(department));
    } catch (e) {
      return res.status(e.code || 500).json({ message: e.message });
    }

    const created = await Position.create({
      positionTitle,
      department,
      company,
      businessUnit,
      job,
      grade,
      positionStatus,
    });

    const position = await populatePosition(Position.findById(created._id)).exec();
    return res.status(201).json({ message: 'Position created successfully', position });
  } catch (error) {
    // Map duplicate within dept to friendly message
    if (error?.code === 11000 && String(error?.errmsg || '').includes('uniq_dept_title_ci')) {
      return res.status(409).json({ message: 'Position title already exists in this department' });
    }
    if (error?.code === 11000 && error?.keyPattern?.positionTitle === 1) {
      // Old global unique index still present
      return res.status(409).json({
        message: 'A global unique index on positionTitle exists. Drop it and keep uniq_dept_title_ci.',
        hint: 'db.positions.dropIndex("positionTitle_1")',
      });
    }
    console.error('Error creating position:', error);
    return res.status(500).json({ message: 'Server error while creating position' });
  }
};

// ===============================
// GET ALL (supports :departmentId param OR ?departmentId= query)
// Query filters: status, search, page, limit
// ===============================
exports.getPositions = async (req, res) => {
  try {
    const paramDeptId = req.params.departmentId;
    const { departmentId, department, status, search, page = 1, limit = 50 } = req.query;

    const deptFilter = paramDeptId || departmentId || department;
    const where = {};

    if (deptFilter) {
      ensureValidObjectId(deptFilter, 'department');
      where.department = deptFilter;
    }

    if (status) where.positionStatus = status;

    // Text search on title (case-insensitive via collation)
    if (search) {
      where.positionTitle = new RegExp(search.trim().replace(/\s+/g, '.*'), 'i');
    }

    const pg = Math.max(parseInt(page, 10) || 1, 1);
    const lm = Math.max(parseInt(limit, 10) || 50, 1);
    const skip = (pg - 1) * lm;

    const [positions, total] = await Promise.all([
      populatePosition(
        Position.find(where).sort({ createdAt: -1 }).skip(skip).limit(lm)
      ).exec(),
      Position.countDocuments(where),
    ]);

    return res.status(200).json({
      message: 'Positions fetched successfully',
      total,
      page: pg,
      limit: lm,
      departmentId: deptFilter || null,
      positions,
    });
  } catch (error) {
    console.error('Error fetching positions:', error);
    return res.status(500).json({ message: 'Server error while fetching positions' });
  }
};

// ===============================
// GET BY ID
// ===============================
exports.getPositionById = async (req, res) => {
  try {
    const { id } = req.params;
    ensureValidObjectId(id, 'position');

    const position = await populatePosition(Position.findById(id)).exec();
    if (!position) return res.status(404).json({ message: 'Position not found' });

    return res.status(200).json({ message: 'Position fetched successfully', position });
  } catch (error) {
    console.error('Error fetching position:', error);
    return res.status(500).json({ message: 'Server error while fetching position' });
  }
};

// ===============================
// UPDATE (still unique within department via CI index)
// ===============================
exports.updatePosition = async (req, res) => {
  try {
    const { id } = req.params;
    ensureValidObjectId(id, 'position');

    const position = await Position.findById(id);
    if (!position) return res.status(404).json({ message: 'Position not found' });

    const { positionTitle, department, job, grade, positionStatus } = req.body;
    const updates = {};

    // Department (required overall, so disallow clearing)
    if (typeof department !== 'undefined') {
      if (!department) return res.status(400).json({ message: 'Department is required' });
      const { company, businessUnit } = await deriveOrgFromDepartment(department);
      updates.department = department;
      updates.company = company;
      updates.businessUnit = businessUnit;
    }

    if (typeof positionTitle !== 'undefined') {
      if (!positionTitle) return res.status(400).json({ message: 'Position title is required' });
      updates.positionTitle = positionTitle;
    }

    // Optional refs
    if (typeof job !== 'undefined') {
      if (job) {
        ensureValidObjectId(job, 'Job');
        const jobExists = await Job.findById(job).lean();
        if (!jobExists) return res.status(404).json({ message: 'Job not found' });
        updates.job = job;
      } else updates.job = undefined;
    }

    if (typeof grade !== 'undefined') {
      if (grade) {
        ensureValidObjectId(grade, 'Grade');
        const gradeExists = await Grade.findById(grade).lean();
        if (!gradeExists) return res.status(404).json({ message: 'Grade not found' });
        updates.grade = grade;
      } else updates.grade = undefined;
    }

    if (typeof positionStatus !== 'undefined') {
      updates.positionStatus = positionStatus;
    }

    Object.assign(position, updates);
    await position.save(); // duplicate conflicts will throw 11000 from the CI index

    const populated = await populatePosition(Position.findById(position._id)).exec();
    return res.status(200).json({ message: 'Position updated successfully', position: populated });
  } catch (error) {
    if (error?.code === 11000 && String(error?.errmsg || '').includes('uniq_dept_title_ci')) {
      return res.status(409).json({ message: 'Position title already exists in this department' });
    }
    if (error?.code === 11000 && error?.keyPattern?.positionTitle === 1) {
      return res.status(409).json({
        message: 'A global unique index on positionTitle exists. Drop it and keep uniq_dept_title_ci.',
        hint: 'db.positions.dropIndex("positionTitle_1")',
      });
    }
    console.error('Error updating position:', error);
    return res.status(500).json({ message: 'Server error while updating position' });
  }
};

// ===============================
// DELETE
// ===============================
exports.deletePosition = async (req, res) => {
  try {
    const { id } = req.params;
    ensureValidObjectId(id, 'position');

    const position = await Position.findById(id);
    if (!position) return res.status(404).json({ message: 'Position not found' });

    await position.deleteOne();
    return res.status(200).json({ message: 'Position deleted successfully' });
  } catch (error) {
    console.error('Error deleting position:', error);
    return res.status(500).json({ message: 'Server error while deleting position' });
  }
};
