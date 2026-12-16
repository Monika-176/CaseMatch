const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const router = express.Router();
const roles = ['citizen', 'lawyer', 'registry', 'authority', 'authorized_filer', 'judge'];
const local = ip => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip);

function demoOnly(req, res, next) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').filter(Boolean);
  let localOrigin = true;
  if (req.headers.origin) {
    try { localOrigin = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(req.headers.origin).hostname); }
    catch { localOrigin = false; }
  }
  if (process.env.NODE_ENV === 'production' || process.env.DEMO_LOGIN_ENABLED !== 'true' ||
      !local(req.socket.remoteAddress) || !localOrigin || forwarded.some(ip => !local(ip.trim()))) {
    return res.status(403).json({ success: false, message: 'Quick demo login is available only in the enabled local synthetic prototype.' });
  }
  next();
}

function expectedIdentity(user) {
  if (!roles.includes(user.role)) return false;
  if (user.role === 'judge') return /^DEMO-J\d{3}$/.test(user.judge_id || '') &&
    user.email === `${user.judge_id.toLowerCase()}@demo.casematch.invalid`;
  return user.email === `${user.role}@demo.casematch.invalid`;
}

router.get('/demo-accounts', demoOnly, async (req, res, next) => {
  try {
    const accounts = await User.find({ source: 'SYNTHETIC', isActive: true, role: { $in: roles } })
      .select('name email role court judge_id').sort({ role: 1, judge_id: 1 }).lean();
    res.json({ success: true, data: accounts.filter(expectedIdentity), demo_only: true });
  } catch (e) { next(e); }
});

router.post('/demo-login', demoOnly, async (req, res, next) => {
  try {
    if (Object.keys(req.body).some(k => k !== 'email') || typeof req.body.email !== 'string') {
      return res.status(400).json({ success: false, message: 'Select an available demo account.' });
    }
    const user = await User.findOne({ email: req.body.email, source: 'SYNTHETIC', isActive: true }).select('-password');
    if (!user || !expectedIdentity(user)) {
      return res.status(403).json({ success: false, message: 'This account is not an enabled synthetic demo account.' });
    }
    const token = jwt.sign({ id: user._id, role: user.role, demo: true }, process.env.JWT_SECRET, { expiresIn: '2h' });
    res.json({ success: true, token, user });
  } catch (e) { next(e); }
});

module.exports = router;
