const express = require('express');
const router  = express.Router();
const { LeaveRequest } = require('../models/index');
const User    = require('../models/User');
const { Notification } = require('../models/index');
const { protect, authorize } = require('../middleware/auth');

// GET /api/leave — judge sees own, PDJ sees all
router.get('/', protect, async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === 'judge') filter.judge_id = req.user._id;
    const leaves = await LeaveRequest.find(filter)
      .populate('judge_id','name court district')
      .populate('reviewed_by','name')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: leaves });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/leave — judge requests
router.post('/', protect, authorize('judge'), async (req, res) => {
  try {
    const { from_date, to_date, reason } = req.body;
    if (!from_date || !to_date || !reason)
      return res.status(400).json({ success: false, message: 'All fields required' });

    const leave = await LeaveRequest.create({
      judge_id: req.user._id, from_date, to_date, reason
    });

    // Notify all PDJs
    const pdjs = await User.find({ role: 'principal_judge', isActive: true });
    for (const p of pdjs) {
      await Notification.create({
        user_id: p._id,
        title: 'Leave Request',
        message: `Judge ${req.user.name} has requested leave from ${new Date(from_date).toDateString()} to ${new Date(to_date).toDateString()}.`,
        type: 'leave'
      });
    }

    res.status(201).json({ success: true, data: leave });
  } catch(err) { res.status(400).json({ success: false, message: err.message }); }
});

// PATCH /api/leave/:id/review — PDJ approves/rejects
router.patch('/:id/review', protect, authorize('principal_judge'), async (req, res) => {
  try {
    const { status, review_note } = req.body;
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) return res.status(404).json({ success: false, message: 'Not found' });

    leave.status       = status;
    leave.reviewed_by  = req.user._id;
    leave.reviewed_at  = new Date();
    leave.review_note  = review_note || '';
    await leave.save();

    // If approved, set judge's is_on_leave flag
    if (status === 'Approved') {
      await User.findByIdAndUpdate(leave.judge_id, { is_on_leave: true });
    }

    // Notify judge
    await Notification.create({
      user_id: leave.judge_id,
      title: `Leave Request ${status}`,
      message: `Your leave request has been ${status.toLowerCase()} by PDJ ${req.user.name}.`,
      type: 'leave'
    });

    res.json({ success: true, data: leave });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
