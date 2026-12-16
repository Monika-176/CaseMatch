// LawyersPage.js
import React, { useEffect, useState } from 'react';
import { Panel, Badge, ProgBar, Spinner } from '../components/UI';
import api from '../utils/api';

export function LawyersPage() {
  const [lawyers, setLawyers] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/lawyers').then(r => setLawyers(r.data.data)).finally(() => setLoading(false));
  }, []);

  const filtered = lawyers.filter(l =>
    l.name.toLowerCase().includes(search.toLowerCase()) ||
    (l.specialization||'').toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="flex-row" style={{ marginBottom:18 }}>
        <input className="form-input" style={{ maxWidth:340 }}
          placeholder="🔍  Search by name or specialization…"
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <div className="lawyer-grid">
        {filtered.map(l => {
          const winRate = l.cases_handled > 0 ? Math.round((l.cases_won / l.cases_handled) * 100) : 0;
          const color   = winRate >= 70 ? 'var(--green)' : winRate >= 50 ? 'var(--amber)' : 'var(--red)';
          const isSelected = selected?._id === l._id;
          return (
            <div key={l._id} className={`lawyer-card${isSelected ? ' active' : ''}`}
              style={{ borderColor: isSelected ? 'var(--gold)' : '' }}
              onClick={() => setSelected(isSelected ? null : l)}>
              <div className="l-avatar">{l.name.split(' ').map(w=>w[0]).join('').slice(0,2)}</div>
              <div className="l-name">{l.name}</div>
              <div className="l-spec">{l.specialization} Law · {l.experience_years} yrs exp.</div>
              <div className="flex-row mb-2">
                <Badge type="blue">{l.specialization}</Badge>
                <span style={{ fontSize:11, color:'var(--text3)', marginLeft:'auto' }}>₹{l.fees?.toLocaleString()} / case</span>
              </div>
              <div style={{ fontSize:11, color:'var(--text3)', marginBottom:4 }}>
                Win Rate: <strong style={{ color }}>{winRate}%</strong>
                <span style={{ marginLeft:8, color:'var(--text3)' }}>
                  {l.cases_won}W / {l.cases_lost}L / {l.cases_handled} total
                </span>
              </div>
              <ProgBar value={winRate} color={color} />
              <div style={{ marginTop:12 }}>
                <button className="btn btn-gold btn-sm btn-full">Request This Lawyer</button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && <div className="text-muted">No lawyers found.</div>}
      </div>
    </div>
  );
}

// MyCasesPage.js
import { useAuth } from '../context/AuthContext';
import { statusBadge, fmt } from '../components/UI';

export function MyCasesPage() {
  const { user } = useAuth();
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [hearings, setHearings] = useState([]);
  const [judgment, setJudgment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get('/cases').then(r => setCases(r.data.data)).finally(() => setLoading(false));
  }, []);

  const selectCase = async (c) => {
    setSelected(c);
    const r = await api.get('/hearings');
    setHearings(r.data.data.filter(h => h.case_id?._id === c._id || h.case_id === c._id));
  };

  const submitJudgment = async () => {
    if (!judgment) return;
    setSubmitting(true);
    try {
      await api.patch(`/cases/${selected._id}/judgment`, { judgment });
      const r = await api.get('/cases');
      setCases(r.data.data);
      setSelected(prev => ({ ...prev, judgment, status:'Closed' }));
    } catch(e) {}
    finally { setSubmitting(false); }
  };

  if (loading) return <Spinner />;

  return (
    <div className="grid-3-2" style={{ alignItems:'start' }}>
      <Panel title={`📁 ${user.role === 'judge' ? 'Assigned' : 'My'} Cases`} noPad>
        <table className="data-table">
          <thead><tr>
            <th>Case No.</th><th>Title</th><th>Type</th><th>Status</th><th>Filed</th>
          </tr></thead>
          <tbody>
            {cases.length === 0 && (
              <tr><td colSpan="5" style={{ textAlign:'center', padding:24, color:'var(--text3)' }}>No cases found</td></tr>
            )}
            {cases.map(c => (
              <tr key={c._id} style={{ cursor:'pointer' }} onClick={() => selectCase(c)}>
                <td className="td-primary">{c.case_number || '—'}</td>
                <td style={{ maxWidth:160, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{c.title}</td>
                <td><Badge type="blue">{c.case_type}</Badge></td>
                <td><Badge type={statusBadge(c.status)}>{c.status}</Badge></td>
                <td style={{ fontSize:12 }}>{fmt(c.filed_date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <div className="gap-y">
        {selected ? (
          <>
            <Panel title={`📋 ${selected.case_number || 'Case Details'}`}>
              <div style={{ fontSize:13, color:'var(--text2)', lineHeight:2 }}>
                <div><strong style={{color:'var(--text)'}}>Title:</strong> {selected.title}</div>
                <div><strong style={{color:'var(--text)'}}>Type:</strong> <Badge type="blue">{selected.case_type}</Badge></div>
                <div><strong style={{color:'var(--text)'}}>Priority:</strong> {selected.priority}</div>
                <div><strong style={{color:'var(--text)'}}>Status:</strong> <Badge type={statusBadge(selected.status)}>{selected.status}</Badge></div>
                <div><strong style={{color:'var(--text)'}}>Court:</strong> {selected.court || '—'}</div>
                <div><strong style={{color:'var(--text)'}}>Judge:</strong> {selected.judge_id?.name || '—'}</div>
                <div><strong style={{color:'var(--text)'}}>Lawyer:</strong> {selected.lawyer_id?.name || '—'}</div>
                <div><strong style={{color:'var(--text)'}}>Filed:</strong> {fmt(selected.filed_date)}</div>
                {selected.next_hearing && <div><strong style={{color:'var(--text)'}}>Next Hearing:</strong> {fmt(selected.next_hearing)}</div>}
              </div>
              <div style={{ marginTop:14, background:'var(--bg3)', borderRadius:'var(--radius)', padding:'10px 14px', fontSize:13, color:'var(--text2)' }}>
                {selected.description}
              </div>
              {selected.judgment && (
                <div style={{ marginTop:12, background:'var(--green-dim)', border:'1px solid rgba(76,221,138,0.2)', borderRadius:'var(--radius)', padding:'10px 14px' }}>
                  <div style={{ fontSize:11, color:'var(--green)', fontWeight:500, marginBottom:4 }}>⚖ JUDGMENT</div>
                  <div style={{ fontSize:13, color:'var(--text2)' }}>{selected.judgment}</div>
                  <div style={{ fontSize:11, color:'var(--text3)', marginTop:4 }}>Delivered: {fmt(selected.judgment_date)}</div>
                </div>
              )}
            </Panel>

            {user.role === 'judge' && selected.status !== 'Closed' && (
              <Panel title="⚖ Deliver Judgment">
                <textarea className="form-textarea" placeholder="Write the judgment…"
                  value={judgment} onChange={e => setJudgment(e.target.value)} />
                <button className="btn btn-gold btn-full" style={{ marginTop:10 }}
                  onClick={submitJudgment} disabled={submitting}>
                  {submitting ? 'Submitting…' : '✅ Submit Judgment'}
                </button>
              </Panel>
            )}

            {hearings.length > 0 && (
              <Panel title="📅 Hearing History">
                {hearings.map(h => {
                  const d = new Date(h.scheduled_date);
                  return (
                    <HearingItem key={h._id}
                      day={d.getDate()} month={d.toLocaleString('en',{month:'short'})}
                      caseTitle={`Hearing — ${h.status}`}
                      sub={h.outcome || h.notes || ''}
                      badge={h.status} badgeType={statusBadge(h.status)} />
                  );
                })}
              </Panel>
            )}
          </>
        ) : (
          <Panel title="ℹ Case Details">
            <div className="text-muted">Click a case to view details.</div>
          </Panel>
        )}
      </div>
    </div>
  );
}

// AllCasesPage — for PDJ / court manager
export function AllCasesPage() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    api.get('/cases').then(r => setCases(r.data.data)).finally(() => setLoading(false));
  }, []);

  const filtered = cases.filter(c =>
    !filter || c.case_type === filter || c.status === filter
  );

  if (loading) return <Spinner />;

  return (
    <Panel title="📁 All Cases" noPad actions={
      <select className="form-select" style={{ width:160 }} value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All Types</option>
        {['Criminal','Civil','Family','Property','Ongoing','Closed','Scheduled'].map(v => <option key={v}>{v}</option>)}
      </select>
    }>
      <table className="data-table">
        <thead><tr>
          <th>Case No.</th><th>Title</th><th>Type</th><th>Citizen</th><th>Judge</th><th>Status</th><th>Filed</th>
        </tr></thead>
        <tbody>
          {filtered.map(c => (
            <tr key={c._id}>
              <td className="td-primary">{c.case_number || '—'}</td>
              <td style={{ maxWidth:180, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{c.title}</td>
              <td><Badge type="blue">{c.case_type}</Badge></td>
              <td style={{ fontSize:12 }}>{c.citizen_id?.name || '—'}</td>
              <td style={{ fontSize:12 }}>{c.judge_id?.name || '—'}</td>
              <td><Badge type={statusBadge(c.status)}>{c.status}</Badge></td>
              <td style={{ fontSize:12 }}>{fmt(c.filed_date)}</td>
            </tr>
          ))}
          {filtered.length === 0 && (
            <tr><td colSpan="7" style={{ textAlign:'center', padding:24, color:'var(--text3)' }}>No cases found</td></tr>
          )}
        </tbody>
      </table>
    </Panel>
  );
}

// PendingCasesPage — for lawyers to accept
export function PendingCasesPage() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(null);

  const load = () => {
    api.get('/cases').then(r => {
      setCases(r.data.data.filter(c => c.status === 'Submitted'));
    }).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const accept = async (id) => {
    setAccepting(id);
    try {
      await api.patch(`/cases/${id}/assign-lawyer`);
      load();
    } catch(e) {}
    finally { setAccepting(null); }
  };

  if (loading) return <Spinner />;

  return (
    <Panel title="📋 Pending Cases — Available to Accept" noPad>
      <table className="data-table">
        <thead><tr>
          <th>Title</th><th>Type</th><th>Priority</th><th>District</th><th>Filed</th><th>Action</th>
        </tr></thead>
        <tbody>
          {cases.length === 0 && (
            <tr><td colSpan="6" style={{ textAlign:'center', padding:24, color:'var(--text3)' }}>No pending cases</td></tr>
          )}
          {cases.map(c => (
            <tr key={c._id}>
              <td style={{ maxWidth:200, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{c.title}</td>
              <td><Badge type="blue">{c.case_type}</Badge></td>
              <td><Badge type={c.priority !== 'Normal' ? 'amber' : 'blue'}>{c.priority}</Badge></td>
              <td style={{ fontSize:12 }}>{c.district || '—'}</td>
              <td style={{ fontSize:12 }}>{fmt(c.filed_date)}</td>
              <td>
                <button className="btn btn-teal btn-sm" onClick={() => accept(c._id)} disabled={accepting === c._id}>
                  {accepting === c._id ? '…' : '✓ Accept'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

// Need to add HearingItem import
const { HearingItem } = require('../components/UI');
