const Project = require('../models/Project');
const User = require('../models/User');

// 1. Student submits a proposal (Allowed only if no pending or approved proposal exists)
exports.submitProposal = async (req, res) => {
  try {
    const studentId = req.user._id || req.user.userId || req.user.id;

    // Rule: Block submission if student already has a pending or approved proposal
    const existingProject = await Project.findOne({
      studentId,
      status: { $ne: 'rejected' }
    });

    if (existingProject) {
      return res.status(400).json({
        message: 'You already have an active or pending project proposal.'
      });
    }

    const newProject = await Project.create({
      title: req.body.title,
      description: req.body.description,
      studentId,
      supervisorId: req.body.supervisorId || null
    });

    res.status(201).json({
      message: 'Proposal submitted successfully',
      project: newProject
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 2. Get logged-in student's latest proposal/project
exports.getMyProject = async (req, res) => {
  try {
    const studentId = req.user._id || req.user.userId || req.user.id;
    const project = await Project.findOne({ studentId })
      .sort({ createdAt: -1 })
      .populate('supervisorId', 'name email dept expertise');

    res.status(200).json(project || null);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
//  Get all proposals submitted by the logged-in student (Active + Rejected History)
exports.getMyProjectHistory = async (req, res) => {
  try {
    const studentId = req.user._id || req.user.userId || req.user.id;
    const projects = await Project.find({ studentId })
      .sort({ createdAt: -1 })
      .populate('supervisorId', 'name email dept expertise');

    res.status(200).json(projects);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 3. Get all projects (For Admin & Teacher Dashboards)
exports.getAllProjects = async (req, res) => {
  try {
    const projects = await Project.find()
      .populate('studentId', 'name email dept')
      .populate('supervisorId', 'name email dept')
      .sort({ createdAt: -1 });
    res.status(200).json(projects);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 4. Update project details / assign supervisor (Allowed ONLY when project status is 'approved')
exports.updateProject = async (req, res) => {
  try {
    const { title, description, supervisorId, status } = req.body;

    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (title !== undefined) project.title = title;
    if (description !== undefined) project.description = description;

    if (supervisorId !== undefined) {
      const currentStatus = (project.status || '').toLowerCase();
      if (supervisorId && (currentStatus !== 'approved' || project.supervisorId)) {
        return res.status(400).json({
          message: 'Supervisor can only be assigned when the project is approved and not yet assigned.'
        });
      }

      project.supervisorId = supervisorId || null;
      if (supervisorId && !status) {
        project.status = 'assigned';
      }
    }

    if (status !== undefined) project.status = status;

    const updatedProject = await project.save();

    if (supervisorId !== undefined && project.studentId) {
      await User.findByIdAndUpdate(project.studentId, {
        supervisorId: supervisorId || null
      });
    }

    await updatedProject.populate('studentId', 'name email dept');
    await updatedProject.populate('supervisorId', 'name email dept');

    res.status(200).json({
      message: 'Project updated successfully',
      project: updatedProject
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 5. Approve a project proposal (Admin only)
exports.approveProposal = async (req, res) => {
  try {
    const updateFields = {
      status: req.body.supervisorId ? 'assigned' : 'approved',
      remarks: ''
    };
    if (req.body.supervisorId) {
      updateFields.supervisorId = req.body.supervisorId;
    }

    const project = await Project.findByIdAndUpdate(
      req.params.id,
      updateFields,
      { new: true }
    );

    if (!project) return res.status(404).json({ message: 'Project not found' });

    if (project.supervisorId && project.studentId) {
      await User.findByIdAndUpdate(project.studentId, {
        supervisorId: project.supervisorId
      });
    }

    res.status(200).json({ message: 'Proposal approved successfully', project });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 6. Reject a project proposal with feedback (Admin only)
exports.rejectProposal = async (req, res) => {
  try {
    const remarks = (req.body.remarks || req.body.reason || '').trim();
    if (!remarks) {
      return res.status(400).json({ message: 'Rejection feedback is required.' });
    }

    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { status: 'rejected', remarks },
      { new: true }
    )
      .populate('studentId', 'name email dept')
      .populate('supervisorId', 'name email dept');

    if (!project) return res.status(404).json({ message: 'Project not found' });

    res.status(200).json({ message: 'Proposal rejected with feedback', project });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};