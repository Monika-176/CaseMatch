import React from 'react';

export function Modal({ title, onClose, children }) {
  const ref = React.useRef(null);
  const id = React.useId();
  React.useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className="modal" aria-labelledby={id} onCancel={onClose}>
    <h2 id={id}>{title}</h2>{children}
  </dialog>;
}

export const Spinner = () => (
  <div className="spinner" role="status" aria-label="Loading"><span/><span/><span/></div>
);

export const Badge = ({ type = 'blue', children }) => (
  <span className={`badge badge-${type}`}>{children}</span>
);

export const StatCard = ({ color, icon, label, value, sub }) => (
  <div className={`stat-card ${color}`}>
    <div className="stat-icon">{icon}</div>
    <div className="stat-label">{label}</div>
    <div className="stat-value">{value}</div>
    {sub && <div className="stat-sub">{sub}</div>}
  </div>
);

export const Panel = ({ title, actions, children, noPad }) => (
  <div className="panel">
    {title && (
      <div className="panel-header">
        <div className="panel-title">{title}</div>
        {actions}
      </div>
    )}
    <div className={noPad ? '' : 'panel-body'}>{children}</div>
  </div>
);

export const EfficiencyRing = ({ score }) => {
  const r = 32, circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const color = score >= 90 ? 'var(--green)' : score >= 80 ? 'var(--amber)' : 'var(--red)';
  return (
    <div className="eff-ring" style={{ width: 80, height: 80 }}>
      <svg width="80" height="80" viewBox="0 0 80 80">
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(100,140,255,0.1)" strokeWidth="8"/>
        <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="8"
          strokeDasharray={circ} strokeDashoffset={circ - fill} strokeLinecap="round"
          transform="rotate(-90 40 40)"/>
      </svg>
      <div className="eff-val">{score}</div>
    </div>
  );
};

export const ProgBar = ({ value, color = 'var(--gold)', max = 100 }) => (
  <div className="prog-bar">
    <div className="prog-fill" style={{ width: `${Math.min((value/max)*100, 100)}%`, background: color }}/>
  </div>
);

export const HearingItem = ({ day, month, caseTitle, sub, badge, badgeType = 'blue' }) => (
  <div className="hearing-item">
    <div className="h-date">
      <div className="h-day">{day}</div>
      <div className="h-month">{month}</div>
    </div>
    <div className="h-body">
      <div className="h-case">{caseTitle}</div>
      {sub && <div className="h-sub">{sub}</div>}
    </div>
    {badge && <Badge type={badgeType}>{badge}</Badge>}
  </div>
);

export const statusBadge = (status) => {
  const map = {
    'Submitted':        'blue',
    'Lawyer Accepted':  'teal',
    'AI Assigned':      'gold',
    'Court Approved':   'teal',
    'Scheduled':        'blue',
    'Ongoing':          'amber',
    'Judgment Pending': 'amber',
    'Closed':           'green',
    'Rejected':         'red',
    'Completed':        'green',
    'Postponed':        'amber',
    'Cancelled':        'red',
    'Pending':          'amber',
    'Approved':         'green',
  };
  return map[status] || 'blue';
};

export const fmt = (date) => date ? new Date(date).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }) : '—';
export const initials = (name = '') => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

export function accountLabel(account) {
  if (account?.source !== 'SYNTHETIC') return account?.name || '';
  const roles = { citizen: 'Citizen', lawyer: 'Advocate', authorized_filer: 'Authorized Filer', judge: 'Judge', registry: 'Registry Officer', authority: 'Judicial Authority' };
  return roles[account.role] || account.name;
}
