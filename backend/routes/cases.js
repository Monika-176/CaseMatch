const express = require('express');
const router  = express.Router();
const Case    = require('../models/Case');
const User    = require('../models/User');
const Hearing = require('../models/Hearing');
const { Notification } = require('../models/index');
const { protect, authorize } = require('../middleware/auth');
const { syncUsersStats } = require('../utils/syncStats');

/* ── helper ───────────────────────────────────────────────────── */
async function notify(user_id, title, message, type, related_case) {
  if (!user_id) return;
  try { await Notification.create({ user_id, title, message, type, related_case }); } catch(e) {}
}

// AI engine: score judges, pick best
async function aiPickJudge(district) {
  const judges = await User.find({ role: 'judge', is_on_leave: false, isActive: true });
  if (!judges.length) return null;
  const scored = judges.map(j => {
    let score = j.efficiency_score || 70;
    score -= (j.cases_pending || 0) * 0.5;
    if (j.district && district && j.district.toLowerCase() === district.toLowerCase()) score += 15;
    return { judge: j, score };
  }).sort((a,b) => b.score - a.score);
  return scored[0];
}

/* ── GET /api/cases ── role-filtered list ─────────────────────── */
router.get('/', protect, async (req, res) => {
  try {
    let filter = {};
    const { role, _id } = req.user;
    if (role === 'citizen')       filter.citizen_id = _id;
    if (role === 'lawyer')        filter.lawyer_id  = _id;
    if (role === 'judge')         filter.judge_id   = _id;
    if (role === 'court_manager') filter.status = { $in: ['Filed to Court'] };
    // principal_judge sees all

    const cases = await Case.find(filter)
      .populate('citizen_id','name phone aadhaar')
      .populate('lawyer_id','name specialization fees')
      .populate('judge_id','name efficiency_score court district')
      .populate('ai_assigned_judge','name efficiency_score court')
      .sort({ createdAt: -1 });
    res.json({ success: true, count: cases.length, data: cases });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── GET /api/cases/requests ── lawyer sees citizen requests ──── */
router.get('/requests', protect, authorize('lawyer'), async (req, res) => {
  try {
    const cases = await Case.find({ lawyer_id: req.user._id, status: 'Lawyer Requested' })
      .populate('citizen_id','name phone aadhaar address')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: cases });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── GET /api/cases/:id ─────────────────────────────────────────  */
router.get('/:id', protect, async (req, res) => {
  try {
    const c = await Case.findById(req.params.id)
      .populate('citizen_id','name phone aadhaar address')
      .populate('lawyer_id','name specialization phone fees')
      .populate('judge_id','name efficiency_score court district')
      .populate('ai_assigned_judge','name efficiency_score court');
    if (!c) return res.status(404).json({ success: false, message: 'Case not found' });
    res.json({ success: true, data: c });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── POST /api/cases ── citizen creates draft & sends to lawyer ─ */
router.post('/', protect, authorize('citizen'), async (req, res) => {
  try {
    const { title, description, case_type, priority, district, lawyer_id } = req.body;
    if (!lawyer_id) return res.status(400).json({ success: false, message: 'Select a lawyer' });

    const newCase = await Case.create({
      title, description, case_type, priority, district,
      citizen_id: req.user._id,
      lawyer_id,
      status: 'Lawyer Requested'
    });

    await notify(lawyer_id, 'New Case Request',
      `${req.user.name} has sent you a case request: "${title}"`, 'request', newCase._id);

    res.status(201).json({ success: true, data: newCase });
  } catch(err) { res.status(400).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/cases/:id/lawyer-accept ── lawyer accepts ──────  */
router.patch('/:id/lawyer-accept', protect, authorize('lawyer'), async (req, res) => {
  try {
    const c = await Case.findById(req.params.id);
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });
    if (String(c.lawyer_id) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not your case' });

    c.status = 'Lawyer Accepted';
    await c.save();
    await syncUsersStats(c.lawyer_id);

    await notify(c.citizen_id, 'Lawyer Accepted Your Case',
      `${req.user.name} has accepted your case "${c.title}". They will file it to the court.`, 'case_update', c._id);

    res.json({ success: true, data: c });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/cases/:id/lawyer-reject ── lawyer rejects ──────  */
router.patch('/:id/lawyer-reject', protect, authorize('lawyer'), async (req, res) => {
  try {
    const { reason } = req.body;
    const c = await Case.findById(req.params.id);
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });
    if (String(c.lawyer_id) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not your case' });

    c.status = 'Lawyer Rejected';
    c.lawyer_reject_reason = reason || 'No reason given';
    await c.save();

    await notify(c.citizen_id, 'Lawyer Rejected Your Case',
      `${req.user.name} rejected your case "${c.title}". Reason: ${c.lawyer_reject_reason}`, 'case_update', c._id);

    res.json({ success: true, data: c });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/cases/:id/file-to-court ── lawyer files to CM ──  */
router.patch('/:id/file-to-court', protect, authorize('lawyer'), async (req, res) => {
  try {
    const { fir_details, case_details } = req.body;
    const c = await Case.findById(req.params.id);
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });
    if (String(c.lawyer_id) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not your case' });
    if (c.status !== 'Lawyer Accepted')
      return res.status(400).json({ success: false, message: 'Case must be accepted first' });
    if (!String(fir_details || '').trim() || !String(case_details || '').trim())
      return res.status(400).json({ success: false, message: 'FIR details and case details are required' });

    c.status = 'Filed to Court';
    c.fir_details = fir_details || '';
    c.case_details = case_details || '';
    await c.save();

    // Notify all court managers
    const managers = await User.find({ role: 'court_manager', isActive: true });
    for (const m of managers) {
      await notify(m._id, 'New Case Filed',
        `Lawyer ${req.user.name} filed case "${c.title}" for court review.`, 'case_update', c._id);
    }
    await notify(c.citizen_id, 'Case Filed to Court',
      `Your case "${c.title}" has been filed to the court by your lawyer.`, 'case_update', c._id);

    res.json({ success: true, data: c });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/cases/:id/court-accept ── CM accepts + AI judge ─ */
router.patch('/:id/court-accept', protect, authorize('court_manager'), async (req, res) => {
  try {
    const c = await Case.findById(req.params.id);
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });

    // AI picks judge
    const best = await aiPickJudge(c.district);
    if (!best) return res.status(400).json({ success: false, message: 'No available judges' });

    c.status              = 'Court Accepted';
    c.court_accepted_date = new Date();
    c.ai_assigned_judge   = best.judge._id;
    c.ai_assigned_court   = best.judge.court || 'District Court';
    c.ai_assignment_reason= `Selected ${best.judge.name} — Efficiency: ${best.judge.efficiency_score}, Pending: ${best.judge.cases_pending}, AI Score: ${Math.round(best.score)}`;
    c.judge_id            = best.judge._id;
    c.court               = best.judge.court || 'District Court';
    c.district            = c.district || best.judge.district;
    await c.save(); // triggers case_number generation

    // Update judge pending count
    await syncUsersStats(best.judge._id, c.lawyer_id);

    // Notify all
    await notify(c.citizen_id,  'Case Accepted by Court',
      `Case ${c.case_number} accepted. Assigned to Judge ${best.judge.name}.`, 'assignment', c._id);
    await notify(c.lawyer_id,   'Case Accepted by Court',
      `Case ${c.case_number} accepted by court. Judge: ${best.judge.name}.`, 'assignment', c._id);
    await notify(best.judge._id,'New Case Assigned',
      `Case ${c.case_number} "${c.title}" has been assigned to you.`, 'assignment', c._id);

    res.json({ success: true, data: c });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/cases/:id/court-reject ── CM rejects ───────────  */
router.patch('/:id/court-reject', protect, authorize('court_manager'), async (req, res) => {
  try {
    const { reason } = req.body;
    const c = await Case.findById(req.params.id);
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });

    c.status = 'Court Rejected';
    c.court_reject_reason = reason || 'Insufficient documentation';
    await c.save();

    await notify(c.citizen_id, 'Case Rejected by Court',
      `Your case "${c.title}" was rejected. Reason: ${c.court_reject_reason}`, 'case_update', c._id);
    await notify(c.lawyer_id, 'Case Rejected by Court',
      `Case "${c.title}" was rejected by court manager. Reason: ${c.court_reject_reason}`, 'case_update', c._id);

    res.json({ success: true, data: c });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/cases/:id/judgment ── judge delivers judgment ───  */
router.patch('/:id/judgment', protect, authorize('judge'), async (req, res) => {
  try {
    const { judgment, verdict } = req.body;
    if (!judgment) return res.status(400).json({ success: false, message: 'Judgment text required' });

    const c = await Case.findById(req.params.id);
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });
    if (String(c.judge_id) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not your case' });

    c.judgment      = judgment;
    c.judgment_date = new Date();
    c.judgment_by   = req.user._id;
    if (['Favourable','Unfavourable'].includes(verdict)) c.verdict = verdict;
    c.status        = 'Judgment Delivered';
    c.closed_date   = new Date();
    c.duration_days = Math.round((c.closed_date - c.filed_date) / (1000*60*60*24));
    await c.save();

    await syncUsersStats(req.user._id, c.lawyer_id);

    // Notify lawyer and citizen — judgment is visible to both
    await notify(c.lawyer_id,  'Judgment Delivered',
      `Judgment delivered for case ${c.case_number}: "${judgment.slice(0,80)}…"`, 'judgment', c._id);
    await notify(c.citizen_id, 'Judgment Delivered',
      `Judgment delivered for your case ${c.case_number}. Check the case details.`, 'judgment', c._id);

    res.json({ success: true, data: c });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/cases/:id/close ── judge finishes/closes case ──  */
router.patch('/:id/close', protect, authorize('judge'), async (req, res) => {
  try {
    const { remarks, verdict } = req.body;
    const c = await Case.findById(req.params.id);
    if (!c) return res.status(404).json({ success: false, message: 'Not found' });
    if (String(c.judge_id) !== String(req.user._id))
      return res.status(403).json({ success: false, message: 'Not your case' });
    if (c.status === 'Closed')
      return res.status(400).json({ success: false, message: 'Case is already closed' });

    if (remarks && !c.judgment) {
      c.judgment      = remarks;
      c.judgment_date = new Date();
      c.judgment_by   = req.user._id;
    }
    if (['Favourable','Unfavourable'].includes(verdict)) c.verdict = verdict;
    c.status        = 'Closed';
    c.closed_date   = c.closed_date || new Date();
    c.duration_days = Math.round((c.closed_date - c.filed_date) / (1000*60*60*24));
    c.next_hearing  = undefined;
    await c.save();

    // Cancel any hearings still pending for this case
    await Hearing.updateMany({ case_id: c._id, status: 'Scheduled' }, { status: 'Cancelled' });

    await syncUsersStats(req.user._id, c.lawyer_id);

    await notify(c.lawyer_id,  'Case Closed',
      `Case ${c.case_number} has been closed by the judge.`, 'case_update', c._id);
    await notify(c.citizen_id, 'Case Closed',
      `Your case ${c.case_number} has been closed. Check the case details.`, 'case_update', c._id);

    res.json({ success: true, data: c });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── PATCH /api/cases/:id/reassign ── PDJ reassigns ────────────  */
router.patch('/:id/reassign', protect, authorize('principal_judge'), async (req, res) => {
  try {
    const { new_judge_id, reason } = req.body;
    const c        = await Case.findById(req.params.id);
    const newJudge = await User.findById(new_judge_id);
    if (!c || !newJudge) return res.status(404).json({ success: false, message: 'Not found' });

    const oldJudgeId = c.judge_id;
    c.judge_id           = new_judge_id;
    c.court              = newJudge.court || c.court;
    c.is_reassigned      = true;
    c.reassignment_reason= reason;
    c.reassigned_by      = req.user._id;
    await c.save();

    await syncUsersStats(oldJudgeId, new_judge_id);

    await notify(new_judge_id, 'Case Reassigned to You',
      `Case ${c.case_number} has been reassigned to you by PDJ ${req.user.name}. Reason: ${reason}`, 'assignment', c._id);

    res.json({ success: true, data: c });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

/* ── POST /api/cases/search ── search cases by case_number ──── */
router.post('/search', protect, async (req, res) => {
  try {
    const { case_number } = req.body;
    if (!case_number) return res.status(400).json({ success: false, message: 'Case number required' });

    const c = await Case.findOne({ case_number })
      .populate('citizen_id', 'name phone aadhaar address')
      .populate('lawyer_id', 'name specialization phone fees')
      .populate('judge_id', 'name efficiency_score court district')
      .populate('ai_assigned_judge', 'name efficiency_score court');
    
    if (!c) return res.status(404).json({ success: false, message: 'Case not found' });

    // Check access permissions
    const { role, _id } = req.user;
    if (role === 'citizen' && String(c.citizen_id._id) !== String(_id))
      return res.status(403).json({ success: false, message: 'Not your case' });
    if (role === 'lawyer' && String(c.lawyer_id._id) !== String(_id))
      return res.status(403).json({ success: false, message: 'Not your case' });
    if (role === 'judge' && String(c.judge_id._id) !== String(_id))
      return res.status(403).json({ success: false, message: 'Not your case' });
    // principal_judge can access any case

    // Fetch hearings for this case
    const hearings = await Hearing.find({ case_id: c._id }).sort({ scheduled_date: 1 });

    res.json({ success: true, case: c, hearings });
  } catch(err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
