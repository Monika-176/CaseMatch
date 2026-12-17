const crypto = require('crypto');
const express = require('express');
const Case = require('../models/Case');
const Hearing = require('../models/Hearing');
const { protect, authorize } = require('../middleware/auth');
const { DailyProceedingSource, DailyCaseSummary, DailyCourtReport } = require('./models');
const { ensureFeature6Seeded } = require('./seed');

const router = express.Router();
router.use(protect, authorize('judge'));

const wrap = fn => async (req, res, next) => {
  try {
    await ensureFeature6Seeded();
    await fn(req, res);
  } catch (e) {
    next(e);
  }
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

async function callSummarizer(endpoint, payload) {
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
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) {
      const txt = await r.text();
      throw new Error(`Summarization service error (${r.status}): ${txt}`);
    }
    return await r.json();
  } catch (e) {
    if (e.status) throw e;
    fail('Python summarization service unavailable. Start the Python service and retry.', 503);
  }
}

// GET /api/daily-summaries/workspace?date=YYYY-MM-DD
router.get('/workspace', wrap(async (req, res) => {
  const targetDate = isoDate(req.query.date) || '2026-11-29';

  const seededProceedings = await DailyProceedingSource.find({
    $or: [{ judge_id: null }, { judge_id: { $exists: false } }, { judge_id: req.user._id }],
  }).sort({ hearing_date: -1, case_number: 1 }).lean();

  const judgeHearings = await Hearing.find({ judge_id: req.user._id })
    .populate('case_id', 'case_number title status next_hearing')
    .sort({ scheduled_date: -1 })
    .lean();

  const availableDatesSet = new Set(seededProceedings.map(p => p.hearing_date));
  for (const h of judgeHearings) {
    const ds = isoDate(h.scheduled_date);
    if (ds) availableDatesSet.add(ds);
  }

  const proceedingsForDate = [
    ...seededProceedings.filter(p => p.hearing_date === targetDate),
    ...judgeHearings
      .filter(h => isoDate(h.scheduled_date) === targetDate)
      .map(h => ({
        proceeding_id: `HEAR-${h._id}`,
        case_id: h.case_id?._id,
        case_number: h.case_id?.case_number || String(h.case_id?._id || ''),
        case_title: h.case_id?.title || 'Assigned Hearing',
        hearing_date: targetDate,
        case_stage: h.stage || 'Hearing',
        case_status: h.case_id?.status || h.status,
        next_hearing: isoDate(h.case_id?.next_hearing || h.rescheduled_to),
        hearing_notes: h.notes || '',
        court_order: h.outcome || '',
        transcript_excerpt: h.postpone_reason || '',
      })),
  ];

  const summaries = await DailyCaseSummary.find({
    judge_id: req.user._id,
    hearing_date: targetDate,
  }).sort({ createdAt: -1 }).lean();

  const report = await DailyCourtReport.findOne({
    judge_id: req.user._id,
    report_date: targetDate,
  }).sort({ createdAt: -1 }).lean();

  const verifiedCount = await DailyCaseSummary.countDocuments({
    judge_id: req.user._id,
    status: 'VERIFIED',
  });

  res.json({
    success: true,
    data: {
      date: targetDate,
      available_dates: [...availableDatesSet].sort().reverse(),
      proceedings: proceedingsForDate,
      summaries,
      report,
      total_verified_count: verifiedCount,
    },
  });
}));

