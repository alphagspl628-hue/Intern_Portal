import React from 'react';

const ROLE_LABELS = {
  'super-admin': 'Super Admin Console',
  hr: 'HR & Talent Operations',
  'team-leader': 'Team Leader Portal',
  employee: 'Employee Workspace',
  it: 'IT & Compliance Ops',
};

const ROLE_TAGS = {
  'super-admin': 'Super Admin',
  hr: 'HR',
  'team-leader': 'Team Leader',
  employee: 'Employee',
  it: 'IT',
};

const Sidebar = ({
  role,
  roleIcon = 'verified_user',
  badgeText,
  tabs,
  activeTab,
  onSelectTab,
  menuOpen,
  setMenuOpen,
  onLogout,
  onChangePassword,
  userName,
  userId,
}) => {
  return (
    <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
      <div className="sidebar-brand">
        <div className="brand-lockup">
          <span className="brand-mark">GS</span>
          <div className="brand-text">
            <span className="brand-name">GSPL Portal</span>
            <span className="brand-sub">{ROLE_LABELS[role] || 'Internal Portal'}</span>
          </div>
        </div>
        <button
          type="button"
          className="hamburger"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation menu"
        >
          <span className="material-symbols-outlined">{menuOpen ? 'close' : 'menu'}</span>
        </button>
      </div>

      <nav className="side-nav" aria-label="Portal sidebar">
        <span className="side-nav-label">Workspace</span>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            className={activeTab === t.key ? 'side-link active' : 'side-link'}
            onClick={() => {
              onSelectTab(t.key);
              setMenuOpen(false);
            }}
          >
            <span className="material-symbols-outlined">{t.icon}</span>
            <span className="side-link-text">{t.label || t.key}</span>
            {typeof t.badge === 'number' && t.badge > 0 && (
              <span className="side-badge">{t.badge}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer-card">
        <div className="sidebar-user">
          <div className="sidebar-avatar">
            {(userName || 'G').slice(0, 2).toUpperCase()}
          </div>
          <div className="sidebar-user-meta">
            <strong>{userName || 'GSPL User'}</strong>
            <span>{userId || ROLE_LABELS[role]}</span>
            <span className="sidebar-role-tag">
              <span className="material-symbols-outlined">{roleIcon}</span>
              <span>{badgeText || ROLE_TAGS[role] || 'Staff'}</span>
            </span>
          </div>
        </div>
        {onChangePassword && role !== 'super-admin' && (
          <button
            type="button"
            className="side-logout"
            onClick={() => {
              onChangePassword();
              setMenuOpen(false);
            }}
            style={{ marginBottom: 6 }}
          >
            <span className="material-symbols-outlined">key</span>
            <span>Change Password</span>
          </button>
        )}
        <button type="button" className="side-logout" onClick={onLogout}>
          <span className="material-symbols-outlined">logout</span>
          <span>Log out</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
