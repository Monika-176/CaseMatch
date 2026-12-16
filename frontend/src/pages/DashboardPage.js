import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { StatCard, Panel, Badge, Spinner, EfficiencyRing, ProgBar, HearingItem, statusBadge, fmt } from '../components/UI';
import api from '../utils/api';

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats]     = useState(null);
  const [cases, setCases]     = useState([]);
  const [hearings, setHearings] = useState([]);
  const [judges, setJudges]   = useState([]);
  const [notifs, setNotifs]   = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const isPDJ     = user.role === 'principal_judge';
    const isCM      = user.role === 'court_manager';
    const isJudge   = user.role === 'judge';

    Promise.all([
      api.get('/dashboard'),
      api.get('/cases'),
      isJudge ? api.get('/hearings') : Promise.resolve({ data:{ data:[] } }),
      api.get('/notifications'),
      (isPDJ || isCM) ? api.get('/judges') : Promise.resolve({ data:{ data:[] } }),
    ]).then(([s,c,h,n,j]) => {
      setStats(s.data.data);
      setCases(c.data.data.slice(0,5));
      setHearings(h.data.data.filter(x => x.status === 'Scheduled').slice(0,4));
      setNotifs(n.data.data.slice(0,4));
      setJudges(j.data.data);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner />;
  const role = user.role;

  return (
    <div>
      {/* ── Stat cards ── */}
      <div className="stat-grid">
        {role === 'citizen' && (<>
          <StatCard color="gold"  icon="📁" label="Total Cases"   value={stats?.total_cases||0} />
          <StatCard color="blue"  icon="⏳" label="In Progress"   value={stats?.pending||0} />
          <StatCard color="green" icon="✅" label="Judgments"     value={stats?.closed||0} />
          <StatCard color="red"   icon="❌" label="Rejected"      value={stats?.rejected||0} />
        </>)}
        {role === 'lawyer' && (<>
          <StatCard color="amber" icon="📩" label="New Requests"  value={stats?.requests||0} sub="Awaiting your action" />
          <StatCard color="blue"  icon="📁" label="Active Cases"  value={stats?.active_cases||0} />
          <StatCard color="green" icon="⚖" label="Judgments"     value={stats?.judgments||0} />
          <StatCard color="gold"  icon="📊" label="Total Cases"   value={stats?.total_cases||0} />
        </>)}
        {role === 'court_manager' && (<>
          <StatCard color="amber" icon="📋" label="Pending Review" value={stats?.pending_review||0} sub="Filed by lawyers" />
          <StatCard color="green" icon="✅" label="Accepted"       value={stats?.accepted||0} />
          <StatCard color="red"   icon="❌" label="Rejected"       value={stats?.rejected||0} />
          <StatCard color="gold"  icon="📁" label="Total Cases"    value={stats?.total||0} />
        </>)}
        {role === 'judge' && (<>
          <StatCard color="gold"  icon="📁" label="Assigned Cases"   value={stats?.total_cases||0} />
          <StatCard color="green" icon="✅" label="Completed"         value={stats?.completed||0} />
          <StatCard color="blue"  icon="⏳" label="Pending"           value={stats?.pending||0} />
          <StatCard color="amber" icon="📅" label="Today's Hearings"  value={stats?.todays_hearings||0} />
        </>)}
        {role === 'principal_judge' && (<>
          <StatCard color="gold"  icon="📁" label="Total Cases"    value={stats?.total_cases||0} />
          <StatCard color="blue"  icon="⏳" label="Ongoing"        value={stats?.ongoing||0} />
          <StatCard color="green" icon="✅" label="Closed"         value={stats?.closed||0} />
          <StatCard color="teal"  icon="👨‍⚖️" label="Active Judges" value={stats?.total_judges||0} sub={`Avg efficiency: ${stats?.avg_efficiency||0}`} />
        </>)}
      </div>

      <div className="grid-2">
        {/* Cases panel */}
        <Panel title="📋 Recent Cases" noPad>
          <table className="data-table">
            <thead><tr>
              <th>Case No.</th><th>Type</th><th>Status</th>
              {role !== 'citizen' && <th>Filed</th>}
            </tr></thead>
            <tbody>
              {cases.length === 0 && (
                <tr><td colSpan="4" style={{ textAlign:'center', color:'var(--text3)', padding:20 }}>No cases yet</td></tr>
              )}
              {cases.map(c => (
                <tr key={c._id}>
                  <td className="td-primary">{c.case_number || '—'}</td>
                  <td><Badge type="blue">{c.case_type}</Badge></td>
                  <td><Badge type={statusBadge(c.status)}>{c.status}</Badge></td>
                  {role !== 'citizen' && <td style={{ fontSize:12 }}>{fmt(c.createdAt)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <div className="gap-y">
          {/* Judge efficiency ring (judge role) */}
          {role === 'judge' && (
            <Panel title="⭐ Your Efficiency Score">
              <div className="flex-row" style={{ gap:20 }}>
                <EfficiencyRing score={stats?.efficiency_score ?? user.efficiency_score ?? 80} />
                <div style={{ fontSize:13, color:'var(--text2)', lineHeight:2.2 }}>
                  <div>✅ Completed: <strong style={{color:'var(--text)'}}>{stats?.completed ?? user.cases_completed ?? 0}</strong></div>
                  <div>⏳ Pending: <strong style={{color:'var(--text)'}}>{stats?.pending ?? user.cases_pending ?? 0}</strong></div>
                  <div>🏖 On Leave: <strong style={{color:(stats?.is_on_leave ?? user.is_on_leave)?'var(--red)':'var(--green)'}}>{(stats?.is_on_leave ?? user.is_on_leave)?'Yes':'No'}</strong></div>
                </div>
              </div>
            </Panel>
          )}

          {/* Judge efficiency table (PDJ / CM) */}
          {(role === 'principal_judge' || role === 'court_manager') && judges.length > 0 && (
            <Panel title="👨‍⚖️ Judge Efficiency">
              <div className="gap-y">
                {judges.map(j => (
                  <div key={j._id}>
                    <div className="flex-row mb-1">
                      <span style={{ fontSize:13 }}>{j.name}</span>
                      <span style={{ fontSize:11, color:'var(--text3)', marginLeft:4 }}>{j.district}</span>
                      <Badge type={j.efficiency_score>=90?'green':j.efficiency_score>=80?'amber':'red'} className="ml-auto">
                        {j.efficiency_score}
                      </Badge>
                    </div>
                    <ProgBar value={j.efficiency_score}
                      color={j.efficiency_score>=90?'var(--green)':j.efficiency_score>=80?'var(--amber)':'var(--red)'} />
                    <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>
                      {j.cases_completed} done · {j.cases_pending} pending
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* Today's hearings (judge only) */}
          {role === 'judge' && hearings.length > 0 && (
            <Panel title="📅 Upcoming Hearings">
              {hearings.map(h => {
                const d = new Date(h.scheduled_date);
                return <HearingItem key={h._id}
                  day={d.getDate()} month={d.toLocaleString('en',{month:'short'})}
                  caseTitle={h.case_id?.case_number||h.case_id?.title||'Case'}
                  sub={`${h.court||''} · ${h.start_time||''}`}
                  badge="Scheduled" badgeType="blue" />;
              })}
            </Panel>
          )}

          {/* Recent notifications */}
          <Panel title="🔔 Recent Notifications">
            {notifs.length === 0
              ? <div className="text-muted">No notifications yet.</div>
              : notifs.map(n => (
                <div className="notif-item" key={n._id}>
                  <div className="notif-dot-icon" style={{ background: n.is_read?'var(--text3)':'var(--blue)' }}/>
                  <div>
                    <div className="notif-msg">{n.message}</div>
                    <div className="notif-time">{fmt(n.createdAt)}</div>
                  </div>
                </div>
              ))
            }
          </Panel>
        </div>
      </div>
    </div>
  );
}
