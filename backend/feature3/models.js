const mongoose = require('mongoose');
const { Schema } = mongoose;

const convictionItemSchema = new Schema({
  record_id:        { type: String, required: true },
  case_number:      { type: String, required: true },
  case_details:     { type: String, required: true },
  offence:          { type: String, required: true },
  court_name:       { type: String, required: true },
  court_location:   { type: String, required: true },
  judgment_date:    { type: Date, required: true },
  judgment_details: { type: String, required: true },
  punishment:       { type: String, required: true },
  appeal_status:    {
    type: String,
    enum: ['Final / No Appeal Filed', 'Appeal Dismissed', 'Appeal Pending', 'Sentence Modified', 'Conviction Overturned'],
    default: 'Final / No Appeal Filed',
  },
  judgment_doc_id:  { type: String },
  updated_note:     { type: String },
  last_updated_at:  { type: Date },
}, { _id: false });

const nonConvictionCaseSchema = new Schema({
  case_number:    { type: String, required: true },
  legal_status:   { type: String, enum: ['FIR Registered', 'Pending Trial', 'Acquitted', 'Discharged'], required: true },
  offence:        { type: String, required: true },
  court_name:     { type: String },
  court_location: { type: String },
  case_date:      { type: Date, required: true },
  summary:        { type: String, required: true },
}, { _id: false });

const criminalAntecedentSchema = new Schema({
  aadhaar:               { type: String, required: true, unique: true, index: true },
  person_name:           { type: String, required: true },
  father_or_spouse_name: { type: String },
  date_of_birth:         { type: String },
  address:               { type: String },
  convictions:           [convictionItemSchema],
  non_conviction_cases:  [nonConvictionCaseSchema],
}, { timestamps: true, collection: 'feature3_antecedents' });

const criminalCaseDocumentSchema = new Schema({
  document_id:       { type: String, required: true, unique: true },
  aadhaar:           { type: String, required: true, index: true },
  case_number:       { type: String, required: true, index: true },
  case_title:        { type: String, required: true },
  document_date:     { type: Date, required: true },
  document_type:     {
    type: String,
    enum: [
      'FIR Copy',
      'Charge Sheet',
      'Police Investigation Report',
      'Evidence Document',
      'Bail Order',
      'Court Order',
      'Judgment Copy',
      'Appeal Document',
    ],
    required: true,
  },
  legal_status:      { type: String, required: true },
  issuing_authority: { type: String, required: true },
  summary:           { type: String, required: true },
  content_text:      { type: String, required: true },
  file_name:         { type: String, required: true },
  keywords:          { type: [String], default: [] },
}, { timestamps: true, collection: 'feature3_documents' });

const retrievalAuditSchema = new Schema({
  judge_id:       { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  aadhaar_masked: { type: String, required: true },
  subfeature:     { type: String, required: true },
  query_summary:  { type: String },
  accessed_at:    { type: Date, default: Date.now },
}, { timestamps: false, collection: 'feature3_audit_logs' });

module.exports = {
  CriminalAntecedentRecord: mongoose.model('Feature3_Antecedent', criminalAntecedentSchema),
  CriminalCaseDocument:     mongoose.model('Feature3_Document', criminalCaseDocumentSchema),
  RetrievalAuditLog:        mongoose.model('Feature3_AuditLog', retrievalAuditSchema),
};
