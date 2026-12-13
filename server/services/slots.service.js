const User = require("../models/User");

const countFilled = (teacherId) => User.countDocuments({ supervisorId: teacherId });

async function hasFreeSlot(teacherId) {
  const teacher = await User.findById(teacherId).select("maxStudents");
  if (!teacher) return false;
  return (await countFilled(teacherId)) < (teacher.maxStudents ?? 5);
}

module.exports = { countFilled, hasFreeSlot };