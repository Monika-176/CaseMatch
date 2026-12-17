import { accountLabel } from './UI';
import ThemeToggle, { Icon } from './ThemeToggle';
import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import { useAuth } from '../context/AuthContext';
import { initials } from './UI';
import api from '../utils/api';

const PAGE_TITLES = {
  '/registry': 'Registry scrutiny',
  '/authority': 'Allocation review',
  '/find-lawyer': 'Find a lawyer',
  '/case-requests': 'Client requests',
  '/dashboard':    'Dashboard',
  '/file-case':    'File a Case',
  '/lawyers':      'Find a Lawyer',
  '/my-cases':     'My Cases',
  '/all-cases':    'All Cases',
  '/case-review':  'Case Review',
  '/crime-record': 'Crime Records',
  '/hearings':     'Hearings & Calendar',
  '/criminal-history': 'Criminal History & Documents',
  '/similar-cases': 'Similar Case & Judgment Retrieval',
  '/daily-summaries': 'Automatic Daily Case Summarization',
  '/ai-assist':    'AI Legal Assistant',
  '/leave':        'Leave Request',
  '/leave-review': 'Leave Requests',
  '/judges':       'Judge Management',
  '/pending-cases':'Pending Cases',
  '/chat':         'Judicial Chat',
  '/notifications':'Notifications',
  '/profile':      'My Profile',
};

export default function Layout({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    api.get('/notifications').then(r => {
      setUnread(r.data.data.filter(n => !n.is_read).length);
    }).catch(() => {});
  }, [location.pathname]);

  const title = PAGE_TITLES[location.pathname] || (location.pathname.startsWith('/cases/') ? 'Case details' : 'CaseMatch');

  return (
    <div className="app-layout">
      <a className="skip-link" href="#workspace">Skip to workspace</a>
      <Sidebar unread={unread} />
      <div className="main-area">
        <header className="topbar">
          <h1 className="topbar-title">{title}</h1>
          <div className="topbar-right">
            <ThemeToggle />
            <button aria-label={`Notifications, ${unread} unread`} className="icon-button topbar-notif-btn" onClick={() => navigate('/notifications')}>
              <Icon name="bell" />
              {unread > 0 && <div className="notif-dot"/>}
            </button>
            <button className="topbar-avatar" title={`${accountLabel(user)} — View profile`} onClick={() => navigate('/profile')}>
              {initials(accountLabel(user))}
            </button>
          </div>
        </header>
        <main id="workspace" tabIndex={-1} className="page-body"><div className="workspace-inner">{children}</div></main>
      </div>
    </div>
  );
}
