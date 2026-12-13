const Request = require('../models/Request');
const Project = require('../models/Project');
const User = require('../models/User');
const Feedback = require('../models/Feedback');
const { hasFreeSlot } = require("../services/slots.service");

// 1. Get available teachers (filtered by the logged-in student's department)
exports.getAvailableTeachers = async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const role = (req.user.role || '').toLowerCase();

    const filter = { role: { $regex: /^(teacher|instructor)$/i } };

    if (role === 'student') {
      const student = await User.findById(userId).select('dept');
      if (student?.dept) {
        filter.dept = { $regex: new RegExp(`^${student.dept.trim()}$`, 'i') };
      }
    }

    const teachers = await User.find(filter).select('name email dept expertise maxStudents');
    res.status(200).json(teachers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 2. Get current student's supervision requests
exports.getMyRequests = async (req, res) => {
  try {
    const studentId = req.user._id || req.user.userId || req.user.id;
    const requests = await Request.find({ studentId })
      .populate('teacherId', 'name email dept expertise')
      .sort({ createdAt: -1 });

    res.status(200).json(requests);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 3. Student sends a supervision request (one active request at a time, same department, approved project only)
exports.sendRequest = async (req, res) => {
  try {
    const studentId = req.user._id || req.user.userId || req.user.id;
    const { teacherId, message } = req.body;

    const [student, teacher, project] = await Promise.all([
      User.findById(studentId).select('dept supervisorId'),
      User.findById(teacherId).select('name dept role'),
      Project.findOne({ studentId }).sort({ createdAt: -1 }),
    ]);

    if (!project || project.status !== 'approved') {
      return res.status(400).json({
        message: 'You can only request a supervisor after your proposal is approved by Admin.',
      });
    }

    if (project.supervisorId || student?.supervisorId) {
      return res.status(400).json({ message: 'A supervisor has already been assigned to your project.' });
    }

    if (!teacher || !['teacher', 'instructor'].includes((teacher.role || '').toLowerCase())) {
      return res.status(404).json({ message: 'Selected supervisor not found.' });
    }

    // Strict department match
    if (
      student?.dept &&
      teacher?.dept &&
      student.dept.trim().toLowerCase() !== teacher.dept.trim().toLowerCase()
    ) {
      return res.status(400).json({
        message: `You can only request a supervisor from your own department (${student.dept}).`,
      });
    }

    // Only one pending request at a time
    const existingPending = await Request.findOne({ studentId, status: 'pending' });
    if (existingPending) {
      return res.status(400).json({
        message: 'You already have a pending supervision request. Wait for a response before requesting another supervisor.',
      });
    }

    const request = await Request.create({
      studentId,
      teacherId,
      message: message || '',
    });

    const populated = await Request.findById(request._id).populate('teacherId', 'name email dept expertise');
    res.status(201).json({ message: 'Supervision request sent successfully', request: populated });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 4. Get supervision requests for the logged-in Teacher
exports.getTeacherRequests = async (req, res) => {
  try {
    const teacherId = req.user._id || req.user.userId || req.user.id;

    const requests = await Request.find({ teacherId })
      .populate('studentId', 'name email dept supervisorId')
      .sort({ createdAt: -1 });

    const studentIds = requests.map((r) => r.studentId?._id).filter(Boolean);
    const projects = await Project.find({ studentId: { $in: studentIds } })
      .populate('supervisorId', 'name')
      .sort({ createdAt: -1 });

    const latestProjectByStudent = new Map();
    projects.forEach((p) => {
      const key = String(p.studentId);
      if (!latestProjectByStudent.has(key)) {
        latestProjectByStudent.set(key, p);
      }
    });

    const enriched = requests.map((r) => {
      const stu = r.studentId;
      const proj = stu ? latestProjectByStudent.get(String(stu._id)) : null;

      return {
        _id: r._id,
        status: r.status,
        message: r.message,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        studentName: stu?.name || 'Unknown Student',
        email: stu?.email || '',
        dept: stu?.dept || '',
        projectId: proj?._id || null,
        projectTitle: proj?.title || 'No Project Submitted',
        projectStatus: proj?.status || 'pending',
        supervisorAssigned: Boolean(proj?.supervisorId || stu?.supervisorId),
      };
    });

    res.status(200).json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 5. Get Teacher Dashboard stats & recent activity
exports.getTeacherDashboardStats = async (req, res) => {
  try {
    const teacherId = req.user._id || req.user.userId || req.user.id;
    const teacher = await User.findById(teacherId).select('name');

    const [assignedProjects, pendingRequestsCount, completedProjectsCount, recentRequests] =
      await Promise.all([
        Project.find({
          supervisorId: teacherId,
          status: { $in: ['assigned', 'approved'] },
        }).select('_id studentId'),
        Request.countDocuments({ teacherId, status: 'pending' }),
        Project.countDocuments({ supervisorId: teacherId, status: 'completed' }),
        Request.find({ teacherId })
          .populate('studentId', 'name')
          .sort({ updatedAt: -1 })
          .limit(8),
      ]);

    const activity = recentRequests.map((r) => {
      const studentName = r.studentId?.name || 'A student';
      const teacherName = teacher?.name || 'you';
      let text = `${studentName} has requested ${teacherName} to be their supervisor.`;

      if (r.status === 'accepted') {
        text = `You accepted ${studentName}'s supervision request.`;
      } else if (r.status === 'rejected') {
        text = `You rejected ${studentName}'s supervision request.`;
      }

      return {
        _id: r._id,
        studentName,
        status: r.status,
        message: text,
        createdAt: r.updatedAt || r.createdAt,
      };
    });

    res.status(200).json({
      teacherName: teacher?.name || 'Teacher',
      assignedStudents: assignedProjects.length,
      pendingRequests: pendingRequestsCount,
      completedProjects: completedProjectsCount,
      activity,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 6. Teacher accepts or rejects a request (with optional rejection feedback; keeps project 'approved' on reject)
exports.respondToRequest = async (req, res) => {
  try {
    const { requestId, action, feedback } = req.body; // action: 'accepted' or 'rejected'
    const teacherId = req.user._id || req.user.userId || req.user.id;

    if (!['accepted', 'rejected'].includes(action)) {
      return res.status(400).json({ message: 'Invalid action. Use accepted or rejected.' });
    }

    const [request, teacher] = await Promise.all([
      Request.findById(requestId),
      User.findById(teacherId).select('name'),
    ]);

    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (request.teacherId.toString() !== teacherId.toString()) {
      return res.status(403).json({ message: 'Unauthorized action' });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({ message: `This request has already been ${request.status}.` });
    }

    const project = await Project.findOne({ studentId: request.studentId }).sort({ createdAt: -1 });

    if (action === 'accepted') {
      if (!project || project.status !== 'approved') {
        return res.status(400).json({
          message: 'Cannot accept: Student project must be in approved status.',
        });
      }
      if (project.supervisorId) {
        return res.status(400).json({
          message: 'Cannot accept: Another supervisor has already been assigned to this student.',
        });
      }
      if (!(await hasFreeSlot(teacherId))) {
  return res.status(400).json({ message: "No supervision slots left." });
}
      request.status = 'accepted';
      await request.save();

      project.supervisorId = teacherId;
      project.status = 'assigned';
      await project.save();

      await User.findByIdAndUpdate(request.studentId, { supervisorId: teacherId });

      // Automatically decline any other stray pending requests for this student
      await Request.updateMany(
        { studentId: request.studentId, _id: { $ne: request._id }, status: 'pending' },
        { $set: { status: 'rejected' } }
      );
    } else {
      // Rejected: keep project status as 'approved' so student can request another supervisor
      const reason = (feedback || '').trim();
      request.status = 'rejected';
      if (reason) {
        request.message = reason;
      }
      await request.save();

      // Record feedback on the project so it appears in Student's Feedback & Notifications
      if (project?._id) {
        await Feedback.create({
          projectId: project._id,
          teacherId,
          type: 'revision',
          title: `Supervision Request Declined by ${teacher?.name || 'Supervisor'}`,
          message:
            reason ||
            `${teacher?.name || 'The supervisor'} declined your supervision request. You may now request another supervisor in your department.`,
        });
      }
    }

    res.status(200).json({ message: `Request ${action} successfully`, request });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 7. Admin manually assigns a supervisor (only allowed after project proposal is approved)
exports.adminAssignSupervisor = async (req, res) => {
  try {
    const { projectId, teacherId } = req.body;

    const project = await Project.findById(projectId);
    if (!project) return res.status(404).json({ message: 'Project not found' });

    const currentStatus = (project.status || '').toLowerCase();
if (currentStatus !== 'approved' || project.supervisorId) {
  return res.status(400).json({
    message: 'Supervisor can only be assigned when the project is approved and not yet assigned.',
  });
}

    project.supervisorId = teacherId || null;
    project.status = teacherId ? 'assigned' : 'approved';
    await project.save();

    if (project.studentId) {
      await User.findByIdAndUpdate(project.studentId, { supervisorId: teacherId || null });
    }

    res.status(200).json({ message: 'Supervisor assigned successfully by Admin', project });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
// 8. Get assigned students & their projects for the logged-in Teacher
exports.getAssignedStudents = async (req, res) => {
  try {
    const teacherId = req.user._id || req.user.userId || req.user.id;

    const projects = await Project.find({
      supervisorId: teacherId,
      status: { $in: ['assigned', 'approved', 'completed'] },
    })
      .populate('studentId', 'name email dept')
      .sort({ updatedAt: -1 });

    const students = projects
      .filter((p) => p.studentId)
      .map((p) => ({
        _id: p.studentId._id,
        projectId: p._id,
        name: p.studentId.name,
        email: p.studentId.email,
        dept: p.studentId.dept || '',
        projectTitle: p.title,
        projectStatus: p.status === 'completed' ? 'completed' : 'approved',
        deadline: p.deadline || null,
        lastUpdate: p.updatedAt || p.createdAt,
      }));

    res.status(200).json(students);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};