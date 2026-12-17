const crypto = require('crypto');
const express = require('express');
const Case = require('../models/Case');
const Hearing = require('../models/Hearing');
const { Notification } = require('../models/index');
const { protect, authorize } = require('../middleware/auth');
const S = require('../feature1/service');
const { JudgeSchedulePreference, JudgeLeave, ScheduleProposal } = require('./models');

const router = express.Router();
router.use(protect, authorize('judge'));

const wrap = fn => async (req, res, next) => {
  try { await fn(req, res); } catch (e) { next(e); }
};

function fail(message, code = 400) {
  const err = new Error(message);
  err.status = code;
  throw err;
}

function isoDate(d) {
  if (!d) return '';
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

function sessionTime(session, customTime) {
  if (customTime && String(customTime).trim()) return String(customTime).trim();
  return session === 'AFTERNOON' ? '02:30 PM' : '10:30 AM';
}

function expandLeaveDates(leaves) {
  const set = new Set();
  for (const l of leaves) {
    if (l.status !== 'Recorded') continue;
    const start = new Date(`${l.from_date}T00:00:00Z`);
    const end = new Date(`${l.to_date}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      set.add(d.toISOString().slice(0, 10));
      if (set.size > 365) break;
    }
  }
  return [...set].sort();
}

async function callScheduler(endpoint, payload) {
  const url = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8001';
  if (!process.env.ML_SERVICE_SECRET) fail('Configure ML_SERVICE_SECRET', 503);
  try {
    const r = await fetch(url + endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Secret': process.env.ML_SERVICE_SECRET,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) {
      const txt = await r.text();
      throw new Error(`Scheduler error (${r.status}): ${txt}`);
    }
    return await r.json();
  } catch (e) {
    if (e.status) throw e;
    fail('CP-SAT scheduling service unavailable. Start the Python service and retry.', 503);
  }
}

async function getJudgeContext(judgeId) {
  let prefs = await JudgeSchedulePreference.findOne({ judge_id: judgeId }).lean();
  if (!prefs) {
    prefs = (await JudgeSchedulePreference.create({ judge_id: judgeId })).toObject();
  }
  const leaves = await JudgeLeave.find({ judge_id: judgeId, status: 'Recorded' }).sort({ from_date: 1 }).lean();
  const leaveDates = expandLeaveDates(leaves);
  const cases = await Case.find({
    judge_id: judgeId,
    status: { $nin: ['Closed', 'Judgment Delivered', 'DISPOSED'] },
  }).sort({ createdAt: -1 }).lean();

  const hearings = await Hearing.find({ judge_id: judgeId })
    .populate('case_id', 'case_number title priority status case_type citizen_id lawyer_id')
    .sort({ scheduled_date: 1 })
    .lean();

  const existingHearingsPayload = hearings
    .filter(h => h.status === 'Scheduled')
    .map(h => ({
      hearing_id: String(h._id),
      case_id: String(h.case_id?._id || h.case_id),
      scheduled_date: isoDate(h.scheduled_date),
      session: h.session || (String(h.start_time || '').includes('PM') ? 'AFTERNOON' : 'MORNING'),
      start_time: h.start_time,
      status: h.status,
    }));

  return { prefs, leaves, leaveDates, cases, hearings, existingHearingsPayload };
}

async function notifyParties(c, title, message, type) {
  for (const uid of [c.citizen_id, c.lawyer_id]) {
    if (!uid) continue;
    try {
      await Notification.create({ user_id: uid, title, message, type, related_case: c._id });
    } catch (_) {}
  }
}

// GET /api/schedule/workspace
router.get('/workspace', wrap(async (req, res) => {
  const { prefs, leaves, leaveDates, cases, hearings } = await getJudgeContext(req.user._id);
  const allLeaves = await JudgeLeave.find({ judge_id: req.user._id }).sort({ createdAt: -1 }).lean();
  const drafts = await ScheduleProposal.find({ judge_id: req.user._id, status: 'DRAFT' }).sort({ createdAt: -1 }).lean();
  const historyProposals = await ScheduleProposal.find({ judge_id: req.user._id, status: 'CONFIRMED' }).sort({ confirmed_at: -1 }).limit(15).lean();
  res.json({
    success: true,
    data: {
      preferences: prefs,
      leaves: allLeaves,
      leave_dates: leaveDates,
      cases,
      hearings,
      drafts,
      confirmed_history: historyProposals,
    },
  });
}));

// PUT /api/schedule/preferences
router.put('/preferences', wrap(async (req, res) => {
  const allowed = [
    'working_hours', 'working_days', 'preferred_days', 'preferred_sessions',
    'max_hearings_per_day', 'max_hearings_per_session',
    'unavailable_dates', 'unavailable_sessions', 'court_holidays',
  ];
  const update = {};
  for (const k of allowed) {
    if (k in req.body) update[k] = req.body[k];
  }
  const prefs = await JudgeSchedulePreference.findOneAndUpdate(
    { judge_id: req.user._id },
    { $set: update },
    { upsert: true, new: true, runValidators: true }
  );
  res.json({ success: true, data: prefs });
}));

// POST /api/schedule/leave — direct leave recording (no separate approval required)
router.post('/leave', wrap(async (req, res) => {
  const { from_date, to_date, reason, auto_reschedule } = req.body;
  const from = isoDate(from_date);
  const to = isoDate(to_date || from_date);
  if (!from || !to || from > to) fail('Provide a valid leave date range (from_date <= to_date)');
  if (!String(reason || '').trim()) fail('Leave reason is required');

  const leave = await JudgeLeave.create({
    judge_id: req.user._id,
    from_date: from,
    to_date: to,
    reason: String(reason).trim(),
    status: 'Recorded',
  });

  const { prefs, leaveDates, hearings, existingHearingsPayload } = await getJudgeContext(req.user._id);
  const affected = hearings.filter(h => {
    const ds = isoDate(h.scheduled_date);
    return h.status === 'Scheduled' && ds >= from && ds <= to;
  });

  if (affected.length) {
    leave.affected_hearing_ids = affected.map(h => h._id);
    await leave.save();
  }

  let proposal = null;
  if (auto_reschedule !== false && affected.length > 0) {
    const horizonStart = isoDate(req.body.horizon_start) || from;
    const tasks = affected.map(h => ({
      task_id: String(h._id),
      hearing_id: String(h._id),
      case_id: String(h.case_id?._id || h.case_id),
      case_number: h.case_id?.case_number || '',
      title: h.case_id?.title || 'Scheduled Hearing',
      stage: h.stage || 'Hearing',
      urgency: h.case_id?.priority || 'Normal',
      original_date: isoDate(h.scheduled_date),
      original_session: h.session || 'MORNING',
      earliest_date: from,
      statutory_deadline: h.statutory_deadline ? isoDate(h.statutory_deadline) : null,
      fixed_order_date: h.fixed_order_date ? isoDate(h.fixed_order_date) : null,
    }));

    const solved = await callScheduler('/schedule/optimize', {
      horizon_start: horizonStart,
      horizon_days: Number(req.body.horizon_days || 28),
      preferences: prefs,
      leave_dates: leaveDates,
      court_holidays: prefs.court_holidays || [],
      existing_hearings: existingHearingsPayload,
      tasks,
    });

    proposal = await ScheduleProposal.create({
      proposal_id: crypto.randomUUID(),
      judge_id: req.user._id,
      mode: 'LEAVE_RESCHEDULE',
      status: 'DRAFT',
      horizon_start: horizonStart,
      horizon_days: Number(req.body.horizon_days || 28),
      solver_status: solved.status,
      formula: solved.formula,
      costs: solved.costs,
      items: solved.proposed.map(p => ({ ...p, edited_by_judge: false })),
      flagged: solved.flagged || [],
    });
  }

  res.status(201).json({
    success: true,
    data: {
      leave,
      affected_count: affected.length,
      proposal,
    },
  });
}));

// PATCH /api/schedule/leave/:id/cancel
router.patch('/leave/:id/cancel', wrap(async (req, res) => {
  const leave = await JudgeLeave.findOne({ _id: req.params.id, judge_id: req.user._id });
  if (!leave) fail('Leave record not found', 404);
  leave.status = 'Cancelled';
  await leave.save();
  res.json({ success: true, data: leave });
}));

// POST /api/schedule/generate — CP-SAT automatic schedule proposal
router.post('/generate', wrap(async (req, res) => {
  const { prefs, leaveDates, cases, existingHearingsPayload } = await getJudgeContext(req.user._id);
  const horizonStart = isoDate(req.body.horizon_start) || isoDate(new Date());
  const horizonDays = Math.min(60, Math.max(1, Number(req.body.horizon_days || 28)));

  let requestedTasks = Array.isArray(req.body.tasks) && req.body.tasks.length ? req.body.tasks : null;
  const caseMap = new Map(cases.map(c => [String(c._id), c]));

  if (!requestedTasks) {
    // Auto-select assigned active cases that do not currently have an upcoming Scheduled hearing
    const scheduledCaseIds = new Set(existingHearingsPayload.map(h => h.case_id));
    const targetCases = cases.filter(c => !scheduledCaseIds.has(String(c._id)));
    requestedTasks = targetCases.map(c => ({
      case_id: String(c._id),
      stage: c.hearings_completed > 0 ? 'Arguments / Evidence' : 'First Hearing',
      earliest_date: horizonStart,
      urgency: c.priority || 'Normal',
    }));
  }

  if (!requestedTasks.length) {
    fail('No unscheduled active cases selected for automatic scheduling', 400);
  }

  const tasks = requestedTasks.map((t, idx) => {
    const c = caseMap.get(String(t.case_id));
    if (!c) fail('Case not found or not assigned to your account', 404);
    return {
      task_id: t.task_id || `${c._id}_${idx}`,
      case_id: String(c._id),
      case_number: c.case_number || '',
      title: c.title,
      stage: t.stage || 'Hearing',
      urgency: t.urgency || c.priority || 'Normal',
      earliest_date: isoDate(t.earliest_date) || horizonStart,
      statutory_deadline: t.statutory_deadline ? isoDate(t.statutory_deadline) : null,
      fixed_order_date: t.fixed_order_date ? isoDate(t.fixed_order_date) : null,
    };
  });

  const solved = await callScheduler('/schedule/optimize', {
    horizon_start: horizonStart,
    horizon_days: horizonDays,
    preferences: prefs,
    leave_dates: leaveDates,
    court_holidays: prefs.court_holidays || [],
    existing_hearings: existingHearingsPayload,
    tasks,
  });

  const proposal = await ScheduleProposal.create({
    proposal_id: crypto.randomUUID(),
    judge_id: req.user._id,
    mode: 'AUTO_SCHEDULE',
    status: 'DRAFT',
    horizon_start: horizonStart,
    horizon_days: horizonDays,
    solver_status: solved.status,
    formula: solved.formula,
    costs: solved.costs,
    items: solved.proposed.map(p => ({ ...p, edited_by_judge: false })),
    flagged: solved.flagged || [],
  });

  res.status(201).json({ success: true, data: proposal });
}));

// POST /api/schedule/reschedule-affected — CP-SAT intelligent rescheduling
router.post('/reschedule-affected', wrap(async (req, res) => {
  const { prefs, leaveDates, hearings, existingHearingsPayload } = await getJudgeContext(req.user._id);
  const horizonStart = isoDate(req.body.horizon_start) || isoDate(new Date());
  const horizonDays = Math.min(60, Math.max(1, Number(req.body.horizon_days || 28)));
  const leaveSet = new Set(leaveDates);
  const holidaySet = new Set(prefs.court_holidays || []);
  const unavailSet = new Set(prefs.unavailable_dates || []);

  const targetIds = Array.isArray(req.body.hearing_ids) && req.body.hearing_ids.length
    ? new Set(req.body.hearing_ids.map(String))
    : null;

  const affected = hearings.filter(h => {
    if (h.status !== 'Scheduled') return false;
    if (targetIds) return targetIds.has(String(h._id));
    const ds = isoDate(h.scheduled_date);
    return leaveSet.has(ds) || holidaySet.has(ds) || unavailSet.has(ds);
  });

  if (!affected.length) fail('No conflicting or selected scheduled hearings require rescheduling', 400);

  const tasks = affected.map(h => ({
    task_id: String(h._id),
    hearing_id: String(h._id),
    case_id: String(h.case_id?._id || h.case_id),
    case_number: h.case_id?.case_number || '',
    title: h.case_id?.title || 'Hearing',
    stage: h.stage || 'Hearing',
    urgency: h.case_id?.priority || 'Normal',
    original_date: isoDate(h.scheduled_date),
    original_session: h.session || 'MORNING',
    earliest_date: horizonStart,
    statutory_deadline: h.statutory_deadline ? isoDate(h.statutory_deadline) : null,
    fixed_order_date: h.fixed_order_date ? isoDate(h.fixed_order_date) : null,
  }));

  const solved = await callScheduler('/schedule/optimize', {
    horizon_start: horizonStart,
    horizon_days: horizonDays,
    preferences: prefs,
    leave_dates: leaveDates,
    court_holidays: prefs.court_holidays || [],
    existing_hearings: existingHearingsPayload,
    tasks,
  });

  const proposal = await ScheduleProposal.create({
    proposal_id: crypto.randomUUID(),
    judge_id: req.user._id,
    mode: 'LEAVE_RESCHEDULE',
    status: 'DRAFT',
    horizon_start: horizonStart,
    horizon_days: horizonDays,
    solver_status: solved.status,
    formula: solved.formula,
    costs: solved.costs,
    items: solved.proposed.map(p => ({ ...p, edited_by_judge: false })),
    flagged: solved.flagged || [],
  });

  res.status(201).json({ success: true, data: proposal });
}));

// POST /api/schedule/validate — validate edits before confirmation
router.post('/validate', wrap(async (req, res) => {
  const { prefs, leaveDates, existingHearingsPayload } = await getJudgeContext(req.user._id);
  const validation = await callScheduler('/schedule/validate', {
    preferences: prefs,
    leave_dates: leaveDates,
    court_holidays: prefs.court_holidays || [],
    existing_hearings: existingHearingsPayload,
    edits: Array.isArray(req.body.edits) ? req.body.edits : [],
  });
  res.json({ success: true, data: validation });
}));

// PATCH /api/schedule/proposals/:proposalId — judge edits proposed schedule items
router.patch('/proposals/:proposalId', wrap(async (req, res) => {
  const proposal = await ScheduleProposal.findOne({
    proposal_id: req.params.proposalId,
    judge_id: req.user._id,
    status: 'DRAFT',
  });
  if (!proposal) fail('Draft schedule proposal not found', 404);

  const editsById = new Map((req.body.items || []).map(x => [String(x.item_id), x]));
  const updatedItems = [];

  for (const item of proposal.items) {
    const patch = editsById.get(String(item.item_id));
    if (patch?.remove === true) continue;
    if (patch) {
      const nextDate = isoDate(patch.scheduled_date) || item.scheduled_date;
      const nextSess = ['MORNING', 'AFTERNOON'].includes(patch.session) ? patch.session : item.session;
      const changed = nextDate !== item.scheduled_date || nextSess !== item.session;
      updatedItems.push({
        ...item.toObject(),
        scheduled_date: nextDate,
        session: nextSess,
        start_time: sessionTime(nextSess, patch.start_time),
        notes: patch.notes !== undefined ? patch.notes : item.notes,
        edited_by_judge: item.edited_by_judge || changed,
        edit_reason: patch.edit_reason || item.edit_reason || (changed ? 'Modified by judge' : undefined),
        action: changed ? 'EDITED' : item.action,
      });
    } else {
      updatedItems.push(item.toObject());
    }
  }

  const { prefs, leaveDates, existingHearingsPayload } = await getJudgeContext(req.user._id);
  const validation = await callScheduler('/schedule/validate', {
    preferences: prefs,
    leave_dates: leaveDates,
    court_holidays: prefs.court_holidays || [],
    existing_hearings: existingHearingsPayload,
    edits: updatedItems,
  });

  proposal.items = updatedItems;
  await proposal.save();

  res.json({ success: true, data: { proposal, validation } });
}));

// POST /api/schedule/proposals/:proposalId/confirm — validate hard constraints, update hearings, notify
router.post('/proposals/:proposalId/confirm', wrap(async (req, res) => {
  const proposal = await ScheduleProposal.findOne({
    proposal_id: req.params.proposalId,
    judge_id: req.user._id,
    status: 'DRAFT',
  });
  if (!proposal) fail('Draft schedule proposal not found', 404);
  if (!proposal.items.length) fail('Proposal has no hearing items to confirm');

  const { prefs, leaveDates, existingHearingsPayload } = await getJudgeContext(req.user._id);
  const validation = await callScheduler('/schedule/validate', {
    preferences: prefs,
    leave_dates: leaveDates,
    court_holidays: prefs.court_holidays || [],
    existing_hearings: existingHearingsPayload,
    edits: proposal.items.map(i => i.toObject()),
  });

  if (!validation.valid) {
    return res.status(409).json({
      success: false,
      message: 'Schedule has unresolved hard conflicts. Edit conflicting dates before confirming.',
      validation,
    });
  }

  const confirmReason = String(req.body.reason || '').trim() || 'Authorized judge confirmed optimized schedule';
  const updatedHearings = [];

  for (const item of proposal.items) {
    const c = await Case.findOne({ _id: item.case_id, judge_id: req.user._id });
    if (!c) continue;
    const targetDate = new Date(`${item.scheduled_date}T00:00:00.000Z`);

    if (item.hearing_id) {
      const h = await Hearing.findOne({ _id: item.hearing_id, judge_id: req.user._id });
      if (!h) continue;
      const prevDate = h.scheduled_date;
      const prevSess = h.session;
      h.scheduled_date = targetDate;
      h.session = item.session;
      h.start_time = item.start_time || sessionTime(item.session);
      h.source = 'AUTO_CP_SAT';
      h.proposal_id = proposal.proposal_id;
      if (item.notes) h.notes = item.notes;
      h.history.push({
        action: item.edited_by_judge ? 'EDITED_AND_RESCHEDULED' : 'AUTO_RESCHEDULED',
        previous_date: prevDate,
        new_date: targetDate,
        previous_session: prevSess,
        new_session: item.session,
        reason: item.edit_reason || confirmReason,
        actor_id: req.user._id,
      });
      await h.save();
      updatedHearings.push(h);

      c.next_hearing = targetDate;
      await c.save();
      await notifyParties(
        c,
        'Hearing Rescheduled',
        `Hearing for case ${c.case_number || c.title} moved to ${item.scheduled_date} (${h.start_time}). Reason: ${item.edit_reason || confirmReason}`,
        'postponement'
      );
    } else {
      const h = await Hearing.create({
        case_id: c._id,
        judge_id: req.user._id,
        court: req.user.court || c.court,
        scheduled_date: targetDate,
        session: item.session,
        start_time: item.start_time || sessionTime(item.session),
        stage: item.stage || 'Hearing',
        source: 'AUTO_CP_SAT',
        proposal_id: proposal.proposal_id,
        statutory_deadline: item.statutory_deadline ? new Date(`${item.statutory_deadline}T00:00:00.000Z`) : undefined,
        fixed_order_date: item.fixed_order_date ? new Date(`${item.fixed_order_date}T00:00:00.000Z`) : undefined,
        notes: item.notes || (item.edited_by_judge ? 'Judge-edited CP-SAT schedule' : 'CP-SAT scheduled hearing'),
        history: [{
          action: item.edited_by_judge ? 'AUTO_PROPOSED_AND_EDITED' : 'AUTO_SCHEDULED',
          new_date: targetDate,
          new_session: item.session,
          reason: item.edit_reason || confirmReason,
          actor_id: req.user._id,
        }],
      });
      updatedHearings.push(h);

      c.total_hearings += 1;
      if (!c.next_hearing || targetDate < c.next_hearing) c.next_hearing = targetDate;
      if (['ALLOCATED', 'IN_PROGRESS', 'Court Accepted', 'Scheduled', 'Ongoing'].includes(c.status)) {
        S.transition(c, c.source === 'SYNTHETIC' ? 'IN_PROGRESS' : 'Scheduled', req.user, confirmReason);
      }
      await c.save();
      await notifyParties(
        c,
        'Hearing Scheduled',
        `A hearing for case ${c.case_number || c.title} is confirmed on ${item.scheduled_date} at ${h.start_time}.`,
        'hearing'
      );
    }
  }

  proposal.status = 'CONFIRMED';
  proposal.confirmed_at = new Date();
  proposal.confirm_reason = confirmReason;
  await proposal.save();

  res.json({ success: true, data: { proposal, hearings: updatedHearings } });
}));

// DELETE /api/schedule/proposals/:proposalId — discard draft proposal
router.delete('/proposals/:proposalId', wrap(async (req, res) => {
  const proposal = await ScheduleProposal.findOneAndUpdate(
    { proposal_id: req.params.proposalId, judge_id: req.user._id, status: 'DRAFT' },
    { $set: { status: 'DISCARDED' } },
    { new: true }
  );
  if (!proposal) fail('Draft schedule proposal not found', 404);
  res.json({ success: true, data: proposal });
}));

// PATCH /api/schedule/hearings/:hearingId — edit an existing scheduled hearing with conflict validation
router.patch('/hearings/:hearingId', wrap(async (req, res) => {
  const h = await Hearing.findOne({ _id: req.params.hearingId, judge_id: req.user._id });
  if (!h) fail('Hearing not found', 404);
  if (h.status !== 'Scheduled') fail('Only active Scheduled hearings can be modified', 409);

  const nextDateStr = isoDate(req.body.scheduled_date) || isoDate(h.scheduled_date);
  const nextSession = ['MORNING', 'AFTERNOON'].includes(req.body.session)
    ? req.body.session
    : (h.session || 'MORNING');
  const nextTime = sessionTime(nextSession, req.body.start_time);
  const reason = String(req.body.reason || '').trim() || 'Modified by judge';

  const { prefs, leaveDates, existingHearingsPayload } = await getJudgeContext(req.user._id);
  const validation = await callScheduler('/schedule/validate', {
    preferences: prefs,
    leave_dates: leaveDates,
    court_holidays: prefs.court_holidays || [],
    existing_hearings: existingHearingsPayload,
    edits: [{
      item_id: String(h._id),
      hearing_id: String(h._id),
      case_id: String(h.case_id),
      scheduled_date: nextDateStr,
      session: nextSession,
      start_time: nextTime,
      statutory_deadline: h.statutory_deadline ? isoDate(h.statutory_deadline) : null,
      fixed_order_date: h.fixed_order_date ? isoDate(h.fixed_order_date) : null,
    }],
  });

  if (!validation.valid) {
    return res.status(409).json({
      success: false,
      message: validation.items[0]?.conflicts?.join('; ') || 'Hearing edit conflicts with court constraints',
      validation,
    });
  }

  const prevDate = h.scheduled_date;
  const prevSession = h.session;
  h.scheduled_date = new Date(`${nextDateStr}T00:00:00.000Z`);
  h.session = nextSession;
  h.start_time = nextTime;
  if (req.body.notes !== undefined) h.notes = req.body.notes;
  if (req.body.stage !== undefined) h.stage = req.body.stage;
  h.history.push({
    action: 'MANUAL_EDIT',
    previous_date: prevDate,
    new_date: h.scheduled_date,
    previous_session: prevSession,
    new_session: nextSession,
    reason,
    actor_id: req.user._id,
  });
  await h.save();

  const c = await Case.findById(h.case_id);
  if (c) {
    c.next_hearing = h.scheduled_date;
    await c.save();
    await notifyParties(
      c,
      'Hearing Schedule Updated',
      `Hearing for case ${c.case_number || c.title} updated to ${nextDateStr} (${nextTime}). Reason: ${reason}`,
      'hearing'
    );
  }

  res.json({ success: true, data: { hearing: h, validation } });
}));

module.exports = router;
