import { accountLabel } from '../components/UI';
import React, { useEffect, useState } from 'react';
import { Panel, Badge, Spinner, EfficiencyRing, StatCard, fmt, initials } from '../components/UI';
import api from '../utils/api';

const ROLE_LABELS = {
  citizen: 'Citizen',
  lawyer: 'Lawyer',
  court_manager: 'Court Manager',
  judge: 'District Judge',
  principal_judge: 'Principal Judge', registry: 'Court Registry / Scrutiny', authority: 'Competent Judicial Authority', authorized_filer: 'Authorized Filer',
};

const ROLE_ICONS = {
  citizen: '🧑',
  lawyer: '⚖️',
  court_manager: '🏛',
  judge: '👨‍⚖️',
  principal_judge: '👑',
};

// Show only the last 4 digits of Aadhaar
const maskAadhaar = (a) => (a ? `XXXX XXXX ${String(a).slice(-4)}` : '—');

function InfoRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '7px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
      <span style={{ color: 'var(--text3)' }}>{label}</span>
      <span style={{ color: 'var(--text)', fontWeight: 500, textAlign: 'right' }}>{value ?? '—'}</span>
    </div>
  );
}

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    // Always load fresh from the database
    api.get('/auth/me')
      .then((r) => setProfile(r.data.user))
      .catch((e) => setError(e.response?.data?.message || 'Could not load profile'));
  }, []);

  if (error) return <div style={{ color: 'var(--red)', fontSize: 13 }}>⚠ {error}</div>;
  if (!profile) return <Spinner />;

  const role = profile.role;
  const isCourtStaff = ['judge', 'registry', 'authority', 'court_manager', 'principal_judge'].includes(role);
  const winRate = profile.cases_handled > 0 && Number.isFinite(profile.cases_won) ? Math.round((profile.cases_won / profile.cases_handled) * 100) : null;

  return (
    <div>
      {/* Header */}
      <div className="panel" style={{ padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', borderTop: '3px solid var(--gold)' }}>
        <div style={{ width: 58, height: 58, borderRadius: '50%', background: 'var(--gold-dim)', border: '2px solid var(--gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 700, color: 'var(--gold2)', flexShrink: 0 }}>
          {initials(accountLabel(profile))}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 600, lineHeight: 1.2 }}>{accountLabel(profile)}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
            <Badge type="gold">{ROLE_ICONS[role]} {ROLE_LABELS[role]}</Badge>
            {role === 'judge' && (
              <Badge type={profile.is_on_leave ? 'red' : 'green'}>{profile.is_on_leave ? 'On Leave' : 'Active'}</Badge>
            )}
            {profile.court && <span style={{ fontSize: 13, color: 'var(--text2)' }}>🏛 {profile.court}</span>}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 10, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <span>✉ {profile.email}</span>
            {profile.phone && <span>📞 {profile.phone}</span>}
          </div>
        </div>
      </div>

      {/* Role stats */}
      {role === 'judge' && (
        <div className="stat-grid">
          <StatCard color="green" icon="✅" label="Cases Completed" value={profile.cases_completed ?? '—'} />
          <StatCard color="blue" icon="⏳" label="Cases Pending" value={profile.cases_pending ?? '—'} />
          <StatCard color="gold" icon="⭐" label="Efficiency Score" value={profile.efficiency_score ?? 80} />
          <StatCard color="teal" icon="🆔" label="Judge ID" value={profile.judgeId || '—'} />
        </div>
      )}
      {role === 'lawyer' && (
        <div className="stat-grid">
          <StatCard color="gold" icon="📁" label="Cases Handled" value={profile.cases_handled ?? '—'} />
          <StatCard color="green" icon="🏆" label="Cases Won" value={profile.cases_won ?? '—'} />
          <StatCard color="red" icon="📉" label="Cases Lost" value={profile.cases_lost ?? '—'} />
          <StatCard color="blue" icon="📊" label="Win Rate" value={winRate === null ? '—' : `${winRate}%`} />
        </div>
      )}

      <div className="grid-2">
        <Panel title="👤 Personal Details">
          <InfoRow label={profile.source === 'SYNTHETIC' ? 'Account' : 'Full name'} value={accountLabel(profile)} />
          <InfoRow label="Email" value={profile.email} />
          <InfoRow label="Phone" value={profile.phone || '—'} />
          <InfoRow label="Role" value={ROLE_LABELS[role]} />
          {role === 'citizen' && <InfoRow label="Aadhaar" value={maskAadhaar(profile.aadhaar)} />}
          {role === 'citizen' && <InfoRow label="Address" value={profile.address || '—'} />}
          <InfoRow label="Member since" value={fmt(profile.createdAt)} />
        </Panel>

        <div className="gap-y">
          {role === 'lawyer' && (
            <Panel title="⚖️ Practice Details">
              <InfoRow label="Specialization" value={profile.specialization || '—'} />
              <InfoRow label="Experience" value={profile.experience_years != null ? `${profile.experience_years} years` : '—'} />
              <InfoRow label="Fees" value={profile.fees != null ? `₹${Number(profile.fees).toLocaleString('en-IN')}` : '—'} />
              <InfoRow label="Bar Council ID" value={profile.barCouncilId || '—'} />
            </Panel>
          )}

          {isCourtStaff && (
            <Panel title="🏛 Court Details">
              <InfoRow label="Court" value={profile.court || '—'} />
              <InfoRow label="District" value={profile.district || '—'} />
              {role === 'judge' && <InfoRow label="Judge ID" value={profile.judgeId || '—'} />}
              {role === 'judge' && <InfoRow label="On leave" value={profile.is_on_leave ? 'Yes' : 'No'} />}
            </Panel>
          )}

          {role === 'judge' && (
            <Panel title="⭐ Efficiency">
              <div className="flex-row" style={{ gap: 20 }}>
                <EfficiencyRing score={profile.efficiency_score ?? 80} />
                <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.7 }}>
                  Based on cases completed versus cases still pending.
                  <br />Updates automatically as cases are finished.
                </div>
              </div>
            </Panel>
          )}

          {role === 'citizen' && (
            <Panel title="🔒 Privacy">
              <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.7 }}>
                Your Aadhaar number is partly hidden here. Only court staff handling your case can see your full details.
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
