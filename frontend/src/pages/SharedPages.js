import React, { useEffect, useState } from 'react';
import { Panel, Badge, Spinner, statusBadge, fmt } from '../components/UI';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';

/* ─── Crime Records (Court Manager adds, Judge/PDJ can search) ────────  */
export function CrimeRecordPage() {
  const { user } = useAuth();
  const isJudge = user.role === 'judge' || user.role === 'principal_judge';
  const isCM = user.role === 'court_manager';
  const [aadhaar, setAadhaar] = useState('');
  const [record, setRecord]   = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [form, setForm]       = useState({
    aadhaar:'', citizen_name:'', description:'', crime_date:'',
    judge:'', court:'', district:'', hearings:0, judgment:'',
    judgment_date:'', duration_days:0, case_type:'Criminal'
  });
  const [adding, setAdding]   = useState(false);
  const [addMsg, setAddMsg]   = useState('');

  const search = async () => {
    if (!aadhaar.trim()) {
      setError('Please enter Aadhaar number');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const r = await api.get(`/crime-records?aadhaar=${aadhaar}`);
      setRecord(r.data.data);
    } catch(e) {
      setRecord(null);
      setError(e.response?.data?.message||'Error searching');
    } finally { setLoading(false); }
  };

  const addCrime = async () => {
    if (!form.aadhaar || !form.description || !form.judgment) {
      setAddMsg('❌ Please fill all required fields');
      return;
    }
    setAdding(true); 
    setAddMsg('');
    try {
      await api.post('/crime-records', {
        aadhaar: form.aadhaar, citizen_name: form.citizen_name,
        crime: {
          description: form.description, crime_date: form.crime_date,
          judge: form.judge, court: form.court, district: form.district,
          hearings: Number(form.hearings), judgment: form.judgment,
          judgment_date: form.judgment_date,
          duration_days: Number(form.duration_days), case_type: form.case_type
        }
      });
      setAddMsg('✅ Crime record added successfully.');
      setForm({ aadhaar:'', citizen_name:'', description:'', crime_date:'', judge:'', court:'', district:'', hearings:0, judgment:'', judgment_date:'', duration_days:0, case_type:'Criminal' });
      setTimeout(() => search(), 500);
    } catch(e) { setAddMsg('❌ ' + (e.response?.data?.message||'Error')); }
    finally { setAdding(false); }
  };

  return (
    <div className="gap-y">
      {/* Judge Search Section */}
      {isJudge && (
        <Panel title="🔍 Search Crime History by Aadhaar">
          <div style={{marginBottom:12}}>
            <label style={{display:'block',fontSize:11,fontWeight:600,color:'var(--text2)',marginBottom:6,textTransform:'uppercase'}}>Citizen Aadhaar Number</label>
            <div className="input-group" style={{gap:8}}>
              <input 
                className="form-input" 
                placeholder="Enter 12-digit Aadhaar number…"
                value={aadhaar} 
                onChange={e => {setAadhaar(e.target.value); setError('');}}
                onKeyDown={e => e.key==='Enter' && search()}
                style={{flex:1}}
              />
              <button className="btn btn-gold" onClick={search} disabled={loading} style={{minWidth:120}}>
                {loading?'Searching…':'🔍 Search'}
              </button>
            </div>
          </div>

          {error && (
            <div style={{background:'var(--red-dim)',color:'var(--red)',padding:'10px 12px',borderRadius:6,marginBottom:12,fontSize:12}}>
              ⚠ {error}
            </div>
          )}

          <div style={{fontSize:11,color:'var(--text3)',background:'var(--bg3)',padding:'8px 12px',borderRadius:6}}>
            💡 <strong>Demo Aadhaar numbers:</strong><br/>
            <span style={{cursor:'pointer',color:'var(--blue)',textDecoration:'underline',marginRight:12}} onClick={() => setAadhaar('432156789012')}>432156789012</span>
            <span style={{cursor:'pointer',color:'var(--blue)',textDecoration:'underline'}} onClick={() => setAadhaar('567890123456')}>567890123456</span>
          </div>
        </Panel>
      )}

      {/* Crime Records Display */}
      {record && (
        <div>
          <div className="panel" style={{marginBottom:16}}>
            <div className="panel-body">
              <div className="flex-row mb-3" style={{alignItems:'center',gap:12}}>
                <div style={{flex:1}}>
                  <div style={{fontSize:12,color:'var(--text3)',textTransform:'uppercase',marginBottom:4}}>Aadhaar</div>
                  <div style={{fontSize:14,fontWeight:600,color:'var(--text)'}}>{record.aadhaar}</div>
                </div>
                {record.citizen_name && (
                  <div style={{flex:1}}>
                    <div style={{fontSize:12,color:'var(--text3)',textTransform:'uppercase',marginBottom:4}}>Citizen Name</div>
                    <div style={{fontSize:14,fontWeight:600,color:'var(--gold2)'}}>{record.citizen_name}</div>
                  </div>
                )}
                <div style={{flex:1}}>
                  <Badge type={record.crimes?.length>0?'red':'green'} style={{fontSize:13,padding:'6px 12px'}}>
                    {record.crimes?.length||0} record{record.crimes?.length!==1?'s':''}
                  </Badge>
                </div>
              </div>
            </div>
          </div>

          {(!record.crimes||record.crimes.length===0) ? (
            <Panel noPad>
              <div className="panel-body" style={{textAlign:'center',padding:32,color:'var(--text3)'}}>
                ✓ No crime history found for this Aadhaar
              </div>
            </Panel>
          ) : (
            <div className="gap-y">
              {record.crimes.map((c, idx) => (
                <div key={c.crime_id} className="panel" style={{marginBottom:12}}>
                  <div className="panel-body">
                    <div className="flex-row mb-3" style={{justifyContent:'space-between',alignItems:'start'}}>
                      <div>
                        <div style={{fontSize:14,fontWeight:600,color:'var(--text)',marginBottom:4}}>
                          {c.crime_id} — {c.case_type}
                        </div>
                        <div style={{fontSize:12,color:'var(--text3)'}}>
                          📅 {fmt(c.crime_date)}
                        </div>
                      </div>
                      <Badge type="red">{c.case_type} Case</Badge>
                    </div>

                    <div style={{background:'var(--bg3)',border:'1px solid var(--border)',borderRadius:6,padding:12,marginBottom:12,fontSize:13,lineHeight:1.6,color:'var(--text2)'}}>
                      {c.description}
                    </div>

                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12,fontSize:12}}>
                      <div>
                        <div style={{color:'var(--text3)',textTransform:'uppercase',fontSize:10,marginBottom:4}}>Assigned Judge</div>
                        <div style={{fontWeight:500,color:'var(--text)'}}>{c.judge}</div>
                      </div>
                      <div>
                        <div style={{color:'var(--text3)',textTransform:'uppercase',fontSize:10,marginBottom:4}}>Court</div>
                        <div style={{fontWeight:500,color:'var(--text)'}}>{c.court}</div>
                      </div>
                      <div>
                        <div style={{color:'var(--text3)',textTransform:'uppercase',fontSize:10,marginBottom:4}}>District</div>
                        <div style={{fontWeight:500,color:'var(--text)'}}>{c.district}</div>
                      </div>
                      <div>
                        <div style={{color:'var(--text3)',textTransform:'uppercase',fontSize:10,marginBottom:4}}>Duration</div>
                        <div style={{fontWeight:500,color:'var(--text)'}}>{c.duration_days} days</div>
                      </div>
                    </div>

                    <div style={{display:'flex',gap:8,marginBottom:12}}>
                      <Badge type="blue" style={{flex:1,textAlign:'center'}}>📋 {c.hearings} hearing{c.hearings!==1?'s':''}</Badge>
                    </div>

                    <div style={{borderTop:'1px solid var(--border)',paddingTop:12,marginTop:12}}>
                      <div style={{fontSize:11,fontWeight:600,color:'var(--green)',textTransform:'uppercase',marginBottom:6}}>⚖ Judgment ({fmt(c.judgment_date)})</div>
                      <div style={{fontSize:13,color:'var(--text2)',lineHeight:1.6,background:'var(--green-dim)',border:'1px solid rgba(76,221,138,0.2)',borderRadius:6,padding:10}}>
                        {c.judgment}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Crime Record Section — Court Manager Only */}
      {isCM && (
        <div className="gap-y">
          <div style={{fontSize:11,color:'var(--text3)',background:'var(--bg3)',border:'1px solid var(--border)',borderRadius:6,padding:12,marginTop:20}}>
            <strong style={{color:'var(--text)'}}>📝 Court Manager</strong><br/>
            Only you can add crime records after judgment delivery.
          </div>

          <Panel title="➕ Add Crime Record (After Judgment Delivery)">
            {addMsg && (
              <div style={{marginBottom:14,fontSize:13,color:addMsg.startsWith('✅')?'var(--green)':'var(--red)',background:addMsg.startsWith('✅')?'rgba(76,221,138,0.1)':'rgba(220,53,69,0.1)',border:'1px solid',borderColor:addMsg.startsWith('✅')?'rgba(76,221,138,0.3)':'rgba(220,53,69,0.3)',borderRadius:6,padding:10}}>
                {addMsg}
              </div>
            )}

            <div className="grid-2" style={{gap:16,marginBottom:16}}>
              <div className="gap-y">
                <div className="form-group">
                  <label className="form-label">Citizen Aadhaar *</label>
                  <input className="form-input" placeholder="12-digit Aadhaar" 
                    value={form.aadhaar} onChange={e=>setForm(f=>({...f,aadhaar:e.target.value}))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Citizen Name</label>
                  <input className="form-input" placeholder="Name of citizen"
                    value={form.citizen_name} onChange={e=>setForm(f=>({...f,citizen_name:e.target.value}))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Case Type *</label>
                  <select className="form-select" value={form.case_type} onChange={e=>setForm(f=>({...f,case_type:e.target.value}))}>
                    {['Criminal','Civil','Traffic','Family','Property'].map(t=><option key={t}>{t}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Crime Date</label>
                  <input className="form-input" type="date" 
                    value={form.crime_date} onChange={e=>setForm(f=>({...f,crime_date:e.target.value}))} />
                </div>
              </div>

              <div className="gap-y">
                <div className="form-group">
                  <label className="form-label">Judge Name</label>
                  <input className="form-input" placeholder="Judge handling case"
                    value={form.judge} onChange={e=>setForm(f=>({...f,judge:e.target.value}))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Court Name</label>
                  <input className="form-input" placeholder="Court name"
                    value={form.court} onChange={e=>setForm(f=>({...f,court:e.target.value}))} />
                </div>
                <div className="form-group">
                  <label className="form-label">District</label>
                  <input className="form-input" placeholder="District"
                    value={form.district} onChange={e=>setForm(f=>({...f,district:e.target.value}))} />
                </div>
                <div className="grid-2" style={{gap:8}}>
                  <div className="form-group">
                    <label className="form-label">No. of Hearings</label>
                    <input className="form-input" type="number" min="0"
                      value={form.hearings} onChange={e=>setForm(f=>({...f,hearings:e.target.value}))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Duration (days)</label>
                    <input className="form-input" type="number" min="0"
                      value={form.duration_days} onChange={e=>setForm(f=>({...f,duration_days:e.target.value}))} />
                  </div>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Crime Description *</label>
              <textarea className="form-textarea" placeholder="Details of the crime/case…" 
                value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} 
                style={{minHeight:80}} />
            </div>

            <div className="form-group">
              <label className="form-label">Judgment Delivered *</label>
              <textarea className="form-textarea" placeholder="Court's judgment details…"
                value={form.judgment} onChange={e=>setForm(f=>({...f,judgment:e.target.value}))} 
                style={{minHeight:80}} />
            </div>

            <div className="form-group">
              <label className="form-label">Judgment Date</label>
              <input className="form-input" type="date" 
                value={form.judgment_date} onChange={e=>setForm(f=>({...f,judgment_date:e.target.value}))} />
            </div>

            <button className="btn btn-gold btn-full" onClick={addCrime} disabled={adding} style={{marginTop:12}}>
              {adding?'Saving…':'💾 Save Crime Record'}
            </button>
          </Panel>
        </div>
      )}

      {/* Info for PDJ */}
      {user.role === 'principal_judge' && (
        <div style={{fontSize:11,color:'var(--text3)',background:'var(--bg3)',border:'1px solid var(--border)',borderRadius:6,padding:12,marginTop:20}}>
          <strong style={{color:'var(--text)'}}>📋 Principal Judge</strong><br/>
          You can search crime records by Aadhaar to review history. Only Court Manager can add new records.
        </div>
      )}
    </div>
  );
}

/* ─── Leave Request (Judge) ────────────────────────────────────  */
export function LeavePage() {
  const [leaves, setLeaves]   = useState([]);
  const [form, setForm]       = useState({ from_date:'', to_date:'', reason:'' });
  const [submitting, setSub]  = useState(false);
  const [msg, setMsg]         = useState('');
  const [loading, setLoad]    = useState(true);

  const load = () => api.get('/leave').then(r=>setLeaves(r.data.data)).finally(()=>setLoad(false));
  useEffect(() => { load(); }, []);

  const submit = async () => {
    setSub(true); setMsg('');
    try { await api.post('/leave', form); setMsg('✅ Request submitted. PDJ has been notified.'); load(); }
    catch(e) { setMsg('❌ ' + (e.response?.data?.message||'Error')); }
    finally { setSub(false); }
  };

  if (loading) return <Spinner />;

  return (
    <div className="grid-2" style={{alignItems:'start'}}>
      <Panel title="📋 My Leave History" noPad>
        <table className="data-table">
          <thead><tr><th>From</th><th>To</th><th>Reason</th><th>Status</th></tr></thead>
          <tbody>
            {leaves.length===0 && <tr><td colSpan="4" style={{textAlign:'center',padding:20,color:'var(--text3)'}}>No requests</td></tr>}
            {leaves.map(l=>(
              <tr key={l._id}>
                <td>{fmt(l.from_date)}</td><td>{fmt(l.to_date)}</td>
                <td style={{fontSize:12}}>{l.reason}</td>
                <td><Badge type={statusBadge(l.status)}>{l.status}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel title="➕ Apply for Leave">
        {msg && <div style={{marginBottom:12,fontSize:13,color:msg.startsWith('✅')?'var(--green)':'var(--red)'}}>{msg}</div>}
        <div className="form-group"><label className="form-label">From Date</label>
          <input className="form-input" type="date" value={form.from_date} onChange={e=>setForm(f=>({...f,from_date:e.target.value}))} /></div>
        <div className="form-group"><label className="form-label">To Date</label>
          <input className="form-input" type="date" value={form.to_date} onChange={e=>setForm(f=>({...f,to_date:e.target.value}))} /></div>
        <div className="form-group"><label className="form-label">Reason</label>
          <textarea className="form-textarea" style={{minHeight:80}} value={form.reason} onChange={e=>setForm(f=>({...f,reason:e.target.value}))} /></div>
        <button className="btn btn-gold btn-full" onClick={submit} disabled={submitting}>{submitting?'Submitting…':'📤 Submit Request'}</button>
      </Panel>
    </div>
  );
}

/* ─── Leave Review (PDJ) ────────────────────────────────────────  */
export function LeaveReviewPage() {
  const [leaves, setLeaves]   = useState([]);
  const [loading, setLoad]    = useState(true);
  const [acting, setActing]   = useState(null);

  const load = () => api.get('/leave').then(r=>setLeaves(r.data.data)).finally(()=>setLoad(false));
  useEffect(() => { load(); }, []);

  const review = async (id, status) => {
    setActing(id);
    try { await api.patch(`/leave/${id}/review`, { status }); load(); }
    catch(e) {}
    finally { setActing(null); }
  };

  if (loading) return <Spinner />;

  return (
    <Panel title="📋 Judge Leave Requests" noPad>
      <table className="data-table">
        <thead><tr><th>Judge</th><th>Court</th><th>From</th><th>To</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          {leaves.length===0 && <tr><td colSpan="7" style={{textAlign:'center',padding:24,color:'var(--text3)'}}>No requests</td></tr>}
          {leaves.map(l=>(
            <tr key={l._id}>
              <td style={{fontWeight:500,color:'var(--text)'}}>{l.judge_id?.name}</td>
              <td style={{fontSize:12}}>{l.judge_id?.court}</td>
              <td>{fmt(l.from_date)}</td><td>{fmt(l.to_date)}</td>
              <td style={{fontSize:12}}>{l.reason}</td>
              <td><Badge type={statusBadge(l.status)}>{l.status}</Badge></td>
              <td>
                {l.status==='Pending' && (
                  <div className="flex-row">
                    <button className="btn btn-teal btn-sm" disabled={acting===l._id} onClick={()=>review(l._id,'Approved')}>✓</button>
                    <button className="btn btn-red btn-sm" disabled={acting===l._id} onClick={()=>review(l._id,'Rejected')}>✗</button>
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

/* ─── Notifications ─────────────────────────────────────────────  */
export function NotificationsPage() {
  const [notifs, setNotifs] = useState([]);
  const [loading, setLoad]  = useState(true);

  const load = () => api.get('/notifications').then(r=>setNotifs(r.data.data)).finally(()=>setLoad(false));
  useEffect(() => { load(); }, []);

  const markAll = async () => { await api.patch('/notifications/read-all'); load(); };

  const COLORS = { case_update:'var(--blue)', hearing:'var(--gold)', assignment:'var(--teal)', leave:'var(--amber)', alert:'var(--red)', judgment:'var(--green)', postponement:'var(--amber)', request:'var(--blue)' };

  if (loading) return <Spinner />;
  const unread = notifs.filter(n=>!n.is_read).length;

  return (
    <Panel title="Inbox" actions={
      unread>0 ? <button className="btn btn-outline btn-sm" onClick={markAll}>Mark All Read</button>
               : <Badge type="green">All read</Badge>
    }>
      {notifs.length===0 && <div className="text-muted">No notifications.</div>}
      {notifs.map(n=>(
        <div key={n._id} className="notif-item">
          <div className="notif-dot-icon" style={{background:n.is_read?'var(--text3)':(COLORS[n.type]||'var(--blue)')}}/>
          <div style={{flex:1}}>
            <div className="notif-msg" style={{color:n.is_read?'var(--text2)':'var(--text)'}}>{n.message}</div>
            <div className="notif-time">{n.type} · {fmt(n.createdAt)}</div>
          </div>
          {!n.is_read && <Badge type="blue">New</Badge>}
        </div>
      ))}
    </Panel>
  );
}

/* ─── AI Assist ─────────────────────────────────────────────────  */
export function AIAssistPage() {
  const [desc, setDesc]       = useState('The accused was found in possession of stolen electronic goods traced to multiple residential burglaries. Evidence includes fingerprints and CCTV footage.');
  const [caseType, setCaseType] = useState('Criminal');
  const [results, setResults] = useState(null);
  const [loading, setLoad]    = useState(false);

  const run = async () => {
    setLoad(true); setResults(null);
    try { const r = await api.post('/ai/similar-cases', { description: desc, case_type: caseType }); setResults(r.data.data); }
    catch(e) { setResults({ error: true }); }
    finally { setLoad(false); }
  };

  return (
    <div>
      <div className="ai-panel">
        <div className="ai-header"><div className="ai-dot"/><div className="ai-title">AI Legal Assistant — Powered by OpenRouter</div></div>
        <div style={{fontSize:12,color:'var(--text3)'}}>Enter a case description to find similar past cases and get judgment recommendations based on precedent.</div>
      </div>
      <div className="grid-2-3" style={{alignItems:'start'}}>
        <Panel title="📝 Input">
          <div className="form-group"><label className="form-label">Case Type</label>
            <select className="form-select" value={caseType} onChange={e=>setCaseType(e.target.value)}>
              {['Criminal','Civil','Family','Property','Labour','Traffic'].map(t=><option key={t}>{t}</option>)}
            </select></div>
          <div className="form-group"><label className="form-label">Case Description</label>
            <textarea className="form-textarea" style={{minHeight:140}} value={desc} onChange={e=>setDesc(e.target.value)} /></div>
          <button className="btn btn-gold btn-full" onClick={run} disabled={loading}>
            {loading?'🤖 Analyzing…':'🤖 Find Similar Cases →'}
          </button>
        </Panel>
        <Panel title="📊 Similar Case Recommendations">
          {loading && <Spinner />}
          {!loading&&!results && <div className="text-muted">Results will appear here.</div>}
          {results?.error && <div className="text-muted">Could not connect to AI. Check OPENROUTER_API_KEY in backend .env</div>}
          {results&&!results.error && (
            <div className="gap-y">
              {results.ai_recommendation && (
                <div style={{background:'var(--gold-dim)',border:'1px solid rgba(200,164,74,0.2)',borderRadius:'var(--radius)',padding:'12px 14px',fontSize:13,color:'var(--text2)'}}>
                  <strong style={{color:'var(--gold2)'}}>⚖ AI Guidance:</strong> {results.ai_recommendation}
                </div>
              )}
              {results.similar?.map((s,i)=>(
                <div key={i} className="sim-card">
                  <div className="sim-card-title">{i+1}. {s.case_ref} — <Badge type={s.similarity_score==='High'?'red':s.similarity_score==='Medium'?'amber':'blue'}>{s.similarity_score}</Badge></div>
                  <div className="sim-card-desc">{s.description}</div>
                  <div className="sim-card-judgment"><strong style={{color:'var(--green)'}}>Recommended:</strong> {s.recommendation||s.judgment}</div>
                  <div className="sim-meta">
                    {s.judge&&<Badge type="blue">{s.judge}</Badge>}
                    {s.court&&<Badge type="teal">{s.court}</Badge>}
                    {s.hearings&&<Badge type="gold">{s.hearings} hearings</Badge>}
                    {s.duration&&<Badge type="amber">{s.duration}</Badge>}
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
