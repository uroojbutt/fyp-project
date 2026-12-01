const express = require('express');
const router = express.Router();
const {
  getAvailableTeachers,
  getMyRequests,
  sendRequest,
  getTeacherRequests,
  getTeacherDashboardStats,
  getAssignedStudents,
  respondToRequest,
  adminAssignSupervisor,
} = require('../controllers/requestController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Get available teachers (Students get teachers from their own department; Admins get all)
router.get('/teachers', protect, authorize('Student', 'student', 'Admin', 'admin'), getAvailableTeachers);

// Student's own supervision requests
router.get('/my', protect, authorize('Student', 'student'), getMyRequests);

// Student sends request
router.post('/send', protect, authorize('Student', 'student'), sendRequest);

// Teacher's supervision requests, dashboard stats & assigned students
router.get('/teacher', protect, authorize('Teacher', 'teacher', 'Instructor', 'instructor'), getTeacherRequests);
router.get('/teacher-stats', protect, authorize('Teacher', 'teacher', 'Instructor', 'instructor'), getTeacherDashboardStats);
router.get('/assigned-students', protect, authorize('Teacher', 'teacher', 'Instructor', 'instructor'), getAssignedStudents);

// Teacher accepts/rejects request
router.put('/respond', protect, authorize('Teacher', 'teacher', 'Instructor', 'instructor'), respondToRequest);

// Admin direct assignment
router.put('/admin-assign', protect, authorize('Admin', 'admin'), adminAssignSupervisor);

module.exports = router;