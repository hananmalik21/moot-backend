const express = require('express');
const router = express.Router();
const roleController = require('../controllers/role');

router.post('/', roleController.createRole);
router.get('/', roleController.getAllRoles);
router.get('/:id', roleController.getRoleById);
router.put('/:id', roleController.updateRole);
router.delete('/:id', roleController.deleteRole);

// incremental permission management
router.post('/:id/permissions/add', roleController.addPermissionsToRole);
router.post('/:id/permissions/remove', roleController.removePermissionsFromRole);

module.exports = router;