// POST /api/daily-summaries/generate — summarize a single proceeding/case or all proceedings for a date
router.post('/generate', wrap(async (req, res) => {
  const {
    proceeding_id,
    case_number,
    case_title,
    hearing_date,
    case_stage,
    case_status,
    next_hearing,
    hearing_notes,
    court_order,
    transcript_excerpt,
    attachments,
    summarize_all_for_date,
    disable_llm,
  } = req.body;

  const targetDate = isoDate(hearing_date) || '2026-11-29';

  // Batch summarize all source proceedings for the chosen date
  if (summarize_all_for_date) {
    const seeded = await DailyProceedingSource.find({
      hearing_date: targetDate,
      $or: [{ judge_id: null }, { judge_id: { $exists: false } }, { judge_id: req.user._id }],
    }).lean();

    const judgeHearings = await Hearing.find({ judge_id: req.user._id })
      .populate('case_id', 'case_number title status next_hearing')
      .lean();

    const combined = [
      ...seeded,
      ...judgeHearings
        .filter(h => isoDate(h.scheduled_date) === targetDate)
        .map(h => ({
          proceeding_id: `HEAR-${h._id}`,
          case_id: h.case_id?._id,
          case_number: h.case_id?.case_number || String(h.case_id?._id || ''),
          case_title: h.case_id?.title || 'Assigned Hearing',
          hearing_date: targetDate,
          case_stage: h.stage || 'Hearing',
          case_status: h.case_id?.status || h.status,
          next_hearing: isoDate(h.case_id?.next_hearing),
          hearing_notes: h.notes || '',
          court_order: h.outcome || '',
          transcript_excerpt: '',
        })),
    ];

    if (!combined.length) fail(`No proceedings or hearing records found on ${targetDate}`, 404);

    const created = [];
    for (const p of combined) {
      const sources = [];
      if (p.hearing_notes) sources.push({ source_id: `${p.proceeding_id}:NOTES`, source_type: 'Hearing Notes', title: 'Court Hearing Notes', text: p.hearing_notes });
      if (p.court_order) sources.push({ source_id: `${p.proceeding_id}:ORDER`, source_type: 'Court Order', title: 'Daily Court Order', text: p.court_order });
      if (p.transcript_excerpt) sources.push({ source_id: `${p.proceeding_id}:TRANSCRIPT`, source_type: 'Transcript', title: 'Proceeding Transcript', text: p.transcript_excerpt });

      const solved = await callSummarizer('/summarize/case', {
        case_number: p.case_number,
        hearing_date: p.hearing_date,
        case_stage: p.case_stage,
        case_status: p.case_status,
        next_hearing: p.next_hearing || '',
        sources,
        disable_llm: Boolean(disable_llm),
      });

      const doc = await DailyCaseSummary.create({
        summary_id: crypto.randomUUID(),
        judge_id: req.user._id,
        case_id: p.case_id,
        proceeding_id: p.proceeding_id,
        case_number: solved.case_number,
        case_title: p.case_title,
        hearing_date: solved.hearing_date,
        case_stage: solved.case_stage,
        proceedings: solved.proceedings,
        arguments: solved.arguments,
        court_directions: solved.court_directions,
        case_status: solved.case_status,
        next_hearing: solved.next_hearing,
        source_records: solved.source_refs || [],
        generation_method: solved.generation_method,
        status: 'DRAFT',
      });
      created.push(doc);
    }
    return res.status(201).json({ success: true, data: created });
  }

  // Single proceeding / custom uploaded documents summarization
  let base = null;
  if (proceeding_id) {
    base = await DailyProceedingSource.findOne({ proceeding_id }).lean();
  }

  const finalCaseNo = String(case_number || base?.case_number || '').trim();
  if (!finalCaseNo) fail('Case number is required to generate a proceeding summary');

  const sources = [];
  const notesText = hearing_notes !== undefined ? hearing_notes : base?.hearing_notes;
  const orderText = court_order !== undefined ? court_order : base?.court_order;
  const transText = transcript_excerpt !== undefined ? transcript_excerpt : base?.transcript_excerpt;

  if (String(notesText || '').trim()) {
    sources.push({ source_id: `${proceeding_id || finalCaseNo}:NOTES`, source_type: 'Hearing Notes', title: 'Court Hearing Notes', text: String(notesText).trim() });
  }
  if (String(orderText || '').trim()) {
    sources.push({ source_id: `${proceeding_id || finalCaseNo}:ORDER`, source_type: 'Court Order', title: 'Daily Court Order', text: String(orderText).trim() });
  }
  if (String(transText || '').trim()) {
    sources.push({ source_id: `${proceeding_id || finalCaseNo}:TRANSCRIPT`, source_type: 'Transcript', title: 'Proceeding Transcript', text: String(transText).trim() });
  }

  const extractedAttachments = [];
  if (Array.isArray(attachments)) {
    for (const att of attachments) {
      if (!att?.filename || !att?.content_base64) continue;
      const ext = await callSummarizer('/summarize/extract', {
        filename: att.filename,
        mimetype: att.mimetype || '',
        content_base64: att.content_base64,
      });
      extractedAttachments.push({ filename: ext.filename, method: ext.method, pages: ext.pages });
      if (ext.text && ext.text.trim()) {
        sources.push({
          source_id: `ATT-${crypto.randomUUID().slice(0, 8)}`,
          source_type: `Extracted Document (${ext.method})`,
          title: ext.filename,
          text: ext.text.trim(),
        });
      }
    }
  }

  if (!sources.length) fail('Supply hearing notes, a court order, transcript, or PDF/text attachment to summarize');

  const solved = await callSummarizer('/summarize/case', {
    case_number: finalCaseNo,
    hearing_date: targetDate,
    case_stage: case_stage || base?.case_stage || '',
    case_status: case_status || base?.case_status || '',
    next_hearing: next_hearing || base?.next_hearing || '',
    sources,
    disable_llm: Boolean(disable_llm),
  });

  const saved = await DailyCaseSummary.create({
    summary_id: crypto.randomUUID(),
    judge_id: req.user._id,
    case_id: base?.case_id,
    proceeding_id: proceeding_id || undefined,
    case_number: solved.case_number,
    case_title: case_title || base?.case_title || finalCaseNo,
    hearing_date: solved.hearing_date,
    case_stage: solved.case_stage,
    proceedings: solved.proceedings,
    arguments: solved.arguments,
    court_directions: solved.court_directions,
    case_status: solved.case_status,
    next_hearing: solved.next_hearing,
    source_records: solved.source_refs || [],
    extracted_attachments: extractedAttachments,
    generation_method: solved.generation_method,
    status: 'DRAFT',
  });

  res.status(201).json({ success: true, data: saved });
}));

