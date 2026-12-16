const { visibleCases } = require('../feature1/recordVisibility');
const express = require('express');
const router  = express.Router();
const Hearing = require('../models/Hearing');
const Case    = require('../models/Case');
const { Notification } = require('../models/index');
const S = require('../feature1/service');
const { protect, authorize } = require('../middleware/auth');

async function notify(user_id, title, message, type, related_case) {
  if (!user_id) return;
  try { await Notification.create({ user_id, title, message, type, related_case }); } catch(e) {}
}

/* ── GET /api/hearings ──────────────────────────────────────────  */
// Judge: own hearings | PDJ & citizen & lawyer: filtered by case
router.get('/', protect, async (req, res) => {
  try {
    const owned = await Case.find({...S.filter(req.user), ...visibleCases}).select('_id');
    let filter = { case_id: { $in: owned.map(c => c._id) } };
    if (req.query.case_id) filter.case_id = { $in: owned.filter(c => String(c._id) === req.query.case_id).map(c => c._id) };
    const hearings = await Hearing.find(filter)
      .populate('case_id','case_number title case_type citizen_id lawyer_id status')
      .populate('judge_id','name')
      .sort({ scheduled_date: 1 });
    res.json({ success: true, data: hearings });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── POST /api/hearings ── JUDGE ONLY schedules ─────────────────  */
router.post('/', protect, authorize('judge'), async (req, res) => {
  try {
    const { case_id, scheduled_date, start_time, notes } = req.body;
    const c = await Case.findById(case_id);
    if (!c) return res.status(404).json({ success: false, message: 'Case not found' });
    if (String(c.judge_id) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not your case' });
    if (['Closed', 'Judgment Delivered', 'DISPOSED'].includes(c.status))
      return res.status(400).json({ success: false, message: 'Cannot schedule a hearing for a closed case' });

    if (!['ALLOCATED','IN_PROGRESS'].includes(S.status(c))) return res.status(409).json({success:false,message:'Allocated active case required'});
    const hearing = await Hearing.create({
      case_id, scheduled_date, start_time: start_time || '10:00 AM', notes,
      judge_id: c.judge_id || req.user._id,
      court: req.user.court || c.court
    });

    // Update case
    c.total_hearings += 1;
    c.next_hearing    = scheduled_date;
    if (!['ALLOCATED','IN_PROGRESS'].includes(S.status(c))) return res.status(409).json({success:false,message:'Allocated active case required'});
    S.transition(c, c.source === 'SYNTHETIC' ? 'IN_PROGRESS' : 'Scheduled', req.user, 'Manual hearing scheduled');
    await c.save();

    const dateStr = new Date(scheduled_date).toDateString();
    await notify(c.citizen_id, 'Hearing Scheduled',
      `A hearing for case ${c.case_number} is scheduled on ${dateStr} at ${start_time || '10:00 AM'}.`, 'hearing', case_id);
    await notify(c.lawyer_id,  'Hearing Scheduled',
      `Hearing for case ${c.case_number} on ${dateStr}.`, 'hearing', case_id);

    res.status(201).json({ success: true, data: hearing });
  } catch(err) { res.status(400).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/hearings/:id/complete ── judge marks complete ───  */
router.patch('/:id/complete', protect, authorize('judge'), async (req, res) => {
  try {
    const { outcome, notes } = req.body;
    const h = await Hearing.findById(req.params.id);
    if (!h) return res.status(404).json({ success: false, message: 'Hearing not found' });
    if (String(h.judge_id) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not your hearing' });

    const activeCase = await Case.findById(h.case_id);
    if (!activeCase || S.status(activeCase) === 'DISPOSED' || h.status !== 'Scheduled') return res.status(409).json({success:false,message:'Active scheduled hearing required'});
    h.status  = 'Completed';
    h.outcome = outcome || 'Hearing completed.';
    h.notes   = notes || h.notes;
    await h.save();

    await Case.findByIdAndUpdate(h.case_id, {
      $inc: { hearings_completed: 1, version: 1 },
      status: activeCase.source === 'SYNTHETIC' ? 'IN_PROGRESS' : 'Ongoing'
    });

    res.json({ success: true, data: h });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/hearings/:id/postpone ── judge postpones ────────  */
router.patch('/:id/postpone', protect, authorize('judge'), async (req, res) => {
  try {
    const { postpone_reason, rescheduled_to } = req.body;
    const h = await Hearing.findById(req.params.id);
    if (!h) return res.status(404).json({ success: false, message: 'Hearing not found' });
    if (String(h.judge_id) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not your hearing' });

    const activeCase = await Case.findById(h.case_id);
    if (!activeCase || S.status(activeCase) === 'DISPOSED' || h.status !== 'Scheduled') return res.status(409).json({success:false,message:'Active scheduled hearing required'});
    h.status           = 'Postponed';
    h.postpone_reason  = postpone_reason;
    h.rescheduled_to   = rescheduled_to;
    await h.save();

    const c = await Case.findById(h.case_id);
    if (c && rescheduled_to) { c.next_hearing = rescheduled_to; await c.save(); }

    const dateStr = rescheduled_to ? new Date(rescheduled_to).toDateString() : 'TBD';
    if (c) {
      await notify(c.citizen_id, 'Hearing Postponed',
        `Hearing postponed. New date: ${dateStr}. Reason: ${postpone_reason}`, 'postponement', c._id);
      await notify(c.lawyer_id,  'Hearing Postponed',
        `Hearing postponed. New date: ${dateStr}. Reason: ${postpone_reason}`, 'postponement', c._id);
    }

    res.json({ success: true, data: h });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
