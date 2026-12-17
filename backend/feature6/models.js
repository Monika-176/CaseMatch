const mongoose = require('mongoose');
const { Schema } = mongoose;

const dailyProceedingSourceSchema = new Schema({
  proceeding_id:    { type: String, required: true, unique: true },
  judge_id:         { type: Schema.Types.ObjectId, ref: 'User' },
  case_id:          { type: Schema.Types.ObjectId, ref: 'Case' },
  case_number:      { type: String, required: true, index: true },
  case_title:       { type: String, required: true },
  hearing_date:     { type: String, required: true, index: true },
  case_stage:       { type: String, required: true },
  case_status:      { type: String, required: true },
  next_hearing:     { type: String },
  hearing_notes:    { type: String, required: true },
  court_order:      { type: String },
  transcript_excerpt: { type: String },
}, { timestamps: true, collection: 'feature6_proceedings' });

const dailyCaseSummarySchema = new Schema({
  summary_id:                  { type: String, required: true, unique: true },
  judge_id:                    { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  case_id:                     { type: Schema.Types.ObjectId, ref: 'Case' },
  proceeding_id:               { type: String },
  case_number:                 { type: String, required: true, index: true },
  case_title:                  { type: String },
  hearing_date:                { type: String, required: true, index: true },
  case_stage:                  { type: String, default: 'Unavailable' },
  proceedings:                 { type: String, default: 'Unavailable' },
  arguments:                   { type: String, default: 'Unavailable' },
  court_directions:            { type: String, default: 'Unavailable' },
  case_status:                 { type: String, default: 'Unavailable' },
  next_hearing:                { type: String, default: 'Unavailable' },
  source_records:              [{ source_id: String, source_type: String, title: String }],
  extracted_attachments:       [{ filename: String, method: String, pages: Number }],
  generation_method:           { type: String, default: 'EXTRACTIVE_GROUNDED' },
  status:                      { type: String, enum: ['DRAFT', 'VERIFIED'], default: 'DRAFT', index: true },
  edited_by_judge:             { type: Boolean, default: false },
  verified_by:                 { type: Schema.Types.ObjectId, ref: 'User' },
  verified_at:                 { type: Date },
  verification_note:           { type: String },
}, { timestamps: true, collection: 'feature6_daily_summaries' });

const dailyCourtReportSchema = new Schema({
  report_id:      { type: String, required: true, unique: true },
  judge_id:       { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  report_date:    { type: String, required: true, index: true },
  court_name:     { type: String },
  summary_ids:    { type: [String], default: [] },
  total_cases:    { type: Number, default: 0 },
  verified_count: { type: Number, default: 0 },
  draft_count:    { type: Number, default: 0 },
  report_text:    { type: String, required: true },
  status:         { type: String, enum: ['DRAFT', 'VERIFIED'], default: 'DRAFT' },
}, { timestamps: true, collection: 'feature6_daily_reports' });

module.exports = {
  DailyProceedingSource: mongoose.model('Feature6_Proceeding', dailyProceedingSourceSchema),
  DailyCaseSummary:      mongoose.model('Feature6_Summary', dailyCaseSummarySchema),
  DailyCourtReport:      mongoose.model('Feature6_Report', dailyCourtReportSchema),
};
