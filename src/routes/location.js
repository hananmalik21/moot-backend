const express = require('express');
const router = express.Router();

const locationController = require('../controllers/locations');
const { authenticate, authorize } = require('../middlewares/authMiddleware');

// 🧩 Base path: /api/locations

// 🟢 Create Location (Admin or Manager)
router.post(
  '/',
  // authenticate,
  // authorize('admin', 'manager'),
  locationController.createLocation
);

// 🟢 Get All Locations (Any authenticated user)
router.get('/', 
  // authenticate,
   locationController.getLocations);

// 🟢 Get Location by ID (Any authenticated user)
router.get('/:id',
  //  authenticate, 
  locationController.getLocationById);

// 🟡 Update Location (Admin or Manager)
router.put(
  '/:id',
  // authenticate,
  // authorize('admin', 'manager'),
  locationController.updateLocation
);

// 🔴 Delete Location (Admin only)
router.delete(
  '/:id',
  // authenticate,
  // authorize('admin', 'manager'),
  locationController.deleteLocation
);

module.exports = router;
