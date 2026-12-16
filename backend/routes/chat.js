const express = require('express');
const router  = express.Router();
const { ChatMessage } = require('../models/index');
const User = require('../models/User');
const { protect, authorize } = require('../middleware/auth');

// GET /api/chat/contacts — judges + other PDJs that PDJ can chat with
router.get('/contacts', protect, authorize('principal_judge','judge'), async (req, res) => {
  try {
    const roles = ['judge','principal_judge'];
    const contacts = await User.find({
      role: { $in: roles },
      _id: { $ne: req.user._id },
      isActive: true
    }).select('name role court district');
    res.json({ success: true, data: contacts });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/chat/:userId — conversation with a specific user
router.get('/:userId', protect, authorize('principal_judge','judge'), async (req, res) => {
  try {
    const messages = await ChatMessage.find({
      $or: [
        { from_user: req.user._id, to_user: req.params.userId },
        { from_user: req.params.userId, to_user: req.user._id }
      ]
    }).populate('from_user','name role').sort({ createdAt: 1 });

    // Mark incoming as read
    await ChatMessage.updateMany(
      { from_user: req.params.userId, to_user: req.user._id, is_read: false },
      { is_read: true }
    );

    res.json({ success: true, data: messages });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/chat — send message
router.post('/', protect, authorize('principal_judge','judge'), async (req, res) => {
  try {
    const { to_user, message } = req.body;
    if (!to_user || !message) return res.status(400).json({ success: false, message: 'to_user and message required' });

    const msg = await ChatMessage.create({
      from_user: req.user._id,
      to_user,
      message
    });
    const populated = await msg.populate('from_user','name role');
    res.status(201).json({ success: true, data: populated });
  } catch(err) { res.status(400).json({ success: false, message: err.message }); }
});

// GET /api/chat/unread/count
router.get('/unread/count', protect, async (req, res) => {
  try {
    const count = await ChatMessage.countDocuments({ to_user: req.user._id, is_read: false });
    res.json({ success: true, count });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
