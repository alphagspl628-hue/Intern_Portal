import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Navigate, useNavigate } from 'react-router-dom';
import { API } from '../config';
import { useToast } from '../Toast';
import { isBlank } from '../validation';
import PortalLayout from '../components/PortalLayout';
import FutureWorkPanel from '../components/FutureWorkPanel';
import { usePortalStore, clearPortalSession, getSessionUser } from '../data/portalStore';

const STATUS_COLORS = {
  pending: '#b5852f',
  reviewing: '#2f6fb5',
  interview: '#7b2fb5',
  approved: '#2f9e5b',
  rejected: '#b53b2f',
  active: '#2f6fb5',
  completed: '#2f9e5b',
  'on-hold': '#b5852f',
};

const NEW_MEET_URL = 'https://meet.google.com/new';

const gcalUrl = (m) => {
  const start = new Date(m.scheduledAt);
  const end = new Date(start.getTime() + 30 * 60000);
  const fmt = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: m.title || 'GSPL Meeting',
    dates: `${fmt(start)}/${fmt(end)}`,
    details: `${m.notes || ''}${m.link ? `\n\nJoin Google Meet: ${m.link}` : ''}`.trim(),
  });
  if (m.attendeeEmail) params.set('add', m.attendeeEmail);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

const SUPER_ADMIN_FUTURE = [
  {
    id: 'sa-f1',
    title: 'AI Attendance Anomaly Alerts',
    description: 'Automatically flag irregular clock-in patterns, missing standups, and consecutive absences across all programs.',
    status: 'Beta Preview',
    quarter: 'Q3 2026',
    icon: 'psychology',
  },
  {
    id: 'sa-f2',
    title: 'Automated Payroll & Stipend Export',
    description: 'Generate verified monthly stipend payout sheets based on attendance hours and approved milestones.',
    status: 'Planned',
    quarter: 'Q3 2026',
    icon: 'payments',
  },
  {
    id: 'sa-f3',
    title: 'Multi-Branch Program Federation',
    description: 'Manage Pune, Bengaluru, and Remote cohorts with separate budgets and regional dual-approval chains.',
    status: 'Planned',
    quarter: 'Q4 2026',
    icon: 'hub',
  },
  {
    id: 'sa-f4',
    title: 'Custom Approval Rule Builder',
    description: 'Configure conditional approval paths by department, role seniority, or project budget.',
    status: 'In Design',
    quarter: 'Q4 2026',
    icon: 'rule',
  },
];

