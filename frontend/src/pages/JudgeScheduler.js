import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Panel, Badge, Modal, HearingItem, statusBadge } from '../components/UI';
import api from '../utils/api';
import './Feature2.css';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function toIso(d) {
  if (!d) return '';
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
  const dt = new Date(d);
  return Number.isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 10);
}

function monthGrid(year, month) {
  const first = new Date(Date.UTC(year, month, 1));
  const startOffset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(first);
  start.setUTCDate(start.getUTCDate() - startOffset);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + i);
    cells.push({
      date: d.toISOString().slice(0, 10),
      day: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month,
    });
  }
  return cells;
}

export function CalendarView({
  hearings,
  leaveDates,
  holidays,
  unavailableDates,
  onEditHearing,
  onCompleteHearing,
  onPostponeHearing,
}) {
  const [viewMode, setViewMode] = useState('month');
  const [cursor, setCursor] = useState(() => {
    const firstScheduled = hearings.find((h) => h.status === 'Scheduled');
    const base = firstScheduled ? toIso(firstScheduled.scheduled_date) : toIso(new Date());
    const [y, m] = base.split('-').map(Number);
    return { year: y, month: m - 1, selected: base };
  });

  const leaveSet = useMemo(() => new Set(leaveDates || []), [leaveDates]);
  const holidaySet = useMemo(() => new Set(holidays || []), [holidays]);
  const unavailSet = useMemo(() => new Set(unavailableDates || []), [unavailableDates]);

  const hearingsByDate = useMemo(() => {
    const map = {};
    for (const h of hearings) {
      if (h.status !== 'Scheduled') continue;
      const ds = toIso(h.scheduled_date);
      if (!map[ds]) map[ds] = [];
      map[ds].push(h);
    }
    return map;
  }, [hearings]);

  const cells = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor.year, cursor.month]);
  const monthLabel = new Date(Date.UTC(cursor.year, cursor.month, 1)).toLocaleString('en', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const shiftMonth = (delta) => {
    const next = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
    setCursor((c) => ({ ...c, year: next.getUTCFullYear(), month: next.getUTCMonth() }));
  };

  const dayHearings = hearingsByDate[cursor.selected] || [];
  const morning = dayHearings.filter((h) => (h.session || 'MORNING') === 'MORNING');
  const afternoon = dayHearings.filter((h) => h.session === 'AFTERNOON');

  return (
    <Panel
      title="My Calendar"
      actions={
        <div className="flex-row">
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'month' ? 'btn-gold' : 'btn-outline'}`}
            onClick={() => setViewMode('month')}
          >
            Monthly
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'day' ? 'btn-gold' : 'btn-outline'}`}
            onClick={() => setViewMode('day')}
          >
            Daily
          </button>
        </div>
      }
    >
      <div className="f2-cal-header">
        <div className="flex-row">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => shiftMonth(-1)} aria-label="Previous month">
            ←
          </button>
          <strong>{monthLabel}</strong>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => shiftMonth(1)} aria-label="Next month">
            →
          </button>
        </div>
        <div className="flex-row" style={{ fontSize: 12, color: 'var(--text2)' }}>
          <span>Selected: <strong>{cursor.selected}</strong></span>
          {leaveSet.has(cursor.selected) && <Badge type="amber">Leave</Badge>}
          {holidaySet.has(cursor.selected) && <Badge type="red">Holiday</Badge>}
          {unavailSet.has(cursor.selected) && <Badge type="amber">Unavailable</Badge>}
        </div>
      </div>

      {viewMode === 'month' && (
        <>
          <div className="f2-cal-weekdays">
            {WEEKDAYS.map((w) => <div key={w}>{w}</div>)}
          </div>
          <div className="f2-cal-grid">
            {cells.map((cell) => {
              const items = hearingsByDate[cell.date] || [];
              const isLeave = leaveSet.has(cell.date);
              const isHoliday = holidaySet.has(cell.date);
              const cls = [
                'f2-cal-cell',
                !cell.inMonth && 'is-muted',
                cursor.selected === cell.date && 'is-selected',
                isLeave && 'is-leave',
                isHoliday && 'is-holiday',
              ].filter(Boolean).join(' ');
              return (
                <button
                  key={cell.date}
                  type="button"
                  className={cls}
                  onClick={() => setCursor((c) => ({ ...c, selected: cell.date }))}
                >
                  <span className="f2-cal-daynum">{cell.day}</span>
                  {isLeave && <span className="f2-cal-pill is-tag">Leave</span>}
                  {isHoliday && <span className="f2-cal-pill is-tag">Holiday</span>}
                  {items.slice(0, 2).map((h) => (
                    <span key={h._id} className="f2-cal-pill">
                      {h.start_time || h.session} · {h.case_id?.case_number || h.case_id?.title || 'Case'}
                    </span>
                  ))}
                  {items.length > 2 && <span className="f2-cal-pill">+{items.length - 2} more</span>}
                </button>
              );
            })}
          </div>
        </>
      )}

      <div style={{ marginTop: 16 }}>
        <h3 style={{ fontSize: 15, marginBottom: 8 }}>Daily Schedule — {cursor.selected} ({dayHearings.length})</h3>
        {dayHearings.length === 0 ? (
          <p className="text-muted">No hearings scheduled on {cursor.selected}.</p>
        ) : (
          <div className="f2-grid-2">
            {[['Morning Session', morning], ['Afternoon Session', afternoon]].map(([label, list]) => (
              <div key={label} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>{label} ({list.length})</div>
                {list.length === 0 ? (
                  <p className="text-muted" style={{ fontSize: 12 }}>No hearings</p>
                ) : (
                  list.map((h) => {
                    const d = new Date(h.scheduled_date);
                    return (
                      <div key={h._id} style={{ marginBottom: 10 }}>
                        <HearingItem
                          day={d.getUTCDate()}
                          month={d.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}
                          caseTitle={h.case_id?.case_number || h.case_id?.title || 'Case'}
                          sub={`${h.start_time || ''} · ${h.stage || 'Hearing'} · ${h.source === 'AUTO_CP_SAT' ? 'CP-SAT' : 'Manual'}`}
                          badge={h.status}
                          badgeType={statusBadge(h.status)}
                        />
                        <div className="flex-row" style={{ paddingLeft: 62, marginTop: -4 }}>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => onEditHearing(h)}>Edit Date/Session</button>
                          <button type="button" className="btn btn-teal btn-sm" onClick={() => onCompleteHearing(h._id)}>✓ Complete</button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => onPostponeHearing(h._id)}>⏸ Postpone</button>
                          {h.case_id?.case_number && (
                            <Link className="btn btn-outline btn-sm" to={`/cases/${encodeURIComponent(h.case_id.case_number)}`}>Case</Link>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

export function ProposalEditor({ proposal, onRefresh }) {
  const [items, setItems] = useState(() => proposal.items || []);
  const [validation, setValidation] = useState(null);
  const [confirmReason, setConfirmReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    setItems(proposal.items || []);
    setValidation(null);
  }, [proposal]);

  const updateItem = (itemId, field, value) => {
    setItems((prev) =>
      prev.map((it) =>
        it.item_id === itemId
          ? {
              ...it,
              [field]: value,
              ...(field === 'session' ? { start_time: value === 'AFTERNOON' ? '02:30 PM' : '10:30 AM' } : {}),
              edited_by_judge: true,
            }
          : it
      )
    );
  };

  const saveEditsAndValidate = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.patch(`/schedule/proposals/${proposal.proposal_id}`, { items });
      setItems(r.data.data.proposal.items);
      setValidation(r.data.data.validation);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to validate edits');
    } finally {
      setBusy(false);
    }
  };

  const confirmSchedule = async () => {
    setBusy(true);
    setError('');
    try {
      // Save latest edits first, then confirm if valid
      const saveRes = await api.patch(`/schedule/proposals/${proposal.proposal_id}`, { items });
      setValidation(saveRes.data.data.validation);
      if (!saveRes.data.data.validation.valid) {
        setError('Resolve hard conflicts highlighted below before confirming.');
        setBusy(false);
        return;
      }
      await api.post(`/schedule/proposals/${proposal.proposal_id}/confirm`, {
        reason: confirmReason || 'Authorized judge confirmed optimized schedule',
      });
      await onRefresh();
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to confirm schedule');
      if (e.response?.data?.validation) setValidation(e.response.data.validation);
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    setBusy(true);
    try {
      await api.delete(`/schedule/proposals/${proposal.proposal_id}`);
      await onRefresh();
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to discard draft');
    } finally {
      setBusy(false);
    }
  };

  const valMap = useMemo(
    () => new Map((validation?.items || []).map((v) => [String(v.item_id), v])),
    [validation]
  );

  return (
    <Panel
      title={`Proposed Schedule (${proposal.mode === 'LEAVE_RESCHEDULE' ? 'Intelligent Rescheduling' : 'CP-SAT Auto-Schedule'})`}
      actions={<Badge type={proposal.solver_status === 'OPTIMAL' ? 'green' : 'amber'}>{proposal.solver_status}</Badge>}
    >
      {error && <div role="alert" className="f2-alert is-error">{error}</div>}
      <div className="f2-cost-bar">
        <span><strong>Formula:</strong> {proposal.formula}</span>
        <span>Delay (D): <strong>{proposal.costs?.D ?? 0}</strong></span>
        <span>Preference (P): <strong>{proposal.costs?.P ?? 0}</strong></span>
        <span>Imbalance (W): <strong>{proposal.costs?.W ?? 0}</strong></span>
        <span>Disruption (R): <strong>{proposal.costs?.R ?? 0}</strong></span>
        <span>Total Cost: <strong>{proposal.costs?.total ?? 0}</strong></span>
      </div>

      {proposal.flagged?.length > 0 && (
        <div className="f2-alert is-warn">
          <strong>Flagged for Human Review ({proposal.flagged.length}):</strong>
          <ul style={{ paddingLeft: 18, marginTop: 4 }}>
            {proposal.flagged.map((f, idx) => (
              <li key={idx}>
                {f.case_number || f.title || f.case_id}: {f.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-muted">No feasible hearings in this draft proposal.</p>
      ) : (
        <div className="f2-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Stage / Urgency</th>
                <th>Original</th>
                <th>Proposed / Edited Date</th>
                <th>Session</th>
                <th>Time</th>
                <th>Edit Reason / Notes</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const v = valMap.get(String(item.item_id));
                return (
                  <tr key={item.item_id}>
                    <td>
                      <strong>{item.case_number || item.title}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text2)' }}>{item.title}</div>
                    </td>
                    <td>
                      <div>{item.stage}</div>
                      <Badge type={item.urgency === 'Emergency' ? 'red' : 'blue'}>{item.urgency}</Badge>
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {item.original_date ? `${item.original_date} (${item.original_session || ''})` : 'New'}
                    </td>
                    <td>
                      <input
                        aria-label={`Scheduled date for ${item.case_number || item.title}`}
                        className="form-input"
                        type="date"
                        value={item.scheduled_date || ''}
                        onChange={(e) => updateItem(item.item_id, 'scheduled_date', e.target.value)}
                      />
                    </td>
                    <td>
                      <select
                        aria-label={`Session for ${item.case_number || item.title}`}
                        className="form-select"
                        value={item.session || 'MORNING'}
                        onChange={(e) => updateItem(item.item_id, 'session', e.target.value)}
                      >
                        <option value="MORNING">MORNING</option>
                        <option value="AFTERNOON">AFTERNOON</option>
                      </select>
                    </td>
                    <td>
                      <input
                        aria-label={`Time for ${item.case_number || item.title}`}
                        className="form-input"
                        value={item.start_time || ''}
                        onChange={(e) => updateItem(item.item_id, 'start_time', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Edit reason for ${item.case_number || item.title}`}
                        className="form-input"
                        placeholder="Optional reason / note"
                        value={item.edit_reason || ''}
                        onChange={(e) => updateItem(item.item_id, 'edit_reason', e.target.value)}
                      />
                    </td>
                    <td>
                      <Badge type={item.edited_by_judge ? 'gold' : item.action === 'RESCHEDULED' ? 'amber' : 'blue'}>
                        {item.edited_by_judge ? 'EDITED' : item.action}
                      </Badge>
                      {v && !v.valid && (
                        <div style={{ color: 'var(--red)', fontSize: 11, marginTop: 4 }}>
                          {v.conflicts.join('; ')}
                        </div>
                      )}
                      {v && v.valid && v.warnings?.length > 0 && (
                        <div style={{ color: 'var(--amber)', fontSize: 11, marginTop: 4 }}>
                          {v.warnings.join('; ')}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="form-group" style={{ marginTop: 12 }}>
        <label className="form-label" htmlFor={`confirm-reason-${proposal.proposal_id}`}>Confirmation / Audit Reason</label>
        <input
          id={`confirm-reason-${proposal.proposal_id}`}
          className="form-input"
          placeholder="e.g. Approved CP-SAT schedule after adjusting Thursday slot"
          value={confirmReason}
          onChange={(e) => setConfirmReason(e.target.value)}
        />
      </div>

      <div className="flex-row" style={{ marginTop: 10 }}>
        <button type="button" className="btn btn-outline" onClick={saveEditsAndValidate} disabled={busy || !items.length}>
          Validate &amp; Save Edits
        </button>
        <button type="button" className="btn btn-gold" onClick={confirmSchedule} disabled={busy || !items.length}>
          {busy ? 'Saving…' : 'Confirm & Notify Parties'}
        </button>
        <button type="button" className="btn btn-outline" onClick={discard} disabled={busy}>
          Discard Draft
        </button>
      </div>
    </Panel>
  );
}

export function AutoSchedulerTab({ cases, drafts, onRefresh }) {
  const today = toIso(new Date());
  const [horizonStart, setHorizonStart] = useState(today);
  const [horizonDays, setHorizonDays] = useState(28);
  const [selected, setSelected] = useState(() => new Set(cases.map((c) => c._id)));
  const [taskMeta, setTaskMeta] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    setSelected(new Set(cases.map((c) => c._id)));
  }, [cases]);

  const toggleCase = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const setMeta = (id, key, val) => {
    setTaskMeta((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [key]: val } }));
  };

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const tasks = cases
        .filter((c) => selected.has(c._id))
        .map((c) => ({
          case_id: c._id,
          stage: taskMeta[c._id]?.stage || (c.hearings_completed > 0 ? 'Arguments' : 'First Hearing'),
          earliest_date: taskMeta[c._id]?.earliest_date || horizonStart,
          statutory_deadline: taskMeta[c._id]?.statutory_deadline || undefined,
          fixed_order_date: taskMeta[c._id]?.fixed_order_date || undefined,
        }));
      await api.post('/schedule/generate', {
        horizon_start: horizonStart,
        horizon_days: Number(horizonDays),
        tasks,
      });
      await onRefresh();
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to generate schedule');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gap-y">
      <Panel title="Automatic Hearing Scheduler (Google OR-Tools CP-SAT)">
        <p className="text-muted" style={{ marginBottom: 12 }}>
          Minimizes experimental cost <code>5D + 3P + 2W + 4R</code> across delay, judge preferences, daily workload balance, and rescheduling disruption while enforcing leave, holidays, deadlines, and court capacity. You can edit any proposed date or session before confirming.
        </p>
        {error && <div role="alert" className="f2-alert is-error">{error}</div>}
        <div className="f2-grid-2" style={{ marginBottom: 12 }}>
          <div className="form-group">
            <label htmlFor="auto-horizon-start" className="form-label">Scheduling Horizon Start</label>
            <input id="auto-horizon-start" className="form-input" type="date" value={horizonStart} onChange={(e) => setHorizonStart(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="auto-horizon-days" className="form-label">Horizon Window (days)</label>
            <input id="auto-horizon-days" className="form-input" type="number" min={7} max={60} value={horizonDays} onChange={(e) => setHorizonDays(e.target.value)} />
          </div>
        </div>

        {cases.length === 0 ? (
          <p className="text-muted">No allocated active cases available for scheduling.</p>
        ) : (
          <div className="f2-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Include</th>
                  <th>Case</th>
                  <th>Stage</th>
                  <th>Earliest Date</th>
                  <th>Statutory Deadline</th>
                  <th>Fixed Order Date</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Include ${c.case_number || c.title}`}
                        checked={selected.has(c._id)}
                        onChange={() => toggleCase(c._id)}
                      />
                    </td>
                    <td>
                      <strong>{c.case_number || c.title}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text2)' }}>{c.title} · {c.priority}</div>
                    </td>
                    <td>
                      <input
                        className="form-input"
                        placeholder="e.g. Evidence"
                        value={taskMeta[c._id]?.stage || ''}
                        onChange={(e) => setMeta(c._id, 'stage', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className="form-input"
                        type="date"
                        value={taskMeta[c._id]?.earliest_date || ''}
                        onChange={(e) => setMeta(c._id, 'earliest_date', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className="form-input"
                        type="date"
                        value={taskMeta[c._id]?.statutory_deadline || ''}
                        onChange={(e) => setMeta(c._id, 'statutory_deadline', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className="form-input"
                        type="date"
                        value={taskMeta[c._id]?.fixed_order_date || ''}
                        onChange={(e) => setMeta(c._id, 'fixed_order_date', e.target.value)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-gold" onClick={generate} disabled={busy || selected.size === 0}>
            {busy ? 'Solving with CP-SAT…' : `Generate Optimized Schedule (${selected.size} case${selected.size === 1 ? '' : 's'})`}
          </button>
        </div>
      </Panel>

      {drafts.map((p) => (
        <ProposalEditor key={p.proposal_id} proposal={p} onRefresh={onRefresh} />
      ))}
    </div>
  );
}

export function LeaveTab({ leaves, drafts, onRefresh }) {
  const [fromDate, setFromDate] = useState(toIso(new Date()));
  const [toDate, setToDate] = useState(toIso(new Date()));
  const [reason, setReason] = useState('');
  const [autoReschedule, setAutoReschedule] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const recordLeave = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await api.post('/schedule/leave', {
        from_date: fromDate,
        to_date: toDate,
        reason,
        auto_reschedule: autoReschedule,
      });
      const count = r.data.data.affected_count;
      setMessage(
        count > 0
          ? `Leave recorded. ${count} affected hearing(s) queued for intelligent rescheduling below.`
          : 'Leave recorded. No existing scheduled hearings were affected.'
      );
      setReason('');
      await onRefresh();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to record leave');
    } finally {
      setBusy(false);
    }
  };

  const triggerReschedule = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/schedule/reschedule-affected', {});
      await onRefresh();
    } catch (err) {
      setError(err.response?.data?.message || 'No conflicting scheduled hearings found');
    } finally {
      setBusy(false);
    }
  };

  const cancelLeave = async (id) => {
    setBusy(true);
    try {
      await api.patch(`/schedule/leave/${id}/cancel`);
      await onRefresh();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to cancel leave');
    } finally {
      setBusy(false);
    }
  };

  const rescheduleDrafts = drafts.filter((d) => d.mode === 'LEAVE_RESCHEDULE');

  return (
    <div className="gap-y">
      <div className="f2-grid-2">
        <Panel title="Record Judicial Leave (Immediate)">
          <p className="text-muted" style={{ marginBottom: 12 }}>
            Record leave dates directly whenever needed. Any hearings scheduled during leave are automatically detected for minimum-disruption CP-SAT rescheduling.
          </p>
          {error && <div role="alert" className="f2-alert is-error">{error}</div>}
          {message && <div className="f2-alert is-ok">{message}</div>}
          <form onSubmit={recordLeave} className="gap-y">
            <div className="f2-grid-2">
              <div className="form-group">
                <label htmlFor="leave-from" className="form-label">From Date</label>
                <input id="leave-from" className="form-input" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} required />
              </div>
              <div className="form-group">
                <label htmlFor="leave-to" className="form-label">To Date</label>
                <input id="leave-to" className="form-input" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} required />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="leave-reason" className="form-label">Reason</label>
              <input id="leave-reason" className="form-input" placeholder="e.g. Judicial conference / personal leave" value={reason} onChange={(e) => setReason(e.target.value)} required />
            </div>
            <label className="f2-check-label">
              <input type="checkbox" checked={autoReschedule} onChange={(e) => setAutoReschedule(e.target.checked)} />
              Automatically generate CP-SAT rescheduling proposal for affected hearings
            </label>
            <div className="flex-row">
              <button type="submit" className="btn btn-gold" disabled={busy}>Record Leave</button>
              <button type="button" className="btn btn-outline" onClick={triggerReschedule} disabled={busy}>Reschedule Conflicting Hearings</button>
            </div>
          </form>
        </Panel>

        <Panel title={`Recorded Leave (${leaves.length})`}>
          {leaves.length === 0 ? (
            <p className="text-muted">No leave recorded.</p>
          ) : (
            <div className="gap-y">
              {leaves.map((l) => (
                <div key={l._id} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 10 }}>
                  <div className="flex-between">
                    <strong>{l.from_date} to {l.to_date}</strong>
                    <Badge type={l.status === 'Recorded' ? 'amber' : 'red'}>{l.status}</Badge>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 4 }}>{l.reason}</div>
                  {l.status === 'Recorded' && (
                    <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={() => cancelLeave(l._id)} disabled={busy}>
                      Cancel Leave
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {rescheduleDrafts.map((p) => (
        <ProposalEditor key={p.proposal_id} proposal={p} onRefresh={onRefresh} />
      ))}
    </div>
  );
}

export function PreferencesTab({ preferences, onRefresh }) {
  const [form, setForm] = useState(() => ({
    working_hours: preferences.working_hours || { start: '10:30', end: '16:30' },
    working_days: preferences.working_days || [0, 1, 2, 3, 4],
    preferred_days: preferences.preferred_days || [0, 1, 2, 3, 4],
    preferred_sessions: preferences.preferred_sessions || ['MORNING', 'AFTERNOON'],
    max_hearings_per_day: preferences.max_hearings_per_day ?? 4,
    max_hearings_per_session: preferences.max_hearings_per_session ?? 2,
    unavailable_dates: preferences.unavailable_dates || [],
    unavailable_sessions: preferences.unavailable_sessions || [],
    court_holidays: preferences.court_holidays || [],
  }));
  const [newHoliday, setNewHoliday] = useState('');
  const [newUnavailDate, setNewUnavailDate] = useState('');
  const [unavailSessDate, setUnavailSessDate] = useState('');
  const [unavailSessType, setUnavailSessType] = useState('MORNING');
  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const toggleArr = (field, val) => {
    setForm((prev) => {
      const list = prev[field] || [];
      return { ...prev, [field]: list.includes(val) ? list.filter((x) => x !== val) : [...list, val] };
    });
  };

  const save = async () => {
    setBusy(true);
    setError('');
    setSavedMsg('');
    try {
      await api.put('/schedule/preferences', {
        ...form,
        max_hearings_per_day: Number(form.max_hearings_per_day),
        max_hearings_per_session: Number(form.max_hearings_per_session),
      });
      setSavedMsg('Scheduling preferences and capacity constraints saved.');
      await onRefresh();
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to save preferences');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Scheduling Preferences & Court Constraints">
      {error && <div role="alert" className="f2-alert is-error">{error}</div>}
      {savedMsg && <div className="f2-alert is-ok">{savedMsg}</div>}
      <div className="gap-y">
        <div className="f2-grid-3">
          <div className="form-group">
            <label htmlFor="pref-work-start" className="form-label">Working Hours Start</label>
            <input id="pref-work-start" className="form-input" type="time" value={form.working_hours.start} onChange={(e) => setForm((f) => ({ ...f, working_hours: { ...f.working_hours, start: e.target.value } }))} />
          </div>
          <div className="form-group">
            <label htmlFor="pref-work-end" className="form-label">Working Hours End</label>
            <input id="pref-work-end" className="form-input" type="time" value={form.working_hours.end} onChange={(e) => setForm((f) => ({ ...f, working_hours: { ...f.working_hours, end: e.target.value } }))} />
          </div>
          <div className="form-group">
            <label htmlFor="pref-max-day" className="form-label">Max Hearings / Day</label>
            <input id="pref-max-day" className="form-input" type="number" min={1} max={20} value={form.max_hearings_per_day} onChange={(e) => setForm((f) => ({ ...f, max_hearings_per_day: e.target.value }))} />
          </div>
          <div className="form-group">
            <label htmlFor="pref-max-sess" className="form-label">Max Hearings / Session</label>
            <input id="pref-max-sess" className="form-input" type="number" min={1} max={10} value={form.max_hearings_per_session} onChange={(e) => setForm((f) => ({ ...f, max_hearings_per_session: e.target.value }))} />
          </div>
        </div>

        <div>
          <div className="form-label">Court Working Days (Hard Constraint)</div>
          <div className="f2-check-row">
            {WEEKDAY_NAMES.map((name, idx) => (
              <label key={name} className="f2-check-label">
                <input type="checkbox" checked={form.working_days.includes(idx)} onChange={() => toggleArr('working_days', idx)} />
                {name}
              </label>
            ))}
          </div>
        </div>

        <div>
          <div className="form-label">Preferred Working Days (Soft Constraint)</div>
          <div className="f2-check-row">
            {WEEKDAY_NAMES.map((name, idx) => (
              <label key={name} className="f2-check-label">
                <input type="checkbox" checked={form.preferred_days.includes(idx)} onChange={() => toggleArr('preferred_days', idx)} />
                {name}
              </label>
            ))}
          </div>
        </div>

        <div>
          <div className="form-label">Preferred Hearing Sessions</div>
          <div className="f2-check-row">
            {['MORNING', 'AFTERNOON'].map((s) => (
              <label key={s} className="f2-check-label">
                <input type="checkbox" checked={form.preferred_sessions.includes(s)} onChange={() => toggleArr('preferred_sessions', s)} />
                {s}
              </label>
            ))}
          </div>
        </div>

        <div className="f2-grid-3">
          <div>
            <label htmlFor="pref-holiday" className="form-label">Court Holidays</label>
            <div className="flex-row">
              <input id="pref-holiday" className="form-input" type="date" value={newHoliday} onChange={(e) => setNewHoliday(e.target.value)} />
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { if (newHoliday && !form.court_holidays.includes(newHoliday)) { setForm((f) => ({ ...f, court_holidays: [...f.court_holidays, newHoliday].sort() })); setNewHoliday(''); } }}>Add</button>
            </div>
            <div className="flex-row" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              {form.court_holidays.map((d) => (
                <button key={d} type="button" className="btn btn-outline btn-sm" onClick={() => setForm((f) => ({ ...f, court_holidays: f.court_holidays.filter((x) => x !== d) }))}>{d} ×</button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="pref-unavail-date" className="form-label">Unavailable Dates</label>
            <div className="flex-row">
              <input id="pref-unavail-date" className="form-input" type="date" value={newUnavailDate} onChange={(e) => setNewUnavailDate(e.target.value)} />
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { if (newUnavailDate && !form.unavailable_dates.includes(newUnavailDate)) { setForm((f) => ({ ...f, unavailable_dates: [...f.unavailable_dates, newUnavailDate].sort() })); setNewUnavailDate(''); } }}>Add</button>
            </div>
            <div className="flex-row" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              {form.unavailable_dates.map((d) => (
                <button key={d} type="button" className="btn btn-outline btn-sm" onClick={() => setForm((f) => ({ ...f, unavailable_dates: f.unavailable_dates.filter((x) => x !== d) }))}>{d} ×</button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="pref-unavail-sess" className="form-label">Unavailable Sessions</label>
            <div className="flex-row">
              <input id="pref-unavail-sess" className="form-input" type="date" value={unavailSessDate} onChange={(e) => setUnavailSessDate(e.target.value)} />
              <select aria-label="Unavailable session period" className="form-select" value={unavailSessType} onChange={(e) => setUnavailSessType(e.target.value)}>
                <option value="MORNING">MORNING</option>
                <option value="AFTERNOON">AFTERNOON</option>
              </select>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { if (unavailSessDate) { setForm((f) => ({ ...f, unavailable_sessions: [...f.unavailable_sessions, { date: unavailSessDate, session: unavailSessType }] })); setUnavailSessDate(''); } }}>Add</button>
            </div>
            <div className="flex-row" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              {form.unavailable_sessions.map((s, idx) => (
                <button key={`${s.date}-${s.session}-${idx}`} type="button" className="btn btn-outline btn-sm" onClick={() => setForm((f) => ({ ...f, unavailable_sessions: f.unavailable_sessions.filter((_, i) => i !== idx) }))}>{s.date} ({s.session}) ×</button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <button type="button" className="btn btn-gold" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save Preferences'}
          </button>
        </div>
      </div>
    </Panel>
  );
}

export function ScheduleHistoryTab({ confirmedHistory, hearings }) {
  return (
    <div className="gap-y">
      <Panel title="Confirmed Optimization Runs">
        {confirmedHistory.length === 0 ? (
          <p className="text-muted">No confirmed automatic schedules yet.</p>
        ) : (
          <div className="gap-y">
            {confirmedHistory.map((p) => (
              <div key={p.proposal_id} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12 }}>
                <div className="flex-between">
                  <strong>{p.mode === 'LEAVE_RESCHEDULE' ? 'Leave Rescheduling' : 'Auto-Schedule'} · {p.items.length} hearing(s)</strong>
                  <span style={{ fontSize: 12, color: 'var(--text2)' }}>{p.confirmed_at ? new Date(p.confirmed_at).toLocaleString() : ''}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4 }}>
                  Cost ({p.formula}): {p.costs?.total ?? 0} (D={p.costs?.D ?? 0}, P={p.costs?.P ?? 0}, W={p.costs?.W ?? 0}, R={p.costs?.R ?? 0})
                </div>
                <div style={{ fontSize: 13, marginTop: 4 }}>{p.confirm_reason}</div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Hearing Modification History">
        {hearings.filter((h) => h.history?.length).length === 0 ? (
          <p className="text-muted">No hearing modification history recorded yet.</p>
        ) : (
          <div className="gap-y">
            {hearings.filter((h) => h.history?.length).map((h) => (
              <div key={h._id} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12 }}>
                <strong>{h.case_id?.case_number || h.case_id?.title}</strong>
                <ol style={{ paddingLeft: 18, marginTop: 6, fontSize: 13 }}>
                  {h.history.map((entry, idx) => (
                    <li key={idx}>
                      <strong>{entry.action}</strong>:{' '}
                      {entry.previous_date ? `${toIso(entry.previous_date)} (${entry.previous_session || ''}) → ` : ''}
                      {toIso(entry.new_date)} ({entry.new_session || ''}) — {entry.reason}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

export function EditHearingModal({ hearing, onClose, onSaved }) {
  const [scheduledDate, setScheduledDate] = useState(toIso(hearing.scheduled_date));
  const [session, setSession] = useState(hearing.session || 'MORNING');
  const [startTime, setStartTime] = useState(hearing.start_time || '10:30 AM');
  const [notes, setNotes] = useState(hearing.notes || '');
  const [reason, setReason] = useState('');
  const [validation, setValidation] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const checkConflicts = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/schedule/validate', {
        edits: [{
          item_id: hearing._id,
          hearing_id: hearing._id,
          case_id: hearing.case_id?._id || hearing.case_id,
          scheduled_date: scheduledDate,
          session,
          start_time: startTime,
          statutory_deadline: hearing.statutory_deadline ? toIso(hearing.statutory_deadline) : null,
          fixed_order_date: hearing.fixed_order_date ? toIso(hearing.fixed_order_date) : null,
        }],
      });
      setValidation(r.data.data.items[0]);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to check conflicts');
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    setBusy(true);
    setError('');
    try {
      await api.patch(`/schedule/hearings/${hearing._id}`, {
        scheduled_date: scheduledDate,
        session,
        start_time: startTime,
        notes,
        reason: reason || 'Modified by judge',
      });
      await onSaved();
      onClose();
    } catch (e) {
      setError(e.response?.data?.message || 'Failed to update hearing');
      if (e.response?.data?.validation?.items?.[0]) setValidation(e.response.data.validation.items[0]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Edit Hearing — ${hearing.case_id?.case_number || hearing.case_id?.title || 'Case'}`} onClose={onClose}>
      {error && <div role="alert" className="f2-alert is-error">{error}</div>}
      {validation && !validation.valid && (
        <div className="f2-alert is-error">Conflicts: {validation.conflicts.join('; ')}</div>
      )}
      {validation && validation.valid && (
        <div className={`f2-alert ${validation.warnings?.length ? 'is-warn' : 'is-ok'}`}>
          {validation.warnings?.length ? `Warnings: ${validation.warnings.join('; ')}` : 'No scheduling conflicts detected.'}
        </div>
      )}
      <div className="gap-y">
        <div className="form-group">
          <label htmlFor="edit-h-date" className="form-label">Hearing Date</label>
          <input id="edit-h-date" className="form-input" type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="edit-h-session" className="form-label">Session</label>
          <select
            id="edit-h-session"
            className="form-select"
            value={session}
            onChange={(e) => {
              setSession(e.target.value);
              setStartTime(e.target.value === 'AFTERNOON' ? '02:30 PM' : '10:30 AM');
            }}
          >
            <option value="MORNING">MORNING</option>
            <option value="AFTERNOON">AFTERNOON</option>
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="edit-h-time" className="form-label">Start Time</label>
          <input id="edit-h-time" className="form-input" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="edit-h-notes" className="form-label">Notes</label>
          <input id="edit-h-notes" className="form-input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="edit-h-reason" className="form-label">Reason for Change</label>
          <input id="edit-h-reason" className="form-input" placeholder="e.g. Adjusted to avoid docket collision" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <div className="flex-row">
          <button type="button" className="btn btn-outline" onClick={checkConflicts} disabled={busy}>Check Conflicts</button>
          <button type="button" className="btn btn-gold" onClick={saveEdit} disabled={busy}>{busy ? 'Saving…' : 'Save & Notify'}</button>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
      </div>
    </Modal>
  );
}
