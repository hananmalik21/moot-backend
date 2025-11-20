// src/utils/authz.js
const Role = require('../models/role');

function isWildcard(key, target) {
  // "workforce_structure.*" matches "workforce_structure.department.update"
  if (!key || !target) return false;
  if (key === '*') return true;
  if (!key.endsWith('.*')) return key === target;
  const base = key.slice(0, -2); // remove .*
  return target === base || target.startsWith(base + '.');
}

function mergePermissionKeysFromRoles(roleDocs = []) {
  const set = new Set();
  for (const r of roleDocs) for (const k of (r.permissions || [])) set.add(k);
  return [...set];
}

async function loadUserRoles(user) {
  if (!user?.roles?.length) return [];
  return Role.find({ _id: { $in: user.roles } }, { name: 1, isSystemRole: 1, permissions: 1 });
}

function isSuperAdminRoleDoc(r) {
  // adjust if your naming differs
  return r?.isSystemRole && r?.name === 'Super Admin';
}

function isSuperAdmin(userRoleDocs = []) {
  return userRoleDocs.some(isSuperAdminRoleDoc);
}

/**
 * Department-aware permission check.
 * - Super Admin: always true (no department needed)
 * - Else: require match on permission key. Department scoping is enforced by your routes/queries;
 *   this function doesn’t require a department for non-super roles (you can add it if needed).
 */
function hasPermission(userRoleDocs, permissionKey) {
  if (isSuperAdmin(userRoleDocs)) return true;
  const keys = mergePermissionKeysFromRoles(userRoleDocs);
  return keys.some((k) => isWildcard(k, permissionKey));
}

module.exports = { loadUserRoles, isSuperAdmin, hasPermission, mergePermissionKeysFromRoles };
