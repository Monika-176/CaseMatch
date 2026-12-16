const express = require('express');
const router  = express.Router();
const User    = require('../models/User');
const Case    = require('../models/Case');
const Hearing = require('../models/Hearing');
const { LeaveRequest } = require('../models/index');
const { protect, authorize } = require('../middleware/auth');

// GET /api/judges — list all judges
router.get('/', protect, async (req, res) => {
  try {
    const judges = await User.find({ role: 'judge', isActive: true })
      .select('name court district efficiency_score cases_completed cases_pending is_on_leave email phone');
    res.json({ success: true, data: judges });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/judges/:id/profile — detailed judge profile (PDJ)
router.get('/:id/profile', protect, authorize('principal_judge'), async (req, res) => {
  try {
    const judge = await User.findById(req.params.id).select('-password');
    if (!judge) return res.status(404).json({ success: false, message: 'Judge not found' });

    const cases = await Case.find({ judge_id: req.params.id })
      .select('case_number title case_type status filed_date closed_date duration_days hearings_completed judgment_date')
      .sort({ createdAt: -1 });

    const hearings = await Hearing.find({ judge_id: req.params.id })
      .populate('case_id','case_number title')
      .sort({ scheduled_date: -1 })
      .limit(20);

    const leaveHistory = await LeaveRequest.find({ judge_id: req.params.id })
      .sort({ createdAt: -1 });

    // Stats breakdown
    const statsByType = await Case.aggregate([
      { $match: { judge_id: judge._id } },
      { $group: { _id: '$case_type', count: { $sum: 1 } } }
    ]);

    res.json({
      success: true,
      data: { judge, cases, hearings, leaveHistory, statsByType }
    });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/judges/:id/efficiency — recalculate
router.patch('/:id/efficiency', protect, authorize('principal_judge'), async (req, res) => {
  try {
    const judge = await User.findById(req.params.id);
    if (!judge) return res.status(404).json({ success: false, message: 'Not found' });
    const total = judge.cases_completed + judge.cases_pending;
    const rate  = total > 0 ? (judge.cases_completed / total) * 100 : 50;
    judge.efficiency_score = Math.max(0, Math.min(100, Math.round(rate - judge.cases_pending * 0.3 + 10)));
    await judge.save();
    res.json({ success: true, data: judge });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
