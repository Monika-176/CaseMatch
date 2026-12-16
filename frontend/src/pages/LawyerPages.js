import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Panel, Badge, Spinner, statusBadge, fmt, HearingItem } from '../components/UI';
import api from '../utils/api';

export function CaseRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(null);
  const [rejectId, setRejectId] = useState(null);
  const [reason, setReason] = useState('');
  const [fileCase, setFileCase] = useState(null);
  const [fileForm, setFileForm] = useState({ fir_details: '', case_details: '' });
  const [filing, setFiling] = useState(false);

  const load = () => {
    api.get('/cases/requests').then((r) => setRequests(r.data.data)).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openFileForm = (caseItem) => {
    setFileCase(caseItem);
    setFileForm({
      fir_details: caseItem.fir_details || '',
      case_details: caseItem.case_details || '',
    });
  };

  const accept = async (caseItem) => {
    setActing(caseItem._id);
    try {
      await api.patch(`/cases/${caseItem._id}/lawyer-accept`);
      openFileForm(caseItem);
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Error');
    } finally {
      setActing(null);
    }
  };

  const reject = async () => {
    if (!rejectId) return;
    setActing(rejectId);
    try {
      await api.patch(`/cases/${rejectId}/lawyer-reject`, { reason });
      setRejectId(null);
      setReason('');
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Error');
    } finally {
      setActing(null);
    }
  };

  const fileToCourt = async () => {
    if (!fileCase) return;
    if (!fileForm.fir_details.trim() || !fileForm.case_details.trim()) {
      alert('Please fill in FIR details and case details');
      return;
    }
    setFiling(true);
    try {
      await api.patch(`/cases/${fileCase._id}/file-to-court`, fileForm);
      setFileCase(null);
      setFileForm({ fir_details: '', case_details: '' });
      load();
      alert('Case filed to Court Manager for review');
    } catch (e) {
      alert(e.response?.data?.message || 'Error filing case');
    } finally {
      setFiling(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="gap-y">
      {rejectId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 28, width: 360 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, marginBottom: 14 }}>Reject Case Request</div>
            <div className="form-group">
              <label className="form-label">Reason for rejection</label>
              <textarea className="form-textarea" style={{ minHeight: 80 }} value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-red" style={{ flex: 1 }} onClick={reject} disabled={!!acting}>Reject</button>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => { setRejectId(null); setReason(''); }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {fileCase && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, overflow: 'auto', padding: 20 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 28, maxWidth: 560, width: '100%' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, marginBottom: 8 }}>📝 File Case</div>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 16 }}>
              Case: <strong>{fileCase.title}</strong> | Citizen: {fileCase.citizen_id?.name}
            </div>

            <div className="form-group">
              <label className="form-label">FIR Copy / FIR Details *</label>
              <textarea
                className="form-textarea"
                style={{ minHeight: 90 }}
                placeholder="Paste FIR number, station, charges, filing date, or FIR summary..."
                value={fileForm.fir_details}
                onChange={(e) => setFileForm((f) => ({ ...f, fir_details: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Case Details *</label>
              <textarea
                className="form-textarea"
                style={{ minHeight: 110 }}
                placeholder="Add the legal facts, evidence summary, supporting documents, and important notes for court review..."
                value={fileForm.case_details}
                onChange={(e) => setFileForm((f) => ({ ...f, case_details: e.target.value }))}
              />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-gold" style={{ flex: 1 }} onClick={fileToCourt} disabled={filing}>
                {filing ? 'Filing…' : '✓ Submit to Court Manager'}
              </button>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setFileCase(null)} disabled={filing}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <Panel title={`📩 Pending Case Requests (${requests.length})`} noPad>
        {requests.length === 0 && (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text3)' }}>No pending requests from citizens.</div>
        )}
        {requests.map((c) => (
          <div key={c._id} style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
            <div className="flex-row mb-2">
              <div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{c.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>
                  from <strong style={{ color: 'var(--gold2)' }}>{c.citizen_id?.name}</strong>
                  {c.citizen_id?.phone && ` · ${c.citizen_id.phone}`}
                  {c.citizen_id?.aadhaar && ` · Aadhaar: ${c.citizen_id.aadhaar}`}
                </div>
              </div>
              <div className="flex-row ml-auto">
                <Badge type="blue">{c.case_type}</Badge>
                {c.priority !== 'Normal' && <Badge type="amber">{c.priority}</Badge>}
              </div>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text2)', background: 'var(--bg3)', borderRadius: 'var(--radius)', padding: '8px 12px', marginBottom: 12, lineHeight: 1.6 }}>
              {c.description}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 10 }}>
              District: {c.district || '—'} · Received: {fmt(c.createdAt)}
            </div>
            <div className="flex-row">
              <button className="btn btn-teal btn-sm" onClick={() => accept(c)} disabled={acting === c._id}>
                {acting === c._id ? '…' : '✓ Accept'}
              </button>
              <button className="btn btn-red btn-sm" onClick={() => setRejectId(c._id)}>✗ Reject</button>
            </div>
          </div>
        ))}
      </Panel>
    </div>
  );
}

export function LawyerMyCasesPage() {
  const navigate = useNavigate();
  const [cases, setCases] = useState([]);
  const [selected, setSel] = useState(null);
  const [hearings, setH] = useState([]);
  const [loading, setLoad] = useState(true);
  const [fileCase, setFileCase] = useState(null);
  const [fileForm, setFileForm] = useState({ fir_details: '', case_details: '' });
  const [filing, setFiling] = useState(false);

  const load = () => {
    api.get('/cases').then((r) => setCases(r.data.data)).finally(() => setLoad(false));
  };

  useEffect(() => {
    load();
  }, []);

  const selectCase = async (c) => {
    setSel(c);
    const r = await api.get(`/hearings?case_id=${c._id}`);
    setH(r.data.data);
  };

  const openFileForm = (caseItem) => {
    setFileCase(caseItem);
    setFileForm({
      fir_details: caseItem.fir_details || '',
      case_details: caseItem.case_details || '',
    });
  };

  const fileToCourt = async () => {
    if (!fileCase) return;
    if (!fileForm.fir_details.trim() || !fileForm.case_details.trim()) {
      alert('Please fill in FIR details and case details');
      return;
    }
    setFiling(true);
    try {
      await api.patch(`/cases/${fileCase._id}/file-to-court`, fileForm);
      setFileCase(null);
      load();
      if (selected?._id === fileCase._id) {
        setSel((prev) => ({ ...prev, status: 'Filed to Court', ...fileForm }));
      }
    } catch (e) {
      alert(e.response?.data?.message || 'Error');
    } finally {
      setFiling(false);
    }
  };

  if (loading) return <Spinner />;

  const accepted = cases.filter((c) => c.status === 'Lawyer Accepted');

  return (
    <div className="grid-3-2" style={{ alignItems: 'start' }}>
      {fileCase && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, overflow: 'auto', padding: 20 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 28, maxWidth: 560, width: '100%' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, marginBottom: 8 }}>📝 File Case</div>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 16 }}>
              Case: <strong>{fileCase.title}</strong>
            </div>

            <div className="form-group">
              <label className="form-label">FIR Copy / FIR Details *</label>
              <textarea className="form-textarea" style={{ minHeight: 90 }} value={fileForm.fir_details} onChange={(e) => setFileForm((f) => ({ ...f, fir_details: e.target.value }))} />
            </div>

            <div className="form-group">
              <label className="form-label">Case Details *</label>
              <textarea className="form-textarea" style={{ minHeight: 110 }} value={fileForm.case_details} onChange={(e) => setFileForm((f) => ({ ...f, case_details: e.target.value }))} />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-gold" style={{ flex: 1 }} onClick={fileToCourt} disabled={filing}>
                {filing ? 'Filing…' : '✓ Submit to Court Manager'}
              </button>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setFileCase(null)} disabled={filing}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="gap-y">
        {accepted.length > 0 && (
          <Panel title={`✅ Accepted — Ready to File (${accepted.length})`} noPad>
            <table className="data-table">
              <thead><tr><th>Title</th><th>Citizen</th><th>Type</th><th>Action</th></tr></thead>
              <tbody>
                {accepted.map((c) => (
                  <tr key={c._id} style={{ cursor: 'pointer' }} onClick={() => selectCase(c)}>
                    <td style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title}</td>
                    <td style={{ fontSize: 12 }}>{c.citizen_id?.name || '—'}</td>
                    <td><Badge type="blue">{c.case_type}</Badge></td>
                    <td>
                      <button
                        className="btn btn-gold btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openFileForm(c);
                        }}
                      >
                        File Case
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}

        <Panel title="📁 All Cases" noPad>
          <table className="data-table">
            <thead><tr><th>Case No.</th><th>Title</th><th>Status</th><th>Open</th></tr></thead>
            <tbody>
              {cases.length === 0 && <tr><td colSpan="4" style={{ textAlign: 'center', padding: 24, color: 'var(--text3)' }}>No cases</td></tr>}
              {cases.map((c) => (
                <tr key={c._id} style={{ cursor: 'pointer' }} onClick={() => selectCase(c)}>
                  <td className="td-primary">{c.case_number || '—'}</td>
                  <td style={{ maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title}</td>
                  <td><Badge type={statusBadge(c.status)}>{c.status}</Badge></td>
                  <td>
                    {c.case_number ? (
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/cases/${encodeURIComponent(c.case_number)}`);
                        }}
                      >
                        View
                      </button>
                    ) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>

      <div className="gap-y">
        {selected ? (
          <>
            <Panel title={selected.case_number || 'Case Details'}>
              <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 2 }}>
                <div><strong style={{ color: 'var(--text)' }}>Title:</strong> {selected.title}</div>
                <div><strong style={{ color: 'var(--text)' }}>Status:</strong> <Badge type={statusBadge(selected.status)}>{selected.status}</Badge></div>
                <div><strong style={{ color: 'var(--text)' }}>Citizen:</strong> {selected.citizen_id?.name || '—'}</div>
                <div><strong style={{ color: 'var(--text)' }}>Judge:</strong> {selected.judge_id?.name || 'Not assigned'}</div>
                <div><strong style={{ color: 'var(--text)' }}>Court:</strong> {selected.court || '—'}</div>
                {selected.next_hearing && <div><strong style={{ color: 'var(--text)' }}>Next Hearing:</strong> {fmt(selected.next_hearing)}</div>}
              </div>
              <div style={{ marginTop: 12, background: 'var(--bg3)', borderRadius: 'var(--radius)', padding: '10px 14px', fontSize: 13, color: 'var(--text2)' }}>
                {selected.description}
              </div>
              {selected.judgment && (
                <div style={{ marginTop: 12, background: 'var(--green-dim)', border: '1px solid rgba(76,221,138,0.2)', borderRadius: 'var(--radius)', padding: '12px 14px' }}>
                  <div style={{ fontSize: 11, color: 'var(--green)', fontWeight: 500, marginBottom: 4 }}>⚖ JUDGMENT — {fmt(selected.judgment_date)}</div>
                  <div style={{ fontSize: 13, color: 'var(--text2)' }}>{selected.judgment}</div>
                </div>
              )}
              {selected.status === 'Lawyer Accepted' && (
                <div style={{ marginTop: 12 }}>
                  <button className="btn btn-gold btn-full" onClick={() => openFileForm(selected)}>📝 File Case</button>
                </div>
              )}
            </Panel>

            {hearings.length > 0 && (
              <Panel title="📅 Hearings">
                {hearings.map((h) => {
                  const d = new Date(h.scheduled_date);
                  return (
                    <HearingItem
                      key={h._id}
                      day={d.getDate()}
                      month={d.toLocaleString('en', { month: 'short' })}
                      caseTitle={`Hearing — ${h.status}`}
                      sub={h.outcome || h.notes || h.postpone_reason || ''}
                      badge={h.status}
                      badgeType={statusBadge(h.status)}
                    />
                  );
                })}
              </Panel>
            )}
          </>
        ) : (
          <Panel title="ℹ Details"><div className="text-muted">Click a case to view details and hearings.</div></Panel>
        )}
      </div>
    </div>
  );
}
