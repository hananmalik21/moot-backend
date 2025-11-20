// models/user.js
const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

// --- HOT-RELOAD SAFETY: remove any prior model to avoid path collisions
try {
  if (mongoose.models.User) {
    if (typeof mongoose.deleteModel === 'function') {
      try { mongoose.deleteModel('User'); } catch {}
    }
    delete mongoose.models.User;
    delete mongoose.connection.models['User'];
  }
} catch { /* ignore */ }

/** Generate sequential employee IDs like EMP_001, EMP_002, ... */
async function generateEmployeeId() {
  const lastUser = await mongoose
    .model('User')
    .findOne({ employeeId: { $regex: /^EMP_\d+$/ } })
    .sort({ createdAt: -1 })
    .lean();

  const lastNumber = lastUser
    ? parseInt(String(lastUser.employeeId).split('_')[1] || '0', 10)
    : 0;

  const nextNumber = Number.isNaN(lastNumber) ? 1 : lastNumber + 1;
  return `EMP_${String(nextNumber).padStart(3, '0')}`;
}

/** Main User schema */
const userSchema = new mongoose.Schema(
  {
    firstName: { type: String, trim: true },
    lastName:  { type: String, required: true, trim: true },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },

    passwordHash: { type: String, required: true, select: false },
    phoneNumber:  { type: String, trim: true },
    mobile:       { type: String, trim: true },
    profilePhotoUrl: { type: String, trim: true },

    company:      { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
    businessUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'BusinessUnit' },
    job:          { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    position:     { type: mongoose.Schema.Types.ObjectId, ref: 'Position' },
    grade:        { type: mongoose.Schema.Types.ObjectId, ref: 'Grade' },
    department:   { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },

    designation:   { type: String, trim: true },
    salary:        { type: Number, min: 0 },
    commissionPct: { type: Number, min: 0, max: 100 },
    manager:       { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    employeeId: { type: String, unique: true, immutable: true, sparse: true },

    /** Department-scoped role pairs (NOT used for Super Admin).
        Inline definition (no separate sub-schema) avoids path collisions. */
    userRoles: {
      type: [{
        role:       { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
        department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
        _id: false, // <-- no _id for array items
      }],
      default: [],
      select: true,
    },

    /** Platform roles (Super Admin goes here) */
    role:  { type: mongoose.Schema.Types.ObjectId, ref: 'Role', default: undefined }, // legacy single
    roles: { type: [mongoose.Schema.Types.ObjectId], ref: 'Role', default: [], select: true },

    /** Direct permissions (optional) */
    permissions: [{ type: String, trim: true }],

    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE', 'PENDING', 'SUSPENDED'],
      default: 'ACTIVE',
    },

    emailVerified:          { type: Boolean, default: false },
    emailVerificationToken: { type: String, default: () => uuidv4() },

    refreshTokens: [{ token: { type: String }, createdAt: { type: Date, default: Date.now } }],

    hireDate: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.refreshTokens;
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

/** 1) Auto-generate Employee ID */
userSchema.pre('save', async function (next) {
  if (this.isNew && !this.employeeId) {
    this.employeeId = await generateEmployeeId();
  }
  next();
});

/** 2) (IMPORTANT) Do NOT auto-populate in a pre(/^find/)
    Auto-populate combined with schema hot-reloads can re-enter path builds.
    Populate explicitly in controllers where needed. */

/** 3) Effective permissions = roles (platform + dept) + direct
    NOTE: For platform roles `roles[]`, call `.populate('roles', 'permissions')` in your query
    if you need those permissions included here. */
userSchema.methods.getEffectivePermissions = function () {
  const set = new Set();

  // From dept-scoped roles (if populated in controller)
  if (Array.isArray(this.userRoles)) {
    for (const ur of this.userRoles) {
      if (ur.role && Array.isArray(ur.role.permissions)) {
        for (const p of ur.role.permissions) if (p) set.add(p);
      }
    }
  }

  // From platform roles (if populated in controller)
  if (Array.isArray(this.roles)) {
    for (const r of this.roles) {
      if (r && Array.isArray(r.permissions)) {
        for (const p of r.permissions) if (p) set.add(p);
      }
    }
  }

  // Direct user permissions
  if (Array.isArray(this.permissions)) {
    for (const p of this.permissions) if (p) set.add(p);
  }

  return Array.from(set);
};

/** 4) Duplicate pair protection: validator + pre-save dedupe */
userSchema.path('userRoles').validate(function (arr) {
  if (!Array.isArray(arr) || arr.length < 2) return true;
  const seen = new Set();
  for (const ur of arr) {
    const r = String(ur?.role?._id || ur?.role || '');
    const d = String(ur?.department?._id || ur?.department || '');
    const key = `${r}::${d}`;
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}, 'Duplicate role/department pair found in userRoles');

userSchema.pre('save', function (next) {
  if (Array.isArray(this.userRoles)) {
    const seen = new Set();
    this.userRoles = this.userRoles.filter((ur) => {
      const r = String(ur?.role?._id || ur?.role || '');
      const d = String(ur?.department?._id || ur?.department || '');
      const key = `${r}::${d}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  next();
});

/** 5) Atomic helper: add role-department pair */
userSchema.statics.addRoleDepartment = function (userId, roleId, departmentId) {
  return this.updateOne(
    { _id: userId },
    { $addToSet: { userRoles: { role: roleId, department: departmentId } } }
  );
};

/** 6) Instance helper: check if pair exists */
userSchema.methods.hasRoleInDepartment = function (roleId, departmentId) {
  const rStr = String(roleId);
  const dStr = String(departmentId);
  return (this.userRoles || []).some((ur) => {
    const r = String(ur?.role?._id || ur?.role || '');
    const d = String(ur?.department?._id || ur?.department || '');
    return r === rStr && d === dStr;
  });
};

/** 7) Virtual: effectiveUserRoles (Super Admin => ALL depts)
    SA should NOT carry dept pairs, so we synthesize a view for the UI. */
userSchema.virtual('effectiveUserRoles').get(function () {
  const hasSuperAdminByName =
    Array.isArray(this.roles) && this.roles.some((r) => r && r.name === 'Super Admin');

  const hasWildcardPerm =
    Array.isArray(this.permissions) &&
    (this.permissions.includes('*') || this.permissions.includes('workforce_structure.*'));

  const isSuperAdmin = hasSuperAdminByName || hasWildcardPerm;

  if (isSuperAdmin) {
    return [{
      role: { name: 'Super Admin', isSystemRole: true },
      department: null,
      access: 'ALL',
    }];
  }
  return this.userRoles || [];
});

/** Export */
module.exports = mongoose.model('User', userSchema);
