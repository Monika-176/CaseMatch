const express = require('express');
const router  = express.Router();
const Case    = require('../models/Case');
const User    = require('../models/User');
const Hearing = require('../models/Hearing');
const { Notification } = require('../models/index');
const { protect } = require('../middleware/auth');

router.get('/', protect, async (req, res) => {
  try {
    const { role, _id } = req.user;
    let stats = {};

    if (role === 'citizen') {
      stats.total_cases   = await Case.countDocuments({ citizen_id: _id });
      stats.pending       = await Case.countDocuments({ citizen_id: _id, status: { $in: ['Lawyer Requested','Lawyer Accepted','Filed to Court','Court Accepted','Scheduled','Ongoing'] } });
      stats.closed        = await Case.countDocuments({ citizen_id: _id, status: { $in: ['Judgment Delivered','Closed'] } });
      stats.rejected      = await Case.countDocuments({ citizen_id: _id, status: { $in: ['Lawyer Rejected','Court Rejected'] } });
    }

    if (role === 'lawyer') {
      stats.requests      = await Case.countDocuments({ lawyer_id: _id, status: 'Lawyer Requested' });
      stats.active_cases  = await Case.countDocuments({ lawyer_id: _id, status: { $in: ['Lawyer Accepted','Filed to Court','Court Accepted','Scheduled','Ongoing'] } });
      stats.judgments     = await Case.countDocuments({ lawyer_id: _id, status: { $in: ['Judgment Delivered','Closed'] } });
      stats.total_cases   = await Case.countDocuments({ lawyer_id: _id });
    }

    if (role === 'court_manager') {
      stats.pending_review = await Case.countDocuments({ status: 'Filed to Court' });
      stats.accepted       = await Case.countDocuments({ status: { $in: ['Court Accepted','Scheduled','Ongoing','Judgment Delivered','Closed'] } });
      stats.rejected       = await Case.countDocuments({ status: 'Court Rejected' });
      stats.total          = await Case.countDocuments();
    }

    if (role === 'judge') {
      stats.total_cases       = await Case.countDocuments({ judge_id: _id });
      stats.completed         = req.user.cases_completed || 0;
      stats.pending           = req.user.cases_pending   || 0;
      stats.efficiency_score  = req.user.efficiency_score || 80;
      stats.is_on_leave       = !!req.user.is_on_leave;
      const today = new Date();
      stats.todays_hearings   = await Hearing.countDocuments({
        judge_id: _id, status: 'Scheduled',
        scheduled_date: {
          $gte: new Date(today.setHours(0,0,0,0)),
          $lte: new Date(today.setHours(23,59,59,999))
        }
      });
    }

    if (role === 'principal_judge') {
      stats.total_cases    = await Case.countDocuments();
      stats.ongoing        = await Case.countDocuments({ status: { $in: ['Scheduled','Ongoing'] } });
      stats.closed         = await Case.countDocuments({ status: { $in: ['Judgment Delivered','Closed'] } });
      stats.total_judges   = await User.countDocuments({ role: 'judge', isActive: true });
      const eff = await User.aggregate([
        { $match: { role: 'judge' } },
        { $group: { _id: null, avg: { $avg: '$efficiency_score' } } }
      ]);
      stats.avg_efficiency = eff[0] ? Math.round(eff[0].avg) : 0;
    }

    stats.unread_notifications = await Notification.countDocuments({ user_id: _id, is_read: false });
    res.json({ success: true, data: stats });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
