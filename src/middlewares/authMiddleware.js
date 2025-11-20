// src/middleware/authMiddleware.js

const jwt = require('jsonwebtoken');
const User = require('../models/user');

function buildPermissionFlag(key) {
  if (!key || !key.includes(':')) return null;
  const [module, action] = key.split(':');
  if (!module || !action) return null;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  return `can${cap(action)}${cap(module)}`;
}

class AuthMiddleware {
  async authenticate(req, res, next) {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'No token provided' });
      }

      const token = authHeader.split(' ')[1];

      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
      const userId = decoded.userId || decoded.id || decoded._id;
      if (!userId) {
        console.error('Invalid token payload (no user id):', decoded);
        return res.status(401).json({ message: 'Invalid token payload' });
      }

      const user = await User.findById(userId).populate('role').lean();
      if (!user) {
        return res.status(401).json({ message: 'User not found' });
      }
      if (user.status !== 'ACTIVE') {
        return res.status(403).json({ message: 'User is not active' });
      }

      const rolePermissions = Array.isArray(user.role?.permissions)
        ? user.role.permissions
        : [];

      const permissions = [...new Set(rolePermissions)];

      const permissionFlags = {};
      permissions.forEach((key) => {
        const flag = buildPermissionFlag(key);
        if (flag) permissionFlags[flag] = true;
      });

      req.user = {
        _id: user._id,
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        status: user.status,
        role: user.role
          ? {
              _id: user.role._id,
              key: user.role.key,
              name: user.role.name,
              isSystem: user.role.isSystem,
            }
          : null,
        permissions,
        permissionFlags,
      };

      next();
    } catch (error) {
      console.error('Auth Error:', error.name, error.message);
      return res.status(401).json({ message: 'Invalid or expired token' });
    }
  }

  authorize(...requiredPermissions) {
    return (req, res, next) => {
      try {
        if (!req.user) {
          return res.status(401).json({ message: 'User not authenticated' });
        }

        const userPermissions = new Set(req.user.permissions || []);
        const hasAll = requiredPermissions.every((perm) =>
          userPermissions.has(perm)
        );

        if (!hasAll) {
          return res.status(403).json({
            message: 'Access denied: insufficient permissions',
            requiredPermissions,
          });
        }

        next();
      } catch (error) {
        console.error('Authorization Error:', error.message);
        return res
          .status(500)
          .json({ message: 'Server error during authorization' });
      }
    };
  }
}

module.exports = new AuthMiddleware();






// const jwt = require('jsonwebtoken');

// class AuthMiddleware {
//   // 🧩 Verify JWT access token
//   authenticate(req, res, next) {
//     try {
//       const authHeader = req.headers.authorization;

//       if (!authHeader || !authHeader.startsWith('Bearer ')) {
//         return res.status(401).json({ message: 'No token provided' });
//       }

//       const token = authHeader.split(' ')[1];
//       const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

//       req.user = decoded; // store decoded user info (id, role, etc.)
//       next();
//     } catch (error) {
//       return res.status(401).json({ message: 'Invalid or expired token' });
//     }
//   }

//   // 🔐 Authorize specific roles
//   authorize(...allowedRoles) {
//     return (req, res, next) => {
//       try {
//         if (!req.user) {
//           return res.status(401).json({ message: 'User not authenticated' });
//         }

//         if (!allowedRoles.includes(req.user.role)) {
//           return res
//             .status(403)
//             .json({ message: 'Access denied: insufficient permissions' });
//         }

//         next();
//       } catch (error) {
//         console.error('Authorization Error:', error);
//         res.status(500).json({ message: 'Server error during authorization' });
//       }
//     };
//   }
// }

// module.exports = new AuthMiddleware();
