import React, { useEffect, useState, useRef } from 'react';
import { Panel, Badge, Spinner, fmt, statusBadge, HearingItem, EfficiencyRing, ProgBar } from '../components/UI';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';

// ─── CRIME RECORDS ───────────────────────────────────────────────
export function CrimeRecordPage() {
  const [aadhaar, setAadhaar] = useState('');
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ aadhaar:'', citizen_name:'', description:'', crime_date:'', judge:'', court:'', hearings:0, judgment:'', judgment_date:'', duration_days:0, case_type:'Criminal' });
  const [adding, setAdding] = useState(false);
  const [addSuccess, setAddSuccess] = useState(false);

  const search = async () => {
    if (!aadhaar) return;
    setLoading(true);
    try {
      const r = await api.get(`/crime-records?aadhaar=${aadhaar}`);
      setRecord(r.data.data);
    } catch(e) { setRecord(null); }
    finally { setLoading(false); }
  };

  const addCrime = async () => {
    setAdding(true);
    try {
      await api.post('/crime-records', {
        aadhaar: form.aadhaar, citizen_name: form.citizen_name,
        crime: {
          description: form.description, crime_date: form.crime_date,
          judge: form.judge, court: form.court,
          hearings: Number(form.hearings), judgment: form.judgment,
          judgment_date: form.judgment_date, duration_days: Number(form.duration_days),
          case_type: form.case_type
        }
      });
      setAddSuccess(true);
      setTimeout(() => setAddSuccess(false), 3000);
    } catch(e) {}
    finally { setAdding(false); }
  };

  return (
    <div className="gap-y">
      <Panel title="🔍 Search Crime History by Aadhaar">
        <div className="input-group">
          <input className="form-input" placeholder="Enter 12-digit Aadhaar number…"
            value={aadhaar} onChange={e => setAadhaar(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && search()} />
          <button className="btn btn-gold" onClick={search} disabled={loading}>
            {loading ? '…' : '🔍 Search'}
          </button>
        </div>
        <div style={{ marginTop:8, fontSize:12, color:'var(--text3)' }}>
          Try: <span style={{cursor:'pointer', color:'var(--blue)'}} onClick={() => { setAadhaar('432156789012'); }}>432156789012</span>
          {' '} or {' '}
          <span style={{cursor:'pointer', color:'var(--blue)'}} onClick={() => { setAadhaar('567890123456'); }}>567890123456</span>
        </div>
      </Panel>

      {record && (
        <div>
          <div className="flex-row mb-3">
            <div style={{ fontSize:14, color:'var(--text2)' }}>
              Records for: <strong style={{color:'var(--gold2)'}}>{record.citizen_name || aadhaar}</strong>
            </div>
            <Badge type={record.crimes?.length > 0 ? 'red' : 'green'}>
              {record.crimes?.length || 0} Crime{record.crimes?.length !== 1 ? 's' : ''}
            </Badge>
          </div>
          {(!record.crimes || record.crimes.length === 0) && (
            <div className="panel"><div className="panel-body text-muted">No crime history found.</div></div>
          )}
          {record.crimes?.map(c => (
            <div key={c.crime_id} className="crime-card">
              <div className="crime-header">
                <div>
                  <div className="crime-title">{c.description?.split('.')[0] || c.crime_id}</div>
                  <div className="crime-meta">{c.crime_id} · {fmt(c.crime_date)}</div>
                </div>
                <Badge type="red">{c.case_type}</Badge>
              </div>
              <div style={{ fontSize:12, color:'var(--text2)', lineHeight:1.6 }}>{c.description}</div>
              <div className="flex-row mt-2" style={{ flexWrap:'wrap', gap:6 }}>
                <Badge type="blue">Judge: {c.judge}</Badge>
                <Badge type="teal">{c.court}</Badge>
                <Badge type="gold">{c.hearings} hearings</Badge>
                <Badge type="amber">{c.duration_days} days</Badge>
              </div>
              <div className="crime-judgment">
                <strong style={{color:'var(--green)'}}>Judgment ({fmt(c.judgment_date)}):</strong> {c.judgment}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Crime Record Form */}
      <Panel title="➕ Add Crime Record (After Judgment)">
        {addSuccess && <div style={{ background:'var(--green-dim)', border:'1px solid rgba(76,221,138,0.2)', borderRadius:'var(--radius)', padding:'10px 14px', fontSize:13, color:'var(--green)', marginBottom:14 }}>✅ Crime record added successfully.</div>}
        <div className="grid-2">
          <div>
            <div className="form-group"><label className="form-label">Aadhaar</label>
              <input className="form-input" value={form.aadhaar} onChange={e => setForm(f=>({...f,aadhaar:e.target.value}))} /></div>
            <div className="form-group"><label className="form-label">Citizen Name</label>
              <input className="form-input" value={form.citizen_name} onChange={e => setForm(f=>({...f,citizen_name:e.target.value}))} /></div>
            <div className="form-group"><label className="form-label">Case Type</label>
              <select className="form-select" value={form.case_type} onChange={e => setForm(f=>({...f,case_type:e.target.value}))}>
                {['Criminal','Civil','Traffic','Family','Property'].map(t=><option key={t}>{t}</option>)}
              </select></div>
            <div className="form-group"><label className="form-label">Crime Date</label>
              <input className="form-input" type="date" value={form.crime_date} onChange={e => setForm(f=>({...f,crime_date:e.target.value}))} /></div>
          </div>
          <div>
            <div className="form-group"><label className="form-label">Judge Name</label>
              <input className="form-input" value={form.judge} onChange={e => setForm(f=>({...f,judge:e.target.value}))} /></div>
            <div className="form-group"><label className="form-label">Court</label>
              <input className="form-input" value={form.court} onChange={e => setForm(f=>({...f,court:e.target.value}))} /></div>
            <div className="grid-2" style={{ gap:8 }}>
              <div className="form-group"><label className="form-label">Hearings</label>
                <input className="form-input" type="number" value={form.hearings} onChange={e => setForm(f=>({...f,hearings:e.target.value}))} /></div>
              <div className="form-group"><label className="form-label">Duration (days)</label>
                <input className="form-input" type="number" value={form.duration_days} onChange={e => setForm(f=>({...f,duration_days:e.target.value}))} /></div>
            </div>
            <div className="form-group"><label className="form-label">Judgment Date</label>
              <input className="form-input" type="date" value={form.judgment_date} onChange={e => setForm(f=>({...f,judgment_date:e.target.value}))} /></div>
          </div>
        </div>
        <div className="form-group"><label className="form-label">Crime Description</label>
          <textarea className="form-textarea" value={form.description} onChange={e => setForm(f=>({...f,description:e.target.value}))} /></div>
        <div className="form-group"><label className="form-label">Judgment</label>
          <textarea className="form-textarea" style={{ minHeight:70 }} value={form.judgment} onChange={e => setForm(f=>({...f,judgment:e.target.value}))} /></div>
        <button className="btn btn-gold btn-full" onClick={addCrime} disabled={adding}>{adding ? 'Saving…' : '💾 Save Crime Record'}</button>
      </Panel>
    </div>
  );
}

// ─── HEARINGS ────────────────────────────────────────────────────
export function HearingsPage() {
  const { user } = useAuth();
  const [hearings, setHearings] = useState([]);
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ case_id:'', scheduled_date:'', start_time:'10:00 AM' });
  const [postponeId, setPostponeId] = useState(null);
  const [postponeForm, setPostponeForm] = useState({ postpone_reason:'', rescheduled_to:'' });
  const [completing, setCompleting] = useState(null);

  const load = () => {
    Promise.all([api.get('/hearings'), api.get('/cases')]).then(([h, c]) => {
      setHearings(h.data.data);
      setCases(c.data.data.filter(c => ['Scheduled','Ongoing','Court Approved'].includes(c.status)));
    }).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const schedule = async () => {
    try { await api.post('/hearings', form); load(); } catch(e) {}
  };

  const complete = async (id) => {
    setCompleting(id);
    try { await api.patch(`/hearings/${id}/complete`, { outcome:'Hearing completed.', notes:'' }); load(); }
    catch(e) {} finally { setCompleting(null); }
  };

  const postpone = async () => {
    try { await api.patch(`/hearings/${postponeId}/postpone`, postponeForm); setPostponeId(null); load(); }
    catch(e) {}
  };

  if (loading) return <Spinner />;

  const upcoming = hearings.filter(h => h.status === 'Scheduled');
  const past     = hearings.filter(h => h.status !== 'Scheduled');

  return (
    <div className="grid-2" style={{ alignItems:'start' }}>
      <div className="gap-y">
        <Panel title="📅 Upcoming Hearings">
          {upcoming.length === 0 && <div className="text-muted">No upcoming hearings.</div>}
          {upcoming.map(h => {
            const d = new Date(h.scheduled_date);
            return (
              <div key={h._id}>
                <HearingItem day={d.getDate()} month={d.toLocaleString('en',{month:'short'})}
                  caseTitle={h.case_id?.case_number || h.case_id?.title || 'Case'}
                  sub={`${h.court || ''} · ${h.start_time || ''}`}
                  badge="Scheduled" badgeType="blue" />
                {(user.role === 'judge' || user.role === 'court_manager') && (
                  <div className="flex-row" style={{ marginTop:-8, marginBottom:14, paddingLeft:62 }}>
                    <button className="btn btn-teal btn-sm" onClick={() => complete(h._id)} disabled={completing===h._id}>
                      {completing===h._id ? '…' : '✓ Mark Complete'}
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={() => setPostponeId(h._id)}>
                      ⏸ Postpone
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </Panel>

        <Panel title="📋 Past Hearings">
          {past.length === 0 && <div className="text-muted">No past hearings.</div>}
          {past.map(h => {
            const d = new Date(h.scheduled_date);
            return (
              <HearingItem key={h._id} day={d.getDate()} month={d.toLocaleString('en',{month:'short'})}
                caseTitle={h.case_id?.case_number || 'Case'}
                sub={h.outcome || h.notes || ''}
                badge={h.status} badgeType={statusBadge(h.status)} />
            );
          })}
        </Panel>
      </div>

      <div className="gap-y">
        {(user.role === 'court_manager' || user.role === 'judge') && (
          <Panel title="➕ Schedule Hearing">
            <div className="form-group"><label className="form-label">Case</label>
              <select className="form-select" value={form.case_id} onChange={e => setForm(f=>({...f,case_id:e.target.value}))}>
                <option value="">— Select Case —</option>
                {cases.map(c => <option key={c._id} value={c._id}>{c.case_number || c.title}</option>)}
              </select></div>
            <div className="form-group"><label className="form-label">Date</label>
              <input className="form-input" type="date" value={form.scheduled_date} onChange={e => setForm(f=>({...f,scheduled_date:e.target.value}))} /></div>
            <div className="form-group"><label className="form-label">Start Time</label>
              <input className="form-input" value={form.start_time} onChange={e => setForm(f=>({...f,start_time:e.target.value}))} /></div>
            <button className="btn btn-gold btn-full" onClick={schedule}>📅 Schedule Hearing</button>
          </Panel>
        )}

        {postponeId && (
          <Panel title="⏸ Postpone Hearing">
            <div className="form-group"><label className="form-label">Reason</label>
              <input className="form-input" value={postponeForm.postpone_reason} onChange={e => setPostponeForm(f=>({...f,postpone_reason:e.target.value}))} /></div>
            <div className="form-group"><label className="form-label">Reschedule To</label>
              <input className="form-input" type="date" value={postponeForm.rescheduled_to} onChange={e => setPostponeForm(f=>({...f,rescheduled_to:e.target.value}))} /></div>
            <div style={{ display:'flex', gap:8 }}>
              <button className="btn btn-gold" style={{ flex:1 }} onClick={postpone}>Confirm</button>
              <button className="btn btn-outline" style={{ flex:1 }} onClick={() => setPostponeId(null)}>Cancel</button>
            </div>
          </Panel>
        )}

        <Panel title="⭐ Priority Queue">
          <div className="ai-panel" style={{ marginBottom:0 }}>
            <div className="ai-header"><div className="ai-dot"/><div className="ai-title">Priority Rule Active</div></div>
            <div style={{ fontSize:12, color:'var(--text2)' }}>After every 10 regular cases, 1 case from senior citizens or differently-abled persons is prioritized automatically.</div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

// ─── AI ASSIST ───────────────────────────────────────────────────
export function AIAssistPage() {
  const [desc, setDesc] = useState('The accused was found in possession of stolen electronic goods traced to multiple residential burglaries. Evidence includes fingerprints and CCTV footage.');
  const [caseType, setCaseType] = useState('Criminal');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  const run = async () => {
    setLoading(true); setResults(null);
    try {
      const r = await api.post('/ai/similar-cases', { description: desc, case_type: caseType });
      setResults(r.data.data);
    } catch(e) { setResults({ error: true }); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <div className="ai-panel">
        <div className="ai-header"><div className="ai-dot"/><div className="ai-title">AI Legal Assistant — Powered by OpenRouter</div></div>
        <div style={{ fontSize:12, color:'var(--text3)' }}>Enter a case description to find similar past cases and get judgment recommendations.</div>
      </div>

      <div className="grid-2-3" style={{ alignItems:'start' }}>
        <Panel title="📝 Input Case">
          <div className="form-group"><label className="form-label">Case Type</label>
            <select className="form-select" value={caseType} onChange={e => setCaseType(e.target.value)}>
              {['Criminal','Civil','Family','Property','Labour','Traffic'].map(t=><option key={t}>{t}</option>)}
            </select></div>
          <div className="form-group"><label className="form-label">Case Description</label>
            <textarea className="form-textarea" style={{ minHeight:140 }} value={desc} onChange={e => setDesc(e.target.value)} /></div>
          <button className="btn btn-gold btn-full" onClick={run} disabled={loading}>
            {loading ? '🤖 Analyzing…' : '🤖 Find Similar Cases →'}
          </button>
        </Panel>

        <Panel title="📊 Similar Case Recommendations">
          {loading && <Spinner />}
          {!loading && !results && <div className="text-muted">Results will appear here after analysis.</div>}
          {results?.error && <div className="text-muted">Could not connect to AI engine. Check API key in .env</div>}
          {results && !results.error && (
            <div className="gap-y">
              {results.ai_recommendation && (
                <div style={{ background:'var(--gold-dim)', border:'1px solid rgba(200,164,74,0.2)', borderRadius:'var(--radius)', padding:'12px 14px', fontSize:13, color:'var(--text2)' }}>
                  <strong style={{color:'var(--gold2)'}}>⚖ AI Overall Guidance:</strong> {results.ai_recommendation}
                </div>
              )}
              {results.similar?.map((s, i) => (
                <div key={i} className="sim-card">
                  <div className="sim-card-title">{i+1}. {s.case_ref} — <Badge type={s.similarity_score==='High'?'red':s.similarity_score==='Medium'?'amber':'blue'}>{s.similarity_score} Similarity</Badge></div>
                  <div className="sim-card-desc">{s.description}</div>
                  {s.similarity_reason && <div style={{ fontSize:11, color:'var(--text3)', marginBottom:6 }}>Why similar: {s.similarity_reason}</div>}
                  <div className="sim-card-judgment">
                    <strong style={{color:'var(--green)'}}>Recommended Judgment:</strong> {s.recommendation || s.judgment}
                  </div>
                  <div className="sim-meta">
                    {s.judge && <Badge type="blue">{s.judge}</Badge>}
                    {s.court && <Badge type="teal">{s.court}</Badge>}
                    {s.hearings && <Badge type="gold">{s.hearings} hearings</Badge>}
                    {s.duration && <Badge type="amber">{s.duration}</Badge>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

// ─── LEAVE PAGES ─────────────────────────────────────────────────
export function LeavePage() {
  const [leaves, setLeaves] = useState([]);
  const [form, setForm] = useState({ from_date:'', to_date:'', reason:'' });
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = () => api.get('/leave').then(r => setLeaves(r.data.data)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const submit = async () => {
    setSubmitting(true);
    try { await api.post('/leave', form); setSuccess(true); load(); } catch(e) {}
    finally { setSubmitting(false); }
  };

  if (loading) return <Spinner />;

  return (
    <div className="grid-2" style={{ alignItems:'start' }}>
      <Panel title="📋 My Leave Requests" noPad>
        <table className="data-table">
          <thead><tr><th>From</th><th>To</th><th>Reason</th><th>Status</th></tr></thead>
          <tbody>
            {leaves.length === 0 && <tr><td colSpan="4" style={{ textAlign:'center', padding:20, color:'var(--text3)' }}>No leave requests</td></tr>}
            {leaves.map(l => (
              <tr key={l._id}>
                <td>{fmt(l.from_date)}</td><td>{fmt(l.to_date)}</td>
                <td style={{ fontSize:12 }}>{l.reason}</td>
                <td><Badge type={statusBadge(l.status)}>{l.status}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel title="➕ Request Leave">
        {success && <div style={{ background:'var(--green-dim)', border:'1px solid rgba(76,221,138,0.2)', borderRadius:'var(--radius)', padding:'10px 14px', fontSize:13, color:'var(--green)', marginBottom:14 }}>✅ Leave request submitted. PDJ will be notified.</div>}
        <div className="form-group"><label className="form-label">From Date</label>
          <input className="form-input" type="date" value={form.from_date} onChange={e => setForm(f=>({...f,from_date:e.target.value}))} /></div>
        <div className="form-group"><label className="form-label">To Date</label>
          <input className="form-input" type="date" value={form.to_date} onChange={e => setForm(f=>({...f,to_date:e.target.value}))} /></div>
        <div className="form-group"><label className="form-label">Reason</label>
          <textarea className="form-textarea" style={{ minHeight:80 }} value={form.reason} onChange={e => setForm(f=>({...f,reason:e.target.value}))} /></div>
        <button className="btn btn-gold btn-full" onClick={submit} disabled={submitting}>{submitting ? 'Submitting…' : '📤 Submit Request'}</button>
      </Panel>
    </div>
  );
}

export function LeaveReviewPage() {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);

  const load = () => api.get('/leave').then(r => setLeaves(r.data.data)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const review = async (id, status) => {
    setProcessing(id);
    try { await api.patch(`/leave/${id}/review`, { status, review_note: '' }); load(); }
    catch(e) {} finally { setProcessing(null); }
  };

  if (loading) return <Spinner />;

  return (
    <Panel title="📋 Judge Leave Requests" noPad>
      <table className="data-table">
        <thead><tr><th>Judge</th><th>Court</th><th>From</th><th>To</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          {leaves.length === 0 && <tr><td colSpan="7" style={{ textAlign:'center', padding:24, color:'var(--text3)' }}>No leave requests</td></tr>}
          {leaves.map(l => (
            <tr key={l._id}>
              <td style={{ fontWeight:500, color:'var(--text)' }}>{l.judge_id?.name}</td>
              <td style={{ fontSize:12 }}>{l.judge_id?.court}</td>
              <td>{fmt(l.from_date)}</td><td>{fmt(l.to_date)}</td>
              <td style={{ fontSize:12 }}>{l.reason}</td>
              <td><Badge type={statusBadge(l.status)}>{l.status}</Badge></td>
              <td>
                {l.status === 'Pending' && (
                  <div className="flex-row">
                    <button className="btn btn-teal btn-sm" disabled={processing===l._id} onClick={() => review(l._id,'Approved')}>✓ Approve</button>
                    <button className="btn btn-red btn-sm" disabled={processing===l._id} onClick={() => review(l._id,'Rejected')}>✗ Reject</button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

// ─── JUDGES PAGE (PDJ) ───────────────────────────────────────────
export function JudgesPage() {
  const [judges, setJudges] = useState([]);
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reassignData, setReassignData] = useState({ caseId:'', newJudgeId:'', reason:'Judge Overload' });
  const [reassigning, setReassigning] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState(null);

  useEffect(() => {
    Promise.all([api.get('/judges'), api.get('/cases')]).then(([j, c]) => {
      setJudges(j.data.data);
      setCases(c.data.data.filter(c => ['Scheduled','Ongoing'].includes(c.status)));
    }).finally(() => setLoading(false));
  }, []);

  const getAiSuggestion = async () => {
    if (!reassignData.caseId) return;
    const r = await api.post('/ai/assign-preview', { case_type:'Criminal', district:'' });
    setAiSuggestion(r.data.data.recommended);
  };

  const reassign = async () => {
    if (!reassignData.caseId || !reassignData.newJudgeId) return;
    setReassigning(true);
    try {
      await api.patch(`/cases/${reassignData.caseId}/reassign`, { new_judge_id: reassignData.newJudgeId, reason: reassignData.reason });
      alert('Case reassigned successfully!');
    } catch(e) {}
    finally { setReassigning(false); }
  };

  if (loading) return <Spinner />;

  return (
    <div className="gap-y">
      <Panel title="👨‍⚖️ Judge Performance Overview" noPad>
        <table className="data-table">
          <thead><tr><th>Judge</th><th>Court</th><th>Efficiency</th><th>Completed</th><th>Pending</th><th>Status</th></tr></thead>
          <tbody>
            {judges.map(j => (
              <tr key={j._id}>
                <td style={{ fontWeight:500, color:'var(--text)' }}>{j.name}</td>
                <td style={{ fontSize:12 }}>{j.court}</td>
                <td>
                  <div className="flex-row">
                    <Badge type={j.efficiency_score>=90?'green':j.efficiency_score>=80?'amber':'red'}>{j.efficiency_score}</Badge>
                  </div>
                </td>
                <td style={{ color:'var(--green)' }}>{j.cases_completed}</td>
                <td style={{ color: j.cases_pending > 50 ? 'var(--red)' : 'var(--text2)' }}>{j.cases_pending}</td>
                <td><Badge type={j.is_on_leave?'red':j.cases_pending>50?'amber':'green'}>{j.is_on_leave?'On Leave':j.cases_pending>50?'Overloaded':'Active'}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <div className="grid-2" style={{ alignItems:'start' }}>
        <Panel title="🔄 Case Reassignment">
          <div className="ai-panel" style={{ marginBottom:16 }}>
            <div className="ai-header"><div className="ai-dot"/><div className="ai-title">AI Assists — PDJ Decides</div></div>
            <div style={{ fontSize:12, color:'var(--text3)' }}>AI suggests the best judge. Only the Principal District Judge can approve reassignment.</div>
          </div>
          <div className="form-group"><label className="form-label">Select Case</label>
            <select className="form-select" value={reassignData.caseId} onChange={e => setReassignData(f=>({...f,caseId:e.target.value}))}>
              <option value="">— Select Case —</option>
              {cases.map(c => <option key={c._id} value={c._id}>{c.case_number || c.title}</option>)}
            </select></div>
          <div className="form-group"><label className="form-label">Reason</label>
            <select className="form-select" value={reassignData.reason} onChange={e => setReassignData(f=>({...f,reason:e.target.value}))}>
              {['Judge Overload','Judge on Leave','Emergency Case','Transfer'].map(r=><option key={r}>{r}</option>)}
            </select></div>
          <button className="btn btn-outline btn-full" style={{ marginBottom:10 }} onClick={getAiSuggestion}>🤖 Get AI Suggestion</button>
          {aiSuggestion && (
            <div style={{ background:'var(--teal-dim)', border:'1px solid rgba(62,207,176,0.2)', borderRadius:'var(--radius)', padding:'10px 14px', fontSize:13, marginBottom:12 }}>
              <strong style={{color:'var(--teal)'}}>AI Recommends:</strong> {aiSuggestion.judge.name} (Efficiency: {aiSuggestion.judge.efficiency_score}, Pending: {aiSuggestion.judge.cases_pending})
              <button className="btn btn-teal btn-sm" style={{ marginLeft:10 }} onClick={() => setReassignData(f=>({...f, newJudgeId: aiSuggestion.judge._id}))}>Use This</button>
            </div>
          )}
          <div className="form-group"><label className="form-label">Reassign To</label>
            <select className="form-select" value={reassignData.newJudgeId} onChange={e => setReassignData(f=>({...f,newJudgeId:e.target.value}))}>
              <option value="">— Select Judge —</option>
              {judges.map(j => <option key={j._id} value={j._id}>{j.name} (Eff: {j.efficiency_score})</option>)}
            </select></div>
          <button className="btn btn-gold btn-full" onClick={reassign} disabled={reassigning}>{reassigning ? 'Reassigning…' : '✓ Approve Reassignment as PDJ'}</button>
        </Panel>

        <div className="gap-y">
          {judges.map(j => (
            <Panel key={j._id} title={`${j.name} — ${j.court}`}>
              <div className="flex-row" style={{ gap:20 }}>
                <EfficiencyRing score={j.efficiency_score} />
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:13, color:'var(--text2)', lineHeight:2 }}>
                    <div>✅ Completed: <strong style={{color:'var(--text)'}}>{j.cases_completed}</strong></div>
                    <div>⏳ Pending: <strong style={{color: j.cases_pending>50?'var(--red)':'var(--text)'}}>{j.cases_pending}</strong></div>
                  </div>
                  <ProgBar value={j.efficiency_score} color={j.efficiency_score>=90?'var(--green)':j.efficiency_score>=80?'var(--amber)':'var(--red)'} />
                </div>
              </div>
            </Panel>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── NOTIFICATIONS ───────────────────────────────────────────────
export function NotificationsPage() {
  const [notifs, setNotifs] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => api.get('/notifications').then(r => setNotifs(r.data.data)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const markAll = async () => {
    await api.patch('/notifications/read-all');
    load();
  };

  const NOTIF_COLORS = { case_update:'var(--blue)', hearing:'var(--gold)', assignment:'var(--teal)', leave:'var(--amber)', alert:'var(--red)', judgment:'var(--green)', postponement:'var(--amber)' };

  if (loading) return <Spinner />;

  const unread = notifs.filter(n => !n.is_read).length;

  return (
    <Panel title="🔔 All Notifications" actions={
      unread > 0 ? <button className="btn btn-outline btn-sm" onClick={markAll}>Mark All Read</button> : <Badge type="green">All read</Badge>
    }>
      {notifs.length === 0 && <div className="text-muted">No notifications.</div>}
      {notifs.map(n => (
        <div key={n._id} className="notif-item">
          <div className="notif-dot-icon" style={{ background: n.is_read ? 'var(--text3)' : (NOTIF_COLORS[n.type] || 'var(--blue)') }} />
          <div style={{ flex:1 }}>
            <div className="notif-msg" style={{ color: n.is_read ? 'var(--text2)' : 'var(--text)' }}>{n.message}</div>
            <div className="notif-time">{n.type} · {fmt(n.createdAt)}</div>
          </div>
          {!n.is_read && <Badge type="blue">New</Badge>}
        </div>
      ))}
    </Panel>
  );
}

// ─── CHAT ────────────────────────────────────────────────────────
export function ChatPage() {
  const { user } = useAuth();
  const [judges, setJudges] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([
    { from: 'R. Karthikeyan', mine: false, text: 'M. Arun has requested leave from 25-30 April. Please confirm if we can reassign his cases to L. Divya temporarily.' },
    { from: user.name, mine: true, text: 'Confirmed. L. Divya has capacity (30 pending). I will approve via the system.' },
    { from: 'R. Karthikeyan', mine: false, text: 'Thank you. Also please review CASE004 — it is flagged as emergency by AI.' },
  ]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get('/judges').then(r => setJudges(r.data.data));
  }, []);

  const send = () => {
    if (!msg.trim()) return;
    setMessages(prev => [...prev, { from: user.name, mine: true, text: msg }]);
    setMsg('');
  };

  return (
    <div className="grid-2" style={{ alignItems:'start' }}>
      <Panel title="💬 Contacts">
        <div className="gap-y" style={{ gap:6 }}>
          {[{ name:'R. Karthikeyan', role:'PDJ Chennai', online:true }, { name:'S. Meenakshi', role:'PDJ Vellore', online:false }].map(c => (
            <div key={c.name} className="notif-item" style={{ cursor:'pointer', padding:'10px 4px', borderBottom:'1px solid var(--border)' }}
              onClick={() => setSelected(c)}>
              <div style={{ width:36, height:36, borderRadius:'50%', background:'var(--gold-dim)', border:'1px solid var(--gold)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, fontWeight:600, color:'var(--gold2)', flexShrink:0 }}>
                {c.name.split(' ').map(w=>w[0]).join('').slice(0,2)}
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:500 }}>{c.name}</div>
                <div style={{ fontSize:11, color:'var(--text3)' }}>{c.role}</div>
              </div>
              <div style={{ width:8, height:8, borderRadius:'50%', background: c.online ? 'var(--green)' : 'var(--text3)' }}/>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title={selected ? `💬 Chat with ${selected.name}` : '💬 Select a Contact'}>
        <div className="chat-messages">
          {messages.map((m, i) => (
            <div key={i} className={`chat-bubble ${m.mine ? 'mine' : 'theirs'}`}>
              <div className="bubble-avatar" style={{ background: m.mine ? 'var(--blue-dim)' : 'var(--gold-dim)', color: m.mine ? 'var(--blue)' : 'var(--gold2)' }}>
                {m.from.split(' ').map(w=>w[0]).join('').slice(0,2)}
              </div>
              <div className="bubble-text">{m.text}</div>
            </div>
          ))}
        </div>
        <div className="input-group">
          <input className="form-input" placeholder="Type a message…" value={msg}
            onChange={e => setMsg(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && send()} />
          <button className="btn btn-gold" onClick={send}>Send</button>
        </div>
      </Panel>
    </div>
  );
}
