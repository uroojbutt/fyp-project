const File = require('../models/File');
const Feedback = require('../models/Feedback');
const Project = require('../models/Project');
const User = require('../models/User');
const Deadline = require('../models/Deadline');
const path = require('path');
const fs = require('fs');

// Helper: get assigned project IDs & student IDs for an instructor
const getInstructorAssignedScope = async (teacherId) => {
  const [assignedProjects, assignedStudents] = await Promise.all([
    Project.find({ supervisorId: teacherId }).select('_id studentId'),
    User.find({ supervisorId: teacherId }).select('_id'),
  ]);

  const projectIds = new Set(assignedProjects.map((p) => String(p._id)));
  const studentIds = new Set([
    ...assignedProjects.map((p) => String(p.studentId)),
    ...assignedStudents.map((s) => String(s._id)),
  ]);

  return { projectIds, studentIds };
};

// 1. Get all system files (Role-scoped: Teachers strictly see ONLY their assigned students' submissions)
exports.getAllFiles = async (req, res) => {
  try {
    const userId = req.user ? (req.user._id || req.user.userId || req.user.id) : null;
    const userRole = req.user ? (req.user.role || '').toLowerCase() : '';

    const files = await File.find()
      .populate('uploadedBy', 'name email role')
      .populate('projectId', 'title status supervisorId')
      .sort({ createdAt: -1 });

    // Strict Teacher/Instructor scope: ONLY files submitted by students assigned to this instructor
    if ((userRole === 'teacher' || userRole === 'instructor' || req.query.myStudents === 'true') && userId) {
      const { projectIds, studentIds } = await getInstructorAssignedScope(userId);

      const assignedStudentFiles = files.filter((f) => {
        const isStudentSubmission =
          f.category === 'Submissions' || f.uploadedBy?.role?.toLowerCase() === 'student';
        if (!isStudentSubmission) return false;

        const projId = f.projectId?._id ? String(f.projectId._id) : String(f.projectId || '');
        const uploaderId = f.uploadedBy?._id ? String(f.uploadedBy._id) : String(f.uploadedBy || '');
        return projectIds.has(projId) || studentIds.has(uploaderId);
      });

      return res.status(200).json(assignedStudentFiles);
    }

    if (req.query.studentOnly === 'true') {
      const studentFiles = files.filter(
        (f) => f.category === 'Submissions' || f.uploadedBy?.role?.toLowerCase() === 'student'
      );
      return res.status(200).json(studentFiles);
    }

    res.status(200).json(files);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch files: ' + error.message });
  }
};

// 2. Upload a file (Handles Student Submissions & Admin Guidelines/Templates)
exports.uploadFile = async (req, res) => {
  try {
    const userId = req.user ? (req.user._id || req.user.userId || req.user.id) : null;
    const userRole = req.user ? (req.user.role || '').toLowerCase() : '';

    if (!req.file) {
      return res.status(400).json({ message: 'Please upload a file' });
    }

    const { category, description, projectId: bodyProjectId } = req.body;
    let projectId = bodyProjectId || null;

    // Student specific checks: Allow 'pending' or 'approved', block 'rejected', missing proposal, or closed deadlines
    if (userRole === 'student') {
      const latestProject = projectId
        ? await Project.findById(projectId)
        : await Project.findOne({ studentId: userId }).sort({ createdAt: -1 });

      if (!latestProject) {
        return res.status(400).json({ message: 'File upload blocked: Submit a project proposal first.' });
      }

      if (latestProject.status === 'rejected') {
        return res.status(400).json({ message: 'File upload blocked: Your project proposal is rejected.' });
      }

      // Check if Admin has closed all submission deadlines (none upcoming or overdue)
      const totalDeadlines = await Deadline.countDocuments();
      if (totalDeadlines > 0) {
        const openDeadlines = await Deadline.countDocuments({
          status: { $in: ['upcoming', 'overdue'] }
        });
        if (openDeadlines === 0) {
          return res.status(400).json({
            message: 'File upload closed: All submission deadlines have been marked completed by Admin.'
          });
        }
      }

      projectId = latestProject._id;
    }

    const fileExt = path.extname(req.file.originalname).substring(1).toUpperCase();

    // Enforce category by role: Students always upload 'Submissions'; Admins only upload 'Guidelines' or 'Templates'
    let resolvedCategory = category || (userRole === 'student' ? 'Submissions' : 'Guidelines');
    if (userRole === 'student') {
      resolvedCategory = 'Submissions';
    } else if (userRole === 'admin' && !['Guidelines', 'Templates'].includes(resolvedCategory)) {
      resolvedCategory = 'Guidelines';
    }

    const newFile = await File.create({
      filename: req.file.originalname,
      storedName: req.file.filename,
      path: req.file.path,
      uploadedBy: userId,
      projectId: projectId || null,
      size: req.file.size,
      type: fileExt,
      category: resolvedCategory,
      description: description || ''
    });

    res.status(201).json({ message: 'File uploaded successfully', file: newFile });
  } catch (error) {
    res.status(400).json({ message: 'File upload failed: ' + error.message });
  }
};

