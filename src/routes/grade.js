const express = require('express');
const router = express.Router();
const gradeController = require('../controllers/grade');

// Base path: /api/grades

router.post('/', gradeController.createGrade);
router.get('/', gradeController.getGrades);
router.get('/:id', gradeController.getGradeById);
router.put('/:id', gradeController.updateGrade);
router.delete('/:id', gradeController.deleteGrade);

module.exports = router;


// const express = require('express');
// const router = express.Router();
// const gradeController = require('../controllers/grade');
// const { authenticate, authorize } = require('../middlewares/authMiddleware');

// // Base path: /api/grades

// router.post('/', authenticate, authorize('admin'), gradeController.createGrade);
// router.get('/', authenticate, gradeController.getGrades);
// router.get('/:id', authenticate, gradeController.getGradeById);
// router.put('/:id', authenticate, authorize('admin'), gradeController.updateGrade);
// router.delete('/:id', authenticate, authorize('admin'), gradeController.deleteGrade);

// module.exports = router;
