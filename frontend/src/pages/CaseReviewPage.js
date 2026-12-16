import React, { useEffect, useState } from 'react';
import { Panel, Badge, Spinner, statusBadge, fmt } from '../components/UI';
import api from '../utils/api';

export default function CaseReviewPage() {
  const [cases, setCases]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [processing, setProc]   = useState(null);
  const [rejectId, setRejectId] = useState(null);
  const [reason, setReason]     = useState('');
  const [accepted, setAccepted] = useState([]);

  const load = () => {
    api.get('/cases').then(r => setCases(r.data.data)).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const accept = async (id) => {
    setProc(id);
    try {
      const r = await api.patch(`/cases/${id}/court-accept`);
      setAccepted(prev => [...prev, r.data.data]);
      load();
    } catch(e) { alert(e.response?.data?.message||'Error'); }
    finally { setProc(null); }
  };

  const reject = async () => {
    setProc(rejectId);
    try { await api.patch(`/cases/${rejectId}/court-reject`, { reason }); setRejectId(null); setReason(''); load(); }
    catch(e) { alert(e.response?.data?.message||'Error'); }
    finally { setProc(null); }
  };

  if (loading) return <Spinner />;

  return (
    <div className="gap-y">
      {/* Reject modal */}
      {rejectId && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:100 }}>
          <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', padding:28, width:360 }}>
            <div style={{ fontFamily:'var(--font-display)', fontSize:16, marginBottom:14 }}>Reject Case</div>
            <div className="form-group">
              <label className="form-label">Reason for rejection</label>
              <textarea className="form-textarea" style={{minHeight:80}} value={reason} onChange={e => setReason(e.target.value)} />
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <button className="btn btn-red" style={{flex:1}} onClick={reject} disabled={!!processing}>Reject</button>
              <button className="btn btn-outline" style={{flex:1}} onClick={() => { setRejectId(null); setReason(''); }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Success banners */}
      {accepted.map(c => (
        <div key={c._id} className="ai-panel">
          <div className="ai-header"><div className="ai-dot"/><div className="ai-title">✅ Case Accepted — Case Number Generated</div></div>
          <div style={{ fontSize:13, color:'var(--text2)', lineHeight:2 }}>
            <strong style={{color:'var(--gold2)'}}>{c.case_number}</strong> generated. &nbsp;
            Judge: <strong style={{color:'var(--text)'}}>{c.ai_assigned_judge?.name||'Assigned'}</strong> · Court: <strong style={{color:'var(--text)'}}>{c.court}</strong>
            <br/><span style={{fontSize:11, color:'var(--text3)'}}>{c.ai_assignment_reason}</span>
          </div>
        </div>
      ))}

      {/* Pending review */}
      <Panel title={`🏛 Cases Filed by Lawyers — Pending Review (${cases.length})`} noPad>
        {cases.length===0 && (
          <div style={{padding:28,textAlign:'center',color:'var(--text3)'}}>No cases pending review.</div>
        )}
        {cases.map(c => (
          <div key={c._id} style={{ padding:'16px 20px', borderBottom:'1px solid var(--border)' }}>
            <div className="flex-row mb-2">
              <div>
                <div style={{ fontSize:14, fontWeight:500 }}>{c.title}</div>
                <div style={{ fontSize:12, color:'var(--text3)', marginTop:2 }}>
                  Citizen: <strong style={{color:'var(--gold2)'}}>{c.citizen_id?.name}</strong> ·
                  Lawyer: <strong style={{color:'var(--teal)'}}>{c.lawyer_id?.name}</strong> ·
                  Filed: {fmt(c.createdAt)}
                </div>
              </div>
              <div className="flex-row ml-auto">
                <Badge type="blue">{c.case_type}</Badge>
                {c.priority!=='Normal' && <Badge type="amber">{c.priority}</Badge>}
              </div>
            </div>
            <div style={{ fontSize:12, color:'var(--text2)', background:'var(--bg3)', borderRadius:'var(--radius)', padding:'8px 12px', marginBottom:10, lineHeight:1.6 }}>
              {c.description}
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginBottom:10 }}>
              District: {c.district||'—'}
            </div>
            <div className="flex-row">
              <button className="btn btn-teal btn-sm" onClick={() => accept(c._id)} disabled={processing===c._id}>
                {processing===c._id ? '🤖 AI Assigning…' : '✓ Accept & Auto-Assign Judge'}
              </button>
              <button className="btn btn-red btn-sm" onClick={() => setRejectId(c._id)}>
                ✗ Reject
              </button>
            </div>
          </div>
        ))}
      </Panel>
    </div>
  );
}
