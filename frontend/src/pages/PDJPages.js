import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Panel, Badge, Spinner, EfficiencyRing, ProgBar, statusBadge, fmt } from '../components/UI';
import api from '../utils/api';

export function AllCasesPage() {
  const navigate = useNavigate();
  const [cases, setCases] = useState([]);
  const [loading, setLoad] = useState(true);
  const [filter, setFilter] = useState('');
  const [searchCaseNo, setSearchCaseNo] = useState('');
  const [selected, setSel] = useState(null);
  const [reassignForm, setRF] = useState({ new_judge_id: '', reason: 'Judge Overload' });
  const [judges, setJudges] = useState([]);
  const [reassigning, setReassigning] = useState(false);

  const load = async () => {
    setLoad(true);
    try {
      const [c, j] = await Promise.all([api.get('/cases'), api.get('/judges')]);
      setCases(c.data.data);
      setJudges(j.data.data);
    } finally {
      setLoad(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = cases.filter((c) => {
    const matchFilter = !filter || c.status === filter || c.case_type === filter;
    const matchSearch = !searchCaseNo || c.case_number?.toLowerCase().includes(searchCaseNo.toLowerCase());
    return matchFilter && matchSearch;
  });

  const openCase = (caseNumber) => {
    if (caseNumber) navigate(`/cases/${encodeURIComponent(caseNumber)}`);
  };

  const startReassign = (c) => {
    setSel(c);
    setRF({ new_judge_id: '', reason: 'Judge Overload' });
  };

  const reassign = async () => {
    if (!selected || !reassignForm.new_judge_id) return;
    setReassigning(true);
    try {
      await api.patch(`/cases/${selected._id}/reassign`, reassignForm);
      await load();
      setSel(null);
    } catch (e) {
      alert(e.response?.data?.message || 'Error');
    } finally {
      setReassigning(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="grid-3-2" style={{ alignItems: 'start' }}>
      <Panel
        title="📁 Case Management"
        noPad
        actions={
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search case number..."
              value={searchCaseNo}
              onChange={(e) => setSearchCaseNo(e.target.value)}
              style={{ padding: '6px 10px', fontSize: 12, border: '1px solid var(--border)', borderRadius: 4, background: 'var(--surface2)', color: 'var(--text)' }}
            />
            <select className="form-select" style={{ width: 170 }} value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All</option>
              {['Criminal', 'Civil', 'Family', 'Property', 'Scheduled', 'Ongoing', 'Judgment Delivered', 'Closed'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
        }
      >
        <table className="data-table">
          <thead>
            <tr>
              <th>Case No.</th>
              <th>Title</th>
              <th>Type</th>
              <th>Judge</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr key={c._id}>
                <td className="td-primary" style={{ cursor: 'pointer' }} onClick={() => openCase(c.case_number)}>
                  {c.case_number || '—'}
                </td>
                <td style={{ maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title}</td>
                <td><Badge type="blue">{c.case_type}</Badge></td>
                <td style={{ fontSize: 12 }}>{c.judge_id?.name || '—'}</td>
                <td><Badge type={statusBadge(c.status)}>{c.status}</Badge></td>
                <td>
                  <div className="flex-row" style={{ gap: 6 }}>
                    <button className="btn btn-outline btn-sm" onClick={() => openCase(c.case_number)}>View</button>
                    {['Scheduled', 'Ongoing', 'Court Accepted'].includes(c.status) && (
                      <button className="btn btn-gold btn-sm" onClick={() => startReassign(c)}>Reassign</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: 24, color: 'var(--text3)' }}>No cases</td>
              </tr>
            )}
          </tbody>
        </table>
      </Panel>

      <div className="gap-y">
        {selected ? (
          <Panel title={`🔄 Reassign ${selected.case_number || 'Case'}`}>
            <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.9, marginBottom: 14 }}>
              <div><strong style={{ color: 'var(--text)' }}>Title:</strong> {selected.title}</div>
              <div><strong style={{ color: 'var(--text)' }}>Current Judge:</strong> {selected.judge_id?.name || '—'}</div>
              <div><strong style={{ color: 'var(--text)' }}>Next Hearing:</strong> {selected.next_hearing ? fmt(selected.next_hearing) : '—'}</div>
            </div>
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
                  .filter((j) => String(j._id) !== String(selected.judge_id?._id))
                  .map((j) => (
                    <option key={j._id} value={j._id}>
                      {j.name} (Eff: {j.efficiency_score}%, Pending: {j.cases_pending})
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex-row" style={{ gap: 8 }}>
              <button className="btn btn-gold" style={{ flex: 1 }} onClick={reassign} disabled={reassigning}>
                {reassigning ? 'Reassigning…' : '✓ Confirm Reassignment'}
              </button>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setSel(null)}>Cancel</button>
            </div>
          </Panel>
        ) : (
          <Panel title="📄 Case Access">
            <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 2 }}>
              <div>Open any case to review description, full hearing history, and scheduling details.</div>
              <div>Case pages also let you reassign directly when the case is still active.</div>
              <div>All hearings are shown in chronological order on the case page.</div>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

export function JudgeProfilesPage() {
  const navigate = useNavigate();
  const [judges, setJudges] = useState([]);
  const [searchJudge, setSearchJudge] = useState('');
  const [profile, setProfile] = useState(null);
  const [loading, setLoad] = useState(true);
  const [profLoading, setProfLoad] = useState(false);

  useEffect(() => {
    api.get('/judges').then((r) => setJudges(r.data.data)).finally(() => setLoad(false));
  }, []);

  const loadProfile = async (id) => {
    setProfLoad(true);
    try {
      const r = await api.get(`/judges/${id}/profile`);
      setProfile(r.data.data);
    } finally {
      setProfLoad(false);
    }
  };

  const filteredJudges = searchJudge
    ? judges.filter((j) => j.name.toLowerCase().includes(searchJudge.toLowerCase()))
    : judges;

  if (loading) return <Spinner />;

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <div className="gap-y">
        <div style={{ marginBottom: 12 }}>
          <input
            type="text"
            placeholder="Search judges by name..."
            value={searchJudge}
            onChange={(e) => setSearchJudge(e.target.value)}
            style={{ width: '100%', padding: '8px 12px', fontSize: 12, border: '1px solid var(--border)', borderRadius: 4, background: 'var(--surface2)', color: 'var(--text)' }}
          />
        </div>
        {filteredJudges.map((j) => (
          <div key={j._id} className="lawyer-card" onClick={() => loadProfile(j._id)} style={{ borderColor: profile?.judge?._id === j._id ? 'var(--gold)' : '' }}>
            <div className="flex-row mb-2">
              <EfficiencyRing score={j.efficiency_score} />
              <div style={{ flex: 1, marginLeft: 14 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>{j.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text3)' }}>{j.court} · {j.district}</div>
                <div className="flex-row" style={{ gap: 6, marginTop: 6 }}>
                  <Badge type={j.efficiency_score >= 90 ? 'green' : j.efficiency_score >= 80 ? 'amber' : 'red'}>Score: {j.efficiency_score}</Badge>
                  <Badge type={j.is_on_leave ? 'red' : 'green'}>{j.is_on_leave ? 'On Leave' : 'Active'}</Badge>
                  {j.cases_pending > 50 && <Badge type="red">Overloaded</Badge>}
                </div>
              </div>
            </div>
            <div className="flex-row" style={{ fontSize: 12, color: 'var(--text3)', gap: 16 }}>
              <span>✅ {j.cases_completed} completed</span>
              <span>⏳ {j.cases_pending} pending</span>
            </div>
            <ProgBar
              value={j.efficiency_score}
              color={j.efficiency_score >= 90 ? 'var(--green)' : j.efficiency_score >= 80 ? 'var(--amber)' : 'var(--red)'}
              style={{ marginTop: 8 }}
            />
          </div>
        ))}
      </div>

      <div className="gap-y">
        {profLoading && <Spinner />}
        {!profLoading && !profile && (
          <Panel title="ℹ Judge Profile"><div className="text-muted">Click a judge to see profile details, recent cases, and recent hearings.</div></Panel>
        )}
        {profile && !profLoading && (
          <>
            <Panel title={`👨‍⚖️ ${profile.judge.name}`}>
              <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 2 }}>
                <div>📍 {profile.judge.court} · {profile.judge.district}</div>
                <div>📧 {profile.judge.email}</div>
                {profile.judge.phone && <div>📞 {profile.judge.phone}</div>}
                <div>🏖 On Leave: <strong style={{ color: profile.judge.is_on_leave ? 'var(--red)' : 'var(--green)' }}>{profile.judge.is_on_leave ? 'Yes' : 'No'}</strong></div>
              </div>
              {profile.statsByType?.length > 0 && (
                <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {profile.statsByType.map((s) => (
                    <div key={s._id} style={{ background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '6px 12px', fontSize: 12 }}>
                      <span style={{ color: 'var(--text3)' }}>{s._id}: </span>
                      <strong style={{ color: 'var(--text)' }}>{s.count}</strong>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="📁 Recent Cases" noPad>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Case No.</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {profile.cases.slice(0, 10).map((c) => (
                    <tr key={c._id}>
                      <td className="td-primary">{c.case_number || '—'}</td>
                      <td><Badge type="blue">{c.case_type}</Badge></td>
                      <td><Badge type={statusBadge(c.status)}>{c.status}</Badge></td>
                      <td>
                        {c.case_number ? (
                          <button className="btn btn-outline btn-sm" onClick={() => navigate(`/cases/${encodeURIComponent(c.case_number)}`)}>
                            Open Case
                          </button>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                  {profile.cases.length === 0 && (
                    <tr>
                      <td colSpan="4" style={{ textAlign: 'center', padding: 16, color: 'var(--text3)' }}>No cases</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Panel>

            {profile.hearings?.length > 0 && (
              <Panel title="📅 Recent Hearings" noPad>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Case</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.hearings.slice(0, 10).map((h) => (
                      <tr key={h._id}>
                        <td>{fmt(h.scheduled_date)}</td>
                        <td>{h.start_time || '—'}</td>
                        <td>{h.case_id?.case_number || h.case_id?.title || '—'}</td>
                        <td><Badge type={statusBadge(h.status)}>{h.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            )}

            {profile.leaveHistory?.length > 0 && (
              <Panel title="📋 Leave History" noPad>
                <table className="data-table">
                  <thead><tr><th>From</th><th>To</th><th>Reason</th><th>Status</th></tr></thead>
                  <tbody>
                    {profile.leaveHistory.map((l) => (
                      <tr key={l._id}>
                        <td>{fmt(l.from_date)}</td>
                        <td>{fmt(l.to_date)}</td>
                        <td style={{ fontSize: 12 }}>{l.reason}</td>
                        <td><Badge type={statusBadge(l.status)}>{l.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function ChatPage() {
  const [contacts, setContacts] = useState([]);
  const [selected, setSel] = useState(null);
  const [messages, setMessages] = useState([]);
  const [msg, setMsg] = useState('');
  const [loading, setLoad] = useState(true);
  const [msgLoad, setMsgLoad] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const pollRef = useRef(null);

  useEffect(() => {
    api.get('/chat/contacts').then((r) => setContacts(r.data.data)).finally(() => setLoad(false));
  }, []);

  useEffect(() => {
    if (!selected) return;
    const poll = () => {
      api.get(`/chat/${selected._id}`).then((r) => {
        setMessages(r.data.data);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      });
    };
    poll();
    pollRef.current = setInterval(poll, 3000);
    return () => clearInterval(pollRef.current);
  }, [selected?._id]);

  const selectContact = async (c) => {
    setSel(c);
    setMsgLoad(true);
    try {
      const r = await api.get(`/chat/${c._id}`);
      setMessages(r.data.data);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    } finally {
      setMsgLoad(false);
    }
  };

  const send = async () => {
    if (!msg.trim() || !selected) return;
    setSending(true);
    const txt = msg;
    setMsg('');
    try {
      await api.post('/chat', { to_user: selected._id, message: txt });
      const r = await api.get(`/chat/${selected._id}`);
      setMessages(r.data.data);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (e) {
      setMsg(txt);
    } finally {
      setSending(false);
    }
  };

  const ROLE_LABELS = { principal_judge: 'PDJ', judge: 'Judge' };

  if (loading) return <Spinner />;

  return (
    <div className="grid-2" style={{ alignItems: 'start', height: 'calc(100vh - 80px)' }}>
      <Panel title="💬 Contacts" style={{ height: '100%' }}>
        <div className="gap-y" style={{ gap: 2 }}>
          {contacts.length === 0 && <div className="text-muted">No contacts available.</div>}
          {contacts.map((c) => (
            <div
              key={c._id}
              onClick={() => selectContact(c)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 4px',
                borderRadius: 'var(--radius)',
                cursor: 'pointer',
                background: selected?._id === c._id ? 'var(--gold-dim)' : '',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: c.role === 'principal_judge' ? 'var(--gold-dim)' : 'var(--blue-dim)',
                  border: `1px solid ${c.role === 'principal_judge' ? 'var(--gold)' : 'var(--blue)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 13,
                  fontWeight: 600,
                  color: c.role === 'principal_judge' ? 'var(--gold2)' : 'var(--blue)',
                  flexShrink: 0,
                }}
              >
                {c.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{c.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text3)' }}>{ROLE_LABELS[c.role] || c.role} · {c.district || c.court || ''}</div>
              </div>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--green)', flexShrink: 0 }} />
            </div>
          ))}
        </div>
      </Panel>

      <div className="panel" style={{ display: 'flex', flexDirection: 'column', height: '70vh' }}>
        <div className="panel-header">
          <div className="panel-title">{selected ? `💬 ${selected.name}` : '💬 Select a Contact'}</div>
          {selected && <span style={{ fontSize: 11, color: 'var(--teal)' }}>● Live · auto-refreshes</span>}
        </div>

        {!selected ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)', fontSize: 13 }}>
            Select a contact to start chatting
          </div>
        ) : (
          <>
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
              {msgLoad && <Spinner />}
              {!msgLoad && messages.length === 0 && (
                <div style={{ textAlign: 'center', color: 'var(--text3)', marginTop: 40 }}>No messages yet. Say hello!</div>
              )}
              {messages.map((m, i) => {
                const mine = String(m.from_user?._id || m.from_user) !== String(selected._id);
                return (
                  <div key={m._id || i} style={{ display: 'flex', gap: 8, marginBottom: 12, flexDirection: mine ? 'row-reverse' : 'row' }}>
                    <div
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: mine ? 'var(--blue-dim)' : 'var(--gold-dim)',
                        border: `1px solid ${mine ? 'var(--blue)' : 'var(--gold)'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        fontWeight: 600,
                        color: mine ? 'var(--blue)' : 'var(--gold2)',
                        flexShrink: 0,
                      }}
                    >
                      {(m.from_user?.name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2)}
                    </div>
                    <div style={{ maxWidth: '70%' }}>
                      <div
                        style={{
                          padding: '9px 13px',
                          borderRadius: 12,
                          fontSize: 13,
                          lineHeight: 1.5,
                          background: mine ? 'var(--blue-dim)' : 'var(--surface2)',
                          color: mine ? 'var(--blue)' : 'var(--text2)',
                          border: `1px solid ${mine ? 'rgba(74,140,255,0.3)' : 'var(--border)'}`,
                        }}
                      >
                        {m.message}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 3, textAlign: mine ? 'right' : 'left' }}>
                        {new Date(m.createdAt).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: 8 }}>
              <input
                className="form-input"
                placeholder="Type a message..."
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send()}
              />
              <button className="btn btn-gold" onClick={send} disabled={sending || !msg.trim()}>
                {sending ? '…' : 'Send'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
