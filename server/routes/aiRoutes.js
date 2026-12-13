const express = require('express');
const router = express.Router();
const { getRecommendations } = require('../controllers/aiController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.post('/recommendations/:projectId', protect, authorize('Student', 'student'), getRecommendations);

module.exports = router;