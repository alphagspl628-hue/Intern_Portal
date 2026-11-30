import React, { useState } from 'react';
import axios from 'axios';
import { API } from '../config';
import { useToast } from '../Toast';
import { isBlank } from '../validation';

const PORTAL_ROLE_OPTIONS = [
  { value: 'employee', label: 'Employee (/employee)' },
  { value: 'team-leader', label: 'Team Leader (/team-leader)' },
  { value: 'hr', label: 'HR (/hr)' },
  { value: 'it', label: 'IT (/it)' },
];

const RESERVED_EMPLOYEE_IDS = [
  'EMP-2026-0001', // Super Admin
  'EMP-2026-0002', // HR
  'EMP-2026-0005', // IT
];

function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#$!';
  const arr = new Uint32Array(10);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 1e9);
  }
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

function getTakenEmployeeIds(store) {
  const taken = new Set(RESERVED_EMPLOYEE_IDS.map((id) => id.toUpperCase()));
  (store?.applications || []).forEach((a) => {
    if (a.internId) taken.add(String(a.internId).trim().toUpperCase());
  });
  (store?.onboardingRecords || []).forEach((o) => {
    if (o.internId) taken.add(String(o.internId).trim().toUpperCase());
  });
  (store?.documents || []).forEach((d) => {
    if (d.recipientId) taken.add(String(d.recipientId).trim().toUpperCase());
  });
  (store?.teams || []).forEach((t) => {
    if (t.leaderId) taken.add(String(t.leaderId).trim().toUpperCase());
    if (t.viceLeaderId) taken.add(String(t.viceLeaderId).trim().toUpperCase());
    (t.members || []).forEach((id) => taken.add(String(id).trim().toUpperCase()));
  });
  return taken;
}

function getNextEmployeeId(store) {
  const year = new Date().getFullYear();
  const prefix = `EMP-${year}-`;
  const taken = getTakenEmployeeIds(store);
  const usedNums = new Set(
    Array.from(taken)
      .filter((id) => id.startsWith(prefix))
      .map((id) => parseInt(id.slice(prefix.length), 10))
      .filter((n) => !Number.isNaN(n))
  );
  let n = 1;
  while (usedNums.has(n)) n++;
  return `${prefix}${String(n).padStart(4, '0')}`;
}

function resolvePortalRole(staff) {
  if (staff.portalRole) return staff.portalRole;
  if (staff.isSuperAdmin) return 'super-admin';
  if (staff.isTeamLeader) return 'team-leader';
  return 'employee';
}

