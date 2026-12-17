import React, { useCallback, useEffect, useState } from 'react';
import { Panel, Badge, Modal, Spinner } from '../components/UI';
import api from '../utils/api';
import './Feature2.css';

export default function DailySummariesPage() {
  const [tab, setTab] = useState('daily');
  const [date, setDate] = useState('2026-11-29');
  const [workspace, setWorkspace] = useState({
    available_dates: [],
    proceedings: [],
    summaries: [],
    report: null,
    total_verified_count: 0,
  });
  const [customForm, setCustomForm] = useState({
    case_number: '',
    case_title: '',
    case_stage: 'Arguments',
    case_status: 'Pending further hearing',
    next_hearing: '',
    hearing_notes: '',
    court_order: '',
    transcript_excerpt: '',
  });
  const [file, setFile] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDate, setSearchDate] = useState('');
  const [searchStatus, setSearchStatus] = useState('VERIFIED');
  const [searchResults, setSearchResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadWorkspace = useCallback(async (targetDate = date) => {
    setError('');
    try {
      const r = await api.get(`/daily-summaries/workspace?date=${encodeURIComponent(targetDate)}`);
      setWorkspace(r.data.data);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to load daily proceedings');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    loadWorkspace(date);
  }, [date, loadWorkspace]);

  const summarizeOne = async (p) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.post('/daily-summaries/generate', {
        proceeding_id: p.proceeding_id,
        case_number: p.case_number,
        case_title: p.case_title,
        hearing_date: date,
        case_stage: p.case_stage,
        case_status: p.case_status,
        next_hearing: p.next_hearing,
        hearing_notes: p.hearing_notes,
        court_order: p.court_order,
        transcript_excerpt: p.transcript_excerpt,
      });
      setMessage(`Draft summary generated for ${p.case_number}. Human verification required.`);
      await loadWorkspace(date);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to generate summary');
    } finally {
      setBusy(false);
    }
  };

  const summarizeAllForDate = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await api.post('/daily-summaries/generate', {
        hearing_date: date,
        summarize_all_for_date: true,
      });
      setMessage(`Generated ${r.data.data.length} draft case summary record(s) for ${date}.`);
      await loadWorkspace(date);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to generate daily summaries');
    } finally {
      setBusy(false);
    }
  };

  const summarizeCustom = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const attachments = [];
      if (file) {
        const contentBase64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        attachments.push({
          filename: file.name,
          mimetype: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'text/plain'),
          content_base64: contentBase64,
        });
      }
      await api.post('/daily-summaries/generate', {
        ...customForm,
        hearing_date: date,
        attachments,
      });
      setCustomForm({
        case_number: '',
        case_title: '',
        case_stage: 'Arguments',
        case_status: 'Pending further hearing',
        next_hearing: '',
        hearing_notes: '',
        court_order: '',
        transcript_excerpt: '',
      });
      setFile(null);
      setMessage('Document-grounded draft summary generated. Review and verify below.');
      await loadWorkspace(date);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to summarize document');
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError('');
    try {
      await api.patch(`/daily-summaries/${editing.summary_id}`, editForm);
      setEditing(null);
      await loadWorkspace(date);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update summary');
    } finally {
      setBusy(false);
    }
  };

  const verifySummary = async (summaryId) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.post(`/daily-summaries/${summaryId}/verify`, {
        verification_note: 'Verified by presiding judge against source records',
      });
      setMessage('Summary verified and archived for retrieval.');
      await loadWorkspace(date);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to verify summary');
    } finally {
      setBusy(false);
    }
  };

  const buildReport = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.post('/daily-summaries/report', { report_date: date });
      setMessage(`Consolidated daily court report generated for ${date}.`);
      await loadWorkspace(date);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to generate consolidated report');
    } finally {
      setBusy(false);
    }
  };

  const downloadReport = async (report) => {
    try {
      const r = await api.get(`/daily-summaries/report/${report.report_id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Daily_Court_Report_${report.report_date}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to download daily report');
    }
  };

  const runSearch = async () => {
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams({ status: searchStatus });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (searchDate) params.set('date', searchDate);
      const r = await api.get(`/daily-summaries/search?${params.toString()}`);
      setSearchResults(r.data.data || []);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to search summaries');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="gap-y">
      {editing && (
        <Modal title={`Edit Summary — ${editing.case_number}`} onClose={() => setEditing(null)}>
          <form onSubmit={saveEdit} className="gap-y">
            <div className="f2-grid-2">
              <div className="form-group">
                <label htmlFor="sum-stage" className="form-label">Case Stage</label>
                <input id="sum-stage" className="form-input" value={editForm.case_stage || ''} onChange={(e) => setEditForm((f) => ({ ...f, case_stage: e.target.value }))} />
              </div>
              <div className="form-group">
                <label htmlFor="sum-next" className="form-label">Next Hearing</label>
                <input id="sum-next" className="form-input" value={editForm.next_hearing || ''} onChange={(e) => setEditForm((f) => ({ ...f, next_hearing: e.target.value }))} />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="sum-proc" className="form-label">Proceedings</label>
              <textarea id="sum-proc" className="form-textarea" style={{ minHeight: 70 }} value={editForm.proceedings || ''} onChange={(e) => setEditForm((f) => ({ ...f, proceedings: e.target.value }))} />
            </div>
            <div className="form-group">
              <label htmlFor="sum-arg" className="form-label">Arguments</label>
              <textarea id="sum-arg" className="form-textarea" style={{ minHeight: 70 }} value={editForm.arguments || ''} onChange={(e) => setEditForm((f) => ({ ...f, arguments: e.target.value }))} />
            </div>
            <div className="form-group">
              <label htmlFor="sum-dir" className="form-label">Court Directions</label>
              <textarea id="sum-dir" className="form-textarea" style={{ minHeight: 70 }} value={editForm.court_directions || ''} onChange={(e) => setEditForm((f) => ({ ...f, court_directions: e.target.value }))} />
            </div>
            <div className="form-group">
              <label htmlFor="sum-stat" className="form-label">Case Status</label>
              <input id="sum-stat" className="form-input" value={editForm.case_status || ''} onChange={(e) => setEditForm((f) => ({ ...f, case_status: e.target.value }))} />
            </div>
            <div className="flex-row">
              <button type="submit" className="btn btn-gold" disabled={busy}>Save Edits</button>
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      <Panel
        title="Automatic Daily Case Summarization"
        actions={<Badge type="gold">{workspace.total_verified_count || 0} Verified Archived</Badge>}
      >
        <p className="text-muted" style={{ marginBottom: 12 }}>
          Document-grounded summarization over hearing notes, court orders, transcripts, and PDF/text attachments. Missing information is marked Unavailable, source references are retained, and human verification is required before archiving.
        </p>

        <div className="f2-tabs" role="tablist" aria-label="Daily summarization sections">
          <button type="button" role="tab" aria-selected={tab === 'daily'} className={`btn ${tab === 'daily' ? 'btn-gold' : 'btn-outline'}`} onClick={() => setTab('daily')}>
            Daily Proceedings &amp; Verification ({workspace.summaries?.length || 0})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'report'} className={`btn ${tab === 'report' ? 'btn-gold' : 'btn-outline'}`} onClick={() => setTab('report')}>
            Consolidated Daily Report
          </button>
          <button type="button" role="tab" aria-selected={tab === 'search'} className={`btn ${tab === 'search' ? 'btn-gold' : 'btn-outline'}`} onClick={() => setTab('search')}>
            Search Summaries
          </button>
        </div>

        {error && <div role="alert" className="f2-alert is-error">{error}</div>}
        {message && <div className="f2-alert is-ok">{message}</div>}

        {tab !== 'search' && (
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="flex-row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <label htmlFor="daily-sum-date" style={{ fontSize: 13, fontWeight: 600 }}>Court Date:</label>
              <input id="daily-sum-date" className="form-input" style={{ width: 165 }} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              {(workspace.available_dates || []).slice(0, 4).map((d) => (
                <button key={d} type="button" className={`btn btn-sm ${d === date ? 'btn-gold' : 'btn-outline'}`} onClick={() => setDate(d)}>
                  {d}
                </button>
              ))}
            </div>
            <div className="flex-row">
              {workspace.proceedings?.length > 0 && (
                <button type="button" className="btn btn-gold" onClick={summarizeAllForDate} disabled={busy}>
                  Summarize All ({workspace.proceedings.length}) for {date}
                </button>
              )}
              {workspace.summaries?.length > 0 && (
                <button type="button" className="btn btn-outline" onClick={buildReport} disabled={busy}>
                  Generate Daily Report
                </button>
              )}
            </div>
          </div>
        )}
      </Panel>

      {tab === 'daily' && (
        <div className="gap-y">
          <Panel title={`Source Proceedings on ${date} (${workspace.proceedings?.length || 0})`}>
            {!workspace.proceedings?.length ? (
              <p className="text-muted">No recorded proceedings on {date}. Select another date or submit a custom court document below.</p>
            ) : (
              <div className="gap-y">
                {workspace.proceedings.map((p) => (
                  <div key={p.proceeding_id} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12 }}>
                    <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <strong>{p.case_number} — {p.case_title}</strong>
                        <div style={{ fontSize: 12, color: 'var(--text2)' }}>
                          Stage: {p.case_stage} · Status: {p.case_status} · Next Hearing: {p.next_hearing || 'Unavailable'}
                        </div>
                      </div>
                      <button type="button" className="btn btn-gold btn-sm" onClick={() => summarizeOne(p)} disabled={busy}>
                        Generate Draft Summary
                      </button>
                    </div>
                    {p.hearing_notes && <div style={{ fontSize: 12, marginTop: 6 }}><strong>Notes:</strong> {p.hearing_notes}</div>}
                    {p.court_order && <div style={{ fontSize: 12, marginTop: 4 }}><strong>Order:</strong> {p.court_order}</div>}
                    {p.transcript_excerpt && <div style={{ fontSize: 12, marginTop: 4, color: 'var(--text2)' }}><strong>Transcript:</strong> {p.transcript_excerpt}</div>}
                  </div>
                ))}
              </div>
            )}

            <details style={{ marginTop: 14 }}>
              <summary style={{ cursor: 'pointer', color: 'var(--gold2)', fontSize: 13 }}>
                Summarize Custom Proceeding / Upload Court Order PDF or Transcript
              </summary>
              <form onSubmit={summarizeCustom} className="gap-y" style={{ marginTop: 10 }}>
                <div className="f2-grid-3">
                  <div className="form-group">
                    <label htmlFor="cust-cno" className="form-label">Case Number *</label>
                    <input id="cust-cno" className="form-input" placeholder="e.g. CM-2026-0115" value={customForm.case_number} onChange={(e) => setCustomForm((f) => ({ ...f, case_number: e.target.value }))} required />
                  </div>
                  <div className="form-group">
                    <label htmlFor="cust-stage" className="form-label">Case Stage</label>
                    <input id="cust-stage" className="form-input" value={customForm.case_stage} onChange={(e) => setCustomForm((f) => ({ ...f, case_stage: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label htmlFor="cust-next" className="form-label">Next Hearing (optional)</label>
                    <input id="cust-next" className="form-input" type="date" value={customForm.next_hearing} onChange={(e) => setCustomForm((f) => ({ ...f, next_hearing: e.target.value }))} />
                  </div>
                </div>
                <div className="f2-grid-2">
                  <div className="form-group">
                    <label htmlFor="cust-notes" className="form-label">Hearing Notes</label>
                    <textarea id="cust-notes" className="form-textarea" style={{ minHeight: 70 }} value={customForm.hearing_notes} onChange={(e) => setCustomForm((f) => ({ ...f, hearing_notes: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label htmlFor="cust-order" className="form-label">Court Order / Directions</label>
                    <textarea id="cust-order" className="form-textarea" style={{ minHeight: 70 }} value={customForm.court_order} onChange={(e) => setCustomForm((f) => ({ ...f, court_order: e.target.value }))} />
                  </div>
                </div>
                <div className="form-group">
                  <label htmlFor="cust-file" className="form-label">Attach Court Order / Transcript (PDF via PyMuPDF or .txt)</label>
                  <input id="cust-file" type="file" accept=".pdf,.txt" onChange={(e) => setFile(e.target.files[0] || null)} />
                </div>
                <div>
                  <button type="submit" className="btn btn-gold" disabled={busy}>Extract &amp; Generate Draft Summary</button>
                </div>
              </form>
            </details>
          </Panel>

          <Panel title={`Generated Case Summaries — ${date} (${workspace.summaries?.length || 0})`}>
            {!workspace.summaries?.length ? (
              <p className="text-muted">No summaries generated yet for {date}.</p>
            ) : (
              <div className="gap-y">
                {workspace.summaries.map((s) => (
                  <div key={s.summary_id} className="crime-card">
                    <div className="crime-header">
                      <div>
                        <div className="crime-title">Case {s.case_number} {s.case_title ? `— ${s.case_title}` : ''}</div>
                        <div className="crime-meta">
                          Hearing Date: {s.hearing_date} · Stage: {s.case_stage} · Method: {s.generation_method}
                        </div>
                      </div>
                      <div className="flex-row">
                        <Badge type={s.status === 'VERIFIED' ? 'green' : 'amber'}>
                          {s.status === 'VERIFIED' ? 'Verified' : 'Draft — Verification Required'}
                        </Badge>
                        {s.edited_by_judge && <Badge type="gold">Edited</Badge>}
                      </div>
                    </div>

                    <div className="gap-y" style={{ fontSize: 13, marginTop: 8 }}>
                      <div><strong>Proceedings:</strong> {s.proceedings}</div>
                      <div><strong>Arguments:</strong> {s.arguments}</div>
                      <div><strong>Court Directions:</strong> {s.court_directions}</div>
                      <div><strong>Case Status:</strong> {s.case_status} · <strong>Next Hearing:</strong> {s.next_hearing}</div>
                    </div>

                    <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 8 }}>
                      Source Records: {(s.source_records || []).map((r) => `${r.source_type} (${r.source_id})`).join(' · ') || 'Supplied text'}
                    </div>

                    <div className="flex-row" style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setEditing(s);
                          setEditForm({
                            case_stage: s.case_stage,
                            proceedings: s.proceedings,
                            arguments: s.arguments,
                            court_directions: s.court_directions,
                            case_status: s.case_status,
                            next_hearing: s.next_hearing,
                          });
                        }}
                      >
                        Edit Summary
                      </button>
                      {s.status !== 'VERIFIED' && (
                        <button type="button" className="btn btn-gold btn-sm" onClick={() => verifySummary(s.summary_id)} disabled={busy}>
                          Verify &amp; Archive
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === 'report' && (
        <Panel
          title={`Consolidated Daily Court Report — ${date}`}
          actions={
            workspace.report && (
              <Badge type={workspace.report.status === 'VERIFIED' ? 'green' : 'amber'}>
                {workspace.report.status}
              </Badge>
            )
          }
        >
          {!workspace.report ? (
            <div className="gap-y">
              <p className="text-muted">No consolidated report generated yet for {date}. Generate at least one case summary first, then click Generate Daily Report.</p>
              <div>
                <button type="button" className="btn btn-gold" onClick={buildReport} disabled={busy || !workspace.summaries?.length}>
                  Generate Daily Report
                </button>
              </div>
            </div>
          ) : (
            <div className="gap-y">
              <div className="f2-cost-bar">
                <span>Total Cases: <strong>{workspace.report.total_cases}</strong></span>
                <span>Verified: <strong>{workspace.report.verified_count}</strong></span>
                <span>Pending Verification: <strong>{workspace.report.draft_count}</strong></span>
              </div>
              <pre
                style={{
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  lineHeight: 1.6,
                  padding: 14,
                  borderRadius: 'var(--radius)',
                  background: 'var(--bg3)',
                  border: '1px solid var(--border)',
                  overflowX: 'auto',
                }}
              >
                {workspace.report.report_text}
              </pre>
              <div className="flex-row">
                <button type="button" className="btn btn-gold" onClick={() => downloadReport(workspace.report)}>
                  Download Daily Report
                </button>
                <button type="button" className="btn btn-outline" onClick={buildReport} disabled={busy}>
                  Refresh Consolidated Report
                </button>
              </div>
            </div>
          )}
        </Panel>
      )}

      {tab === 'search' && (
        <Panel title="Search Daily Case Summaries">
          <div className="f2-grid-3" style={{ marginBottom: 12 }}>
            <div className="form-group">
              <label htmlFor="sum-search-q" className="form-label">Search Keyword / Case No.</label>
              <input id="sum-search-q" className="form-input" placeholder="e.g. CM-2026-0102, postal, survey" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runSearch()} />
            </div>
            <div className="form-group">
              <label htmlFor="sum-search-date" className="form-label">Hearing Date (optional)</label>
              <input id="sum-search-date" className="form-input" type="date" value={searchDate} onChange={(e) => setSearchDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="sum-search-status" className="form-label">Verification Status</label>
              <select id="sum-search-status" className="form-select" value={searchStatus} onChange={(e) => setSearchStatus(e.target.value)}>
                <option value="VERIFIED">Verified Only</option>
                <option value="ALL">All (Verified + Draft)</option>
              </select>
            </div>
          </div>
          <button type="button" className="btn btn-gold" onClick={runSearch} disabled={busy}>
            Run Search
          </button>

          {searchResults && (
            <div style={{ marginTop: 14 }}>
              {searchResults.length === 0 ? (
                <p className="text-muted">No matching summaries found.</p>
              ) : (
                <div className="gap-y">
                  {searchResults.map((s) => (
                    <div key={s.summary_id} className="crime-card">
                      <div className="crime-header">
                        <strong>Case {s.case_number} · {s.hearing_date} ({s.case_stage})</strong>
                        <Badge type={s.status === 'VERIFIED' ? 'green' : 'amber'}>{s.status}</Badge>
                      </div>
                      <div style={{ fontSize: 13, marginTop: 6 }}><strong>Proceedings:</strong> {s.proceedings}</div>
                      <div style={{ fontSize: 13, marginTop: 4 }}><strong>Directions:</strong> {s.court_directions}</div>
                      <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4 }}>Status: {s.case_status} · Next Hearing: {s.next_hearing}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
