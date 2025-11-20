const express = require('express');
const router = express.Router();
const buController = require('../controllers/businessUnits');

// CRUD
router.post('/', buController.createBusinessUnit);
router.get('/', buController.getAllBusinessUnits); // optional ?companyId=
router.get('/:id', buController.getBusinessUnitById);
router.put('/:id', buController.updateBusinessUnit);
router.delete('/:id', buController.deleteBusinessUnit);

module.exports = router;
