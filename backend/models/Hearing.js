const mongoose = require('mongoose');

const hearingSchema = new mongoose.Schema({
  case_id:       { type: mongoose.Schema.Types.ObjectId, ref: 'Case', required: true },
  judge_id:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  court:         { type: String },
  scheduled_date: { type: Date, required: true },
  start_time:    { type: String, default: '10:00 AM' },
  session:       { type: String, enum: ['MORNING', 'AFTERNOON'], default: 'MORNING' },
  stage:         { type: String, default: 'Hearing' },
  source:        { type: String, enum: ['MANUAL', 'AUTO_CP_SAT'], default: 'MANUAL' },
  proposal_id:   { type: String },
  statutory_deadline: { type: Date },
  fixed_order_date:   { type: Date },
  status: {
    type: String,
    enum: ['Scheduled','Completed','Postponed','Cancelled'],
    default: 'Scheduled'
  },
  outcome:       { type: String },
  notes:         { type: String },
  postpone_reason: { type: String },
  rescheduled_to: { type: Date },
  history: [{
    action:           { type: String },
    previous_date:    { type: Date },
    new_date:         { type: Date },
    previous_session: { type: String },
    new_session:      { type: String },
    reason:           { type: String },
    actor_id:         { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    changed_at:       { type: Date, default: Date.now }
  }]
}, { timestamps: true });

module.exports = mongoose.model('Hearing', hearingSchema);
