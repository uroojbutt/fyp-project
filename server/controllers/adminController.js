const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Project = require('../models/Project');
const Request = require('../models/Request');
const Deadline = require('../models/Deadline');

const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

// 1. Get system-wide dashboard statistics, supervisor chart data, and recent activity
exports.getDashboardStats = async (req, res) => {
  try {
    // 1. User counts
    const totalStudents = await User.countDocuments({ role: { $regex: /^student$/i } });
    const totalTeachers = await User.countDocuments({ role: { $regex: /^(teacher|instructor)$/i } });

    // 2. Supervision requests & Project status counts
    const pendingSupervisionRequests = await Request.countDocuments({ status: 'pending' });
    const totalProjects = await Project.countDocuments();
    const pendingProposals = await Project.countDocuments({ status: 'pending' });
    // Active projects: all approved or assigned projects not yet completed
    const activeProjects = await Project.countDocuments({
      status: { $in: ['approved', 'assigned'] }
    });
    const rejectedProjects = await Project.countDocuments({ status: 'rejected' });
    const completedProjects = await Project.countDocuments({ status: 'completed' });

    // 3. Project Distribution by Supervisor (Bar Chart Data)
    const supervisorDistribution = await Project.aggregate([
      {
        $match: {
          supervisorId: { $ne: null },
          status: { $in: ['assigned', 'approved', 'completed'] }
        }
      },
      {
        $group: {
          _id: '$supervisorId',
          count: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'supervisor'
        }
      },
      { $unwind: '$supervisor' },
      {
        $project: {
          _id: 0,
          supervisorId: '$_id',
          name: '$supervisor.name',
          projects: '$count'
        }
      },
      { $sort: { projects: -1 } }
    ]);

    // 4. Recent Activity Feed (Supervision Requests + Proposal Submissions)
    const [recentRequests, recentProjects] = await Promise.all([
      Request.find()
        .populate('studentId', 'name')
        .populate('teacherId', 'name')
        .sort({ updatedAt: -1 })
        .limit(6),
      Project.find()
        .populate('studentId', 'name')
        .populate('supervisorId', 'name')
        .sort({ updatedAt: -1 })
        .limit(6)
    ]);

    const requestActivities = recentRequests.map((reqItem) => {
      const studentName = reqItem.studentId?.name || 'A student';
      const teacherName = reqItem.teacherId?.name || 'a teacher';

      let message = `${studentName} requested ${teacherName} for supervision.`;
      let type = 'Supervision Request';
      let priority = 'Medium';

      if (reqItem.status === 'accepted') {
        message = `${teacherName} accepted ${studentName}'s supervision request.`;
        type = 'Assigned';
        priority = 'Low';
      } else if (reqItem.status === 'rejected') {
        message = `${teacherName} declined ${studentName}'s supervision request.`;
        type = 'Declined';
        priority = 'High';
      }

      return {
        id: `req-${reqItem._id}`,
        message,
        type,
        priority,
        timestamp: reqItem.updatedAt
      };
    });

    const projectActivities = recentProjects.map((proj) => {
      const studentName = proj.studentId?.name || 'A student';
      const teacherName = proj.supervisorId?.name || 'a supervisor';

      let message = '';
      let type = 'Proposal';
      let priority = 'Medium';

      switch (proj.status) {
        case 'pending':
          message = `${studentName} submitted proposal "${proj.title}" and requested approval.`;
          type = 'Proposal Pending';
          priority = 'Medium';
          break;
        case 'approved':
          message = `Admin approved ${studentName}'s proposal "${proj.title}".`;
          type = 'Approved';
          priority = 'Low';
          break;
        case 'assigned':
          message = `${teacherName} is supervising ${studentName}'s project "${proj.title}".`;
          type = 'Assigned';
          priority = 'Low';
          break;
        case 'completed':
          message = `${studentName}'s project "${proj.title}" was marked completed by ${teacherName}.`;
          type = 'Completed';
          priority = 'Low';
          break;
        case 'rejected':
          message = `Proposal "${proj.title}" by ${studentName} was rejected.`;
          type = 'Rejected';
          priority = 'High';
          break;
        default:
          message = `${studentName} updated project "${proj.title}".`;
      }

      return {
        id: `proj-${proj._id}`,
        message,
        type,
        priority,
        timestamp: proj.updatedAt
      };
    });

    const recentActivity = [...requestActivities, ...projectActivities]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 8);

    res.status(200).json({
      users: {
        students: totalStudents,
        teachers: totalTeachers
      },
      projects: {
        total: totalProjects,
        pending: pendingSupervisionRequests,
        pendingProposals,
        active: activeProjects,
        approved: activeProjects,
        rejected: rejectedProjects,
        completed: completedProjects
      },
      supervisorDistribution,
      recentActivity
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ message: 'Failed to load dashboard stats: ' + error.message });
  }
};
// Create a new user (Admin only - used for adding Teachers)
exports.createUser = async (req, res) => {
  try {
    const { name, email, password, role, dept, department, expertise, maxStudents } = req.body;

    if (!name || !email || !password || !(dept || department)) {
      return res.status(400).json({ message: 'Name, email, department, and password are required.' });
    }

    if (!STRONG_PASSWORD_REGEX.test(password)) {
      return res.status(400).json({
        message:
          'Password must be at least 8 characters and include 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character.'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ message: 'Email is already registered.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const assignedRole = role || 'Teacher';

    const newUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: assignedRole,
      dept: (dept || department).trim(),
      expertise: assignedRole.toLowerCase() === 'teacher' ? expertise || null : null,
      maxStudents: assignedRole.toLowerCase() === 'teacher' ? Number(maxStudents || 5) : null,
    });

    const result = newUser.toObject();
    delete result.password;

    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({ message: 'Failed to create user: ' + error.message });
  }
};

// 2. Get all registered users (Filterable by role, populates supervisor details)
exports.getAllUsers = async (req, res) => {
  try {
    const { role } = req.query;
    const filter = role ? { role: { $regex: new RegExp(`^${role}$`, 'i') } } : {};

    const users = await User.find(filter)
      .select('-password')
      .populate('supervisorId', 'name email dept');
    res.status(200).json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 3. Update user info by ID (Teacher / Student details & Supervisor assignment)
exports.updateUser = async (req, res) => {
  try {
    const {
      name,
      email,
      dept,
      department,
      expertise,
      maxStudents,
      role,
      supervisorId,
      supervisor
    } = req.body;

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Assign updated fields
    if (name) user.name = name;
    if (email) user.email = email;
    if (dept || department) user.dept = dept || department;
    if (expertise !== undefined) user.expertise = expertise;
    if (maxStudents !== undefined) user.maxStudents = Number(maxStudents);
    if (role) user.role = role;
    if (supervisorId !== undefined || supervisor !== undefined) {
      user.supervisorId = supervisorId || supervisor || null;
    }

    const updatedUser = await user.save();
    await updatedUser.populate('supervisorId', 'name email dept');

    const result = updatedUser.toObject();
    delete result.password;

    res.status(200).json(result);
  } catch (error) {
    console.error('Update user error:', error);
    res.status(400).json({ message: 'Failed to update user: ' + error.message });
  }
};

// 4. Delete a user by ID
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.status(200).json({ message: 'User removed successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// --- DEADLINE CONTROLLERS ---

// Helper: Automatically mark past-due uncompleted deadlines as 'overdue'
const syncOverdueDeadlines = async () => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  await Deadline.updateMany(
    {
      status: 'upcoming',
      dueDate: { $lt: startOfToday }
    },
    {
      $set: { status: 'overdue', updatedAt: new Date() }
    }
  );
};

// 5. Get all deadlines (Auto-updates past-due upcoming deadlines to 'overdue')
exports.getDeadlines = async (req, res) => {
  try {
    await syncOverdueDeadlines();
    const deadlines = await Deadline.find().sort({ dueDate: 1 });
    res.status(200).json(deadlines);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch deadlines: ' + error.message });
  }
};

// 6. Create a new deadline
exports.createDeadline = async (req, res) => {
  try {
    const { title, description, audience, dueDate, status } = req.body;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const parsedDue = new Date(dueDate);

    let initialStatus = status || 'upcoming';
    if (initialStatus !== 'completed' && parsedDue < startOfToday) {
      initialStatus = 'overdue';
    }

    const newDeadline = await Deadline.create({
      title,
      description,
      audience: audience || 'All Students',
      dueDate: parsedDue,
      status: initialStatus,
    });

    res.status(201).json(newDeadline);
  } catch (error) {
    res.status(400).json({ message: 'Failed to create deadline: ' + error.message });
  }
};

// 7. Update a deadline by ID (Allows Admin to mark 'completed' or update date/details)
exports.updateDeadline = async (req, res) => {
  try {
    const existing = await Deadline.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Deadline not found' });

    const { title, description, audience, dueDate, status } = req.body;

    if (title !== undefined) existing.title = title;
    if (description !== undefined) existing.description = description;
    if (audience !== undefined) existing.audience = audience;
    if (dueDate !== undefined) existing.dueDate = new Date(dueDate);

    if (status !== undefined) {
      existing.status = status;
    }

    // Re-evaluate upcoming vs overdue if not explicitly marked completed
    if (existing.status !== 'completed') {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      existing.status = existing.dueDate < startOfToday ? 'overdue' : 'upcoming';
    }

    existing.updatedAt = new Date();
    const updated = await existing.save();

    res.status(200).json(updated);
  } catch (error) {
    res.status(400).json({ message: 'Failed to update deadline: ' + error.message });
  }
};

// 8. Delete a deadline by ID
exports.deleteDeadline = async (req, res) => {
  try {
    const deleted = await Deadline.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Deadline not found' });

    res.status(200).json({ message: 'Deadline deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete deadline: ' + error.message });
  }
};