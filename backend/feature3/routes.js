const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { CriminalAntecedentRecord, CriminalCaseDocument, RetrievalAuditLog } = require('./models');
const { ensureFeature3Seeded } = require('./seed');

const router = express.Router();
router.use(protect, authorize('judge'));

const wrap = fn => async (req, res, next) => {
  try {
    await ensureFeature3Seeded();
    await fn(req, res);
  } catch (e) {
    next(e);
  }
};

function normalizeAadhaar(raw) {
  const digits = String(raw || '').replace(/[\s-]+/g, '');
  if (!/^\d{12}$/.test(digits)) {
    const err = new Error('Enter a valid 12-digit Aadhaar card number');
    err.status = 400;
    throw err;
  }
  return digits;
}

function maskAadhaar(aadhaar) {
  return `XXXX-XXXX-${aadhaar.slice(-4)}`;
}

async function rankWithPython(query, docs) {
  const url = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8001';
  const secret = process.env.ML_SERVICE_SECRET;
  if (!query || !query.trim() || !secret || !docs.length) return null;
  try {
    const r = await fetch(`${url}/retrieval/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Service-Secret': secret },
      body: JSON.stringify({ query, documents: docs }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    const body = await r.json();
    return Array.isArray(body.results) ? body.results : null;
  } catch (_) {
    return null;
  }
}

// GET /api/criminal-history/reference-ids — quick directory of indexed Aadhaar records
router.get('/reference-ids', wrap(async (req, res) => {
  const records = await CriminalAntecedentRecord.find({})
    .select('aadhaar person_name convictions non_conviction_cases')
    .sort({ person_name: 1 })
    .lean();
  const counts = await CriminalCaseDocument.aggregate([
    { $group: { _id: '$aadhaar', count: { $sum: 1 } } },
  ]);
  const docCountMap = new Map(counts.map(c => [c._id, c.count]));
  res.json({
    success: true,
    data: records.map(r => ({
      aadhaar: r.aadhaar,
      person_name: r.person_name,
      conviction_count: r.convictions?.length || 0,
      other_case_count: r.non_conviction_cases?.length || 0,
      document_count: docCountMap.get(r.aadhaar) || 0,
    })),
  });
}));

// 3.1 GET /api/criminal-history/convictions?aadhaar=XXXXXXXXXXXX
router.get('/convictions', wrap(async (req, res) => {
  const aadhaar = normalizeAadhaar(req.query.aadhaar);
  const record = await CriminalAntecedentRecord.findOne({ aadhaar }).lean();

  await RetrievalAuditLog.create({
    judge_id: req.user._id,
    aadhaar_masked: maskAadhaar(aadhaar),
    subfeature: 'CONVICTION_HISTORY',
    query_summary: `Chronological antecedent retrieval for ${maskAadhaar(aadhaar)}`,
  });

  if (!record) {
    return res.json({
      success: true,
      data: {
        found: false,
        aadhaar,
        aadhaar_masked: maskAadhaar(aadhaar),
        person_name: null,
        convictions: [],
        non_conviction_count: 0,
        judicial_notice: 'Previous convictions must not automatically establish guilt in a new case.',
      },
    });
  }

  const convictions = [...(record.convictions || [])].sort(
    (a, b) => new Date(a.judgment_date) - new Date(b.judgment_date)
  );

  res.json({
    success: true,
    data: {
      found: true,
      aadhaar: record.aadhaar,
      aadhaar_masked: maskAadhaar(record.aadhaar),
      person_name: record.person_name,
      father_or_spouse_name: record.father_or_spouse_name,
      date_of_birth: record.date_of_birth,
      address: record.address,
      convictions,
      non_conviction_count: (record.non_conviction_cases || []).length,
      judicial_notice: 'Verified previous convictions are displayed in chronological order. FIRs, pending cases, and acquittals are excluded from conviction history. Previous convictions must not automatically establish guilt in a new case.',
    },
  });
}));

// 3.1 PATCH /api/criminal-history/convictions/:aadhaar/:recordId — reflect appeal/sentence updates
router.patch('/convictions/:aadhaar/:recordId', wrap(async (req, res) => {
  const aadhaar = normalizeAadhaar(req.params.aadhaar);
  const record = await CriminalAntecedentRecord.findOne({ aadhaar });
  if (!record) return res.status(404).json({ success: false, message: 'Person record not found' });

  const item = record.convictions.find(c => c.record_id === req.params.recordId);
  if (!item) return res.status(404).json({ success: false, message: 'Conviction record not found' });

  const allowedStatuses = ['Final / No Appeal Filed', 'Appeal Dismissed', 'Appeal Pending', 'Sentence Modified', 'Conviction Overturned'];
  if (req.body.appeal_status && allowedStatuses.includes(req.body.appeal_status)) {
    item.appeal_status = req.body.appeal_status;
  }
  if (typeof req.body.punishment === 'string' && req.body.punishment.trim()) {
    item.punishment = req.body.punishment.trim();
  }
  if (typeof req.body.judgment_details === 'string' && req.body.judgment_details.trim()) {
    item.judgment_details = req.body.judgment_details.trim();
  }
  if (typeof req.body.updated_note === 'string') {
    item.updated_note = req.body.updated_note.trim();
  }
  item.last_updated_at = new Date();
  await record.save();

  await RetrievalAuditLog.create({
    judge_id: req.user._id,
    aadhaar_masked: maskAadhaar(aadhaar),
    subfeature: 'CONVICTION_UPDATE',
    query_summary: `Updated ${item.case_number} (${item.appeal_status})`,
  });

  res.json({ success: true, data: item });
}));

// 3.2 GET /api/criminal-history/documents?aadhaar=XXXXXXXXXXXX&q=...&docType=...&legalStatus=...
router.get('/documents', wrap(async (req, res) => {
  const aadhaar = normalizeAadhaar(req.query.aadhaar);
  const { q = '', docType = '', legalStatus = '' } = req.query;

  const filter = { aadhaar };
  if (docType) filter.document_type = docType;
  if (legalStatus) filter.legal_status = legalStatus;

  const record = await CriminalAntecedentRecord.findOne({ aadhaar }).lean();
  let docs = await CriminalCaseDocument.find(filter)
    .sort({ case_number: 1, document_date: -1 })
    .lean();

  let searchMode = 'METADATA';
  if (String(q).trim()) {
    const ranked = await rankWithPython(String(q), docs);
    if (ranked) {
      docs = ranked.filter(d => d.relevance_score > 0);
      searchMode = 'NLP_TFIDF';
    } else {
      const needle = String(q).trim().toLowerCase();
      docs = docs.filter(d =>
        [d.case_number, d.case_title, d.document_type, d.legal_status, d.summary, d.content_text, ...(d.keywords || [])]
          .some(v => String(v || '').toLowerCase().includes(needle))
      );
      searchMode = 'KEYWORD';
    }
  }

  await RetrievalAuditLog.create({
    judge_id: req.user._id,
    aadhaar_masked: maskAadhaar(aadhaar),
    subfeature: 'DOCUMENT_RETRIEVAL',
    query_summary: `Retrieved ${docs.length} document(s) (${searchMode}${q ? `: "${q}"` : ''})`,
  });

  const nonConvictionCases = [...(record?.non_conviction_cases || [])].sort(
    (a, b) => new Date(b.case_date) - new Date(a.case_date)
  );

  res.json({
    success: true,
    data: {
      aadhaar,
      aadhaar_masked: maskAadhaar(aadhaar),
      person_name: record?.person_name || null,
      search_mode: searchMode,
      documents: docs,
      non_conviction_cases: nonConvictionCases,
    },
  });
}));

// GET /api/criminal-history/documents/:documentId — inline document retrieval
router.get('/documents/:documentId', wrap(async (req, res) => {
  const doc = await CriminalCaseDocument.findOne({ document_id: req.params.documentId }).lean();
  if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

  await RetrievalAuditLog.create({
    judge_id: req.user._id,
    aadhaar_masked: maskAadhaar(doc.aadhaar),
    subfeature: 'DOCUMENT_VIEW',
    query_summary: `Viewed ${doc.document_type} (${doc.case_number})`,
  });

  res.json({ success: true, data: doc });
}));

// GET /api/criminal-history/documents/:documentId/download — original document download
router.get('/documents/:documentId/download', wrap(async (req, res) => {
  const doc = await CriminalCaseDocument.findOne({ document_id: req.params.documentId }).lean();
  if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

  await RetrievalAuditLog.create({
    judge_id: req.user._id,
    aadhaar_masked: maskAadhaar(doc.aadhaar),
    subfeature: 'DOCUMENT_DOWNLOAD',
    query_summary: `Downloaded ${doc.file_name} (${doc.case_number})`,
  });

  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Disposition', `attachment; filename="${doc.file_name}"`);
  res.type('text/plain; charset=utf-8').send(doc.content_text);
}));

// GET /api/criminal-history/audit
router.get('/audit', wrap(async (req, res) => {
  const logs = await RetrievalAuditLog.find({ judge_id: req.user._id })
    .sort({ accessed_at: -1 })
    .limit(20)
    .lean();
  res.json({ success: true, data: logs });
}));

module.exports = router;
