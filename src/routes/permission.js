// routes/permission.routes.js
const express = require('express');
const router = express.Router();
const permissionController = require('../controllers/permission');
// const { authorize } = require('../middleware/authorize');
// apply authorize(...) later for security

router.post('/', permissionController.createPermission);
router.get('/', permissionController.getAllPermissions);
router.get('/:id', permissionController.getPermissionById);
router.put('/:id', permissionController.updatePermission);
router.delete('/:id', permissionController.deletePermission);

module.exports = router;
