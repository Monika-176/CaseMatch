const express = require('express');
const router  = express.Router();
const User    = require('../models/User');
const { protect } = require('../middleware/auth');

// GET /api/lawyers — list all active lawyers
router.get('/', protect, async (req, res) => {
  try {
    const directory = { role: 'lawyer', isActive: true, $nor: [
      { source: null, email: 'lawyer.ramesh@bar.in', barCouncilId: 'BAR001' },
      { source: null, email: 'lawyer.anitha@bar.in', barCouncilId: 'BAR002' }
    ] };
    if (req.user.source !== 'SYNTHETIC') directory.source = { $ne: 'SYNTHETIC' };
    const lawyers = await User.find(directory)
      .select('name source specialization experience_years fees barCouncilId cases_handled cases_won cases_lost')
      .sort({ efficiency_score: -1 });
    res.json({ success: true, data: lawyers });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/lawyers/:id — specific lawyer
router.get('/:id', protect, async (req, res) => {
  try {
    const lawyer = await User.findById(req.params.id).select('-password');
    if (!lawyer || lawyer.role !== 'lawyer')
      return res.status(404).json({ success: false, message: 'Lawyer not found' });
    res.json({ success: true, data: lawyer });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
