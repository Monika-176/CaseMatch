const mongoose = require('mongoose');

// Crime Record
const crimeRecordSchema = new mongoose.Schema({
  aadhaar:      { type: String, required: true, index: true },
  citizen_id:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  citizen_name: { type: String },
  crimes: [{
    crime_id:      String,
    case_id:       { type: mongoose.Schema.Types.ObjectId, ref: 'Case' },
    description:   String,
    crime_date:    Date,
    judge:         String,
    judge_id:      { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    court:         String,
    district:      String,
    hearings:      { type: Number, default: 0 },
    judgment:      String,
    judgment_date: Date,
    duration_days: Number,
    case_type:     String
  }]
}, { timestamps: true });

// Notification
const notificationSchema = new mongoose.Schema({
  event_key: { type: String, unique: true, sparse: true },
  read_at: Date,
  user_id:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title:        { type: String, required: true },
  message:      { type: String, required: true },
  type: {
    type: String,
    enum: ['case_update','hearing','postponement','assignment','leave','alert','chat','judgment','request'],
    default: 'case_update'
  },
  related_case: { type: mongoose.Schema.Types.ObjectId, ref: 'Case' },
  is_read:      { type: Boolean, default: false }
}, { timestamps: true });

// Leave Request
const leaveRequestSchema = new mongoose.Schema({
  judge_id:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  from_date:   { type: Date, required: true },
  to_date:     { type: Date, required: true },
  reason:      { type: String, required: true },
  status:      { type: String, enum: ['Pending','Approved','Rejected'], default: 'Pending' },
  reviewed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  review_note: String,
  reviewed_at: Date
}, { timestamps: true });

// Chat Message (for real-time PDJ <-> judge chat)
const chatMessageSchema = new mongoose.Schema({
  from_user:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  to_user:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  message:     { type: String, required: true },
  is_read:     { type: Boolean, default: false }
}, { timestamps: true });

module.exports = {
  CrimeRecord:  mongoose.model('CrimeRecord', crimeRecordSchema),
  Notification: mongoose.model('Notification', notificationSchema),
  LeaveRequest: mongoose.model('LeaveRequest', leaveRequestSchema),
  ChatMessage:  mongoose.model('ChatMessage', chatMessageSchema)
};
