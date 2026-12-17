const mongoose = require('mongoose');

const caseSchema = new mongoose.Schema({
  case_number: { type: String, unique: true, sparse: true },
  case_id: { type: String, unique: true, sparse: true },
  filing_reference: { type: String, unique: true, sparse: true },
  filer_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  source: String,
  court_id: String,
  requested_court_id: String,
  category: String, subcategory: String, proceeding: String,
  official_case_type_code: { type: String, default: null },
  statutory_provisions: String, jurisdiction_basis: mongoose.Schema.Types.Mixed,
  police_station_code: String, claim_value_inr: Number,
  original_case_id: String, original_order_ref: String, final_order_ref: String,
  committal_verified: { type: Boolean, default: false }, committal_order_ref: String,
  scrutiny_checklist: mongoose.Schema.Types.Mixed, defect_reasons: String,
  registry_verified: { type: Boolean, default: false }, legal_route_verified: { type: Boolean, default: false },
  verified_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, verified_at: Date,
  rule_version: String, complexity_inputs: mongoose.Schema.Types.Mixed,
  complexity_prediction: mongoose.Schema.Types.Mixed, category_suggestion: mongoose.Schema.Types.Mixed,
  assigned_judge_id: String, allocation_id: String,
  submitted_at: Date, registered_at: Date, version: { type: Number, default: 0 },
  lawyer_request_status: { type: String, enum: ['NONE','PENDING','ACCEPTED','DECLINED'], default: 'NONE' },
  status_history: [{ previous_status: String, status: String, actor_id: String, time: Date, reason: String }],
  title:       { type: String, required: true, trim: true },
  description: { type: String, required: true },
  case_type: {
    type: String,
    enum: ['Criminal','Civil','Family','Property','Labour','Traffic','Other'],
    required: true
  },
  priority: {
    type: String,
    enum: ['Normal','Senior Citizen','Differently-Abled','Emergency'],
    default: 'Normal'
  },
  priority_profile: {
    senior_citizen_verified:    { type: Boolean, default: false },
    age_years:                  { type: Number },
    disability_verified:        { type: Boolean, default: false },
    accessibility_accommodations: { type: String },
    statutory_urgency:          { type: Boolean, default: false },
    custody_matter:             { type: Boolean, default: false },
    special_direction_ref:      { type: String },
    verified_by_court:          { type: Boolean, default: false },
    notes:                      { type: String },
  },
  status: {
    type: String,
    enum: [
      'Draft','Lawyer Requested','Lawyer Rejected','Lawyer Accepted',
      'Filed to Court','Court Rejected','Court Accepted',
      'Scheduled','Ongoing','Judgment Delivered','Closed',
      'DRAFT','SUBMITTED','UNDER_SCRUTINY','DEFECTS_RETURNED','REGISTERED','RECOMMENDATION_PENDING','AUTHORITY_REVIEW','MANUAL_REVIEW','ALLOCATED','IN_PROGRESS','DISPOSED'
    ],
    default: 'Draft'
  },
  citizen_id:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  lawyer_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  judge_id:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  court:       { type: String },
  district:    { type: String },
  ai_assigned_judge:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  ai_assigned_court:    { type: String },
  ai_assignment_reason: { type: String },
  documents: [{
    filename: String, originalname: String,
    mimetype: String, path: String,
    uploadedAt: { type: Date, default: Date.now }
  }],
  lawyer_reject_reason: { type: String },
  court_reject_reason:  { type: String },
  hearings_completed: { type: Number, default: 0 },
  total_hearings:     { type: Number, default: 0 },
  next_hearing:       { type: Date },
  judgment:      { type: String },
  judgment_date: { type: Date },
  judgment_by:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // Outcome from the citizen's (petitioner's) side — drives lawyer won/lost stats
  verdict:       { type: String, enum: ['Favourable','Unfavourable'] },
  filed_date:          { type: Date, default: Date.now },
  court_accepted_date: { type: Date },
  closed_date:         { type: Date },
  duration_days:       { type: Number },
  is_reassigned:       { type: Boolean, default: false },
  reassignment_reason: { type: String },
  reassigned_by:       { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  fir_details:         { type: String },
  case_details:        { type: String }
}, { timestamps: true });

caseSchema.pre('save', async function(next) {
  if (this.isModified('status') && this.status === 'Court Accepted' && !this.case_number) {
    const count = await mongoose.model('Case').countDocuments({ case_number: { $exists: true, $ne: null } });
    const distCode = (this.district || 'GEN').replace(/\s+/g,'').slice(0,3).toUpperCase();
    const year = new Date().getFullYear();
    this.case_number = `${distCode}/DC/${year}/${String(count + 1).padStart(4,'0')}`;
  }
  next();
});

module.exports = mongoose.model('Case', caseSchema);
