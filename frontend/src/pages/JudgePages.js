import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Modal, Panel, Badge, Spinner, statusBadge, fmt, HearingItem } from '../components/UI';
import {
  CalendarView,
  AutoSchedulerTab,
  LeaveTab,
  PreferencesTab,
  ScheduleHistoryTab,
  EditHearingModal,
} from './JudgeScheduler';
import { PriorityPolicyTab } from './PriorityPolicyTab';
import api from '../utils/api';

export function JudgeCasesPage() {
  const navigate = useNavigate();
  const [cases, setCases] = useState([]);
  const [searchCaseNo, setSearchCaseNo] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoad] = useState(true);
  const [showOld, setShowOld] = useState(false);

  useEffect(() => {
    api.get('/cases').then((r) => setCases(r.data.data)).catch(e => setLoadError(e.response?.data?.message || 'Unable to load records. Please retry.')).finally(() => setLoad(false));
  }, []);

  if (loading) return <Spinner />;
  if (loadError) return <div role="alert" className="f1-error">{loadError}</div>;

  const filteredCases = cases.filter((c) =>
    !searchCaseNo || c.case_number?.toLowerCase().includes(searchCaseNo.toLowerCase())
  );

  const active = filteredCases.filter((c) => !['Closed', 'Judgment Delivered', 'DISPOSED'].includes(c.status));
  const past = filteredCases.filter((c) => ['Closed', 'Judgment Delivered', 'DISPOSED'].includes(c.status));

  const openCase = (caseNumber) => {
    if (caseNumber) navigate(`/cases/${encodeURIComponent(caseNumber)}`);
  };

  return (
    <div className="grid-3-2" style={{ alignItems: 'start' }}>
      <div className="gap-y">
        <Panel
          title={`📁 Active Cases (${active.length})`}
          noPad
          actions={
            <input
              type="text"
              placeholder="Search by case number..."
              value={searchCaseNo}
              onChange={(e) => setSearchCaseNo(e.target.value)}
              style={{
                padding: '6px 10px',
                fontSize: 12,
                border: '1px solid var(--border)',
                borderRadius: 4,
                background: 'var(--surface2)',
                color: 'var(--text)',
                width: 200,
              }}
            />
          }
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>Case No.</th>
                <th>Title</th>
                <th>Status</th>
                <th>Next Hearing</th>
              </tr>
            </thead>
            <tbody>
              {active.length === 0 && (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: 24, color: 'var(--text3)' }}>
                    No active cases
                  </td>
                </tr>
              )}
              {active.map((c) => (
                <tr key={c._id} style={{ cursor: 'pointer' }} onClick={() => openCase(c.case_number)}>
                  <td className="td-primary">{c.case_number || '—'}</td>
                  <td style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {c.title}<br/><Link to={'/cases/'+encodeURIComponent(c.case_number)} onClick={e=>e.stopPropagation()}>View Assigned Case</Link>
                  </td>
                  <td>
                    <Badge type={statusBadge(c.status)}>{c.status}</Badge>
                  </td>
                  <td style={{ fontSize: 12 }}>{c.next_hearing ? fmt(c.next_hearing) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <button className="btn btn-outline btn-full" onClick={() => setShowOld((v) => !v)}>
          {showOld ? '▲ Hide Old Cases' : `▼ Old Cases (${past.length})`}
        </button>

        {showOld && (
          <Panel title={`✅ Old Cases — Closed / Judgment Delivered (${past.length})`} noPad>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Case No.</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {past.length === 0 && (
                  <tr>
                    <td colSpan="4" style={{ textAlign: 'center', padding: 24, color: 'var(--text3)' }}>
                      No old cases
                    </td>
                  </tr>
                )}
                {past.map((c) => (
                  <tr key={c._id} style={{ cursor: 'pointer' }} onClick={() => openCase(c.case_number)}>
                    <td className="td-primary">{c.case_number || '—'}</td>
                    <td>
                      <Badge type="blue">{c.case_type}</Badge>
                    </td>
                    <td>
                      <Badge type={statusBadge(c.status)}>{c.status}</Badge>
                    </td>
                    <td style={{ fontSize: 12 }}>{fmt(c.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
      </div>

      <div className="gap-y">
        <Panel title="📄 Workflow">
          <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 2 }}>
            <div>Click any case to open its full details page.</div>
            <div>Case pages show the description and all hearings in chronological order.</div>
            <div>Use the case page to schedule a new hearing.</div>
            <div>Only cases assigned to your authenticated account are available.</div>
          </div>
        </Panel>

        {active.length > 0 && (
          <Panel title="⏳ Active Summary">
            <div className="gap-y" style={{ gap: 10 }}>
              {active.slice(0, 5).map((c) => (
                <button
                  key={c._id}
                  className="btn btn-outline btn-full"
                  style={{ justifyContent: 'space-between', display: 'flex', alignItems: 'center' }}
                  onClick={() => openCase(c.case_number)}
                >
                  <span>{c.case_number || c.title}</span>
                  <Badge type={statusBadge(c.status)}>{c.status}</Badge>
                </button>
              ))}
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

export function JudgeHearingsPage() {
  const [tab, setTab] = useState('calendar');
  const [hearings, setH] = useState([]);
  const [cases, setCases] = useState([]);
  const [workspace, setWorkspace] = useState({ preferences: {}, leaves: [], leave_dates: [], drafts: [], confirmed_history: [] });
  const [loadError, setLoadError] = useState('');
  const [loading, setLoad] = useState(true);
  const [form, setForm] = useState({ case_id: '', scheduled_date: '', start_time: '10:00 AM', notes: '' });
  const [scheduling, setSch] = useState(false);
  const [completing, setCom] = useState(null);
  const [postId, setPostId] = useState(null);
  const [postForm, setPostF] = useState({ postpone_reason: '', rescheduled_to: '' });
  const [outcomeId, setOId] = useState(null);
  const [outcome, setOutcome] = useState('');
  const [editHearing, setEditHearing] = useState(null);

  const load = () => {
    return Promise.all([api.get('/hearings'), api.get('/cases'), api.get('/schedule/workspace').catch(() => null)])
      .then(([h, c, w]) => {
        setH(h.data.data);
        setCases(c.data.data.filter((x) => ['ALLOCATED', 'IN_PROGRESS'].includes(x.workflow_status) || ['Court Accepted', 'Scheduled', 'Ongoing'].includes(x.status)));
        if (w?.data?.data) setWorkspace(w.data.data);
      })
      .catch(e => setLoadError(e.response?.data?.message || 'Unable to load records. Please retry.')).finally(() => setLoad(false));
  };

  useEffect(() => {
    load();
  }, []);

  const schedule = async () => {
    if (!form.case_id || !form.scheduled_date) return;
    setSch(true);
    try {
      await api.post('/hearings', form);
      setForm({ case_id: '', scheduled_date: '', start_time: '10:00 AM', notes: '' });
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Error');
    } finally {
      setSch(false);
    }
  };

  const complete = async (id) => {
    setCom(id);
    try {
      await api.patch(`/hearings/${id}/complete`, { outcome: outcome || 'Hearing completed.', notes: '' });
      setOId(null);
      setOutcome('');
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Error');
    } finally {
      setCom(null);
    }
  };

  const postpone = async () => {
    try {
      await api.patch(`/hearings/${postId}/postpone`, postForm);
      setPostId(null);
      setPostF({ postpone_reason: '', rescheduled_to: '' });
      load();
    } catch (e) {
      alert(e.response?.data?.message || 'Error');
    }
  };

  if (loading) return <Spinner />;
  if (loadError) return <div role="alert" className="f1-error">{loadError}</div>;
  const upcoming = hearings.filter((h) => h.status === 'Scheduled');
  const past = hearings.filter((h) => h.status !== 'Scheduled');

  const tabs = [
    ['calendar', `Calendar & Hearings (${upcoming.length})`],
    ['auto', `Auto-Scheduler (${workspace.drafts?.length || 0} drafts)`],
    ['priority', 'Priority Policy'],
    ['leave', `Leave & Rescheduling (${workspace.leaves?.filter(l => l.status === 'Recorded').length || 0})`],
    ['preferences', 'Preferences & Capacity'],
    ['history', 'Schedule History'],
  ];

  return (
    <div className="gap-y">
      {outcomeId && (
        <Modal title="Mark Hearing Complete" onClose={() => setOId(null)}>
            <div className="form-group">
              <label htmlFor="hearing-outcome-notes" className="form-label">Outcome / Notes</label>
              <textarea id="hearing-outcome-notes" className="form-textarea" style={{ minHeight: 80 }} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="What was decided in this hearing?" />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-teal" style={{ flex: 1 }} onClick={() => complete(outcomeId)} disabled={completing === outcomeId}>
                {completing === outcomeId ? '…' : '✓ Mark Complete'}
              </button>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setOId(null)}>Cancel</button>
            </div>
        </Modal>
      )}

      {postId && (
        <Modal title="Postpone Hearing" onClose={() => setPostId(null)}>
            <div className="form-group">
              <label htmlFor="hearing-reason" className="form-label">Reason</label>
              <input id="hearing-reason" className="form-input" value={postForm.postpone_reason} onChange={(e) => setPostF((f) => ({ ...f, postpone_reason: e.target.value }))} />
            </div>
            <div className="form-group">
              <label htmlFor="hearing-reschedule-to" className="form-label">Reschedule To</label>
              <input id="hearing-reschedule-to" className="form-input" type="date" value={postForm.rescheduled_to} onChange={(e) => setPostF((f) => ({ ...f, rescheduled_to: e.target.value }))} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-amber" style={{ flex: 1, background: 'var(--amber-dim)', color: 'var(--amber)' }} onClick={postpone}>Postpone</button>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setPostId(null)}>Cancel</button>
            </div>
        </Modal>
      )}

      {editHearing && (
        <EditHearingModal hearing={editHearing} onClose={() => setEditHearing(null)} onSaved={load} />
      )}

      <div className="f2-tabs" role="tablist" aria-label="Judge scheduling workspace">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`btn ${tab === id ? 'btn-gold' : 'btn-outline'}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'calendar' && (
        <div className="gap-y">
          <CalendarView
            hearings={hearings}
            leaveDates={workspace.leave_dates}
            holidays={workspace.preferences?.court_holidays}
            unavailableDates={workspace.preferences?.unavailable_dates}
            onEditHearing={(h) => setEditHearing(h)}
            onCompleteHearing={(id) => setOId(id)}
            onPostponeHearing={(id) => setPostId(id)}
          />

          <div className="grid-2" style={{ alignItems: 'start' }}>
            <div className="gap-y">
              <Panel title={`Upcoming hearings (${upcoming.length})`}>
                {upcoming.length === 0 && <div className="text-muted">No upcoming hearings.</div>}
                {upcoming.map((h) => {
                  const d = new Date(h.scheduled_date);
                  return (
                    <div key={h._id}>
                      <HearingItem
                        day={d.getDate()}
                        month={d.toLocaleString('en', { month: 'short' })}
                        caseTitle={h.case_id?.case_number || h.case_id?.title || 'Case'}
                        sub={`${h.start_time || ''} · ${h.session || 'MORNING'} · ${h.court || ''}`}
                        badge={h.source === 'AUTO_CP_SAT' ? 'CP-SAT' : 'Scheduled'}
                        badgeType="blue"
                      />
                      {h.case_id?.case_number && (
                        <div style={{ paddingLeft: 62, marginTop: -8, marginBottom: 6, fontSize: 12 }}>
                          <Link to={`/cases/${encodeURIComponent(h.case_id.case_number)}`} style={{ color: 'var(--gold2)' }}>
                            Open case details
                          </Link>
                        </div>
                      )}
                      <div className="flex-row" style={{ paddingLeft: 62, marginTop: -2, marginBottom: 14 }}>
                        <button className="btn btn-outline btn-sm" onClick={() => setEditHearing(h)}>Edit Schedule</button>
                        <button className="btn btn-teal btn-sm" onClick={() => setOId(h._id)}>✓ Complete</button>
                        <button className="btn btn-outline btn-sm" onClick={() => setPostId(h._id)}>⏸ Postpone</button>
                      </div>
                    </div>
                  );
                })}
              </Panel>

              {past.length > 0 && (
                <Panel title="Past hearings">
                  {past.map((h) => {
                    const d = new Date(h.scheduled_date);
                    return (
                      <HearingItem
                        key={h._id}
                        day={d.getDate()}
                        month={d.toLocaleString('en', { month: 'short' })}
                        caseTitle={h.case_id?.case_number || h.case_id?.title || 'Case'}
                        sub={h.outcome || h.postpone_reason || ''}
                        badge={h.status}
                        badgeType={statusBadge(h.status)}
                      />
                    );
                  })}
                </Panel>
              )}
            </div>

            <div className="gap-y">
              <Panel title="Manual Schedule (Quick Add)">
                <div className="form-group">
                  <label htmlFor="hearing-select-case" className="form-label">Select Case</label>
                  <select id="hearing-select-case" className="form-select" value={form.case_id} onChange={(e) => setForm((f) => ({ ...f, case_id: e.target.value }))}>
                    <option value="">— Select a case —</option>
                    {cases.map((c) => (
                      <option key={c._id} value={c._id}>{c.case_number || c.title}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="hearing-hearing-date" className="form-label">Hearing Date</label>
                  <input id="hearing-hearing-date" className="form-input" type="date" value={form.scheduled_date} onChange={(e) => setForm((f) => ({ ...f, scheduled_date: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label htmlFor="hearing-start-time" className="form-label">Start Time</label>
                  <input id="hearing-start-time" className="form-input" value={form.start_time} onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label htmlFor="hearing-notes-optional" className="form-label">Notes (optional)</label>
                  <input id="hearing-notes-optional" className="form-input" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
                </div>
                <button className="btn btn-gold btn-full" onClick={schedule} disabled={scheduling}>
                  {scheduling ? 'Scheduling…' : '📅 Schedule Hearing'}
                </button>
              </Panel>

              <Panel title="Configurable Priority Policy">
                <div style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 10 }}>
                  Hearings use configurable priority scoring (<code>P = w1U + w2A + w3V + w4C</code>) for senior citizens, persons with disabilities, urgent cases, custody matters, long-pending cases (with aging), and court-directed special cases after mandatory deadlines.
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setTab('priority')}>
                  Open Priority Policy &amp; Verification
                </button>
              </Panel>
            </div>
          </div>
        </div>
      )}

      {tab === 'auto' && (
        <AutoSchedulerTab cases={cases} drafts={workspace.drafts || []} onRefresh={load} />
      )}

      {tab === 'priority' && (
        <PriorityPolicyTab
          onScheduleGenerated={async () => {
            await load();
            setTab('auto');
          }}
        />
      )}

      {tab === 'leave' && (
        <LeaveTab leaves={workspace.leaves || []} drafts={workspace.drafts || []} onRefresh={load} />
      )}

      {tab === 'preferences' && (
        <PreferencesTab preferences={workspace.preferences || {}} onRefresh={load} />
      )}

      {tab === 'history' && (
        <ScheduleHistoryTab confirmedHistory={workspace.confirmed_history || []} hearings={hearings} />
      )}
    </div>
  );
}
