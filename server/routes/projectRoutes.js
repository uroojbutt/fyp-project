const express = require('express');
const router = express.Router();
const {
  submitProposal,
  getMyProject,
  getMyProjectHistory,
  getAllProjects,
  updateProject,
  approveProposal,
  rejectProposal,
} = require('../controllers/projectController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Student submits a new project proposal
router.post('/', protect, authorize('Student', 'student'), submitProposal);
router.post('/submit', protect, authorize('Student', 'student'), submitProposal);

// Student gets latest project & full proposal history
router.get('/my', protect, authorize('Student', 'student'), getMyProject);
router.get('/my-history', protect, authorize('Student', 'student'), getMyProjectHistory);

// Admin & Teacher get all projects
router.get('/', protect, authorize('Admin', 'admin', 'Teacher', 'teacher', 'Instructor', 'instructor'), getAllProjects);

// Admin updates project / assigns supervisor
router.put('/:id', protect, authorize('Admin', 'admin'), updateProject);

// Admin approves or rejects a project proposal
router.put('/:id/approve', protect, authorize('Admin', 'admin'), approveProposal);
router.put('/:id/reject', protect, authorize('Admin', 'admin'), rejectProposal);

module.exports = router;