// 3. Download file by ID (Enforces instructor scope on student submissions)
exports.downloadFile = async (req, res) => {
  try {
    const file = await File.findById(req.params.fileId);
    if (!file) return res.status(404).json({ message: 'File not found' });

    const userId = req.user ? (req.user._id || req.user.userId || req.user.id) : null;
    const userRole = req.user ? (req.user.role || '').toLowerCase() : '';

    if ((userRole === 'teacher' || userRole === 'instructor') && file.category === 'Submissions' && userId) {
      const { projectIds, studentIds } = await getInstructorAssignedScope(userId);
      const isAllowed =
        projectIds.has(String(file.projectId || '')) ||
        studentIds.has(String(file.uploadedBy || ''));

      if (!isAllowed) {
        return res.status(403).json({ message: 'Access denied: File belongs to an unassigned student.' });
      }
    }

    const filePath = path.isAbsolute(file.path)
      ? file.path
      : path.join(__dirname, '..', file.path);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File missing from server storage' });
    }

    res.download(filePath, file.filename);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 4. Delete file by ID (Removes DB record and physical file from disk)
exports.deleteFile = async (req, res) => {
  try {
    const fileId = req.params.fileId || req.params.id;
    const file = await File.findById(fileId);
    if (!file) return res.status(404).json({ message: 'File not found' });

    const filePath = path.isAbsolute(file.path)
      ? file.path
      : path.join(__dirname, '..', file.path);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await File.findByIdAndDelete(fileId);
    res.status(200).json({ message: 'File deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete file: ' + error.message });
  }
};

// 5. Get files for a specific project
exports.getProjectFiles = async (req, res) => {
  try {
    const files = await File.find({ projectId: req.params.projectId }).populate('uploadedBy', 'name email');
    res.status(200).json(files);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 6. Teacher submits feedback
exports.giveFeedback = async (req, res) => {
  try {
    const { projectId, type, title, message } = req.body;
    const teacherId = req.user ? (req.user._id || req.user.userId || req.user.id) : null;

    const feedback = await Feedback.create({
      projectId,
      teacherId,
      type,
      title,
      message
    });

    res.status(201).json({ message: 'Feedback submitted successfully', feedback });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 7. Get feedback for a project
exports.getProjectFeedback = async (req, res) => {
  try {
    const feedbacks = await Feedback.find({ projectId: req.params.projectId }).populate('teacherId', 'name email');
    const positiveCount = feedbacks.filter(f => f.type === 'positive').length;

    res.status(200).json({ feedbacks, positiveCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 8. Teacher marks project as complete
exports.markProjectComplete = async (req, res) => {
  try {
    const { projectId } = req.params;

    const project = await Project.findByIdAndUpdate(
      projectId,
      { status: 'completed' },
      { new: true }
    );

    if (!project) return res.status(404).json({ message: 'Project not found' });

    res.status(200).json({ message: 'Project marked as complete', project });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};