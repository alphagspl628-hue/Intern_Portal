import React, { useState } from 'react';
import axios from 'axios';
import { API } from '../config';
import { useToast } from '../Toast';
import { usePortalStore, getSessionUser } from '../data/portalStore';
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
  const toast = useToast();
  const { store, updateStore } = usePortalStore();
  const session = getSessionUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwdError, setPwdError] = useState('');
  const active = tabs.find((t) => t.key === activeTab) || tabs[0];

  const openPwdModal = () => {
    setPwdError('');
    setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setPwdModalOpen(true);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdError('');
    const { currentPassword, newPassword, confirmPassword } = pwdForm;
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwdError('All password fields are required.');
      return;
    }
    if (newPassword.length < 6) {
      setPwdError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword === currentPassword) {
      setPwdError('New password must be different from your current password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('New password and confirmation do not match.');
      return;
    }

    const identifier = userId || session.userId || session.email;
    setPwdSaving(true);
    let updatedOnBackend = false;

    try {
      const res = await axios.post(
        `${API}/api/portal/change-password`,
        { identifier, currentPassword, newPassword },
        { timeout: 6000 }
      );
      if (res.data?.ok) {
        updatedOnBackend = true;
      }
    } catch (err) {
      const status = err.response?.status;
      if (status === 401 || status === 400) {
        setPwdError(err.response?.data?.error || 'Current password is incorrect.');
        setPwdSaving(false);
        return;
      }
    }

    // Verify and update local store record if present (supports offline / local-store accounts)
    const idLower = String(identifier || '').trim().toLowerCase();
    const matchedLocal = (store.applications || []).find(
      (a) =>
        (a.internId && a.internId.toLowerCase() === idLower) ||
        (a.email && a.email.toLowerCase() === idLower)
    );

    if (!updatedOnBackend && matchedLocal && matchedLocal.password && matchedLocal.password !== currentPassword) {
      setPwdError('Current password is incorrect.');
      setPwdSaving(false);
      return;
    }

    if (matchedLocal) {
      updateStore((prev) => ({
        ...prev,
        applications: (prev.applications || []).map((a) =>
          a._id === matchedLocal._id ? { ...a, password: newPassword } : a
        ),
      }));
    } else if (!updatedOnBackend) {
      setPwdError('Unable to reach server to update password. Please try again.');
      setPwdSaving(false);
      return;
    }

    setPwdSaving(false);
    setPwdModalOpen(false);
    toast.success('Password changed successfully! Use your new password next time you sign in.');
  };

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
        onChangePassword={openPwdModal}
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

      {pwdModalOpen && (
        <div className="modal-overlay" onClick={() => setPwdModalOpen(false)}>
          <form
            className="panel modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleChangePassword}
          >
            <div className="modal-head">
              <h3 className="modal-title-icon">
                <span className="material-symbols-outlined">key</span>
                Change Portal Password
              </h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setPwdModalOpen(false)}
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="modal-body">
              <p className="muted small" style={{ margin: 0 }}>
                Replace your temporary password with a personal password (at least 6 characters).
              </p>
              <div className="form-field">
                <label htmlFor="cp-current">
                  Current / Temporary Password <span className="req">*</span>
                </label>
                <input
                  id="cp-current"
                  type="password"
                  placeholder="Enter your current password"
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                  required
                />
              </div>
              <div className="form-field">
                <label htmlFor="cp-new">
                  New Password <span className="req">*</span>
                </label>
                <input
                  id="cp-new"
                  type="password"
                  placeholder="At least 6 characters"
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                  required
                />
              </div>
              <div className="form-field">
                <label htmlFor="cp-confirm">
                  Confirm New Password <span className="req">*</span>
                </label>
                <input
                  id="cp-confirm"
                  type="password"
                  placeholder="Re-enter new password"
                  value={pwdForm.confirmPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                  required
                />
              </div>
              {pwdError && <p className="auth-error" style={{ margin: 0 }}>{pwdError}</p>}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn-mini"
                onClick={() => setPwdModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" disabled={pwdSaving}>
                <span className="material-symbols-outlined">check</span>
                {pwdSaving ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default PortalLayout;
