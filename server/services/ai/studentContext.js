const Project = require("../../models/Project");
const Deadline = require("../../models/Deadline");

async function getStudentContext(studentId) {
  const [project, deadlines] = await Promise.all([
    Project.findOne({ studentId })
      .sort({ createdAt: -1 })
      .select("title description remarks"),
    Deadline.find({
      audience: "All Students",
      status: { $ne: "completed" },
      dueDate: { $gte: new Date() },
    })
      .sort({ dueDate: 1 })
      .limit(3),
      
  ]);

  const proposal = project
    ? `Title: ${project.title}\nDescription: ${project.description}\nRemarks: ${project.remarks || "none"}`
    : "No proposal submitted yet.";

  const upcoming = deadlines.length
    ? deadlines.map((d) => `${d.title}: ${d.dueDate.toDateString()}`).join("\n")
    : "No upcoming deadlines.";

  return `Today: ${new Date().toDateString()}\n\nProposal:\n${proposal}\n\nUpcoming deadlines:\n${upcoming}`;
}

module.exports = { getStudentContext };