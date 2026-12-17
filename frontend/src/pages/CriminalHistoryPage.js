import React, { useEffect, useState } from 'react';
import { Panel, Badge, Modal, Spinner, fmt } from '../components/UI';
import api from '../utils/api';
import './Feature2.css';

const DOC_TYPES = [
  'FIR Copy',
  'Charge Sheet',
  'Police Investigation Report',
  'Evidence Document',
  'Bail Order',
  'Court Order',
  'Judgment Copy',
  'Appeal Document',
];

const LEGAL_STATUSES = ['Convicted', 'Appeal Pending', 'Pending Trial', 'Acquitted', 'FIR Registered'];

const APPEAL_STATUSES = [
  'Final / No Appeal Filed',
  'Appeal Dismissed',
  'Appeal Pending',
  'Sentence Modified',
  'Conviction Overturned',
];

function appealBadgeType(status) {
  if (status === 'Conviction Overturned') return 'green';
  if (status === 'Appeal Pending' || status === 'Sentence Modified') return 'amber';
  return 'red';
}

function docStatusBadgeType(status) {
  if (status === 'Convicted') return 'red';
  if (status === 'Acquitted') return 'green';
  if (status === 'Appeal Pending' || status === 'Pending Trial') return 'amber';
  return 'blue';
}

