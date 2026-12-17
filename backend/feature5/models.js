const mongoose = require('mongoose');
const { Schema } = mongoose;

const priorityPolicySchema = new Schema({
  judge_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  weights: {
    w1_urgency:      { type: Number, default: 0.35, min: 0, max: 1 },
    w2_age:          { type: Number, default: 0.25, min: 0, max: 1 },
    w3_vulnerable:   { type: Number, default: 0.25, min: 0, max: 1 },
    w4_court_policy: { type: Number, default: 0.15, min: 0, max: 1 },
  },
  aging: {
    enabled:           { type: Boolean, default: true },
    threshold_days:    { type: Number, default: 90, min: 1 },
    boost_per_30_days: { type: Number, default: 10, min: 0, max: 50 },
    max_age_score:     { type: Number, default: 100, min: 10, max: 100 },
  },
  enabled_categories: {
    senior_citizen:         { type: Boolean, default: true },
    person_with_disability: { type: Boolean, default: true },
    urgent_case:            { type: Boolean, default: true },
    custody_matter:         { type: Boolean, default: true },
    long_pending:           { type: Boolean, default: true },
    special_case:           { type: Boolean, default: true },
  },
  category_points: {
    senior_citizen:         { type: Number, default: 75, min: 0, max: 100 },
    person_with_disability: { type: Number, default: 85, min: 0, max: 100 },
    urgent_case:            { type: Number, default: 90, min: 0, max: 100 },
    custody_matter:         { type: Number, default: 95, min: 0, max: 100 },
    long_pending:           { type: Number, default: 70, min: 0, max: 100 },
    special_case:           { type: Number, default: 85, min: 0, max: 100 },
  },
  policy_note: {
    type: String,
    default: 'Configurable experimental scheduling policy; mandatory deadlines and court directions take precedence.',
  },
}, { timestamps: true, collection: 'feature5_policies' });

const priorityAuditSchema = new Schema({
  judge_id:    { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  action:      { type: String, required: true },
  case_id:     { type: Schema.Types.ObjectId, ref: 'Case' },
  details:     { type: Schema.Types.Mixed },
  recorded_at: { type: Date, default: Date.now },
}, { timestamps: false, collection: 'feature5_priority_audit' });

module.exports = {
  PriorityPolicy: mongoose.model('Feature5_Policy', priorityPolicySchema),
  PriorityAudit:  mongoose.model('Feature5_Audit', priorityAuditSchema),
};