const SuperAdminDashboard = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { store, updateStore, addAuditLog, syncFromBackend } = usePortalStore();
  const session = getSessionUser();
  const authed = session.role === 'super-admin' || !!localStorage.getItem('adminToken');

  const [tab, setTab] = useState('All Programs');
  const [search, setSearch] = useState('');
  const [approvalFilter, setApprovalFilter] = useState('dual-pending');

  // Project creation modal state
  const [projModal, setProjModal] = useState(false);
  const [projForm, setProjForm] = useState({
    name: '',
    program: 'Internal Ops 2026',
    description: '',
    requirements: '',
    priority: 'High',
    teamId: '',
    deadline: '',
    requiredRoles: [],
  });

  // Team creation modal state
  const [teamModal, setTeamModal] = useState(false);
  const [teamForm, setTeamForm] = useState({
    name: '',
    department: 'Engineering',
    description: '',
    leaderId: '',
    members: [],
  });

  // Meeting creation modal state
  const [meetModal, setMeetModal] = useState(false);
  const [meetForm, setMeetForm] = useState({
    title: '',
    type: 'Program Review',
    roleTarget: 'All Roles',
    requirementTag: 'Leadership Sync',
    attendeeName: 'All Team Leaders',
    attendeeEmail: '',
    scheduledAt: '',
    link: '',
    notes: '',
  });

  // Offer letter preview modal
  const [previewDoc, setPreviewDoc] = useState(null);
  const [assignTeamChoice, setAssignTeamChoice] = useState({});

  useEffect(() => {
    if (authed) syncFromBackend();
  }, [authed, syncFromBackend]);

  if (!authed) return <Navigate to="/login" replace />;

  const { applications, projects, teams, tasks, meetings, documents, attendance, notifications } = store;
  const approvedStaff = applications.filter((a) => a.status === 'approved' && a.internId);
  const pendingDual = applications.filter(
    (a) => a.hrApproval === 'approved' && a.adminApproval !== 'approved' && a.status !== 'rejected'
  );

  const q = search.trim().toLowerCase();
  const matchesQuery = (...fields) =>
    !q || fields.some((f) => String(f || '').toLowerCase().includes(q));

  const logout = () => {
    clearPortalSession();
    navigate('/login');
  };

  // Dual Approval final step
  const finalApproveApplicant = async (app) => {
    const nextNum = String(approvedStaff.length + 1).padStart(4, '0');
    const newId = app.internId || `EMP-2026-${nextNum}`;
    const chosenTeamId = assignTeamChoice[app._id] || teams[0]?._id || '';

    try {
      await axios.post(`${API}/api/applications/${app._id}/approve`, {}, { timeout: 2500 });
    } catch {
      // Local store update handles offline/demo mode cleanly.
    }

    updateStore((prev) => {
      const nextApps = prev.applications.map((a) =>
        a._id === app._id
          ? { ...a, status: 'approved', adminApproval: 'approved', hrApproval: 'approved', internId: newId }
          : a
      );
      const nextTeams = chosenTeamId
        ? prev.teams.map((t) =>
            t._id === chosenTeamId && !t.members.includes(newId)
              ? { ...t, members: [...t.members, newId] }
              : t
          )
        : prev.teams;

      const hasOffer = prev.documents.some((d) => d.recipientEmail === app.email && d.type === 'Offer Letter');
      const nextDocs = hasOffer
        ? prev.documents
        : [
            {
              _id: `doc-${Date.now()}`,
              type: 'Offer Letter',
              recipientId: newId,
              recipientName: app.name,
              recipientEmail: app.email,
              role: app.role,
              stipend: '₹25,000 / month',
              startDate: new Date().toISOString().slice(0, 10),
              verificationCode: `GSPL-OL-2026-${Math.floor(1000 + Math.random() * 9000)}`,
              status: 'Co-Signed (Ready for IT)',
              adminSigned: true,
              issuedAt: '',
            },
            ...prev.documents,
          ];

      const hasOnb = prev.onboardingRecords.some((o) => o.internId === newId);
      const nextOnb = hasOnb
        ? prev.onboardingRecords
        : [
            {
              _id: `onb-${Date.now()}`,
              internId: newId,
              name: app.name,
              role: app.role,
              status: 'Onboarding',
              emailProvisioned: false,
              repoAccess: false,
              vpnAndDevice: false,
              ndaSigned: false,
              idCardIssued: false,
              terminationDate: '',
              terminationReason: '',
            },
            ...prev.onboardingRecords,
          ];

      return {
        ...prev,
        applications: nextApps,
        teams: nextTeams,
        documents: nextDocs,
        onboardingRecords: nextOnb,
      };
    });

    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Dual Approval',
      action: `Final Approved & Assigned ID ${newId}`,
      target: app.name,
      severity: 'success',
    });
    toast.success(`Dual Approval complete — ${app.name} assigned ${newId}.`);
  };

  const rejectApplicant = (app) => {
    updateStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a._id === app._id ? { ...a, status: 'rejected', adminApproval: 'rejected' } : a
      ),
    }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Dual Approval',
      action: 'Rejected at Stage-2 Final Review',
      target: app.name,
      severity: 'warning',
    });
    toast.info(`${app.name} marked as rejected.`);
  };

  const createProject = async (e) => {
    e.preventDefault();
    if (isBlank(projForm.name) || isBlank(projForm.requirements)) {
      toast.error('Project title and requirements are required.');
      return;
    }
    const newProj = {
      _id: `proj-${Date.now()}`,
      ...projForm,
      status: 'active',
    };
    try {
      await axios.post(`${API}/api/projects`, newProj, { timeout: 2500 });
    } catch {
      // Offline fallback
    }
    updateStore((prev) => ({ ...prev, projects: [newProj, ...prev.projects] }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Projects',
      action: `Created project requirement “${projForm.name}”`,
      target: projForm.program,
    });
    setProjForm({
      name: '',
      program: 'Internal Ops 2026',
      description: '',
      requirements: '',
      priority: 'High',
      teamId: '',
      deadline: '',
      requiredRoles: [],
    });
    setProjModal(false);
    toast.success('New project requirement published.');
  };

  const updateProjectStatus = (projectId, status) => {
    updateStore((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p._id === projectId ? { ...p, status } : p)),
    }));
    toast.success(`Project status set to ${status}.`);
  };

  const deleteProject = async (project) => {
    if (!window.confirm(`Delete project “${project.name}”?`)) return;
    try {
      await axios.delete(`${API}/api/projects/${project._id}`, { timeout: 2500 });
    } catch {
      // Offline fallback removes locally
    }
    updateStore((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p._id !== project._id),
    }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Projects',
      action: `Deleted project “${project.name}”`,
      target: project.program || 'General',
      severity: 'warning',
    });
    toast.success(`Project “${project.name}” deleted.`);
  };

  const toggleRoleOnProj = (roleTitle) => {
    setProjForm((prev) => ({
      ...prev,
      requiredRoles: prev.requiredRoles.includes(roleTitle)
        ? prev.requiredRoles.filter((r) => r !== roleTitle)
        : [...prev.requiredRoles, roleTitle],
    }));
  };

  const toggleTeamLeaderStatus = (app) => {
    const nextTL = !app.isTeamLeader;
    updateStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a._id === app._id ? { ...a, isTeamLeader: nextTL } : a
      ),
    }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Team Leaders',
      action: nextTL ? 'Promoted to Team Leader' : 'Reverted to Employee',
      target: `${app.name} (${app.internId})`,
    });
    toast.success(nextTL ? `${app.name} promoted to Team Leader.` : `${app.name} set to Employee.`);
  };

  const toggleSuperAdminStatus = (app) => {
    const nextSA = !app.isSuperAdmin;
    updateStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a._id === app._id ? { ...a, isSuperAdmin: nextSA } : a
      ),
    }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Team Leaders',
      action: nextSA ? 'Granted Super Admin tag' : 'Removed Super Admin tag',
      target: `${app.name} (${app.internId})`,
    });
    toast.success(nextSA ? `${app.name} tagged as Super Admin.` : `Super Admin tag removed from ${app.name}.`);
  };

  const createTeam = (e) => {
    e.preventDefault();
    if (isBlank(teamForm.name)) {
      toast.error('Team name is required.');
      return;
    }
    const members = Array.from(
      new Set([teamForm.leaderId, ...teamForm.members].filter(Boolean))
    );
    const newTeam = {
      _id: `team-${Date.now()}`,
      name: teamForm.name,
      department: teamForm.department,
      description: teamForm.description,
      leaderId: teamForm.leaderId,
      viceLeaderId: '',
      members,
    };
    updateStore((prev) => ({ ...prev, teams: [newTeam, ...prev.teams] }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Team Leaders',
      action: `Created team “${teamForm.name}”`,
      target: `${members.length} members`,
    });
    setTeamForm({ name: '', department: 'Engineering', description: '', leaderId: '', members: [] });
    setTeamModal(false);
    toast.success('Team created.');
  };

  const updateTeamLeadership = (teamId, field, value) => {
    updateStore((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => {
        if (t._id !== teamId) return t;
        const members = value && !t.members.includes(value) ? [...t.members, value] : t.members;
        return { ...t, [field]: value, members };
      }),
    }));
    toast.success('Team leadership updated.');
  };

  const scheduleMeeting = (e) => {
    e.preventDefault();
    if (isBlank(meetForm.title) || isBlank(meetForm.scheduledAt)) {
      toast.error('Meeting title and date/time are required.');
      return;
    }
    const newMeet = {
      _id: `meet-${Date.now()}`,
      ...meetForm,
      scope: 'all',
      status: 'scheduled',
      createdBy: '',
    };
    updateStore((prev) => ({ ...prev, meetings: [newMeet, ...prev.meetings] }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Meetings',
      action: `Scheduled meeting “${meetForm.title}”`,
      target: meetForm.attendeeName,
    });
    setMeetForm({
      title: '',
      type: 'Program Review',
      roleTarget: 'All Roles',
      requirementTag: 'Leadership Sync',
      attendeeName: 'All Team Leaders',
      attendeeEmail: '',
      scheduledAt: '',
      link: '',
      notes: '',
    });
    setMeetModal(false);
    toast.success('Meeting scheduled.');
  };

  const markMeetingDone = (id) => {
    updateStore((prev) => ({
      ...prev,
      meetings: prev.meetings.map((m) => (m._id === id ? { ...m, status: 'completed' } : m)),
    }));
    toast.success('Meeting marked completed.');
  };

  const coSignDocument = (doc) => {
    updateStore((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d._id === doc._id
          ? {
              ...d,
              adminSigned: true,
              status: d.status === 'Issued' ? 'Issued' : 'Co-Signed (Ready for IT)',
            }
          : d
      ),
    }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Offer Letter',
      action: `Co-signed ${doc.type} (${doc.verificationCode})`,
      target: doc.recipientName,
      severity: 'success',
    });
    toast.success(`${doc.type} co-signed and cleared for IT issuance.`);
  };

  const TABS = [
    { key: 'All Programs', icon: 'dashboard', sub: 'Executive overview of dual approvals, projects, leadership & attendance.' },
    { key: 'Application Approval', icon: 'verified', badge: pendingDual.length, sub: 'Stage-2 Final Approval after HR verification (Dual Approval).' },
    { key: 'Projects', icon: 'folder_open', sub: 'Create new project requirements and track program delivery.' },
    { key: 'Team Leaders', icon: 'groups', sub: 'Manage Team Leaders, Vice Leaders, and their assigned members.' },
    { key: 'Meetings', icon: 'event', sub: 'Schedule all-programs, leadership, and review meetings.' },
    { key: 'Offer Letter', icon: 'description', sub: 'Co-sign offer letters and monitor IT document issuance.' },
    { key: 'Future Stuff', icon: 'rocket_launch', sub: 'Upcoming executive governance & automation modules.' },
  ];

  const stats = [
    { label: 'Pending Dual Approval', value: pendingDual.length, icon: 'how_to_reg', onClick: () => setTab('Application Approval') },
    { label: 'Active Projects', value: projects.filter((p) => p.status === 'active').length, icon: 'folder_open', onClick: () => setTab('Projects') },
    { label: 'Team Leaders', value: approvedStaff.filter((s) => s.isTeamLeader).length, icon: 'military_tech', onClick: () => setTab('Team Leaders') },
    { label: 'Active Staff', value: approvedStaff.length, icon: 'badge' },
    { label: 'Present Today', value: attendance.filter((a) => a.date === new Date().toISOString().slice(0, 10)).length, icon: 'schedule' },
  ];

  const filteredApps = applications.filter((a) => {
    if (!matchesQuery(a.name, a.email, a.role, a.college, a.internId)) return false;
    if (approvalFilter === 'dual-pending') return a.hrApproval === 'approved' && a.adminApproval !== 'approved' && a.status !== 'rejected';
    if (approvalFilter === 'approved') return a.status === 'approved';
    if (approvalFilter === 'rejected') return a.status === 'rejected';
    return true;
  });

  const staffById = new Map(approvedStaff.map((s) => [s.internId, s]));

  return (
    <PortalLayout
      role="super-admin"
      roleLabel="Super Admin"
      roleIcon="shield_person"
      tabs={TABS}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={logout}
      userName={session.name || 'Super Admin'}
      userId={session.userId || 'EMP-2026-0001'}
      badgeText="Super Admin · Dual Authority"
      notifications={notifications}
      onMarkAllRead={() =>
        updateStore((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => ({ ...n, unread: false })),
        }))
      }
      searchQuery={search}
      onSearchChange={setSearch}
      stats={tab === 'All Programs' ? stats : undefined}
    >
      {tab === 'All Programs' && (
        <div className="two-col-equal">
          <section className="panel">
            <div className="panel-head">
              <h3>Dual Approval Queue</h3>
              <button type="button" className="btn-mini" onClick={() => setTab('Application Approval')}>
                Review all ({pendingDual.length})
              </button>
            </div>
            {pendingDual.length === 0 ? (
              <p className="muted">All HR-verified applicants have been processed.</p>
            ) : (
              <div className="card-list">
                {pendingDual.map((app) => (
                  <div className="mini-card column" key={app._id}>
                    <div className="mini-card-head">
                      <div>
                        <strong>{app.name}</strong>
                        <div className="muted small">{app.role} · {app.college}</div>
                      </div>
                      <span className="status-pill" style={{ background: '#7b2fb5' }}>HR Verified</span>
                    </div>
                    <div className="dual-stepper">
                      <span className="step-chip done">1. HR Approved</span>
                      <span className="step-chip waiting">2. Super Admin Pending</span>
                    </div>
                    <div className="row-actions" style={{ marginTop: 8 }}>
                      <button type="button" className="btn-mini approve" onClick={() => finalApproveApplicant(app)}>
                        <span className="material-symbols-outlined">verified</span>Final Approve
                      </button>
                      <button type="button" className="btn-mini danger" onClick={() => rejectApplicant(app)}>
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>Program Projects</h3>
              <button type="button" className="btn-mini" onClick={() => setTab('Projects')}>
                Manage ({projects.length})
              </button>
            </div>
            <div className="card-list">
              {projects.slice(0, 4).map((p) => {
                const pTasks = tasks.filter((t) => t.projectId === p._id);
                const doneCount = pTasks.filter((t) => t.status === 'done').length;
                const pct = pTasks.length ? Math.round((doneCount / pTasks.length) * 100) : 0;
                return (
                  <div className="mini-card column" key={p._id}>
                    <div className="mini-card-head">
                      <strong>{p.name}</strong>
                      <span className="status-pill" style={{ background: STATUS_COLORS[p.status] || '#888' }}>{p.status}</span>
                    </div>
                    <div className="muted small">{p.program} · Priority: {p.priority}</div>
                    <div className="progress-bar"><span style={{ width: `${pct}%` }} /></div>
                    <div className="muted small">{doneCount}/{pTasks.length} tasks done ({pct}%)</div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === 'Application Approval' && (
        <section className="panel">
          <div className="panel-head" style={{ flexWrap: 'wrap' }}>
            <div>
              <h3>Applicants Final Approval (Dual Approval)</h3>
              <p className="muted small">Requires Stage-1 HR Verification followed by Stage-2 Super Admin Final Approval.</p>
            </div>
            <div className="filter-pills">
              {[
                { key: 'dual-pending', label: `Awaiting Final (${pendingDual.length})` },
                { key: 'all', label: `All (${applications.length})` },
                { key: 'approved', label: 'Dual Approved' },
                { key: 'rejected', label: 'Rejected' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`btn-mini ${approvalFilter === f.key ? 'approve' : ''}`}
                  onClick={() => setApprovalFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="table-container">
            <table className="applications-table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Role &amp; College</th>
                  <th>HR Stage 1</th>
                  <th>Super Admin Stage 2</th>
                  <th>Assign Team</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredApps.length === 0 && (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center' }} className="muted">
                      No applications match this filter.
                    </td>
                  </tr>
                )}
                {filteredApps.map((app) => (
                  <tr key={app._id}>
                    <td>
                      <strong>{app.name}</strong>
                      <div className="muted small">{app.email}</div>
                      {app.internId && <div className="muted small">ID: {app.internId}</div>}
                    </td>
                    <td>
                      <div>{app.role}</div>
                      <div className="muted small">{app.college} ({app.graduationYear})</div>
                      {app.hrNotes && <div className="muted small" style={{ marginTop: 4 }}>HR Note: {app.hrNotes}</div>}
                    </td>
                    <td>
                      <span
                        className="status-pill"
                        style={{ background: app.hrApproval === 'approved' ? '#2f9e5b' : app.hrApproval === 'rejected' ? '#b53b2f' : '#b5852f' }}
                      >
                        {app.hrApproval === 'approved' ? 'HR Verified' : app.hrApproval || 'Pending HR'}
                      </span>
                      {app.interviewRating && <div className="muted small" style={{ marginTop: 4 }}>{app.interviewRating}</div>}
                    </td>
                    <td>
                      <span
                        className="status-pill"
                        style={{ background: app.adminApproval === 'approved' ? '#2f9e5b' : app.status === 'rejected' ? '#b53b2f' : '#7b2fb5' }}
                      >
                        {app.adminApproval === 'approved' ? 'Final Approved' : app.status === 'rejected' ? 'Rejected' : 'Pending Final'}
                      </span>
                    </td>
                    <td>
                      {app.status !== 'approved' && app.status !== 'rejected' ? (
                        <select
                          value={assignTeamChoice[app._id] || ''}
                          onChange={(e) => setAssignTeamChoice((prev) => ({ ...prev, [app._id]: e.target.value }))}
                          style={{ marginBottom: 0, minWidth: 160 }}
                        >
                          <option value="">Auto-assign team</option>
                          {teams.map((t) => (
                            <option key={t._id} value={t._id}>{t.name}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="muted small">—</span>
                      )}
                    </td>
                    <td>
                      <div className="row-actions">
                        {app.adminApproval !== 'approved' && app.status !== 'rejected' && (
                          <>
                            <button
                              type="button"
                              className="btn-mini approve"
                              disabled={app.hrApproval !== 'approved'}
                              title={app.hrApproval !== 'approved' ? 'Requires Stage-1 HR Verification first' : 'Grant Final Dual Approval'}
                              onClick={() => finalApproveApplicant(app)}
                            >
                              <span className="material-symbols-outlined">verified</span>
                              Final Approve
                            </button>
                            <button type="button" className="btn-mini danger" onClick={() => rejectApplicant(app)}>
                              Reject
                            </button>
                          </>
                        )}
                        {app.adminApproval === 'approved' && (
                          <span className="approved-tag">Dual-Signed ✓</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'Projects' && (
        <div>
          <div className="content-head">
            <button type="button" className="btn-primary" onClick={() => setProjModal(true)}>
              <span className="material-symbols-outlined">add_circle</span>
              Create New Project Requirement
            </button>
          </div>

          <div className="card-list">
            {projects
              .filter((p) => matchesQuery(p.name, p.program, p.requirements, p.description))
              .map((p) => {
                const pTasks = tasks.filter((t) => t.projectId === p._id);
                const doneCount = pTasks.filter((t) => t.status === 'done').length;
                const pct = pTasks.length ? Math.round((doneCount / pTasks.length) * 100) : 0;
                const assignedTeam = teams.find((t) => t._id === p.teamId);

                return (
                  <section className="panel" key={p._id} style={{ marginBottom: 14 }}>
                    <div className="mini-card-head">
                      <div>
                        <h3 style={{ marginBottom: 2 }}>{p.name}</h3>
                        <div className="muted small">
                          Program: <strong>{p.program || 'General'}</strong> · Priority: <strong>{p.priority || 'Medium'}</strong>
                          {assignedTeam ? ` · Team: ${assignedTeam.name}` : ''}
                          {p.deadline ? ` · Due ${new Date(p.deadline).toLocaleDateString()}` : ''}
                        </div>
                      </div>
                      <div className="row-actions">
                        <select
                          value={p.status || 'active'}
                          onChange={(e) => updateProjectStatus(p._id, e.target.value)}
                          style={{ marginBottom: 0 }}
                        >
                          <option value="active">Active</option>
                          <option value="on-hold">On Hold</option>
                          <option value="completed">Completed</option>
                        </select>
                        <button
                          type="button"
                          className="btn-mini danger"
                          onClick={() => deleteProject(p)}
                          title="Delete project"
                        >
                          <span className="material-symbols-outlined">delete</span>
                          Delete
                        </button>
                      </div>
                    </div>

                    {p.description && <p className="muted small" style={{ marginTop: 8 }}>{p.description}</p>}
                    <div className="req-box">
                      <strong>Project Requirements:</strong> {p.requirements || 'Standard delivery specifications.'}
                    </div>
                    {p.requiredRoles?.length > 0 && (
                      <div className="member-chips" style={{ marginTop: 8 }}>
                        {p.requiredRoles.map((r) => (
                          <span className="member-chip" key={r}>{r}</span>
                        ))}
                      </div>
                    )}
                    <div className="progress-bar" style={{ marginTop: 12 }}><span style={{ width: `${pct}%` }} /></div>
                    <div className="muted small">{doneCount}/{pTasks.length} linked tasks completed ({pct}%)</div>
                  </section>
                );
              })}
          </div>

          {projModal && (
            <div className="modal-overlay" onClick={() => setProjModal(false)}>
              <form className="panel modal modal-wide" onClick={(e) => e.stopPropagation()} onSubmit={createProject}>
                <div className="modal-head">
                  <h3>Create Project Requirement</h3>
                  <button type="button" className="modal-close" onClick={() => setProjModal(false)}>
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="proj-title">Project Title <span className="req">*</span></label>
                      <input
                        id="proj-title"
                        value={projForm.name}
                        onChange={(e) => setProjForm({ ...projForm, name: e.target.value })}
                        placeholder="e.g. Shift Biometric Sync"
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="proj-program">Program / Cohort</label>
                      <input
                        id="proj-program"
                        value={projForm.program}
                        onChange={(e) => setProjForm({ ...projForm, program: e.target.value })}
                        placeholder="Internal Ops 2026"
                      />
                    </div>
                  </div>

                  <div className="form-field">
                    <label htmlFor="proj-desc">Summary</label>
                    <textarea
                      id="proj-desc"
                      value={projForm.description}
                      onChange={(e) => setProjForm({ ...projForm, description: e.target.value })}
                      placeholder="High-level objective..."
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="proj-req">Technical &amp; Functional Requirements <span className="req">*</span></label>
                    <textarea
                      id="proj-req"
                      value={projForm.requirements}
                      onChange={(e) => setProjForm({ ...projForm, requirements: e.target.value })}
                      placeholder="Deliverables, milestones, security or UI requirements..."
                      required
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="proj-team">Assign Team</label>
                      <select
                        id="proj-team"
                        value={projForm.teamId}
                        onChange={(e) => setProjForm({ ...projForm, teamId: e.target.value })}
                      >
                        <option value="">Unassigned</option>
                        {teams.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="proj-priority">Priority</label>
                      <select
                        id="proj-priority"
                        value={projForm.priority}
                        onChange={(e) => setProjForm({ ...projForm, priority: e.target.value })}
                      >
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-field">
                    <label htmlFor="proj-deadline">Target Deadline</label>
                    <input
                      id="proj-deadline"
                      type="date"
                      value={projForm.deadline}
                      onChange={(e) => setProjForm({ ...projForm, deadline: e.target.value })}
                    />
                  </div>

                  <div className="form-field">
                    <label>Required Roles</label>
                    <div className="member-chips">
                      {store.roles.map((r) => (
                        <button
                          key={r._id}
                          type="button"
                          className={`btn-mini ${projForm.requiredRoles.includes(r.title) ? 'approve' : ''}`}
                          onClick={() => toggleRoleOnProj(r.title)}
                        >
                          {r.title}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-mini" onClick={() => setProjModal(false)}>Cancel</button>
                  <button type="submit"><span className="material-symbols-outlined">publish</span>Publish Project</button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'Team Leaders' && (
        <div className="two-col-equal">
          <section className="panel">
            <div className="panel-head">
              <h3>Teams &amp; Leadership Structure</h3>
              <button type="button" className="btn-mini approve" onClick={() => setTeamModal(true)}>
                <span className="material-symbols-outlined">group_add</span>New Team
              </button>
            </div>

            <div className="card-list">
              {teams.map((tm) => (
                <div className="team-block" key={tm._id}>
                  <div className="mini-card-head">
                    <div>
                      <strong>{tm.name}</strong>
                      <div className="muted small">{tm.department || 'Operations'} · {tm.description}</div>
                    </div>
                    <span className="member-chip">{tm.members.length} members</span>
                  </div>

                  <div className="form-row" style={{ marginTop: 10 }}>
                    <div className="team-leader-row">
                      <span className="material-symbols-outlined">military_tech</span>
                      <select
                        value={tm.leaderId || ''}
                        onChange={(e) => updateTeamLeadership(tm._id, 'leaderId', e.target.value)}
                      >
                        <option value="">No Team Leader</option>
                        {approvedStaff.map((s) => (
                          <option key={s.internId} value={s.internId}>{s.name} ({s.role})</option>
                        ))}
                      </select>
                    </div>
                    <div className="team-leader-row">
                      <span className="material-symbols-outlined">star</span>
                      <select
                        value={tm.viceLeaderId || ''}
                        onChange={(e) => updateTeamLeadership(tm._id, 'viceLeaderId', e.target.value)}
                      >
                        <option value="">No Vice Leader</option>
                        {tm.members.filter((id) => id !== tm.leaderId).map((id) => {
                          const m = staffById.get(id);
                          return <option key={id} value={id}>{m ? m.name : id}</option>;
                        })}
                      </select>
                    </div>
                  </div>

                  <div className="member-chips">
                    {tm.members.map((id) => {
                      const m = staffById.get(id);
                      const isL = id === tm.leaderId;
                      const isV = id === tm.viceLeaderId;
                      return (
                        <span
                          key={id}
                          className={`member-chip ${isL ? 'is-leader' : isV ? 'is-vice-leader' : ''}`}
                        >
                          {m ? m.name : id} {isL ? '👑 TL' : isV ? '⭐ VTL' : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <h3>Staff &amp; Role Promotion</h3>
            <div className="card-list">
              {approvedStaff
                .filter((s) => matchesQuery(s.name, s.internId, s.role))
                .map((s) => (
                  <div className="mini-card" key={s._id}>
                    <div>
                      <strong>{s.name}</strong>
                      <div className="muted small">{s.internId} · {s.role}</div>
                      {(s.isSuperAdmin || s.isTeamLeader) && (
                        <div className="staff-tag-row">
                          {s.isSuperAdmin && (
                            <span className="leader-badge super-admin-tag">
                              <span className="material-symbols-outlined">shield_person</span>
                              Super Admin
                            </span>
                          )}
                          {s.isTeamLeader && (
                            <span className="leader-badge">
                              <span className="material-symbols-outlined">military_tech</span>
                              Team Leader
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="row-actions">
                      <button
                        type="button"
                        className={`btn-mini ${s.isSuperAdmin ? 'danger' : ''}`}
                        onClick={() => toggleSuperAdminStatus(s)}
                      >
                        {s.isSuperAdmin ? 'Remove Super Admin' : 'Super Admin'}
                      </button>
                      <button
                        type="button"
                        className={`btn-mini ${s.isTeamLeader ? 'danger' : 'approve'}`}
                        onClick={() => toggleTeamLeaderStatus(s)}
                      >
                        {s.isTeamLeader ? 'Demote TL' : 'Promote to TL'}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </section>

          {teamModal && (
            <div className="modal-overlay" onClick={() => setTeamModal(false)}>
              <form className="panel modal" onClick={(e) => e.stopPropagation()} onSubmit={createTeam}>
                <div className="modal-head">
                  <h3>Create Team</h3>
                  <button type="button" className="modal-close" onClick={() => setTeamModal(false)}>
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="form-field">
                    <label>Team Name <span className="req">*</span></label>
                    <input value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} required />
                  </div>
                  <div className="form-field">
                    <label>Department</label>
                    <input value={teamForm.department} onChange={(e) => setTeamForm({ ...teamForm, department: e.target.value })} />
                  </div>
                  <div className="form-field">
                    <label>Description</label>
                    <textarea value={teamForm.description} onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })} />
                  </div>
                  <div className="form-field">
                    <label>Team Leader</label>
                    <select value={teamForm.leaderId} onChange={(e) => setTeamForm({ ...teamForm, leaderId: e.target.value })}>
                      <option value="">Select Leader</option>
                      {approvedStaff.map((s) => <option key={s.internId} value={s.internId}>{s.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-mini" onClick={() => setTeamModal(false)}>Cancel</button>
                  <button type="submit">Create Team</button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'Meetings' && (
        <div>
          <div className="content-head">
            <button type="button" className="btn-primary" onClick={() => setMeetModal(true)}>
              <span className="material-symbols-outlined">video_call</span>
              Schedule Program Meeting
            </button>
          </div>
          <div className="card-list">
            {meetings
              .filter((m) => matchesQuery(m.title, m.attendeeName, m.roleTarget, m.requirementTag))
              .map((m) => (
                <section className="panel" key={m._id} style={{ marginBottom: 12 }}>
                  <div className="mini-card-head">
                    <div>
                      <strong>{m.title}</strong>
                      <div className="muted small">
                        {new Date(m.scheduledAt).toLocaleString()} · {m.attendeeName || 'All Staff'} · Role: {m.roleTarget || 'All'}
                      </div>
                    </div>
                    <span className="status-pill" style={{ background: m.status === 'completed' ? '#2f9e5b' : '#2f6fb5' }}>
                      {m.status}
                    </span>
                  </div>
                  {m.notes && <p className="muted small" style={{ marginTop: 8 }}>{m.notes}</p>}
                  <div className="meeting-actions">
                    {m.link && (
                      <a className="btn-mini meet-btn" href={m.link} target="_blank" rel="noreferrer">
                        <span className="material-symbols-outlined">videocam</span>Join Meet
                      </a>
                    )}
                    <a className="btn-mini" href={gcalUrl(m)} target="_blank" rel="noreferrer">
                      <span className="material-symbols-outlined">calendar_add_on</span>Google Calendar
                    </a>
                    {m.status !== 'completed' && (
                      <button type="button" className="btn-mini approve" onClick={() => markMeetingDone(m._id)}>
                        Mark Completed
                      </button>
                    )}
                  </div>
                </section>
              ))}
          </div>

          {meetModal && (
            <div className="modal-overlay" onClick={() => setMeetModal(false)}>
              <form className="panel modal" onClick={(e) => e.stopPropagation()} onSubmit={scheduleMeeting}>
                <div className="modal-head">
                  <h3>Schedule Meeting</h3>
                  <button type="button" className="modal-close" onClick={() => setMeetModal(false)}>
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="form-field">
                    <label>Title <span className="req">*</span></label>
                    <input value={meetForm.title} onChange={(e) => setMeetForm({ ...meetForm, title: e.target.value })} required />
                  </div>
                  <div className="form-row">
                    <div className="form-field">
                      <label>Audience / Attendee</label>
                      <input value={meetForm.attendeeName} onChange={(e) => setMeetForm({ ...meetForm, attendeeName: e.target.value })} />
                    </div>
                    <div className="form-field">
                      <label>Date &amp; Time <span className="req">*</span></label>
                      <input type="datetime-local" value={meetForm.scheduledAt} onChange={(e) => setMeetForm({ ...meetForm, scheduledAt: e.target.value })} required />
                    </div>
                  </div>
                  <div className="form-field">
                    <label>Google Meet URL</label>
                    <div className="meet-row">
                      <input value={meetForm.link} onChange={(e) => setMeetForm({ ...meetForm, link: e.target.value })} placeholder="https://meet.google.com/..." />
                      <a href={NEW_MEET_URL} target="_blank" rel="noreferrer" className="btn-mini meet-btn">New Meet</a>
                    </div>
                  </div>
                  <div className="form-field">
                    <label>Agenda Notes</label>
                    <textarea value={meetForm.notes} onChange={(e) => setMeetForm({ ...meetForm, notes: e.target.value })} />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-mini" onClick={() => setMeetModal(false)}>Cancel</button>
                  <button type="submit">Schedule</button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'Offer Letter' && (
        <section className="panel">
          <h3>Offer Letter Sign-Off &amp; Issuance Tracking</h3>
          <p className="muted small" style={{ marginBottom: 14 }}>
            Super Admin co-signs Offer Letters generated for dual-approved candidates before IT final issuance.
          </p>
          <div className="table-container">
            <table className="applications-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Recipient</th>
                  <th>Role &amp; Terms</th>
                  <th>Verification ID</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc._id}>
                    <td><strong>{doc.type}</strong></td>
                    <td>
                      <div>{doc.recipientName}</div>
                      <div className="muted small">{doc.recipientId}</div>
                    </td>
                    <td>
                      <div>{doc.role}</div>
                      <div className="muted small">{doc.stipend}</div>
                    </td>
                    <td><code>{doc.verificationCode}</code></td>
                    <td>
                      <span className="status-pill" style={{ background: doc.adminSigned ? '#2f9e5b' : '#b5852f' }}>
                        {doc.status}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn-mini" onClick={() => setPreviewDoc(doc)}>
                          <span className="material-symbols-outlined">visibility</span>Preview
                        </button>
                        {!doc.adminSigned && (
                          <button type="button" className="btn-mini approve" onClick={() => coSignDocument(doc)}>
                            <span className="material-symbols-outlined">draw</span>Co-Sign
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {previewDoc && (
            <div className="modal-overlay" onClick={() => setPreviewDoc(null)}>
              <div className="panel modal modal-wide" onClick={(e) => e.stopPropagation()}>
                <div className="modal-head">
                  <h3>GSPL {previewDoc.type} Preview</h3>
                  <button type="button" className="modal-close" onClick={() => setPreviewDoc(null)}>
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="letter-preview">
                    <div className="letter-head">
                      <div>
                        <strong style={{ color: '#ae2f34', fontSize: '1.2rem' }}>GENIUS SOFTTECH PVT. LTD. (GSPL)</strong>
                        <div className="muted small">Official {previewDoc.type} · Ref: {previewDoc.verificationCode}</div>
                      </div>
                      <span className="leader-badge">{previewDoc.status}</span>
                    </div>
                    <p style={{ marginTop: 14 }}>
                      Dear <strong>{previewDoc.recipientName}</strong> ({previewDoc.recipientId}),
                    </p>
                    <p>
                      Following dual approval by HR and Executive Management, we are pleased to confirm your engagement as{' '}
                      <strong>{previewDoc.role}</strong> with GSPL effective <strong>{previewDoc.startDate || 'Immediate'}</strong>.
                    </p>
                    <p>
                      Compensation / Program Track: <strong>{previewDoc.stipend}</strong>.
                    </p>
                    <div className="letter-sigs">
                      <div>
                        <div className="sig-line">{previewDoc.adminSigned ? '✓ Digitally Co-Signed (Super Admin)' : 'Pending Super Admin Signature'}</div>
                        <span className="muted small">Super Admin Authorization</span>
                      </div>
                      <div>
                        <div className="sig-line">IT &amp; HR Compliance Seal</div>
                        <span className="muted small">Verification: {previewDoc.verificationCode}</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-mini" onClick={() => window.print()}>Print / Save PDF</button>
                  <button type="button" className="btn-mini approve" onClick={() => setPreviewDoc(null)}>Close</button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'Future Stuff' && (
        <FutureWorkPanel roleName="Super Admin" items={SUPER_ADMIN_FUTURE} />
      )}
    </PortalLayout>
  );
};

export default SuperAdminDashboard;
