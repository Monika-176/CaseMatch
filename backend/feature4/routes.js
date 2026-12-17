const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { PrecedentJudgment, PrecedentSearchAudit } = require('./models');
const { ensureFeature4Seeded } = require('./seed');

const router = express.Router();
router.use(protect, authorize('judge'));

const wrap = fn => async (req, res, next) => {
  try {
    await ensureFeature4Seeded();
    await fn(req, res);
  } catch (e) {
    next(e);
  }
};

async function runHybridSearch(description, precedents, filters, topK) {
  const url = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8001';
  const secret = process.env.ML_SERVICE_SECRET;
  if (!secret) {
    const err = new Error('Configure ML_SERVICE_SECRET');
    err.status = 503;
    throw err;
  }
  const r = await fetch(`${url}/precedents/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Service-Secret': secret },
    body: JSON.stringify({
      description,
      precedents: precedents.map(p => ({
        case_number: p.case_number,
        case_title: p.case_title,
        case_category: p.case_category,
        case_description: p.case_description,
        court_name: p.court_name,
        court_location: p.court_location,
        judgment_date: p.judgment_date ? new Date(p.judgment_date).toISOString().slice(0, 10) : '',
        legal_provisions: p.legal_provisions,
        judgment: p.judgment,
        judicial_reasoning: p.judicial_reasoning,
        legal_status: p.legal_status,
        file_name: p.file_name,
        keywords: p.keywords || [],
      })),
      filters: filters || {},
      top_k: topK || 6,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const txt = await r.text();
    const err = new Error(`Hybrid search engine error (${r.status}): ${txt}`);
    err.status = 502;
    throw err;
  }
  return r.json();
}

// GET /api/precedents/metadata — available categories, locations, legal statuses
router.get('/metadata', wrap(async (req, res) => {
  const all = await PrecedentJudgment.find({})
    .select('case_category court_location legal_status')
    .lean();
  const categories = [...new Set(all.map(x => x.case_category))].sort();
  const locations = [...new Set(all.map(x => x.court_location.split(',')[0].trim()))].sort();
  const statuses = [...new Set(all.map(x => x.legal_status))].sort();
  res.json({ success: true, data: { categories, locations, statuses, total_judgments: all.length } });
}));

// POST /api/precedents/search — Hybrid BM25 + semantic retrieval + metadata filtering
router.post('/search', wrap(async (req, res) => {
  const description = String(req.body.description || '').trim();
  if (!description) {
    return res.status(400).json({ success: false, message: 'Enter the current case description to retrieve similar precedents.' });
  }

  const filters = {};
  if (req.body.case_category) filters.case_category = String(req.body.case_category);
  if (req.body.court_location) filters.court_location = String(req.body.court_location);
  if (req.body.legal_status) filters.legal_status = String(req.body.legal_status);
  if (req.body.provision) filters.provision = String(req.body.provision);

  const precedents = await PrecedentJudgment.find({}).lean();
  let result;
  try {
    result = await runHybridSearch(description, precedents, filters, Number(req.body.top_k || 6));
  } catch (e) {
    if (e.status) throw e;
    const err = new Error('Hybrid retrieval service unavailable. Start the Python service and retry.');
    err.status = 503;
    throw err;
  }

  await PrecedentSearchAudit.create({
    judge_id: req.user._id,
    description_snippet: description.slice(0, 180),
    filters,
    result_count: result.matched_count || 0,
  });

  res.json({
    success: true,
    data: {
      ...result,
      judicial_notice: 'CaseMatch retrieves previously decided judgments for legal reference; it does not predict or generate the judgment for the current case. The judge independently evaluates evidence, applicable laws, and relevance.',
    },
  });
}));

// GET /api/precedents/:caseNumber/judgment — inline original judgment copy
router.get('/:caseNumber/judgment', wrap(async (req, res) => {
  const p = await PrecedentJudgment.findOne({ case_number: req.params.caseNumber }).lean();
  if (!p) return res.status(404).json({ success: false, message: 'Precedent judgment not found' });
  res.json({ success: true, data: p });
}));

// GET /api/precedents/:caseNumber/download — download original judgment copy
router.get('/:caseNumber/download', wrap(async (req, res) => {
  const p = await PrecedentJudgment.findOne({ case_number: req.params.caseNumber }).lean();
  if (!p) return res.status(404).json({ success: false, message: 'Precedent judgment not found' });
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Disposition', `attachment; filename="${p.file_name}"`);
  res.type('text/plain; charset=utf-8').send(p.judgment_copy_text);
}));

module.exports = router;
