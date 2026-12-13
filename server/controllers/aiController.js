const Project = require('../models/Project');
const { recommend } = require('../services/ai/recommendation.service');

async function getRecommendations(req, res) {
  try {
    const project = await Project.findOne({
      _id: req.params.projectId,
      studentId: req.user._id || req.user.userId || req.user.id, // sirf apna project
    });
    if (!project) return res.status(404).json({ message: 'Project not found.' });
    if (project.supervisorId || project.status === 'rejected') {
      return res.status(400).json({ message: 'Recommendation is not available for this project.' });
    }
    res.json({ recommendations: await recommend(project) });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Could not get recommendations. Please try again.' });
  }
}

module.exports = { getRecommendations };