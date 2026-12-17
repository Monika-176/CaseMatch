const crypto = require('crypto');
const express = require('express');
const Case = require('../models/Case');
const Hearing = require('../models/Hearing');
const { protect, authorize } = require('../middleware/auth');
const { JudgeSchedulePreference, JudgeLeave, ScheduleProposal } = require('../feature2/models');
const { PriorityPolicy, PriorityAudit } = require('./models');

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
  return Number.isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 10);
}

async function callEngine(endpoint, payload) {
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
      throw new Error(`Priority/scheduler service error (${r.status}): ${txt}`);
    }
    return await r.json();
  } catch (e) {
    if (e.status) throw e;
    fail('Python priority & scheduling service unavailable. Start the Python service and retry.', 503);
  }
}

async function getPolicyAndCases(judgeId) {
  let policy = await PriorityPolicy.findOne({ judge_id: judgeId }).lean();
  if (!policy) {
    policy = (await PriorityPolicy.create({ judge_id: judgeId })).toObject();
  }
  const cases = await Case.find({
    judge_id: judgeId,
    status: { $nin: ['Closed', 'Judgment Delivered', 'DISPOSED'] },
  }).sort({ filed_date: 1, createdAt: 1 }).lean();
  return { policy, cases };
}

function toEngineCases(cases) {
  return cases.map(c => ({
    _id: String(c._id),
    case_id: String(c._id),
    case_number: c.case_number || '',
    title: c.title,
    priority: c.priority || 'Normal',
    priority_profile: c.priority_profile || {},
    filed_date: isoDate(c.filed_date || c.createdAt),
    createdAt: isoDate(c.createdAt),
  }));
}

// GET /api/priority/policy — returns current policy + evaluated ranking
router.get('/policy', wrap(async (req, res) => {
  const { policy, cases } = await getPolicyAndCases(req.user._id);
  const evaluation = await callEngine('/priority/evaluate', {
    reference_date: isoDate(req.query.reference_date) || isoDate(new Date()),
    policy,
    cases: toEngineCases(cases),
  });
  const audits = await PriorityAudit.find({ judge_id: req.user._id })
    .sort({ recorded_at: -1 })
    .limit(10)
    .lean();

  res.json({
    success: true,
    data: {
      policy,
      cases,
      evaluation,
      audits,
    },
  });
}));