const EmployeeAccessPanel = ({
  store,
  updateStore,
  addAuditLog,
  actorName,
  actorRole,
  searchQuery = '',
}) => {
  const toast = useToast();
  const { applications, roles, teams, onboardingRecords } = store;
  const approvedStaff = applications.filter((a) => a.status === 'approved' && a.internId);

  const [modalOpen, setModalOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [lastCredentials, setLastCredentials] = useState(null);
  const [customRole, setCustomRole] = useState('');

  const defaultRoleTitle = roles[0]?.title || 'Full Stack Developer';
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: defaultRoleTitle,
    portalRole: 'employee',
    teamId: '',
    sendEmail: true,
  });

  const openCreateModal = () => {
    setCustomRole('');
    setForm({
      name: '',
      email: '',
      phone: '',
      role: roles[0]?.title || 'Full Stack Developer',
      portalRole: 'employee',
      teamId: teams[0]?._id || '',
      sendEmail: true,
    });
    setModalOpen(true);
  };

  const dispatchCredentialsEmail = async (emp) => {
    const loginUrl = `${window.location.origin}/login`;
    const pwd = emp.password || 'emp123';
    const pRole = resolvePortalRole(emp);
    const subject = `Welcome to GSPL — Your Portal Login Credentials (${emp.internId})`;
    const body = [
      `Hi ${emp.name},`,
      '',
      `Welcome to GSPL! Your portal account has been created and you have been assigned the role of ${emp.role} (Portal Access: ${pRole}).`,
      '',
      `Login URL: ${loginUrl}`,
      `Work Email: ${emp.email}`,
      `Employee ID: ${emp.internId}`,
      `Temporary Password: ${pwd}`,
      '',
      'You can sign in using either your Work Email or Employee ID along with your password.',
      '',
      'Best regards,',
      `${actorName || 'GSPL Admin & HR Team'}`,
    ].join('\n');

    let delivered = false;
    let deliveryError = '';
    try {
      const res = await axios.post(
        `${API}/api/portal/send-credentials`,
        {
          name: emp.name,
          email: emp.email,
          internId: emp.internId,
          password: pwd,
          role: emp.role,
          portalRole: pRole,
          loginUrl,
        },
        { timeout: 15000 }
      );
      delivered = !!res.data?.delivered;
      if (!delivered) deliveryError = res.data?.message || '';
    } catch (err) {
      delivered = false;
      deliveryError = err.response?.data?.error || err.message || '';
    }

    const nowIso = new Date().toISOString();
    updateStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a.internId === emp.internId ? { ...a, credentialsSentAt: nowIso, password: pwd } : a
      ),
      emails: [
        {
          _id: `mail-${Date.now()}`,
          folder: 'sent',
          from: prev.gmailAccount || 'alphagspl628@gmail.com',
          to: emp.email,
          subject,
          body,
          sentAt: nowIso,
          provider: delivered ? 'SMTP / Mail Relay' : 'Portal Dispatch Log',
        },
        ...(prev.emails || []),
      ],
    }));

    setLastCredentials({
      name: emp.name,
      email: emp.email,
      internId: emp.internId,
      role: emp.role,
      portalRole: pRole,
      loginUrl,
      delivered,
      deliveryError,
    });

    addAuditLog({
      actor: actorName,
      role: actorRole,
      module: 'Employee Onboarding & Access',
      action: `Sent login credentials (${emp.role} / ${pRole})`,
      target: `${emp.name} (${emp.email})`,
      severity: 'success',
    });

    return delivered;
  };

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    const finalRole = form.role === '__custom__' ? customRole.trim() : form.role.trim();
    if (isBlank(form.name) || isBlank(form.email) || isBlank(finalRole)) {
      toast.error('Name, Email, and Working Role are required.');
      return;
    }
    const emailClean = form.email.trim().toLowerCase();
    const duplicate = applications.find((a) => (a.email || '').toLowerCase() === emailClean);
    if (duplicate) {
      toast.error(`An account with email ${form.email} already exists (${duplicate.internId || duplicate.name}).`);
      return;
    }

    const empId = getNextEmployeeId(store);
    const randomPassword = generatePassword();

    setSending(true);
    const pRole = form.portalRole;
    const newEmployee = {
      _id: `app-${Date.now()}`,
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      college: 'Direct Onboarding',
      graduationYear: String(new Date().getFullYear()),
      role: finalRole,
      portalRole: pRole,
      status: 'approved',
      hrApproval: 'approved',
      adminApproval: 'approved',
      hrNotes: `Added directly by ${actorName} (${actorRole}).`,
      interviewRating: 'Direct Hire',
      internId: empId,
      isTeamLeader: pRole === 'team-leader',
      isSuperAdmin: pRole === 'super-admin',
      password: randomPassword,
      credentialsSentAt: '',
    };

    updateStore((prev) => {
      const nextTeams = form.teamId
        ? prev.teams.map((t) =>
            t._id === form.teamId && !t.members.includes(empId)
              ? { ...t, members: [...t.members, empId] }
              : t
          )
        : prev.teams;

      const hasOnb = (onboardingRecords || []).some((o) => o.internId === empId);
      const nextOnb = hasOnb
        ? prev.onboardingRecords
        : [
            {
              _id: `onb-${Date.now()}`,
              internId: empId,
              name: newEmployee.name,
              role: finalRole,
              status: 'Onboarding',
              emailProvisioned: true,
              repoAccess: false,
              vpnAndDevice: false,
              ndaSigned: false,
              idCardIssued: false,
              terminationDate: '',
              terminationReason: '',
            },
            ...(prev.onboardingRecords || []),
          ];

      return {
        ...prev,
        applications: [newEmployee, ...prev.applications],
        teams: nextTeams,
        onboardingRecords: nextOnb,
      };
    });

    addAuditLog({
      actor: actorName,
      role: actorRole,
      module: 'Employee Onboarding & Access',
      action: `Created employee account (${finalRole} · ${pRole})`,
      target: `${newEmployee.name} (${empId})`,
      severity: 'success',
    });

    if (form.sendEmail) {
      const delivered = await dispatchCredentialsEmail(newEmployee);
      toast.success(
        delivered
          ? `Employee added & credentials emailed to ${newEmployee.email}.`
          : `Employee added & credentials logged/ready to share for ${newEmployee.email}.`
      );
    } else {
      setLastCredentials({
        name: newEmployee.name,
        email: newEmployee.email,
        internId: empId,
        role: finalRole,
        portalRole: pRole,
        loginUrl: `${window.location.origin}/login`,
        delivered: false,
      });
      toast.success(`Employee ${newEmployee.name} (${empId}) added.`);
    }

    setSending(false);
    setModalOpen(false);
  };

  const updateWorkRole = (staff, nextRole) => {
    updateStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a._id === staff._id ? { ...a, role: nextRole } : a
      ),
    }));
    addAuditLog({
      actor: actorName,
      role: actorRole,
      module: 'Role Assignment',
      action: `Assigned working role “${nextRole}”`,
      target: `${staff.name} (${staff.internId})`,
    });
    toast.success(`Updated ${staff.name}'s working role to ${nextRole}.`);
  };

  const updatePortalAccess = (staff, nextPortalRole) => {
    updateStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a._id === staff._id
          ? {
              ...a,
              portalRole: nextPortalRole,
              isTeamLeader: nextPortalRole === 'team-leader',
              isSuperAdmin: nextPortalRole === 'super-admin',
            }
          : a
      ),
    }));
    addAuditLog({
      actor: actorName,
      role: actorRole,
      module: 'Role Assignment',
      action: `Updated portal access to “${nextPortalRole}”`,
      target: `${staff.name} (${staff.internId})`,
    });
    toast.success(`Updated ${staff.name}'s portal access to ${nextPortalRole}.`);
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredStaff = approvedStaff.filter((s) =>
    !q ||
    [s.name, s.email, s.internId, s.role, resolvePortalRole(s)].some((f) =>
      String(f || '').toLowerCase().includes(q)
    )
  );

  const roleChoices = Array.from(
    new Set([
      ...roles.map((r) => r.title),
      ...approvedStaff.map((s) => s.role).filter(Boolean),
    ])
  );

  return (
    <div>
      {lastCredentials && (
        <section className="panel" style={{ borderLeft: '4px solid #2f9e5b' }}>
          <div className="panel-head">
            <div>
              <h3>Employee Account Created — {lastCredentials.name}</h3>
              <p className="muted small">
                {lastCredentials.delivered
                  ? `Login credentials (Employee ID & random password) were emailed to ${lastCredentials.email}.`
                  : `Account saved for ${lastCredentials.email}. Credentials were logged for email delivery${lastCredentials.deliveryError ? ` (${lastCredentials.deliveryError})` : ''}.`}
              </p>
            </div>
            <div className="row-actions">
              <button
                type="button"
                className="btn-mini"
                onClick={() => setLastCredentials(null)}
              >
                Dismiss
              </button>
            </div>
          </div>
          <div className="member-chips">
            <span className="member-chip">Email: {lastCredentials.email}</span>
            <span className="member-chip">ID: {lastCredentials.internId}</span>
            <span className="member-chip">Role: {lastCredentials.role}</span>
            <span className="member-chip">Portal: {lastCredentials.portalRole}</span>
          </div>
        </section>
      )}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>New Employee Onboarding, Roles &amp; Login Credentials</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              Add joining employees by email, assign the role they will work in, and send their portal login credentials.
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={openCreateModal}>
            <span className="material-symbols-outlined">person_add</span>
            Add Employee &amp; Send Credentials
          </button>
        </div>

        <div className="table-container">
          <table className="applications-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Working Role</th>
                <th>Portal Access</th>
                <th>Login Credentials</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredStaff.map((s) => {
                const pRole = resolvePortalRole(s);
                const effectivePwd = s.password || generatePassword();
                return (
                  <tr key={s._id}>
                    <td>
                      <strong>{s.name}</strong>
                      <div className="muted small">{s.email}</div>
                      <div className="muted small">{s.internId}{s.phone ? ` · ${s.phone}` : ''}</div>
                    </td>
                    <td>
                      <select
                        value={s.role || ''}
                        onChange={(e) => updateWorkRole(s, e.target.value)}
                        style={{ marginBottom: 0, minWidth: 185 }}
                      >
                        {roleChoices.map((title) => (
                          <option key={title} value={title}>{title}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {pRole === 'super-admin' ? (
                        <span className="leader-badge super-admin-tag">
                          <span className="material-symbols-outlined">shield_person</span>
                          Super Admin
                        </span>
                      ) : (
                        <select
                          value={pRole}
                          onChange={(e) => updatePortalAccess(s, e.target.value)}
                          style={{ marginBottom: 0, minWidth: 165 }}
                        >
                          {PORTAL_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td>
                      <span
                        className="status-pill"
                        style={{ background: s.credentialsSentAt ? '#2f9e5b' : '#b5852f' }}
                      >
                        {s.credentialsSentAt ? 'Credentials Sent' : 'Default Access'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn-mini approve"
                          onClick={async () => {
                            const delivered = await dispatchCredentialsEmail({ ...s, password: effectivePwd });
                            toast.success(
                              delivered
                                ? `Credentials emailed to ${s.email}.`
                                : `Credentials prepared & logged for ${s.email}.`
                            );
                          }}
                        >
                          <span className="material-symbols-outlined">send</span>
                          {s.credentialsSentAt ? 'Resend Credentials' : 'Send Credentials'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <form className="panel modal modal-wide" onClick={(e) => e.stopPropagation()} onSubmit={handleAddEmployee}>
            <div className="modal-head">
              <h3>Add New Employee &amp; Send Credentials</h3>
              <button type="button" className="modal-close" onClick={() => setModalOpen(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="modal-body">
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="emp-name">Full Name <span className="req">*</span></label>
                  <input
                    id="emp-name"
                    placeholder="e.g. Ayush Patil"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="emp-email">Employee Email <span className="req">*</span></label>
                  <input
                    id="emp-email"
                    type="email"
                    placeholder="e.g. ayush.patil@gmail.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="emp-phone">Phone Number</label>
                  <input
                    id="emp-phone"
                    placeholder="e.g. +91 98765 43210"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="emp-team">Assign Team</label>
                  <select
                    id="emp-team"
                    value={form.teamId}
                    onChange={(e) => setForm({ ...form, teamId: e.target.value })}
                  >
                    <option value="">No team yet</option>
                    {teams.map((t) => (
                      <option key={t._id} value={t._id}>{t.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="emp-work-role">Working Role / Designation <span className="req">*</span></label>
                  <select
                    id="emp-work-role"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    {roleChoices.map((title) => (
                      <option key={title} value={title}>{title}</option>
                    ))}
                    <option value="__custom__">+ Custom Role Title...</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="emp-portal-role">Portal Access Role <span className="req">*</span></label>
                  <select
                    id="emp-portal-role"
                    value={form.portalRole}
                    onChange={(e) => setForm({ ...form, portalRole: e.target.value })}
                  >
                    {PORTAL_ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {form.role === '__custom__' && (
                <div className="form-field">
                  <label htmlFor="emp-custom-role">Custom Working Role Title <span className="req">*</span></label>
                  <input
                    id="emp-custom-role"
                    placeholder="e.g. Web Development Intern"
                    value={customRole}
                    onChange={(e) => setCustomRole(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="req-box" style={{ marginTop: 0 }}>
                Employee ID and a random temporary password will be generated automatically and cannot be viewed or edited here.
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.sendEmail}
                  onChange={(e) => setForm({ ...form, sendEmail: e.target.checked })}
                />
                <span>Send login credentials email to the employee right away</span>
              </label>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-mini" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" disabled={sending}>
                <span className="material-symbols-outlined">send</span>
                {sending ? 'Saving...' : 'Create Account & Send Credentials'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default EmployeeAccessPanel;
