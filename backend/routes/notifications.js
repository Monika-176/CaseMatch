const Case = require('../models/Case');
const { excludedCases } = require('../feature1/recordVisibility');
const express = require('express');
const router  = express.Router();
const { Notification } = require('../models/index');
const { protect } = require('../middleware/auth');

// GET /api/notifications — user's notifications
router.get('/', protect, async (req, res) => {
  try {
    const excluded = await Case.distinct('_id', { $or: excludedCases });
    const notifs = await Notification.find({ user_id: req.user._id, related_case: { $nin: excluded } })
      .populate('related_case','case_number title')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({ success: true, data: notifs });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', protect, async (req, res) => {
  try {
    const n = await Notification.findOneAndUpdate({ _id: req.params.id, user_id: req.user._id }, { is_read: true, read_at: new Date() }, { new: true });
    res.json({ success: true, data: n });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/notifications/read-all
router.patch('/read-all', protect, async (req, res) => {
  try {
    await Notification.updateMany({ user_id: req.user._id }, { is_read: true });
    res.json({ success: true, message: 'All marked as read' });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
