const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// At least 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special character
const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/

const PASSWORD_RULE_MSG =
  'Password must be at least 8 characters and include 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character.';

// 1. Register Student Only (Admins are seeded; Teachers are added by Admin)
exports.register = async (req, res) => {
  try {
    const { name, email, password, dept } = req.body;

    if (!name || !email || !password || !dept) {
      return res.status(400).json({ message: 'Name, email, department, and password are required.' });
    }

    if (!STRONG_PASSWORD_REGEX.test(password)) {
      return res.status(400).json({ message: PASSWORD_RULE_MSG });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ message: 'Email is already registered.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Force role to 'Student' regardless of what was sent in req.body
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: 'Student',
      dept: dept.trim(),
      expertise: null,
      maxStudents: null
    });

    res.status(201).json({
      message: 'Student account registered successfully.',
      userId: user._id
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 2. Login User with Strict Role Verification
exports.login = async (req, res) => {
  try {
    const { email, password, role } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please provide email and password.' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }

    // Match 'instructor' from frontend dropdown to 'Teacher' in DB
    const normalizedRequestedRole =
      role && role.toLowerCase() === 'instructor' ? 'teacher' : (role || '').toLowerCase();

    if (normalizedRequestedRole && user.role.toLowerCase() !== normalizedRequestedRole) {
      return res.status(403).json({
        message: `Access denied. Your account is registered as ${user.role}, not ${role}.`
      });
    }

    const token = jwt.sign(
      { userId: user._id, role: user.role },
      process.env.JWT_SECRET || 'secretkey',
      { expiresIn: '1d' }
    );

    res.status(200).json({
      token,
      role: user.role,
      userId: user._id,
      name: user.name,
      email: user.email,
      dept: user.dept
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 3. Forgot Password — Verify Email & Issue Short-Lived Reset Token
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Please enter your email address.' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(404).json({ message: 'No account found with that email address.' });
    }

    const resetToken = jwt.sign(
      { userId: user._id, purpose: 'password-reset' },
      process.env.JWT_SECRET || 'secretkey',
      { expiresIn: '15m' }
    );

    res.status(200).json({
      message: 'Account verified. You may now set a new password.',
      resetToken
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 4. Reset Password — Validate Strong Password & Update
exports.resetPassword = async (req, res) => {
  try {
    const { resetToken, newPassword } = req.body;

    if (!resetToken || !newPassword) {
      return res.status(400).json({ message: 'Reset token and new password are required.' });
    }

    if (!STRONG_PASSWORD_REGEX.test(newPassword)) {
      return res.status(400).json({ message: PASSWORD_RULE_MSG });
    }

    let decoded;
    try {
      decoded = jwt.verify(resetToken, process.env.JWT_SECRET || 'secretkey');
    } catch {
      return res.status(400).json({ message: 'Reset session expired. Please request again.' });
    }

    if (decoded.purpose !== 'password-reset') {
      return res.status(400).json({ message: 'Invalid reset token.' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await User.findByIdAndUpdate(decoded.userId, { password: hashedPassword });

    res.status(200).json({ message: 'Password reset successfully. Please sign in.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};