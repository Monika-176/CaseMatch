import { accountLabel } from './UI';
import { Icon } from './ThemeToggle';
import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const common=[{to:'/dashboard',icon:'overview',label:'Overview'},{to:'/notifications',icon:'bell',label:'Notifications',badge:true}];
const NAV={
 citizen:[common[0],{to:'/file-case',icon:'file',label:'File / Find Lawyer'},{to:'/my-cases',icon:'folder',label:'My Cases'},common[1]],
 lawyer:[common[0],{to:'/case-requests',icon:'inbox',label:'Client Requests'},{to:'/my-cases',icon:'folder',label:'Client Cases'},common[1]],
 authorized_filer:[common[0],{to:'/file-case',icon:'file',label:'Controlled Filing'},{to:'/my-cases',icon:'folder',label:'My Filings'},common[1]],
 registry:[common[0],{to:'/registry',icon:'court',label:'Registry / Scrutiny'},common[1]],
 authority:[common[0],{to:'/authority',icon:'scales',label:'Allocation Review'},common[1]],
 judge:[{to:'/my-cases',icon:'folder',label:'Assigned Cases'},{to:'/hearings',icon:'calendar',label:'Hearings & Calendar'},{to:'/daily-summaries',icon:'file',label:'Daily Summaries'},{to:'/criminal-history',icon:'book',label:'Criminal History'},{to:'/similar-cases',icon:'scales',label:'Similar Cases'},common[1]],
 court_manager:common,principal_judge:common
};
const ROLE_LABELS={citizen:'Citizen',lawyer:'Advocate',authorized_filer:'Authorized Filer',registry:'Court Registry / Scrutiny',authority:'Competent Judicial Authority',judge:'Judge',court_manager:'Court Manager',principal_judge:'Principal Judge'};

export default function Sidebar({ unread }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const links = NAV[user?.role] || [];
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem('cm_sidebar_collapsed');
      if (saved !== null) return saved === '1';
    } catch (e) {}
    return window.innerWidth < 900;
  });

  useEffect(() => {
    try { localStorage.setItem('cm_sidebar_collapsed', collapsed ? '1' : '0'); } catch (e) {}
  }, [collapsed]);

  const toggle = (
    <button
      type="button"
      className="sidebar-toggle"
      onClick={() => setCollapsed((c) => !c)}
      title={collapsed ? 'Open sidebar' : 'Close sidebar'}
      aria-label={collapsed ? 'Open sidebar' : 'Close sidebar'}
    >
      <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" />
        <line x1="7.5" y1="3.5" x2="7.5" y2="16.5" />
      </svg>
    </button>
  );

  return (
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}`}>
      <div className="sidebar-logo">
        <div className="sidebar-logo-mark"><Icon name="court" size={26} /></div>
        {!collapsed && (
          <div className="sidebar-logo-text">
            <strong>CaseMatch</strong>
            <p>Judicial workspace</p>
          </div>
        )}
        {toggle}
      </div>

      <nav className="nav-section">
        <div className="nav-section-label">Navigation</div>
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            aria-label={l.label}
            title={collapsed ? l.label : undefined}
          >
            <span className="nav-icon"><Icon name={l.icon} /></span>
            <span className="nav-label">{l.label}</span>
            {l.badge && unread > 0 && l.to === '/notifications' && (
              <span className="nav-badge">{unread}</span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="role-chip">
          <div className="role-chip-label">{ROLE_LABELS[user?.role]}</div>
          <div className="role-chip-name">{accountLabel(user)}</div>
        </div>
        <button
          className="btn btn-outline btn-sm btn-full"
          style={{ marginTop: 8 }}
          title="Logout"
          onClick={() => {
            logout();
            navigate('/');
          }}
        >
          <Icon name="logout" />{!collapsed && 'Sign out'}
        </button>
      </div>
    </aside>
  );
}
