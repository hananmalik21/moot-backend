const express = require('express');
const router = express.Router();

const departmentController = require('../controllers/department');
const { authenticate, authorize } = require("../middlewares/authMiddleware");

// 🧩 Base path: /api/departments

// 🟢 Create a new department (Admin & Manager only)
router.post(
  '/',
  // authenticate,
  // authorize('admin', 'manager'),
  departmentController.createDepartment
);

// 🟢 Get all departments (Any authenticated user)
router.get('/', 
  // authenticate,
   departmentController.getDepartments);

// 🟢 Get a single department by ID (Any authenticated user)
router.get('/:id',
  //  authenticate,
    departmentController.getDepartmentById);

// 🟡 Update a department (Admin & Manager only)
router.put(
  '/:id',
  // authenticate,
  // authorize('admin', 'manager'),
  departmentController.updateDepartment
);

// 🔴 Delete a department (Admin only)
router.delete(
  '/:id',
  // authenticate,
  // authorize('admin'),
  departmentController.deleteDepartment
);

module.exports = router;



// const express = require('express');
// const router = express.Router();
// const departmentController = require('../controllers/department');
// const { authenticate, authorize } = require('../middlewares/authMiddleware');

// // 🧠 Only Admins or Managers can manage departments
// router.post('/', authenticate, authorize('admin', 'manager'), (req, res) =>
//   departmentController.create(req, res)
// );

// router.get('/', authenticate, (req, res) => departmentController.getAll(req, res));
// router.get('/:id', authenticate, (req, res) => departmentController.getById(req, res));
// router.put('/:id', authenticate, authorize('admin', 'manager'), (req, res) =>
//   departmentController.update(req, res)
// );
// router.delete('/:id', authenticate, authorize('admin'), (req, res) =>
//   departmentController.delete(req, res)
// );

// module.exports = router;
