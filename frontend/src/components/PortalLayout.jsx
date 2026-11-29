import React, { useState } from 'react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import Footer from './Footer';

const PortalLayout = ({
  role,
  roleLabel,
  roleIcon,
  tabs,
  activeTab,
  onSelectTab,
  onLogout,
  userName,
  userId,
  badgeText,
  notifications,
  onMarkAllRead,
  searchQuery,
  onSearchChange,
  quickAction,
  stats,
  children,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const active = tabs.find((t) => t.key === activeTab) || tabs[0];

  return (
    <div className="admin-shell">
      <Sidebar
        role={role}
        roleIcon={roleIcon}
        badgeText={badgeText}
        tabs={tabs}
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
        onLogout={onLogout}
        userName={userName}
        userId={userId}
      />

      <div className="portal-body-col">
        <Navbar
          title={active?.title || active?.label || active?.key}
          subtitle={active?.sub}
          roleLabel={roleLabel}
          notifications={notifications}
          onMarkAllRead={onMarkAllRead}
          onToggleMenu={() => setMenuOpen((prev) => !prev)}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          quickAction={quickAction}
        />

        <main className="admin-main">
          {stats && stats.length > 0 && (
            <div className="stat-row">
              {stats.map((s) => (
                <div
                  className={`stat-card ${s.onClick ? 'is-clickable' : ''}`}
                  key={s.label}
                  onClick={s.onClick}
                >
                  <span className="stat-icon material-symbols-outlined">{s.icon}</span>
                  <div>
                    <div className="stat-value">{s.value}</div>
                    <div className="stat-label">{s.label}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="tab-content">{children}</div>
        </main>

        <Footer roleLabel={roleLabel} />
      </div>
    </div>
  );
};

export default PortalLayout;
