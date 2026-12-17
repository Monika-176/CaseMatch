import React, { useEffect, useState } from 'react';
import { Panel, Badge, Modal, Spinner, fmt } from '../components/UI';
import api from '../utils/api';
import './Feature2.css';

const CASE_PROMPTS = [
  'A tenant refuses to vacate a rented property after the rental agreement expires, despite receiving a legal notice from the property owner.',
  'An adjoining plot owner constructed a compound wall encroaching upon a shared access strip, blocking ingress and egress contrary to registered sale deeds.',
  'A cheque issued towards repayment of a documented business loan was dishonoured for insufficient funds, and the drawer failed to pay within 15 days of receiving the statutory demand notice.',
  'Night-time unlawful entry into a locked residential house resulting in theft of gold ornaments later recovered under a seizure mahazar with independent witnesses.',
];

export default function SimilarCasesPage() {
  const [description, setDescription] = useState('');
  const [promptIndex, setPromptIndex] = useState(0);
  const [metadata, setMetadata] = useState({ categories: [], locations: [], statuses: [], total_judgments: 0 });
  const [filters, setFilters] = useState({ case_category: '', court_location: '', legal_status: '', provision: '' });
  const [result, setResult] = useState(null);
  const [viewingJudgment, setViewingJudgment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/precedents/metadata').then((r) => setMetadata(r.data.data || {})).catch(() => {});
  }, []);

  const runSearch = async (textToSearch = description, activeFilters = filters) => {
    const clean = String(textToSearch || '').trim();
    if (!clean) {
      setError('Enter the current case description to retrieve similar cases.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const payload = { description: clean };
      if (activeFilters.case_category) payload.case_category = activeFilters.case_category;
      if (activeFilters.court_location) payload.court_location = activeFilters.court_location;
      if (activeFilters.legal_status) payload.legal_status = activeFilters.legal_status;
      if (activeFilters.provision.trim()) payload.provision = activeFilters.provision.trim();
      const r = await api.post('/precedents/search', payload);
      setResult(r.data.data);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to retrieve similar cases');
    } finally {
      setLoading(false);
    }
  };

  const handleUseData = async () => {
    const nextText = CASE_PROMPTS[promptIndex % CASE_PROMPTS.length];
    setPromptIndex((i) => (i + 1) % CASE_PROMPTS.length);
    setDescription(nextText);
    const clearedFilters = { case_category: '', court_location: '', legal_status: '', provision: '' };
    setFilters(clearedFilters);
    await runSearch(nextText, clearedFilters);
  };

  const openJudgmentCopy = async (caseNumber) => {
    setError('');
    try {
      const r = await api.get(`/precedents/${encodeURIComponent(caseNumber)}/judgment`);
      setViewingJudgment(r.data.data);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to load original judgment copy');
    }
  };

  const downloadJudgmentCopy = async (item) => {
    setError('');
    try {
      const r = await api.get(`/precedents/${encodeURIComponent(item.case_number)}/download`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.file_name || `Judgment_${item.case_number}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to download judgment copy');
    }
  };

  return (
    <div className="gap-y">
      {viewingJudgment && (
        <Modal title={`Original Judgment — ${viewingJudgment.case_number}`} onClose={() => setViewingJudgment(null)}>
          <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 10 }}>
            <div><strong>{viewingJudgment.case_title}</strong></div>
            <div>{viewingJudgment.court_name} · {viewingJudgment.court_location}</div>
            <div>Judgment Date: {fmt(viewingJudgment.judgment_date)} · Status: {viewingJudgment.legal_status}</div>
          </div>
          <pre
            style={{
              whiteSpace: 'pre-wrap',
              fontFamily: 'inherit',
              fontSize: 13,
              lineHeight: 1.6,
              padding: 12,
              borderRadius: 'var(--radius)',
              background: 'var(--bg3)',
              border: '1px solid var(--border)',
              maxHeight: 340,
              overflowY: 'auto',
              marginBottom: 12,
            }}
          >
            {viewingJudgment.judgment_copy_text}
          </pre>
          <div className="flex-row">
            <button type="button" className="btn btn-gold" onClick={() => downloadJudgmentCopy(viewingJudgment)}>
              Download Judgment Copy
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setViewingJudgment(null)}>
              Close
            </button>
          </div>
        </Modal>
      )}

      <Panel title="AI-Assisted Similar Case and Judgment Retrieval">
        <p className="text-muted" style={{ marginBottom: 12 }}>
          Hybrid retrieval combining legal keyword matching (BM25), contextual vector similarity, and legal metadata filtering across {metadata.total_judgments || 12} indexed court judgments.
        </p>

        {error && <div role="alert" className="f2-alert is-error">{error}</div>}

        <div className="gap-y">
          <div className="form-group">
            <label htmlFor="precedent-desc" className="form-label">Current Case Description</label>
            <textarea
              id="precedent-desc"
              className="form-textarea"
              style={{ minHeight: 100 }}
              placeholder="Enter facts, legal issues, and statutory context of the current case…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="f2-grid-2">
            <div className="form-group">
              <label htmlFor="prec-cat" className="form-label">Case Category (optional)</label>
              <select
                id="prec-cat"
                className="form-select"
                value={filters.case_category}
                onChange={(e) => setFilters((f) => ({ ...f, case_category: e.target.value }))}
              >
                <option value="">All categories</option>
                {(metadata.categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="prec-loc" className="form-label">Court Location (optional)</label>
              <select
                id="prec-loc"
                className="form-select"
                value={filters.court_location}
                onChange={(e) => setFilters((f) => ({ ...f, court_location: e.target.value }))}
              >
                <option value="">All locations</option>
                {(metadata.locations || []).map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="prec-status" className="form-label">Legal / Appeal Status (optional)</label>
              <select
                id="prec-status"
                className="form-select"
                value={filters.legal_status}
                onChange={(e) => setFilters((f) => ({ ...f, legal_status: e.target.value }))}
              >
                <option value="">All legal statuses</option>
                {(metadata.statuses || []).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="prec-prov" className="form-label">Applicable Law / Section Filter (optional)</label>
              <input
                id="prec-prov"
                className="form-input"
                placeholder="e.g. Section 106, Section 138, IPC 457"
                value={filters.provision}
                onChange={(e) => setFilters((f) => ({ ...f, provision: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex-row">
            <button type="button" className="btn btn-gold" onClick={() => runSearch()} disabled={loading}>
              {loading ? 'Searching…' : 'Retrieve Similar Cases'}
            </button>
            <button type="button" className="btn btn-outline" onClick={handleUseData} disabled={loading}>
              Use Data
            </button>
          </div>
        </div>
      </Panel>

      {loading && <Spinner />}

      {result && (
        <Panel
          title={`Recommended Similar Cases (${result.results?.length || 0})`}
          actions={<Badge type="blue">{result.engine}</Badge>}
        >
          <div className="f2-alert is-warn">
            {result.judicial_notice}
          </div>

          {result.summary && (
            <div className="f2-alert is-ok" style={{ marginBottom: 14 }}>
              {result.summary}
            </div>
          )}

          {!result.results?.length ? (
            <p className="text-muted">No matching previously decided cases found for this query and metadata filter.</p>
          ) : (
            <div className="gap-y">
              {result.results.map((item) => (
                <div key={item.case_number} className="crime-card">
                  <div className="crime-header">
                    <div>
                      <div className="crime-title">Case {item.case_number} — {item.case_title}</div>
                      <div className="crime-meta">
                        {item.court_name} · {item.court_location} · Judgment Date: {fmt(item.judgment_date)}
                      </div>
                    </div>
                    <div className="flex-row">
                      <Badge type="gold">{item.similarity_score}% match</Badge>
                      <Badge type="blue">{item.legal_status}</Badge>
                    </div>
                  </div>

                  <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 8 }}>
                    <strong>Case Description:</strong> {item.case_description}
                  </div>

                  <div style={{ fontSize: 13, marginTop: 6 }}>
                    <strong>Legal Provisions:</strong> {item.legal_provisions}
                  </div>

                  <div className="crime-judgment" style={{ marginTop: 8 }}>
                    <div><strong>Judgment:</strong> {item.judgment}</div>
                    <div style={{ marginTop: 6 }}><strong>Judicial Reasoning:</strong> {item.judicial_reasoning}</div>
                  </div>

                  <div className="flex-between" style={{ marginTop: 10, flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ fontSize: 12, color: 'var(--text3)' }}>
                      Hybrid scores — BM25: {item.bm25_component} · Contextual: {item.semantic_component}
                      {item.matched_terms?.length > 0 && ` · Matched terms: ${item.matched_terms.join(', ')}`}
                    </div>
                    <div className="flex-row">
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => openJudgmentCopy(item.case_number)}>
                        View Judgment Copy
                      </button>
                      <button type="button" className="btn btn-gold btn-sm" onClick={() => downloadJudgmentCopy(item)}>
                        Download Judgment Copy
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
