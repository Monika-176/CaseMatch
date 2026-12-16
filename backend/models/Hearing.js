const mongoose = require('mongoose');

const hearingSchema = new mongoose.Schema({
  case_id:       { type: mongoose.Schema.Types.ObjectId, ref: 'Case', required: true },
  judge_id:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  court:         { type: String },
  scheduled_date: { type: Date, required: true },
  start_time:    { type: String, default: '10:00 AM' },
  status: {
    type: String,
    enum: ['Scheduled','Completed','Postponed','Cancelled'],
    default: 'Scheduled'
  },
  outcome:       { type: String },
  notes:         { type: String },
  postpone_reason: { type: String },
  rescheduled_to: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('Hearing', hearingSchema);
