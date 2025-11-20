// controllers/user.controller.js
const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

const User = require('../models/user');
const Department = require('../models/department');
const Role = require('../models/role');

const SALT_ROUNDS = 12;

/** Build UI-friendly permission flags from keys (e.g., "workforce_structure.job.view" -> "canViewWorkforce_structure_job") */
const buildPermissionFlag = (key) => {
  if (!key) return null;
  const parts = key.split('.');
  if (parts.length < 2) return null;
  const action = parts[parts.length - 1];
  const resource = parts.slice(0, parts.length - 1).join('_');
  const cap = (s) => (s && s.length ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  return `can${cap(action)}${resource ? cap(resource) : ''}`;
};

/** 🔹 Derive company & businessUnit from a Department id */
const deriveOrgFromDepartment = async (departmentId) => {
  if (!departmentId) return { company: undefined, businessUnit: undefined };
  if (!mongoose.Types.ObjectId.isValid(departmentId)) {
    const err = new Error('Invalid department ID');
    err.code = 400;
    throw err;
  }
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
};

/** 🔹 Collect permissions from dept-scoped roles, global/system roles, and direct user permissions */
const collectEffectivePermissions = (user) => {
  if (!user) return [];
  if (typeof user.getEffectivePermissions === 'function') {
    return user.getEffectivePermissions();
  }
  const set = new Set();

  if (Array.isArray(user.userRoles)) {
    for (const ur of user.userRoles) {
      const role = ur?.role;
      if (role && Array.isArray(role.permissions)) {
        for (const p of role.permissions) if (p) set.add(p);
      }
    }
  }

  if (Array.isArray(user.roles)) {
    for (const role of user.roles) {
      if (role && Array.isArray(role.permissions)) {
        for (const p of role.permissions) if (p) set.add(p);
      }
    }
  }

  if (Array.isArray(user.permissions)) {
    for (const p of user.permissions) if (p) set.add(p);
  }
  return Array.from(set);
};

/** 🔹 Minimal role/dept pickers (preserve permissions if populated) */
const pickRole = (r) => ({
  _id: r?._id,
  name: r?.name ?? '',
  isSystemRole: !!r?.isSystemRole,
  permissions: Array.isArray(r?.permissions) ? r.permissions : [],
});

const pickDept = (d) =>
  d ? { _id: d._id, departmentName: d.departmentName ?? '' } : null;

/** 🔹 Build full effectiveUserRoles:
 * - All department-scoped pairs from user.userRoles
 * - All global/system roles from user.roles as { department:null, access:'ALL' }
 */
const buildEffectiveUserRoles = (userDoc) => {
  const out = [];

  // 1) Dept-scoped assignments
  for (const ur of (userDoc.userRoles || [])) {
    if (ur?.role && ur?.department) {
      out.push({
        role: pickRole(ur.role),
        department: pickDept(ur.department),
      });
    }
  }

  // 2) Global/system roles (e.g., Super Admin)
  for (const r of (userDoc.roles || [])) {
    if (r?.isSystemRole) {
      out.push({
        role: pickRole(r),
        department: null,
        access: 'ALL',
      });
    }
  }

  return out;
};

/** 🔹 Prefer a single primary role to expose separately (used in older flows / optional) */
const pickPrimaryRole = (doc) => {
  const rolesArr = Array.isArray(doc.roles) ? doc.roles : [];

  if (!rolesArr.length) {
    if (Array.isArray(doc.userRoles)) {
      const firstUR = doc.userRoles.find((ur) => ur && ur.role);
      if (firstUR && firstUR.role) return firstUR.role;
    }
    return null;
  }

  const findByName = (name) =>
    rolesArr.find((r) => r && typeof r === 'object' && r.name === name);

  const sa = findByName('Super Admin');
  if (sa) return sa;

  const firstPopulated = rolesArr.find((r) => r && typeof r === 'object' && r._id);
  if (firstPopulated) return firstPopulated;

  const first = rolesArr[0];
  return typeof first === 'object' ? first : { _id: first };
};

class UserController {
  constructor() {
    this.SALT_ROUNDS = SALT_ROUNDS;
  }

  /** ✅ Unified mapper: returns full effectiveUserRoles (no collapse) */
  mapUserResponse = (userDoc, includePermissions = false) => {
    if (!userDoc) return null;

    // Make sure we have plain object for base fields
    const user = userDoc.toObject ? userDoc.toObject() : userDoc;

    // Build permissions (keys) if requested
    let permissionsOut = [];
    let permissionFlags = {};
    if (includePermissions) {
      permissionsOut = collectEffectivePermissions(userDoc);
      permissionsOut.forEach((key) => {
        const flag = buildPermissionFlag(key);
        if (flag) permissionFlags[flag] = true;
      });
    }

    // Clean internal / legacy
    delete user.passwordHash;
    delete user.refreshTokens;
    delete user.__v;
    // We’ll expose dept-scoped roles via user.userRoles (mapped), and globals via effectiveUserRoles
    // If you want to hide raw arrays entirely, comment these out and rely only on mapped outputs below.
    // delete user.roles;
    // delete user.userRoles;
    delete user.managedDepartments;
    delete user.role; // legacy single

    // Map a userRoles (dept-scoped) array in response (optional but helpful)
    const userRolesMapped = Array.isArray(user.userRoles)
      ? user.userRoles.map((x) => ({
          role: pickRole(x.role || {}),
          department: pickDept(x.department || {}),
        }))
      : [];

    // Full effectiveUserRoles
    const effectiveUserRoles = buildEffectiveUserRoles(userDoc);

    return {
      ...user,
      // Optionally include a single "role" object (primary) for legacy consumers
      role: pickPrimaryRole(user) || null,
      userRoles: userRolesMapped,
      effectiveUserRoles,
      ...(includePermissions
        ? { permissions: permissionsOut, permissionFlags }
        : {}),
    };
  };

  // 🧾 Create / Register User — assign only Employee role for the given department
  createUser = async (req, res) => {
    try {
      const {
        firstName,
        lastName,
        email,
        password,
        phoneNumber,
        mobile,
        designation,
        departmentId,   // REQUIRED
        job,
        position,
        grade,
        salary,
        commissionPct,
        manager,
        profilePhotoUrl,
        permissions: directPermissions, // optional direct permissions
      } = req.body;

      if (!lastName || !email || !password) {
        return res.status(400).json({ message: 'Last name, email, and password are required' });
      }
      if (!departmentId || !mongoose.Types.ObjectId.isValid(departmentId)) {
        return res.status(400).json({ message: 'Valid departmentId is required' });
      }

      const normalizedEmail = String(email).toLowerCase().trim();

      const existingUser = await User.findOne({ email: normalizedEmail });
      if (existingUser) {
        return res.status(409).json({ message: 'Email already registered' });
      }

      let company, businessUnit;
      try {
        const org = await deriveOrgFromDepartment(departmentId);
        company = org.company;
        businessUnit = org.businessUnit;
      } catch (e) {
        return res.status(e.code || 500).json({ message: e.message });
      }

      const employeeRole = await Role.findOne({ name: 'Employee' })
        .select('_id name isSystemRole permissions');
      if (!employeeRole) {
        return res.status(500).json({ message: 'Employee role is missing. Seed roles first.' });
      }

      const passwordHash = await bcrypt.hash(password, this.SALT_ROUNDS);

      const userPermissions = Array.isArray(directPermissions)
        ? [...new Set(directPermissions.filter(Boolean).map((p) => String(p).trim()))]
        : [];

      const user = await User.create({
        firstName,
        lastName,
        email: normalizedEmail,
        passwordHash,
        phoneNumber,
        mobile,
        designation,

        department: departmentId,
        company,
        businessUnit,

        job,
        position,
        grade,
        salary,
        commissionPct,
        manager,
        profilePhotoUrl,

        userRoles: [{ role: employeeRole._id, department: departmentId }],
        permissions: userPermissions,
        status: 'ACTIVE',
        emailVerified: true,
        emailVerificationToken: uuidv4(),
      });

      const populated = await User.findById(user._id)
        .select('-passwordHash -refreshTokens')
        .populate('company', 'companyName')
        .populate('businessUnit', 'businessUnitName')
        .populate('department', 'departmentName')
        .populate('job', 'jobTitle')
        .populate('position', 'positionTitle')
        .populate('grade', 'gradeName')
        .populate('manager', 'firstName lastName')
        .populate('roles', 'name isSystemRole permissions')              // global/system roles
        .populate('userRoles.role', 'name isSystemRole permissions')     // dept-scoped
        .populate('userRoles.department', 'departmentName');

      const responseUser = this.mapUserResponse(populated, true);
      return res.status(201).json({ message: 'User created successfully', user: responseUser });
    } catch (error) {
      console.error('Create User Error:', error);
      return res.status(500).json({ message: 'Server error while creating user', error: error.message });
    }
  };

  // 🔑 Login user and generate JWT
  login = async (req, res) => {
    try {
      const { emailOrEmployeeId, password } = req.body;
      if (!emailOrEmployeeId || !password) {
        return res.status(400).json({ message: 'Email/Employee ID and password are required' });
      }

      const query = {
        $or: [
          { email: emailOrEmployeeId.toLowerCase().trim() },
          { employeeId: emailOrEmployeeId.trim() },
        ],
      };

      let user = await User.findOne(query)
        .select('+passwordHash')
        .populate('company', 'companyName')
        .populate('businessUnit', 'businessUnitName')
        .populate('department', 'departmentName')
        .populate('job', 'jobTitle')
        .populate('position', 'positionTitle')
        .populate('grade', 'gradeName')
        .populate('manager', 'firstName lastName')
        .populate('roles', 'name isSystemRole permissions')
        .populate('userRoles.role', 'name isSystemRole permissions')
        .populate('userRoles.department', 'departmentName');

      if (!user) return res.status(404).json({ message: 'User not found' });
      if (user.status !== 'ACTIVE') {
        return res.status(403).json({ message: 'Account is not active. Please contact admin.' });
      }

      const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
      if (!isPasswordValid) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }

      const rolesFromPairs = Array.isArray(user.userRoles)
        ? user.userRoles.map((ur) => ur?.role?.name).filter(Boolean)
        : [];

      const permissions = collectEffectivePermissions(user);
      const permissionFlags = {};
      permissions.forEach((key) => {
        const flag = buildPermissionFlag(key);
        if (flag) permissionFlags[flag] = true;
      });

      const payload = {
        userId: user._id.toString(),
        roles: Array.from(new Set(rolesFromPairs)), // unique role names from dept-pairs (token scope)
        permissions,
      };

      const accessToken = jwt.sign(
        payload,
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: process.env.ACCESS_TOKEN_EXP || '30d' }
      );

      const refreshToken = jwt.sign(
        { userId: user._id.toString() },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: process.env.REFRESH_TOKEN_EXP || '30d' }
      );

      if (!Array.isArray(user.refreshTokens)) user.refreshTokens = [];
      user.refreshTokens.push({ token: refreshToken });
      await user.save({ validateModifiedOnly: true });

      const userResponse = this.mapUserResponse(user, true);
      return res.status(200).json({
        message: 'Login successful',
        accessToken,
        refreshToken,
        user: userResponse,
      });
    } catch (error) {
      console.error('Login Error:', error);
      return res.status(500).json({ message: 'Server error during login', error: error.message });
    }
  };

  // 👥 Get All Users
  getUsers = async (req, res) => {
    try {
      const { userId, departmentId, managerId } = req.query;

      const filter = {};
      if (userId && mongoose.Types.ObjectId.isValid(userId)) filter._id = userId;
      if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) filter.department = departmentId;
      if (managerId && mongoose.Types.ObjectId.isValid(managerId)) filter.manager = managerId;

      const users = await User.find(filter)
        .select('-passwordHash -refreshTokens')
        .populate('company', 'companyName')
        .populate('businessUnit', 'businessUnitName')
        .populate('department', 'departmentName')
        .populate('job', 'jobTitle')
        .populate('position', 'positionTitle')
        .populate('grade', 'gradeName')
        .populate('manager', 'firstName lastName')
        .populate('roles', 'name isSystemRole permissions')
        .populate('userRoles.role', 'name isSystemRole permissions')
        .populate('userRoles.department', 'departmentName');

      if (!users.length) {
        return res.status(404).json({ message: 'No users found with the given filters', total: 0, users: [] });
      }

      const mapped = users.map((u) => this.mapUserResponse(u, true));
      return res.status(200).json({ message: 'Users fetched successfully', total: mapped.length, users: mapped });
    } catch (error) {
      console.error('Get Users Error:', error);
      return res.status(500).json({ message: 'Server error while fetching users', error: error.message });
    }
  };

  // 👤 Get Single User by ID
  getUserById = async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid user ID' });
      }

      const user = await User.findById(id)
        .select('-passwordHash -refreshTokens')
        .populate('company', 'companyName')
        .populate('businessUnit', 'businessUnitName')
        .populate('department', 'departmentName')
        .populate('job', 'jobTitle')
        .populate('position', 'positionTitle')
        .populate('grade', 'gradeName')
        .populate('manager', 'firstName lastName')
        .populate('roles', 'name isSystemRole permissions')
        .populate('userRoles.role', 'name isSystemRole permissions')
        .populate('userRoles.department', 'departmentName');

      if (!user) return res.status(404).json({ message: 'User not found' });

      const userResponse = this.mapUserResponse(user, true);
      return res.status(200).json({ message: 'User fetched successfully', user: userResponse });
    } catch (error) {
      console.error('Get User Error:', error);
      return res.status(500).json({ message: 'Server error while fetching user', error: error.message });
    }
  };

  // ✏️ Update User (department change re-derives company/businessUnit)
  updateUser = async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid user ID' });
      }

      const user = await User.findById(id);
      if (!user) return res.status(404).json({ message: 'User not found' });

      const updates = req.body;

      if (Object.prototype.hasOwnProperty.call(updates, 'departmentId')) {
        const dId = updates.departmentId;
        if (!dId) {
          user.department = undefined;
          user.company = undefined;
          user.businessUnit = undefined;
        } else {
          try {
            const { company, businessUnit } = await deriveOrgFromDepartment(dId);
            user.department = dId;
            user.company = company;
            user.businessUnit = businessUnit;
          } catch (e) {
            return res.status(e.code || 500).json({ message: e.message });
          }
        }
      }

      const allowedFields = [
        'firstName',
        'lastName',
        'email',
        'mobile',
        'phoneNumber',
        'designation',
        'status',
        'job',
        'position',
        'grade',
        'salary',
        'commissionPct',
        'manager',
        'profilePhotoUrl',
      ];

      for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(updates, field)) {
          if (field === 'email' && updates.email) {
            user.email = updates.email.toLowerCase().trim();
          } else {
            user[field] = updates[field];
          }
        }
      }

      await user.save();

      const updated = await User.findById(id)
        .select('-passwordHash -refreshTokens')
        .populate('company', 'companyName')
        .populate('businessUnit', 'businessUnitName')
        .populate('department', 'departmentName')
        .populate('job', 'jobTitle')
        .populate('position', 'positionTitle')
        .populate('grade', 'gradeName')
        .populate('manager', 'firstName lastName')
        .populate('roles', 'name isSystemRole permissions')
        .populate('userRoles.role', 'name isSystemRole permissions')
        .populate('userRoles.department', 'departmentName');

      const userResponse = this.mapUserResponse(updated, true);
      return res.status(200).json({ message: 'User updated successfully', user: userResponse });
    } catch (error) {
      console.error('Update User Error:', error);
      return res.status(500).json({ message: 'Server error while updating user', error: error.message });
    }
  };

  // ❌ Delete User
  deleteUser = async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid user ID' });
      }

      const user = await User.findByIdAndDelete(id);
      if (!user) return res.status(404).json({ message: 'User not found' });

      return res.status(200).json({ message: 'User deleted successfully' });
    } catch (error) {
      console.error('Delete User Error:', error);
      return res.status(500).json({ message: 'Server error while deleting user', error: error.message });
    }
  };

  // ➕ Assign one role+department pair
  assignRoleDepartment = async (req, res) => {
    try {
      const { id } = req.params;
      const { roleId, departmentId } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id) ||
          !mongoose.Types.ObjectId.isValid(roleId) ||
          !mongoose.Types.ObjectId.isValid(departmentId)) {
        return res.status(400).json({ message: 'Invalid user, role or department ID' });
      }

      const [role, department] = await Promise.all([
        Role.findById(roleId).select('_id name isSystemRole permissions'),
        Department.findById(departmentId).select('_id departmentName'),
      ]);
      if (!role || !department) {
        return res.status(404).json({ message: 'Role or Department not found' });
      }

      const result = await User.updateOne(
        { _id: id },
        { $addToSet: { userRoles: { role: role._id, department: department._id } } }
      );

      const message =
        result.modifiedCount === 0
          ? 'This role is already assigned for this department'
          : 'Role assigned to department successfully';

      const populated = await User.findById(id)
        .populate('roles', 'name isSystemRole permissions')              // global/system roles
        .populate('userRoles.role', 'name isSystemRole permissions')     // dept-scoped
        .populate('userRoles.department', 'departmentName');

      return res.status(200).json({
        message,
        user: this.mapUserResponse(populated, true),
      });
    } catch (error) {
      console.error('Assign Role-Department Error:', error);
      return res.status(500).json({ message: 'Failed to assign role+department', error: error.message });
    }
  };

  // 🔴 Remove one role+department pair from the user
  removeRoleDepartment = async (req, res) => {
    try {
      const { id } = req.params;
      const { roleId, departmentId } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id) ||
          !mongoose.Types.ObjectId.isValid(roleId) ||
          !mongoose.Types.ObjectId.isValid(departmentId)) {
        return res.status(400).json({ message: 'Invalid user, role or department ID' });
      }

      const exists = await User.findOne({
        _id: id,
        'userRoles.role': roleId,
        'userRoles.department': departmentId,
      }).select('_id');

      if (!exists) {
        return res.status(404).json({ message: 'Role-department pair not found on user' });
      }

      const result = await User.updateOne(
        { _id: id },
        { $pull: { userRoles: { role: roleId, department: departmentId } } }
      );

      const populated = await User.findById(id)
        .populate('roles', 'name isSystemRole permissions')
        .populate('userRoles.role', 'name isSystemRole permissions')
        .populate('userRoles.department', 'departmentName');

      return res.status(200).json({
        message: result.modifiedCount > 0
          ? 'Role-department pair removed successfully'
          : 'Role-department pair was not present',
        user: this.mapUserResponse(populated, true),
      });
    } catch (error) {
      console.error('Remove Role-Department Error:', error);
      return res.status(500).json({ message: 'Failed to remove role+department', error: error.message });
    }
  };
}

module.exports = new UserController();