// PATCH /api/daily-summaries/:summaryId — judge edits summary before verification
router.patch('/:summaryId', wrap(async (req, res) => {
  const s = await DailyCaseSummary.findOne({ summary_id: req.params.summaryId, judge_id: req.user._id });
  if (!s) fail('Daily summary not found', 404);

  const editable = ['case_stage', 'proceedings', 'arguments', 'court_directions', 'case_status', 'next_hearing'];
  for (const k of editable) {
    if (typeof req.body[k] === 'string') s[k] = req.body[k].trim() || 'Unavailable';
  }
  s.edited_by_judge = true;
  await s.save();
  res.json({ success: true, data: s });
}));

// POST /api/daily-summaries/:summaryId/verify — human verification required
router.post('/:summaryId/verify', wrap(async (req, res) => {
  const s = await DailyCaseSummary.findOne({ summary_id: req.params.summaryId, judge_id: req.user._id });
  if (!s) fail('Daily summary not found', 404);

  s.status = 'VERIFIED';
  s.verified_by = req.user._id;
  s.verified_at = new Date();
  s.verification_note = String(req.body.verification_note || '').trim() || 'Verified against source court records';
  await s.save();
  res.json({ success: true, data: s });
}));

// GET /api/daily-summaries/search?q=...&date=...&status=...
router.get('/search', wrap(async (req, res) => {
  const { q = '', date = '', status = 'VERIFIED' } = req.query;
  const filter = { judge_id: req.user._id };
  if (status && status !== 'ALL') filter.status = status;
  if (date) filter.hearing_date = isoDate(date);

  let results = await DailyCaseSummary.find(filter).sort({ hearing_date: -1, updatedAt: -1 }).lean();
  const needle = String(q).trim().toLowerCase();
  if (needle) {
    results = results.filter(s =>
      [s.case_number, s.case_title, s.case_stage, s.proceedings, s.arguments, s.court_directions, s.case_status]
        .some(v => String(v || '').toLowerCase().includes(needle))
    );
  }
  res.json({ success: true, data: results });
}));

// POST /api/daily-summaries/report — generate consolidated daily court report
router.post('/report', wrap(async (req, res) => {
  const reportDate = isoDate(req.body.report_date) || '2026-11-29';
  const summaries = await DailyCaseSummary.find({
    judge_id: req.user._id,
    hearing_date: reportDate,
  }).sort({ case_number: 1 }).lean();

  if (!summaries.length) fail(`Generate at least one summary for ${reportDate} before building the daily report`, 400);

  const built = await callSummarizer('/summarize/daily-report', {
    report_date: reportDate,
    court_name: req.user.court || 'District & Sessions Court, Chennai',
    summaries,
  });

  const allVerified = summaries.every(s => s.status === 'VERIFIED');
  const report = await DailyCourtReport.findOneAndUpdate(
    { judge_id: req.user._id, report_date: reportDate },
    {
      $setOnInsert: { report_id: crypto.randomUUID(), judge_id: req.user._id, report_date: reportDate },
      $set: {
        court_name: built.court_name,
        summary_ids: summaries.map(s => s.summary_id),
        total_cases: built.total_cases,
        verified_count: built.verified_count,
        draft_count: built.draft_count,
        report_text: built.report_text,
        status: allVerified ? 'VERIFIED' : 'DRAFT',
      },
    },
    { upsert: true, new: true }
  ).lean();

  res.status(201).json({ success: true, data: report });
}));

// GET /api/daily-summaries/report/:reportId/download
router.get('/report/:reportId/download', wrap(async (req, res) => {
  const report = await DailyCourtReport.findOne({ report_id: req.params.reportId, judge_id: req.user._id }).lean();
  if (!report) fail('Daily report not found', 404);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Disposition', `attachment; filename="Daily_Court_Report_${report.report_date}.txt"`);
  res.type('text/plain; charset=utf-8').send(report.report_text);
}));

module.exports = router;
