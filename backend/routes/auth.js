const express = require('express');
const router  = express.Router();
const User    = require('../models/User');
const jwt     = require('jsonwebtoken');
const bcrypt  = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { protect } = require('../middleware/auth');

// POST /api/auth/register
router.post('/register', [
  body('email').isEmail(),
  body('password').isLength({ min: 6 }),
  body('name').notEmpty(),
  body('role').isIn(['citizen','lawyer'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const e = errors.array()[0];
    const msg = { email: 'Enter a valid email', password: 'Password must be at least 6 characters', name: 'Name is required', role: 'Select a valid role' }[e.path] || 'Validation failed';
    return res.status(400).json({ success: false, message: msg });
  }

  try {
    const { email, password, name, role, phone, aadhaar, address, specialization, experience_years, fees, barCouncilId, court, district, judgeId } = req.body;

    let user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (user) return res.status(400).json({ success: false, message: 'Email already exists' });

    user = new User({
      name, email, password, role, phone,
      isActive: true
    });

    if (role === 'citizen') { user.aadhaar = aadhaar; user.address = address; }
    if (role === 'lawyer') {
      user.specialization = specialization;
      user.experience_years = experience_years;
      user.fees = fees;
      user.barCouncilId = barCouncilId;
      user.cases_handled = 0;
      user.cases_won = 0;
      user.cases_lost = 0;
    }
    if (['judge','court_manager','principal_judge'].includes(role)) {
      user.court = court;
      user.district = district;
      if (role === 'judge') user.judgeId = judgeId;
      user.cases_completed = 0;
      user.cases_pending = 0;
      user.efficiency_score = 80;
      user.is_on_leave = false;
    }

    await user.save();

    const token = jwt.sign(
      { id: user._id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '7d' }
    );

    res.status(201).json({
      success: true,
      token,
      user: { _id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch(err) { res.status(400).json({ success: false, message: err.message }); }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password required' });

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || !user.isActive) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const token = jwt.sign(
      { id: user._id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '7d' }
    );

    res.json({
      success: true,
      token,
      user: {
        _id: user._id, name: user.name, email: user.email, role: user.role,
        phone: user.phone, specialization: user.specialization,
        efficiency_score: user.efficiency_score, cases_completed: user.cases_completed,
        cases_pending: user.cases_pending, is_on_leave: user.is_on_leave,
        court: user.court, district: user.district, permissions: user.permissions, court_scope_ids: user.court_scope_ids
      }
    });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json({ success: true, user });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