export default function CriminalHistoryPage() {
  const [tab, setTab] = useState('convictions');
  const [aadhaar, setAadhaar] = useState('');
  const [refIds, setRefIds] = useState([]);
  const [orderAsc, setOrderAsc] = useState(true);

  // 3.1 Convictions state
  const [convictionResult, setConvictionResult] = useState(null);
  const [editingConviction, setEditingConviction] = useState(null);
  const [editForm, setEditForm] = useState({ appeal_status: '', punishment: '', updated_note: '' });

  // 3.2 Documents state
  const [docQuery, setDocQuery] = useState('');
  const [docType, setDocType] = useState('');
  const [legalStatus, setLegalStatus] = useState('');
  const [docResult, setDocResult] = useState(null);
  const [viewingDoc, setViewingDoc] = useState(null);

  // Audit & shared UI state
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadMeta = async () => {
    try {
      const [refs, audit] = await Promise.all([
        api.get('/criminal-history/reference-ids'),
        api.get('/criminal-history/audit'),
      ]);
      setRefIds(refs.data.data || []);
      setAuditLogs(audit.data.data || []);
    } catch (_) {}
  };

  useEffect(() => {
    loadMeta();
  }, []);

  const searchConvictions = async (targetAadhaar = aadhaar) => {
    const clean = String(targetAadhaar || '').trim();
    if (!clean) {
      setError('Enter a 12-digit Aadhaar card number to retrieve conviction history.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const r = await api.get(`/criminal-history/convictions?aadhaar=${encodeURIComponent(clean)}`);
      setConvictionResult(r.data.data);
      loadMeta();
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to retrieve conviction records');
    } finally {
      setLoading(false);
    }
  };

  const searchDocuments = async (targetAadhaar = aadhaar) => {
    const clean = String(targetAadhaar || '').trim();
    if (!clean) {
      setError('Enter a 12-digit Aadhaar card number to retrieve criminal case documents.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ aadhaar: clean });
      if (docQuery.trim()) params.set('q', docQuery.trim());
      if (docType) params.set('docType', docType);
      if (legalStatus) params.set('legalStatus', legalStatus);
      const r = await api.get(`/criminal-history/documents?${params.toString()}`);
      setDocResult(r.data.data);
      loadMeta();
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to retrieve criminal case documents');
    } finally {
      setLoading(false);
    }
  };

  const openDocument = async (documentId) => {
    setError('');
    try {
      const r = await api.get(`/criminal-history/documents/${encodeURIComponent(documentId)}`);
      setViewingDoc(r.data.data);
      loadMeta();
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to open document');
    }
  };

  const downloadDocument = async (doc) => {
    setError('');
    try {
      const r = await api.get(`/criminal-history/documents/${encodeURIComponent(doc.document_id)}/download`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.file_name || `${doc.document_id}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      loadMeta();
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to download document');
    }
  };

  const saveConvictionUpdate = async (e) => {
    e.preventDefault();
    if (!editingConviction || !convictionResult) return;
    setLoading(true);
    setError('');
    try {
      await api.patch(
        `/criminal-history/convictions/${encodeURIComponent(convictionResult.aadhaar)}/${encodeURIComponent(editingConviction.record_id)}`,
        editForm
      );
      setEditingConviction(null);
      await searchConvictions(convictionResult.aadhaar);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update conviction record');
      setLoading(false);
    }
  };

  const selectAadhaar = (num) => {
    setAadhaar(num);
    if (tab === 'convictions') searchConvictions(num);
    else searchDocuments(num);
  };

  const displayedConvictions = convictionResult?.convictions
    ? (orderAsc ? convictionResult.convictions : [...convictionResult.convictions].reverse())
    : [];

  return (
    <div className="gap-y">
      {viewingDoc && (
        <Modal title={`${viewingDoc.document_type} — ${viewingDoc.case_number}`} onClose={() => setViewingDoc(null)}>
          <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 10 }}>
            <div><strong>Case:</strong> {viewingDoc.case_title}</div>
            <div><strong>Issuing Authority:</strong> {viewingDoc.issuing_authority}</div>
            <div><strong>Date:</strong> {fmt(viewingDoc.document_date)} · <strong>Status:</strong> {viewingDoc.legal_status}</div>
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
            {viewingDoc.content_text}
          </pre>
          <div className="flex-row">
            <button type="button" className="btn btn-gold" onClick={() => downloadDocument(viewingDoc)}>
              Download Document
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setViewingDoc(null)}>
              Close
            </button>
          </div>
        </Modal>
      )}

      {editingConviction && (
        <Modal title={`Update Record — ${editingConviction.case_number}`} onClose={() => setEditingConviction(null)}>
          <form onSubmit={saveConvictionUpdate} className="gap-y">
            <div className="form-group">
              <label htmlFor="conv-appeal-status" className="form-label">Appeal Status</label>
              <select
                id="conv-appeal-status"
                className="form-select"
                value={editForm.appeal_status}
                onChange={(e) => setEditForm((f) => ({ ...f, appeal_status: e.target.value }))}
              >
                {APPEAL_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="conv-punishment" className="form-label">Punishment / Sentence</label>
              <input
                id="conv-punishment"
                className="form-input"
                value={editForm.punishment}
                onChange={(e) => setEditForm((f) => ({ ...f, punishment: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label htmlFor="conv-update-note" className="form-label">Modification / Appellate Order Note</label>
              <input
                id="conv-update-note"
                className="form-input"
                placeholder="Order reference or modification summary"
                value={editForm.updated_note}
                onChange={(e) => setEditForm((f) => ({ ...f, updated_note: e.target.value }))}
              />
            </div>
            <div className="flex-row">
              <button type="submit" className="btn btn-gold" disabled={loading}>Save Update</button>
              <button type="button" className="btn btn-outline" onClick={() => setEditingConviction(null)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      <Panel title="AI-Assisted Criminal History and Legal Document Retrieval">
        <p className="text-muted" style={{ marginBottom: 12 }}>
          Authorized judicial lookup using Aadhaar card identification. Retrieve chronological previous convictions separately from FIRs, pending trials, acquittals, and associated criminal case documents.
        </p>

        <div className="f2-tabs" role="tablist" aria-label="Criminal history retrieval modes">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'convictions'}
            className={`btn ${tab === 'convictions' ? 'btn-gold' : 'btn-outline'}`}
            onClick={() => setTab('convictions')}
          >
            3.1 Previous Conviction History
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'documents'}
            className={`btn ${tab === 'documents' ? 'btn-gold' : 'btn-outline'}`}
            onClick={() => setTab('documents')}
          >
            3.2 Criminal Case Document Retrieval
          </button>
        </div>

        {refIds.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 6 }}>
              Indexed Sample Records (click Aadhaar to retrieve):
            </div>
            <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
              {refIds.map((r) => (
                <button
                  key={r.aadhaar}
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => selectAadhaar(r.aadhaar)}
                >
                  {r.aadhaar} · {r.person_name} ({r.conviction_count} convictions, {r.document_count} docs)
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <div role="alert" className="f2-alert is-error">{error}</div>}

        {tab === 'convictions' ? (
          <div className="input-group">
            <input
              aria-label="Aadhaar card number"
              className="form-input"
              placeholder="Enter 12-digit Aadhaar card number (e.g. 432156789012)"
              value={aadhaar}
              onChange={(e) => setAadhaar(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && searchConvictions()}
            />
            <button type="button" className="btn btn-gold" onClick={() => searchConvictions()} disabled={loading}>
              {loading ? 'Retrieving…' : 'Retrieve Conviction History'}
            </button>
          </div>
        ) : (
          <div className="gap-y">
            <div className="f2-grid-2">
              <div className="form-group">
                <label htmlFor="doc-aadhaar" className="form-label">Aadhaar Card Number *</label>
                <input
                  id="doc-aadhaar"
                  className="form-input"
                  placeholder="Enter 12-digit Aadhaar card number"
                  value={aadhaar}
                  onChange={(e) => setAadhaar(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchDocuments()}
                />
              </div>
              <div className="form-group">
                <label htmlFor="doc-nlp-query" className="form-label">Document / NLP Search Query (optional)</label>
                <input
                  id="doc-nlp-query"
                  className="form-input"
                  placeholder="e.g. gold bangles theft, bail order, rash driving"
                  value={docQuery}
                  onChange={(e) => setDocQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchDocuments()}
                />
              </div>
              <div className="form-group">
                <label htmlFor="doc-type-filter" className="form-label">Document Type</label>
                <select id="doc-type-filter" className="form-select" value={docType} onChange={(e) => setDocType(e.target.value)}>
                  <option value="">All document types</option>
                  {DOC_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="doc-status-filter" className="form-label">Legal Status</label>
                <select id="doc-status-filter" className="form-select" value={legalStatus} onChange={(e) => setLegalStatus(e.target.value)}>
                  <option value="">All legal statuses</option>
                  {LEGAL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div>
              <button type="button" className="btn btn-gold" onClick={() => searchDocuments()} disabled={loading}>
                {loading ? 'Retrieving…' : 'Retrieve Case Documents'}
              </button>
            </div>
          </div>
        )}
      </Panel>

      {loading && <Spinner />}

      {tab === 'convictions' && convictionResult && (
        <Panel
          title={`Verified Previous Convictions — ${convictionResult.person_name || convictionResult.aadhaar_masked}`}
          actions={
            <div className="flex-row">
              <Badge type={displayedConvictions.length ? 'red' : 'green'}>
                {displayedConvictions.length} Verified Conviction{displayedConvictions.length === 1 ? '' : 's'}
              </Badge>
              {displayedConvictions.length > 1 && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setOrderAsc((v) => !v)}>
                  Order: {orderAsc ? 'Chronological (Oldest First)' : 'Reverse Chronological'}
                </button>
              )}
            </div>
          }
        >
          <div className="f2-alert is-warn">
            {convictionResult.judicial_notice}
            {convictionResult.non_conviction_count > 0 && (
              <> ({convictionResult.non_conviction_count} pending/FIR/acquittal matter(s) excluded from convictions — view them in Document Retrieval.)</>
            )}
          </div>

          {convictionResult.found && (
            <div style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 14 }}>
              <strong>Aadhaar:</strong> {convictionResult.aadhaar_masked} ·{' '}
              <strong>Parent / Spouse:</strong> {convictionResult.father_or_spouse_name || '—'} ·{' '}
              <strong>DOB:</strong> {convictionResult.date_of_birth || '—'} ·{' '}
              <strong>Address:</strong> {convictionResult.address || '—'}
            </div>
          )}

          {displayedConvictions.length === 0 ? (
            <p className="text-muted">No verified previous convictions recorded for this Aadhaar number.</p>
          ) : (
            <div className="gap-y">
              {displayedConvictions.map((c, idx) => (
                <div key={c.record_id} className="crime-card">
                  <div className="crime-header">
                    <div>
                      <div className="crime-title">#{idx + 1} · {c.case_number} — {c.offence}</div>
                      <div className="crime-meta">Judgment Date: {fmt(c.judgment_date)} · {c.court_name} ({c.court_location})</div>
                    </div>
                    <Badge type={appealBadgeType(c.appeal_status)}>{c.appeal_status}</Badge>
                  </div>
                  <div className="f2-grid-2" style={{ fontSize: 13, marginTop: 8 }}>
                    <div><strong>Case Details:</strong> {c.case_details}</div>
                    <div><strong>Punishment Imposed:</strong> {c.punishment}</div>
                  </div>
                  <div className="crime-judgment" style={{ marginTop: 8 }}>
                    <strong>Judgment Details:</strong> {c.judgment_details}
                    {c.updated_note && <div style={{ marginTop: 4, color: 'var(--gold2)' }}>Update Note: {c.updated_note}</div>}
                  </div>
                  <div className="flex-row" style={{ marginTop: 10 }}>
                    {c.judgment_doc_id && (
                      <>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openDocument(c.judgment_doc_id)}>
                          View Judgment Copy
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => downloadDocument({ document_id: c.judgment_doc_id, file_name: `Judgment_${c.case_number.replace(/\//g, '_')}.txt` })}
                        >
                          Download Judgment Copy
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setEditingConviction(c);
                        setEditForm({
                          appeal_status: c.appeal_status,
                          punishment: c.punishment,
                          updated_note: c.updated_note || '',
                        });
                      }}
                    >
                      Update Appeal / Sentence
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {tab === 'documents' && docResult && (
        <div className="gap-y">
          <Panel
            title={`Criminal Case Documents — ${docResult.person_name || docResult.aadhaar_masked}`}
            actions={<Badge type="blue">{docResult.documents.length} Document(s) · {docResult.search_mode}</Badge>}
          >
            {docResult.documents.length === 0 ? (
              <p className="text-muted">No matching criminal case documents found for this Aadhaar number and filter.</p>
            ) : (
              <div className="f2-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Case Number</th>
                      <th>Date</th>
                      <th>Document Type</th>
                      <th>Legal Status</th>
                      <th>Summary &amp; Authority</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docResult.documents.map((d) => (
                      <tr key={d.document_id}>
                        <td className="td-primary">{d.case_number}</td>
                        <td style={{ fontSize: 12 }}>{fmt(d.document_date)}</td>
                        <td><Badge type="gold">{d.document_type}</Badge></td>
                        <td><Badge type={docStatusBadgeType(d.legal_status)}>{d.legal_status}</Badge></td>
                        <td style={{ fontSize: 12 }}>
                          <div><strong>{d.case_title}</strong></div>
                          <div style={{ color: 'var(--text2)' }}>{d.summary}</div>
                          <div style={{ color: 'var(--text3)' }}>{d.issuing_authority}</div>
                        </td>
                        <td>
                          <div className="flex-row">
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => openDocument(d.document_id)}>
                              View
                            </button>
                            <button type="button" className="btn btn-gold btn-sm" onClick={() => downloadDocument(d)}>
                              Download
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title={`FIRs, Pending Cases & Acquittals (${docResult.non_conviction_cases?.length || 0})`}>
            <p className="text-muted" style={{ marginBottom: 10 }}>
              Displayed separately from previous convictions and not treated as convictions.
            </p>
            {!docResult.non_conviction_cases?.length ? (
              <p className="text-muted">No pending cases, standalone FIRs, or acquittals recorded.</p>
            ) : (
              <div className="gap-y">
                {docResult.non_conviction_cases.map((nc) => (
                  <div key={nc.case_number} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12 }}>
                    <div className="flex-between">
                      <strong>{nc.case_number} — {nc.offence}</strong>
                      <Badge type={docStatusBadgeType(nc.legal_status)}>{nc.legal_status}</Badge>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4 }}>
                      {fmt(nc.case_date)} · {nc.court_name} ({nc.court_location})
                    </div>
                    <div style={{ fontSize: 13, marginTop: 4 }}>{nc.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {auditLogs.length > 0 && (
        <Panel title="Recent Retrieval Audit Log">
          <ol style={{ paddingLeft: 18, fontSize: 12, lineHeight: 1.8 }}>
            {auditLogs.slice(0, 8).map((log) => (
              <li key={log._id}>
                <strong>{log.subfeature}</strong> ({log.aadhaar_masked}) — {log.query_summary} · {new Date(log.accessed_at).toLocaleString()}
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  );
}
