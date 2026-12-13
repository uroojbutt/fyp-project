require("dotenv").config();
const mongoose = require("mongoose");
const Project = require("./models/Project");
const { recommend } = require("./services/ai/recommendation.service");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const project = await Project.findOne({ supervisorId: null }).sort({ createdAt: -1 });
  if (!project) console.log("No project without a supervisor");
  else console.log(project.title), console.table(await recommend(project));
  await mongoose.disconnect();
})().catch((err) => { console.error(err.message); process.exit(1); });