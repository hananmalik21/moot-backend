const express = require('express');
const router = express.Router();
const positionController = require('../controllers/position');
const { authenticate, authorize } = require('../middlewares/authMiddleware');

// // Base path: /api/positions

// Base path: /api/positions
// router.post('/', positionController.createPosition);
// router.get('/', positionController.getPositions);
// router.get('/:id', positionController.getPositionById);
// router.put('/:id', positionController.updatePosition);
// router.delete('/:id', positionController.deletePosition);

// module.exports = router;



// 🟢 Create Position (Admin only)
router.post('/', positionController.createPosition);

// 🟢 Get All Positions (Any authenticated user)
router.get('/',  positionController.getPositions);

// 🟢 Get Position by ID (Any authenticated user)
router.get('/:id',  positionController.getPositionById);

// 🟡 Update Position (Admin only)
router.put('/:id',positionController.updatePosition);

// 🔴 Delete Position (Admin only)
router.delete('/:id', positionController.deletePosition);

module.exports = router;