// PUT /api/priority/policy — update configurable weights, aging, and category points
router.put('/policy', wrap(async (req, res) => {
  const allowed = ['weights', 'aging', 'enabled_categories', 'category_points', 'policy_note'];
  const update = {};
  for (const k of allowed) {
    if (k in req.body) update[k] = req.body[k];
  }
  const policy = await PriorityPolicy.findOneAndUpdate(
    { judge_id: req.user._id },
    { $set: update },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  await PriorityAudit.create({
    judge_id: req.user._id,
    action: 'POLICY_UPDATED',
    details: update,
  });

  const cases = await Case.find({
    judge_id: req.user._id,
    status: { $nin: ['Closed', 'Judgment Delivered', 'DISPOSED'] },
  }).lean();
  const evaluation = await callEngine('/priority/evaluate', {
    reference_date: isoDate(new Date()),
    policy,
    cases: toEngineCases(cases),
  });

  res.json({ success: true, data: { policy, evaluation } });
}));

// PATCH /api/priority/cases/:caseId — verify/update priority categories & accessibility accommodations
router.patch('/cases/:caseId', wrap(async (req, res) => {
  const c = await Case.findOne({ _id: req.params.caseId, judge_id: req.user._id });
  if (!c) fail('Case not found or outside your assigned docket', 404);

  const profileFields = [
    'senior_citizen_verified',
    'age_years',
    'disability_verified',
    'accessibility_accommodations',
    'statutory_urgency',
    'custody_matter',
    'special_direction_ref',
    'verified_by_court',
    'notes',
  ];
  const nextProfile = { ...(c.priority_profile ? c.priority_profile.toObject?.() || c.priority_profile : {}) };
  for (const k of profileFields) {
    if (k in req.body) nextProfile[k] = req.body[k];
  }
  c.priority_profile = nextProfile;

  if (req.body.priority && ['Normal', 'Senior Citizen', 'Differently-Abled', 'Emergency'].includes(req.body.priority)) {
    c.priority = req.body.priority;
  } else if (nextProfile.statutory_urgency || nextProfile.custody_matter) {
    c.priority = 'Emergency';
  } else if (nextProfile.disability_verified) {
    c.priority = 'Differently-Abled';
  } else if (nextProfile.senior_citizen_verified) {
    c.priority = 'Senior Citizen';
  }

  await c.save();
  await PriorityAudit.create({
    judge_id: req.user._id,
    action: 'CASE_PRIORITY_VERIFIED',
    case_id: c._id,
    details: nextProfile,
  });

  res.json({ success: true, data: c });
}));

// POST /api/priority/evaluate — evaluate ranking (with optional per-case deadline/fixed-order inputs)
router.post('/evaluate', wrap(async (req, res) => {
  const { policy, cases } = await getPolicyAndCases(req.user._id);
  const overrides = new Map((req.body.cases || []).map(x => [String(x.case_id), x]));
  const merged = toEngineCases(cases).map(c => ({
    ...c,
    ...(overrides.get(c.case_id) || {}),
  }));

  const evaluation = await callEngine('/priority/evaluate', {
    reference_date: isoDate(req.body.reference_date) || isoDate(new Date()),
    policy: req.body.policy || policy,
    cases: merged,
  });

  res.json({ success: true, data: evaluation });
}));

// POST /api/priority/schedule — evaluate policy priorities & run OR-Tools CP-SAT scheduler
router.post('/schedule', wrap(async (req, res) => {
  const { policy, cases } = await getPolicyAndCases(req.user._id);
  const horizonStart = isoDate(req.body.horizon_start) || isoDate(new Date());
  const horizonDays = Math.min(60, Math.max(1, Number(req.body.horizon_days || 28)));

  let prefs = await JudgeSchedulePreference.findOne({ judge_id: req.user._id }).lean();
  if (!prefs) prefs = (await JudgeSchedulePreference.create({ judge_id: req.user._id })).toObject();

  const leaves = await JudgeLeave.find({ judge_id: req.user._id, status: 'Recorded' }).lean();
  const leaveDates = [];
  for (const l of leaves) {
    const s = new Date(`${l.from_date}T00:00:00Z`);
    const e = new Date(`${l.to_date}T00:00:00Z`);
    for (let d = new Date(s); d <= e; d.setUTCDate(d.getUTCDate() + 1)) {
      leaveDates.push(d.toISOString().slice(0, 10));
    }
  }

  const hearings = await Hearing.find({ judge_id: req.user._id, status: 'Scheduled' }).lean();
  const scheduledCaseIds = new Set(hearings.map(h => String(h.case_id)));

  const requestedIds = Array.isArray(req.body.case_ids) && req.body.case_ids.length
    ? new Set(req.body.case_ids.map(String))
    : null;
  const targetCases = cases.filter(c => (requestedIds ? requestedIds.has(String(c._id)) : !scheduledCaseIds.has(String(c._id))));
  if (!targetCases.length) fail('No unscheduled active cases available for policy-based scheduling');

  const evaluation = await callEngine('/priority/evaluate', {
    reference_date: horizonStart,
    policy,
    cases: toEngineCases(targetCases),
  });

  const weightMap = new Map(evaluation.ranked_cases.map(r => [r.case_id, r]));
  const overrides = new Map((req.body.overrides || []).map(x => [String(x.case_id), x]));

  const tasks = targetCases.map((c, idx) => {
    const cid = String(c._id);
    const ev = weightMap.get(cid);
    const ov = overrides.get(cid) || {};
    return {
      task_id: `${cid}_${idx}`,
      case_id: cid,
      case_number: c.case_number || '',
      title: c.title,
      stage: ov.stage || (ev?.categories?.length ? ev.categories.join(', ') : 'First Hearing'),
      urgency: ev?.tier === 'HIGH_PRIORITY' ? 'Emergency' : (c.priority || 'Normal'),
      priority_weight: ev?.cpsat_delay_weight || 1,
      earliest_date: isoDate(ov.earliest_date) || horizonStart,
      statutory_deadline: ov.statutory_deadline ? isoDate(ov.statutory_deadline) : null,
      fixed_order_date: ov.fixed_order_date ? isoDate(ov.fixed_order_date) : null,
    };
  });

  const existingPayload = hearings.map(h => ({
    hearing_id: String(h._id),
    case_id: String(h.case_id),
    scheduled_date: isoDate(h.scheduled_date),
    session: h.session || 'MORNING',
    start_time: h.start_time,
    status: h.status,
  }));

  const solved = await callEngine('/schedule/optimize', {
    horizon_start: horizonStart,
    horizon_days: horizonDays,
    preferences: prefs,
    leave_dates: leaveDates,
    court_holidays: prefs.court_holidays || [],
    existing_hearings: existingPayload,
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

  await PriorityAudit.create({
    judge_id: req.user._id,
    action: 'POLICY_SCHEDULE_GENERATED',
    details: { proposal_id: proposal.proposal_id, cases_count: tasks.length },
  });

  res.status(201).json({ success: true, data: { evaluation, proposal } });
}));

module.exports = router;
