const mongoose = require('mongoose');

const ProjectSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  status: { 
    type: String, 
    enum: ['pending', 'approved', 'rejected', 'assigned', 'completed'], 
    default: 'pending' 
  },
  remarks: { type: String, default: '' },
  studentId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  supervisorId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    default: null 
  },
  deadline: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('Project', ProjectSchema);