require('dotenv').config();
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const User = require('./models/User');

async function seedAdmin() {
  try {
    await connectDB();

    const adminEmail = 'admin@fyp.com';
    const existing = await User.findOne({ email: adminEmail });

    if (existing) {
      console.log('Admin account already exists:', adminEmail);
      process.exit(0);
    }

    const hashedPassword = await bcrypt.hash('Admin@123', 10);

    await User.create({
      name: 'System Admin',
      email: adminEmail,
      password: hashedPassword,
      role: 'Admin',
      dept: 'Computer Science'
    });

    console.log('Admin created successfully -> Email: admin@fyp.com | Password: Admin@123');
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  }
}

seedAdmin();