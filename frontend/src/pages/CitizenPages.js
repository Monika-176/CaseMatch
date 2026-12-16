import React, { useEffect, useState } from 'react';
import { Panel, Badge, ProgBar, Spinner, statusBadge, fmt, HearingItem } from '../components/UI';
import api from '../utils/api';

/* ─── Find Lawyer & File Case (Citizen) ──────────────────────── */
export function FindLawyerPage() {
  const [lawyers, setLawyers]   = useState([]);
  const [search, setSearch]     = useState('');
  const [selected, setSelected] = useState(null);
  const [form, setForm]         = useState({ title:'', description:'', case_type:'Criminal', priority:'Normal', district:'' });
  const [loading, setLoading]   = useState(true);
  const [sending, setSending]   = useState(false);
  const [success, setSuccess]   = useState(false);
  const [error, setError]       = useState('');

  useEffect(() => {
    api.get('/lawyers').then(r => setLawyers(r.data.data)).finally(() => setLoading(false));
  }, []);

  const filtered = lawyers.filter(l =>
    l.name.toLowerCase().includes(search.toLowerCase()) ||
    (l.specialization||'').toLowerCase().includes(search.toLowerCase())
  );

  const sendRequest = async () => {
    if (!selected) return setError('Please select a lawyer first.');
    if (!form.title || !form.description) return setError('Title and description are required.');
    setError(''); setSending(true);
    try {
      await api.post('/cases', { ...form, lawyer_id: selected._id });
      setSuccess(true);
    } catch(e) {
      setError(e.response?.data?.message || 'Failed to send request');
    } finally { setSending(false); }
  };

  if (loading) return <Spinner />;

  if (success) return (
    <div className="panel" style={{ maxWidth:520, margin:'0 auto' }}>
      <div className="panel-body" style={{ textAlign:'center', padding:40 }}>
        <div style={{ fontSize:48, marginBottom:12 }}>✅</div>
        <h2 style={{ fontFamily:'var(--font-display)', color:'var(--gold2)', marginBottom:10 }}>Request Sent!</h2>
        <p style={{ color:'var(--text2)', marginBottom:20 }}>
          Your case request has been sent to <strong style={{color:'var(--text)'}}>{selected?.name}</strong>.<br/>
          You'll be notified when they accept or reject.
        </p>
        <button className="btn btn-gold btn-full" onClick={() => { setSuccess(false); setSelected(null); setForm({ title:'', description:'', case_type:'Criminal', priority:'Normal', district:'' }); }}>
          Send Another Request
        </button>
      </div>
    </div>
  );

  return (
    <div>
      <div className="grid-2" style={{ alignItems:'start' }}>
        {/* Lawyer list */}
        <div>
          <div style={{ marginBottom:14 }}>
            <input className="form-input" placeholder="🔍  Search by name or specialization…"
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="gap-y" style={{ gap:12 }}>
            {filtered.map(l => {
              const winRate = l.cases_handled > 0 ? Math.round((l.cases_won/l.cases_handled)*100) : 0;
              const color   = winRate>=70?'var(--green)':winRate>=50?'var(--amber)':'var(--red)';
              const isSel   = selected?._id === l._id;
              return (
                <div key={l._id} className="lawyer-card" onClick={() => setSelected(isSel?null:l)}
                  style={{ borderColor: isSel?'var(--gold)':'' }}>
                  <div className="flex-row mb-2">
                    <div className="l-avatar">{l.name.split(' ').map(w=>w[0]).join('').slice(0,2)}</div>
                    <div style={{ flex:1 }}>
                      <div className="l-name">{l.name}</div>
                      <div className="l-spec">{l.specialization} Law · {l.experience_years} yrs</div>
                    </div>
                    <div>
                      <Badge type="gold">₹{(l.fees||0).toLocaleString()}</Badge>
                    </div>
                  </div>
                  <div className="flex-row mb-1">
                    <Badge type="blue">{l.specialization}</Badge>
                    <span style={{ fontSize:11, color:'var(--text3)', marginLeft:'auto' }}>
                      Win Rate: <strong style={{color}}>{winRate}%</strong>
                      <span style={{color:'var(--text3)'}}> ({l.cases_won}W/{l.cases_lost}L)</span>
                    </span>
                  </div>
                  <ProgBar value={winRate} color={color} />
                  {isSel && (
                    <div style={{ marginTop:10, padding:'8px 10px', background:'var(--gold-dim)', borderRadius:'var(--radius)', fontSize:12, color:'var(--gold2)' }}>
                      ✓ Selected — fill the form on the right to send your request
                    </div>
                  )}
                </div>
              );
            })}
            {filtered.length === 0 && <div className="text-muted">No lawyers found.</div>}
          </div>
        </div>

        {/* Case request form */}
        <Panel title={selected ? `📝 Send Request to ${selected.name}` : '📝 Select a Lawyer First'}>
          {error && <div className="auth-error" style={{ marginBottom:14 }}>⚠ {error}</div>}
          {!selected && (
            <div className="text-muted">Click on a lawyer profile on the left to select them, then fill this form.</div>
          )}
          {selected && (
            <div className="gap-y">
              <div style={{ background:'var(--bg3)', borderRadius:'var(--radius)', padding:'10px 14px', fontSize:13 }}>
                <div style={{color:'var(--text3)'}}>Selected Lawyer</div>
                <div style={{color:'var(--gold2)', fontWeight:500}}>{selected.name}</div>
                <div style={{color:'var(--text3)', fontSize:12}}>{selected.specialization} · ₹{(selected.fees||0).toLocaleString()}</div>
              </div>
              <div className="form-group">
                <label className="form-label">Case Title *</label>
                <input className="form-input" placeholder="Brief title of your case"
                  value={form.title} onChange={e => setForm(f=>({...f,title:e.target.value}))} />
              </div>
              <div className="form-group">
                <label className="form-label">Case Type *</label>
                <select className="form-select" value={form.case_type} onChange={e => setForm(f=>({...f,case_type:e.target.value}))}>
                  {['Criminal','Civil','Family','Property','Labour','Traffic','Other'].map(t=><option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Priority</label>
                <select className="form-select" value={form.priority} onChange={e => setForm(f=>({...f,priority:e.target.value}))}>
                  {['Normal','Senior Citizen','Differently-Abled','Emergency'].map(p=><option key={p}>{p}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">District</label>
                <input className="form-input" placeholder="e.g. Chennai" value={form.district} onChange={e => setForm(f=>({...f,district:e.target.value}))} />
              </div>
              <div className="form-group">
                <label className="form-label">Case Description *</label>
                <textarea className="form-textarea" placeholder="Describe your case in detail…"
                  value={form.description} onChange={e => setForm(f=>({...f,description:e.target.value}))} />
              </div>
              <button className="btn btn-gold btn-full" onClick={sendRequest} disabled={sending}>
                {sending ? 'Sending…' : '📤 Send Case Request to Lawyer'}
              </button>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

/* ─── Citizen: My Cases ───────────────────────────────────────── */
export function CitizenMyCasesPage() {
  const [cases, setCases]   = useState([]);
  const [selected, setSel]  = useState(null);
  const [hearings, setH]    = useState([]);
  const [loading, setLoad]  = useState(true);

  useEffect(() => {
    api.get('/cases').then(r => setCases(r.data.data)).finally(() => setLoad(false));
  }, []);

  const selectCase = async (c) => {
    setSel(c);
    const r = await api.get(`/hearings?case_id=${c._id}`);
    setH(r.data.data);
  };

  if (loading) return <Spinner />;

  const statusColor = (s) => {
    if (s==='Judgment Delivered'||s==='Closed') return 'var(--green)';
    if (s==='Lawyer Rejected'||s==='Court Rejected') return 'var(--red)';
    if (s==='Ongoing'||s==='Scheduled') return 'var(--blue)';
    return 'var(--amber)';
  };

  return (
    <div className="grid-3-2" style={{ alignItems:'start' }}>
      <Panel title="📁 My Cases" noPad>
        <table className="data-table">
          <thead><tr>
            <th>Case No.</th><th>Title</th><th>Type</th><th>Status</th>
          </tr></thead>
          <tbody>
            {cases.length===0 && (
              <tr><td colSpan="4" style={{textAlign:'center',padding:24,color:'var(--text3)'}}>No cases filed yet</td></tr>
            )}
            {cases.map(c => (
              <tr key={c._id} style={{cursor:'pointer'}} onClick={() => selectCase(c)}>
                <td className="td-primary">{c.case_number||'—'}</td>
                <td style={{maxWidth:160,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{c.title}</td>
                <td><Badge type="blue">{c.case_type}</Badge></td>
                <td><Badge type={statusBadge(c.status)}>{c.status}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <div className="gap-y">
        {selected ? (
          <>
            <Panel title={selected.case_number||'Case Details'}>
              <div style={{ fontSize:13, color:'var(--text2)', lineHeight:2 }}>
                <div><strong style={{color:'var(--text)'}}>Title:</strong> {selected.title}</div>
                <div><strong style={{color:'var(--text)'}}>Type:</strong> <Badge type="blue">{selected.case_type}</Badge></div>
                <div><strong style={{color:'var(--text)'}}>Status:</strong> <Badge type={statusBadge(selected.status)}>{selected.status}</Badge></div>
                <div><strong style={{color:'var(--text)'}}>Lawyer:</strong> {selected.lawyer_id?.name||'—'}</div>
                <div><strong style={{color:'var(--text)'}}>Judge:</strong> {selected.judge_id?.name||'Not yet assigned'}</div>
                <div><strong style={{color:'var(--text)'}}>Court:</strong> {selected.court||'—'}</div>
                {selected.next_hearing && <div><strong style={{color:'var(--text)'}}>Next Hearing:</strong> {fmt(selected.next_hearing)}</div>}
                {selected.lawyer_reject_reason && (
                  <div style={{color:'var(--red)'}}>Lawyer rejection reason: {selected.lawyer_reject_reason}</div>
                )}
                {selected.court_reject_reason && (
                  <div style={{color:'var(--red)'}}>Court rejection reason: {selected.court_reject_reason}</div>
                )}
              </div>
              <div style={{marginTop:12,background:'var(--bg3)',borderRadius:'var(--radius)',padding:'10px 14px',fontSize:13,color:'var(--text2)'}}>
                {selected.description}
              </div>
              {/* Judgment — visible to citizen */}
              {selected.judgment && (
                <div style={{marginTop:12,background:'var(--green-dim)',border:'1px solid rgba(76,221,138,0.2)',borderRadius:'var(--radius)',padding:'12px 14px'}}>
                  <div style={{fontSize:11,color:'var(--green)',fontWeight:500,marginBottom:4}}>⚖ JUDGMENT — {fmt(selected.judgment_date)}</div>
                  <div style={{fontSize:13,color:'var(--text2)'}}>{selected.judgment}</div>
                </div>
              )}
            </Panel>

            {hearings.length > 0 && (
              <Panel title="📅 Hearing Schedule">
                {hearings.map(h => {
                  const d = new Date(h.scheduled_date);
                  return <HearingItem key={h._id}
                    day={d.getDate()} month={d.toLocaleString('en',{month:'short'})}
                    caseTitle={`Hearing — ${h.status}`}
                    sub={h.outcome||h.notes||''}
                    badge={h.status} badgeType={statusBadge(h.status)} />;
                })}
              </Panel>
            )}
          </>
        ) : (
          <Panel title="ℹ Details"><div className="text-muted">Click a case to view details.</div></Panel>
        )}
      </div>
    </div>
  );
}
