const mongoose = require('mongoose');
const { Schema } = mongoose;

const judgeSchedulePreferenceSchema = new Schema({
  judge_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  working_hours: {
    start: { type: String, default: '10:30' },
    end: { type: String, default: '16:30' },
  },
  working_days: { type: [Number], default: [0, 1, 2, 3, 4] },
  preferred_days: { type: [Number], default: [0, 1, 2, 3, 4] },
  preferred_sessions: { type: [String], default: ['MORNING', 'AFTERNOON'] },
  max_hearings_per_day: { type: Number, default: 4, min: 1, max: 20 },
  max_hearings_per_session: { type: Number, default: 2, min: 1, max: 10 },
  unavailable_dates: { type: [String], default: [] },
  unavailable_sessions: [{ date: String, session: { type: String, enum: ['MORNING', 'AFTERNOON'] } }],
  court_holidays: { type: [String], default: [] },
}, { timestamps: true, collection: 'feature2_preferences' });

const judgeLeaveSchema = new Schema({
  judge_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  from_date: { type: String, required: true },
  to_date: { type: String, required: true },
  reason: { type: String, required: true, trim: true },
  status: { type: String, enum: ['Recorded', 'Cancelled'], default: 'Recorded' },
  affected_hearing_ids: [{ type: Schema.Types.ObjectId, ref: 'Hearing' }],
}, { timestamps: true, collection: 'feature2_leaves' });

const proposalItemSchema = new Schema({
  item_id: String,
  case_id: { type: Schema.Types.ObjectId, ref: 'Case' },
  case_number: String,
  title: String,
  hearing_id: { type: Schema.Types.ObjectId, ref: 'Hearing' },
  stage: String,
  urgency: String,
  scheduled_date: String,
  session: { type: String, enum: ['MORNING', 'AFTERNOON'], default: 'MORNING' },
  start_time: String,
  original_date: String,
  original_session: String,
  earliest_date: String,
  statutory_deadline: String,
  fixed_order_date: String,
  action: String,
  preference_matched: Boolean,
  edited_by_judge: { type: Boolean, default: false },
  edit_reason: String,
  notes: String,
}, { _id: false });

const scheduleProposalSchema = new Schema({
  proposal_id: { type: String, required: true, unique: true },
  judge_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  mode: { type: String, enum: ['AUTO_SCHEDULE', 'LEAVE_RESCHEDULE'], default: 'AUTO_SCHEDULE' },
  status: { type: String, enum: ['DRAFT', 'CONFIRMED', 'DISCARDED'], default: 'DRAFT' },
  horizon_start: String,
  horizon_days: Number,
  solver_status: String,
  formula: String,
  costs: {
    D: { type: Number, default: 0 },
    P: { type: Number, default: 0 },
    W: { type: Number, default: 0 },
    R: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
  },
  items: [proposalItemSchema],
  flagged: [Schema.Types.Mixed],
  confirmed_at: Date,
  confirm_reason: String,
}, { timestamps: true, collection: 'feature2_proposals' });

module.exports = {
  JudgeSchedulePreference: mongoose.model('Feature2_Preference', judgeSchedulePreferenceSchema),
  JudgeLeave: mongoose.model('Feature2_Leave', judgeLeaveSchema),
  ScheduleProposal: mongoose.model('Feature2_Proposal', scheduleProposalSchema),
};
