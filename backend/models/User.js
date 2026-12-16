const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  phone: String,
  role: {
    type: String,
    enum: ['citizen','lawyer','court_manager','judge','principal_judge','registry','authority','authorized_filer'],
    required: true
  },
  isActive: { type: Boolean, default: true },

  permissions: { type: [String], default: [] },
  court_scope_ids: { type: [String], default: [] },
  judge_id: { type: String, sparse: true, unique: true },
  source: String,
  // Citizen
  aadhaar: String,
  address: String,

  // Lawyer
  specialization: String,
  experience_years: Number,
  fees: Number,
  barCouncilId: String,
  cases_handled: { type: Number, default: 0 },
  cases_won: { type: Number, default: 0 },
  cases_lost: { type: Number, default: 0 },

  // Judge / Court Manager / PDJ
  court: String,
  district: String,
  cases_completed: { type: Number, default: 0 },
  cases_pending: { type: Number, default: 0 },
  efficiency_score: { type: Number, default: 80 },
  is_on_leave: { type: Boolean, default: false },
  judgeId: String,

  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  try {
    this.password = await bcrypt.hash(this.password, 12);
    next();
  } catch(err) { next(err); }
});

module.exports = mongoose.model('User', userSchema);
