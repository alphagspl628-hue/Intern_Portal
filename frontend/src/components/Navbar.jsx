import React, { useState } from 'react';
const Navbar = ({
  title,
  subtitle,
  roleLabel,
  notifications = [],
  onMarkAllRead,
  onToggleMenu,
  searchQuery,
  onSearchChange,
  quickAction,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <header className="portal-navbar">
      <div className="navbar-left">
        <button
          type="button"
          className="navbar-mobile-trigger"
          onClick={onToggleMenu}
          aria-label="Open sidebar"
        >
          <span className="material-symbols-outlined">menu</span>
        </button>
        <div>
          <div className="navbar-breadcrumb">
            <span>GSPL Internal Portal</span>
            <span className="material-symbols-outlined">chevron_right</span>
            <span>{roleLabel}</span>
          </div>
          <h1 className="navbar-title">{title}</h1>
          {subtitle && <p className="muted navbar-sub">{subtitle}</p>}
        </div>
      </div>

      <div className="navbar-right">
        {typeof onSearchChange === 'function' && (
          <div className="navbar-search">
            <span className="material-symbols-outlined">search</span>
            <input
              type="search"
              value={searchQuery || ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search records..."
              aria-label="Search records"
            />
          </div>
        )}

        {quickAction && (
          <button
            type="button"
            className="btn-mini approve"
            onClick={quickAction.onClick}
          >
            <span className="material-symbols-outlined">{quickAction.icon}</span>
            <span>{quickAction.label}</span>
          </button>
        )}

        <div className="navbar-notif-wrap">
          <button
            type="button"
            className="navbar-icon-btn"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
          >
            <span className="material-symbols-outlined">notifications</span>
            {unreadCount > 0 && <span className="notif-dot">{unreadCount}</span>}
          </button>

          {notifOpen && (
            <div className="notif-popover">
              <div className="notif-popover-head">
                <strong>Notifications</strong>
                {unreadCount > 0 && onMarkAllRead && (
                  <button
                    type="button"
                    className="notif-clear"
                    onClick={() => {
                      onMarkAllRead();
                      setNotifOpen(false);
                    }}
                  >
                    Mark all read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="muted small" style={{ padding: '12px' }}>All caught up!</p>
              ) : (
                <div className="notif-list">
                  {notifications.slice(0, 5).map((n) => (
                    <div key={n._id} className={`notif-item ${n.unread ? 'unread' : ''}`}>
                      <strong>{n.title}</strong>
                      <p className="muted small">{n.detail}</p>
                      <span className="notif-time">{n.time}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
