import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner, Badge, Panel, statusBadge, fmt } from '../components/UI';
import api from '../utils/api';

function toTimelineValue(hearing) {
  const date = new Date(hearing.scheduled_date);
  const time = hearing.start_time || '00:00';
  const normalized = /^\d{1,2}:\d{2}$/.test(time) ? time : '00:00';
  return new Date(`${date.toISOString().slice(0, 10)}T${normalized}`);
}

export default function CaseDetailsPage() {
  const { caseNumber } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [caseData, setCaseData] = useState(null);
  const [hearings, setHearings] = useState([]);
  const [judges, setJudges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showNewHearing, setShowNewHearing] = useState(false);
  const [newHearing, setNewHearing] = useState({ scheduled_date: '', start_time: '', notes: '' });
  const [schedulingHearing, setSchedulingHearing] = useState(false);
  const [reassignForm, setRF] = useState({ new_judge_id: '', reason: 'Judge Overload' });
  const [reassigning, setReassigning] = useState(false);
  const [showFinish, setShowFinish] = useState(false);
  const [finishRemarks, setFinishRemarks] = useState('');
  const [finishVerdict, setFinishVerdict] = useState('');
  const [finishing, setFinishing] = useState(false);
  const decodedCaseNumber = decodeURIComponent(caseNumber || '');

  useEffect(() => {
    fetchCaseDetails();
  }, [caseNumber]);

  useEffect(() => {
    if (user?.role === 'principal_judge') {
      api.get('/judges').then((r) => setJudges(r.data.data)).catch(() => {});
    }
  }, [user]);

  const fetchCaseDetails = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.post('/cases/search', { case_number: decodedCaseNumber });
      if (res.data.success) {
        setCaseData(res.data.case);
        setHearings(
          (res.data.hearings || []).sort((a, b) => toTimelineValue(a) - toTimelineValue(b))
        );
      } else {
        setError(res.data.message || 'Failed to load case');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load case details');
    } finally {
      setLoading(false);
    }
  };

  const handleScheduleHearing = async (e) => {
    e.preventDefault();
    if (!newHearing.scheduled_date || !newHearing.start_time) {
      setError('Please fill in date and time');
      return;
    }
    setSchedulingHearing(true);
    try {
      const res = await api.post('/hearings', {
        case_id: caseData._id,
        scheduled_date: newHearing.scheduled_date,
        start_time: newHearing.start_time,
        notes: newHearing.notes,
      });
      if (res.data.success) {
        setHearings((prev) => [...prev, res.data.data].sort((a, b) => toTimelineValue(a) - toTimelineValue(b)));
        setNewHearing({ scheduled_date: '', start_time: '', notes: '' });
        setShowNewHearing(false);
        setError('');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to schedule hearing');
    } finally {
      setSchedulingHearing(false);
    }
  };

  const handleReassign = async () => {
    if (!caseData || !reassignForm.new_judge_id) {
      setError('Please select a judge');
      return;
    }
    setReassigning(true);
    try {
      const res = await api.patch(`/cases/${caseData._id}/reassign`, reassignForm);
      if (res.data.success) {
        setCaseData(res.data.data);
        setRF({ new_judge_id: '', reason: 'Judge Overload' });
        setError('');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reassign case');
    } finally {
      setReassigning(false);
    }
  };

  const handleFinishCase = async () => {
    if (!caseData) return;
    if (!window.confirm(`Finish case ${caseData.case_number}? This will close the case and cancel any pending hearings.`)) return;
    setFinishing(true);
    try {
      const res = await api.patch(`/cases/${caseData._id}/close`, { remarks: finishRemarks, verdict: finishVerdict || undefined });
      if (res.data.success) {
        setShowFinish(false);
        setFinishRemarks('');
        setFinishVerdict('');
        await fetchCaseDetails();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to finish case');
    } finally {
      setFinishing(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <Spinner />
      </div>
    );
  }

  if (!caseData) {
    return (
      <div style={{ padding: 28 }}>
        <button onClick={() => navigate(-1)} style={{ marginBottom: 20, background: 'transparent', border: 'none', color: 'var(--gold)', cursor: 'pointer', fontSize: 14 }}>
          ← Back
        </button>
        <div style={{ color: 'var(--red)', fontSize: 14 }}>{error || 'Case not found'}</div>
      </div>
    );
  }

  const pastHearings = hearings.filter((h) => ['Completed', 'Postponed', 'Cancelled'].includes(h.status));
  const upcomingHearings = hearings.filter((h) => h.status === 'Scheduled');

  return (
    <div style={{ padding: 28 }}>
      <div style={{ marginBottom: 24 }}>
        <button onClick={() => navigate(-1)} style={{ marginBottom: 14, background: 'transparent', border: 'none', color: 'var(--gold)', cursor: 'pointer', fontSize: 14 }}>
          ← Back
        </button>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, color: 'var(--text)', margin: '0 0 8px' }}>
          {caseData.title}
        </h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 13, color: 'var(--text2)', flexWrap: 'wrap' }}>
          <span>📋 {caseData.case_number}</span>
          <Badge type={statusBadge(caseData.status)}>{caseData.status}</Badge>
          <span>{caseData.case_type}</span>
        </div>
      </div>

      {error && (
        <div style={{ background: 'var(--red-dim)', color: 'var(--red)', padding: '12px 14px', borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
          ⚠ {error}
        </div>
      )}

      <div className="grid-2" style={{ gap: 20, marginBottom: 28 }}>
        <div className="gap-y">
          <Panel title="📄 Case Details">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 4, fontWeight: 500 }}>Court</div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{caseData.court || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 4, fontWeight: 500 }}>District</div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{caseData.district || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 4, fontWeight: 500 }}>Assigned Judge</div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{caseData.judge_id?.name || 'Pending'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 4, fontWeight: 500 }}>Priority</div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{caseData.priority}</div>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 4, fontWeight: 500 }}>Case Description</div>
              <div style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text2)', background: 'var(--bg3)', borderRadius: 'var(--radius)', padding: 10, marginBottom: 10 }}>
                {caseData.description}
              </div>
            </div>
            {caseData.judgment && (
              <div>
                <div style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 4, fontWeight: 500 }}>Judgment / Final Remarks</div>
                <div style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text2)', background: 'var(--bg3)', borderRadius: 'var(--radius)', padding: 10, marginBottom: 10 }}>
                  {caseData.judgment}
                </div>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12, color: 'var(--text3)' }}>
              <div>📅 Filed: {fmt(caseData.filed_date)}</div>
              {caseData.closed_date && <div>✓ Closed: {fmt(caseData.closed_date)}</div>}
              {caseData.verdict && <div>⚖ Outcome: {caseData.verdict}</div>}
            </div>
            {caseData.is_reassigned && (
              <div style={{ marginTop: 10, fontSize: 11, color: 'var(--amber)', background: 'rgba(240,160,48,0.1)', border: '1px solid rgba(240,160,48,0.2)', borderRadius: 'var(--radius)', padding: 8 }}>
                ⚠ Reassigned by {caseData.reassigned_by?.name || 'PDJ'} — Reason: {caseData.reassignment_reason}
              </div>
            )}
          </Panel>

          <Panel title="👥 Participants">
            <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.8 }}>
              <div><strong style={{ color: 'var(--text)' }}>Citizen:</strong> {caseData.citizen_id?.name || '—'}</div>
              {caseData.citizen_id?.phone && <div style={{ fontSize: 12, color: 'var(--text3)' }}>📞 {caseData.citizen_id.phone}</div>}
              <div style={{ marginTop: 8 }}><strong style={{ color: 'var(--text)' }}>Lawyer:</strong> {caseData.lawyer_id?.name || '—'}</div>
              {caseData.lawyer_id?.phone && <div style={{ fontSize: 12, color: 'var(--text3)' }}>📞 {caseData.lawyer_id.phone}</div>}
              {caseData.judge_id && (
                <div style={{ marginTop: 8 }}>
                  <strong style={{ color: 'var(--text)' }}>Judge:</strong> {caseData.judge_id.name}
                  <div style={{ fontSize: 12, color: 'var(--text3)' }}>📍 {caseData.judge_id.court} · Efficiency: {caseData.judge_id.efficiency_score}%</div>
                </div>
              )}
            </div>
          </Panel>
        </div>

        <div className="gap-y">
          <Panel title={`📅 Hearing Timeline (${hearings.length})`}>
            {hearings.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text3)', textAlign: 'center', padding: 20 }}>
                No hearings scheduled yet
              </div>
            ) : (
              <div className="gap-y" style={{ gap: 12 }}>
                {hearings.map((h, idx) => (
                  <div key={h._id || idx} style={{ display: 'flex', gap: 12, paddingBottom: 12, borderBottom: idx < hearings.length - 1 ? '1px solid var(--border)' : 'none' }}>
                    <div style={{ minWidth: 56, textAlign: 'center' }}>
                      <div style={{ fontSize: 18, fontWeight: 700, color: h.status === 'Scheduled' ? 'var(--amber)' : 'var(--gold)' }}>
                        {new Date(h.scheduled_date).getDate()}
                      </div>
                      <div style={{ fontSize: 9, color: 'var(--text3)', textTransform: 'uppercase' }}>
                        {new Date(h.scheduled_date).toLocaleString('en-US', { month: 'short' })}
                      </div>
                    </div>
                    <div style={{ flex: 1, fontSize: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                        <div style={{ fontWeight: 500 }}>
                          {new Date(h.scheduled_date).toLocaleDateString()} at {h.start_time || '—'}
                        </div>
                        <Badge type={statusBadge(h.status)}>{h.status}</Badge>
                      </div>
                      {h.notes && <div style={{ color: 'var(--text3)', marginTop: 4 }}>{h.notes}</div>}
                      {h.outcome && <div style={{ color: 'var(--text2)', marginTop: 4 }}>Outcome: {h.outcome}</div>}
                      {h.postpone_reason && <div style={{ color: 'var(--amber)', marginTop: 4 }}>Postponed: {h.postpone_reason}</div>}
                      {h.rescheduled_to && <div style={{ color: 'var(--text3)', marginTop: 4 }}>Rescheduled to: {fmt(h.rescheduled_to)}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          {(pastHearings.length > 0 || upcomingHearings.length > 0) && (
            <Panel title="📊 Hearing Summary">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 13 }}>
                <div style={{ background: 'var(--bg3)', borderRadius: 'var(--radius)', padding: 12 }}>
                  <div style={{ color: 'var(--text3)', fontSize: 11, textTransform: 'uppercase', marginBottom: 4 }}>Past Hearings</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>{pastHearings.length}</div>
                </div>
                <div style={{ background: 'var(--bg3)', borderRadius: 'var(--radius)', padding: 12 }}>
                  <div style={{ color: 'var(--text3)', fontSize: 11, textTransform: 'uppercase', marginBottom: 4 }}>Upcoming Hearings</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>{upcomingHearings.length}</div>
                </div>
              </div>
            </Panel>
          )}

          {user?.role === 'judge' && !['Closed', 'Judgment Delivered', 'DISPOSED'].includes(caseData.status) && (
            <Panel title="➕ Schedule New Hearing">
              {!showNewHearing ? (
                <button
                  onClick={() => setShowNewHearing(true)}
                  style={{ width: '100%', padding: 10, background: 'var(--gold-dim)', border: '1px solid rgba(200,164,74,0.3)', color: 'var(--gold)', borderRadius: 6, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}
                >
                  + Add New Hearing
                </button>
              ) : (
                <form onSubmit={handleScheduleHearing} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text2)', marginBottom: 4, textTransform: 'uppercase' }}>Date</label>
                    <input type="date" className="form-input" value={newHearing.scheduled_date} onChange={(e) => setNewHearing({ ...newHearing, scheduled_date: e.target.value })} required style={{ fontSize: 12 }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text2)', marginBottom: 4, textTransform: 'uppercase' }}>Time</label>
                    <input type="time" className="form-input" value={newHearing.start_time} onChange={(e) => setNewHearing({ ...newHearing, start_time: e.target.value })} required style={{ fontSize: 12 }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text2)', marginBottom: 4, textTransform: 'uppercase' }}>Notes</label>
                    <textarea className="form-textarea" value={newHearing.notes} onChange={(e) => setNewHearing({ ...newHearing, notes: e.target.value })} placeholder="Hearing details (optional)..." style={{ minHeight: 60, fontSize: 12 }} />
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="submit" className="btn btn-gold" style={{ flex: 1 }} disabled={schedulingHearing}>
                      {schedulingHearing ? 'Scheduling…' : '✓ Schedule'}
                    </button>
                    <button type="button" onClick={() => setShowNewHearing(false)} className="btn btn-outline" style={{ flex: 1 }}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </Panel>
          )}

          {user?.role === 'judge' && !['Closed','Judgment Delivered','DISPOSED'].includes(caseData.status) && (
            <Panel title="🏁 Finish Case">
              {!showFinish ? (
                <button className="btn btn-teal btn-full" onClick={() => setShowFinish(true)}>
                  ✓ Finish Case
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {!caseData.verdict && (
                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text2)', marginBottom: 4, textTransform: 'uppercase' }}>Outcome for Petitioner</label>
                      <select className="form-select" value={finishVerdict} onChange={(e) => setFinishVerdict(e.target.value)} style={{ fontSize: 12 }}>
                        <option value="">— Not specified —</option>
                        <option value="Favourable">Favourable (petitioner wins)</option>
                        <option value="Unfavourable">Unfavourable (petitioner loses)</option>
                      </select>
                    </div>
                  )}
                  {!caseData.judgment && (
                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text2)', marginBottom: 4, textTransform: 'uppercase' }}>Final Remarks / Judgment</label>
                      <textarea className="form-textarea" value={finishRemarks} onChange={(e) => setFinishRemarks(e.target.value)} placeholder="Final remarks (optional)..." style={{ minHeight: 70, fontSize: 12 }} />
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-teal" style={{ flex: 1 }} onClick={handleFinishCase} disabled={finishing}>
                      {finishing ? 'Finishing…' : '✓ Confirm Finish'}
                    </button>
                    <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setShowFinish(false)} disabled={finishing}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </Panel>
          )}

          {user?.role === 'principal_judge' && ['Scheduled', 'Ongoing', 'Court Accepted'].includes(caseData.status) && (
            <Panel title="🔄 Reassign Case">
              <div className="form-group">
                <label className="form-label">Reason</label>
                <select className="form-select" value={reassignForm.reason} onChange={(e) => setRF((f) => ({ ...f, reason: e.target.value }))}>
                  {['Judge Overload', 'Judge on Leave', 'Emergency Case', 'Transfer'].map((r) => <option key={r}>{r}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Assign To</label>
                <select className="form-select" value={reassignForm.new_judge_id} onChange={(e) => setRF((f) => ({ ...f, new_judge_id: e.target.value }))}>
                  <option value="">— Select Judge —</option>
                  {judges
                    .filter((j) => String(j._id) !== String(caseData.judge_id?._id))
                    .map((j) => (
                      <option key={j._id} value={j._id}>
                        {j.name} (Eff: {j.efficiency_score}%, Pending: {j.cases_pending})
                      </option>
                    ))}
                </select>
              </div>
              <button className="btn btn-gold btn-full" onClick={handleReassign} disabled={reassigning}>
                {reassigning ? 'Reassigning…' : '✓ Reassign Case'}
              </button>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
