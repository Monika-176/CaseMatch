const mongoose = require('mongoose');
const { Schema } = mongoose;

const precedentJudgmentSchema = new Schema({
  case_number:        { type: String, required: true, unique: true, index: true },
  case_title:         { type: String, required: true },
  case_category:      { type: String, required: true, index: true },
  case_description:   { type: String, required: true },
  court_name:         { type: String, required: true },
  court_location:     { type: String, required: true },
  judgment_date:      { type: Date, required: true },
  legal_provisions:   { type: String, required: true },
  judgment:           { type: String, required: true },
  judicial_reasoning: { type: String, required: true },
  legal_status:       {
    type: String,
    enum: ['Final / No Appeal Filed', 'Affirmed in Appeal', 'Appeal Pending', 'Modified in Appeal'],
    default: 'Final / No Appeal Filed',
  },
  judgment_copy_text: { type: String, required: true },
  file_name:          { type: String, required: true },
  keywords:           { type: [String], default: [] },
}, { timestamps: true, collection: 'feature4_precedents' });

const precedentSearchAuditSchema = new Schema({
  judge_id:            { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  description_snippet: { type: String, required: true },
  filters:             { type: Schema.Types.Mixed },
  result_count:        { type: Number, default: 0 },
  searched_at:         { type: Date, default: Date.now },
}, { timestamps: false, collection: 'feature4_search_audit' });

module.exports = {
  PrecedentJudgment:    mongoose.model('Feature4_Precedent', precedentJudgmentSchema),
  PrecedentSearchAudit: mongoose.model('Feature4_SearchAudit', precedentSearchAuditSchema),
};
