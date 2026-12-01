import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Navigate, useNavigate } from 'react-router-dom';
import { API } from '../config';
import { useToast } from '../Toast';
import { isBlank, toDateTimeLocal } from '../validation';
import PortalLayout from '../components/PortalLayout';
import EmployeeAccessPanel from '../components/EmployeeAccessPanel';
import DailyWorkReportPanel from '../components/DailyWorkReportPanel';
import { sendPortalNotification, sendDirectEmail } from '../utils/portalMail';
import { usePortalStore, clearPortalSession, getSessionUser } from '../data/portalStore';

const STATUS_COLORS = {
  pending: '#b5852f',
  reviewing: '#2f6fb5',
  interview: '#7b2fb5',
  approved: '#2f9e5b',
  rejected: '#b53b2f',
};

const MAIL_TEMPLATES = [
  {
    label: 'Interview Invite',
    subject: 'GSPL Interview Invitation — Next Steps',
    body: 'Hello,\n\nWe reviewed your profile and would like to invite you for an HR & Technical interview with GSPL. Please join using the Google Meet link shared in your portal.\n\nBest regards,\nGSPL HR Team',
  },
  {
    label: 'Stage-1 HR Approved',
    subject: 'Application Shortlisted for Final Executive Review',
    body: 'Hello,\n\nCongratulations! You have cleared the HR evaluation stage. Your dossier has been forwarded to Super Admin for Dual Approval.\n\nBest regards,\nGSPL HR Team',
  },
  {
    label: 'Onboarding Reminder',
    subject: 'Action Required: GSPL Onboarding Checklist',
    body: 'Hello,\n\nWelcome to GSPL! Please log in to the Employee Portal to complete your attendance setup and review your IT onboarding status.\n\nWarm regards,\nGSPL HR Team',
  },
];

const HRDashboard = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { store, updateStore, addAuditLog, syncFromBackend } = usePortalStore();
  const session = getSessionUser();
  const authed = session.role === 'hr' || session.role === 'super-admin';

  const [tab, setTab] = useState('Teams');
  const [search, setSearch] = useState('');
  const [appFilter, setAppFilter] = useState('all');
  const [mailFolder, setMailFolder] = useState('compose');
  const [mailForm, setMailForm] = useState({ to: '', subject: '', body: '' });
  const [meetModal, setMeetModal] = useState(false);
  const [editingMeetId, setEditingMeetId] = useState(null);
  const [meetForm, setMeetForm] = useState({
    title: '',
    attendeeName: '',
    attendeeEmail: '',
    scheduledAt: '',
    link: '',
    notes: '',
    status: 'scheduled',
  });
  const [noteDraft, setNoteDraft] = useState({});

  useEffect(() => {
    if (authed) syncFromBackend();
  }, [authed, syncFromBackend]);

  if (!authed) return <Navigate to="/login" replace />;

  const {
    applications,
    teams,
    projects,
    tasks,
    meetings,
    attendance,
    leaveRequests,
    emails,
    gmailConnected,
    gmailAccount,
    notifications,
  } = store;

  const approvedStaff = applications.filter((a) => a.status === 'approved' && a.internId);
  const staffMap = new Map(approvedStaff.map((s) => [s.internId, s]));
  const today = new Date().toISOString().slice(0, 10);

  const q = search.trim().toLowerCase();
  const matches = (...fields) => !q || fields.some((f) => String(f || '').toLowerCase().includes(q));

  const logout = () => {
    clearPortalSession();
    navigate('/login');
  };

  const hrStageApprove = (app) => {
    const notes = noteDraft[app._id] ?? app.hrNotes ?? '';
    updateStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a._id === app._id
          ? {
              ...a,
              hrApproval: 'approved',
              status: a.status === 'pending' || a.status === 'reviewing' ? 'interview' : a.status,
              hrNotes: notes,
            }
          : a
      ),
    }));
    addAuditLog({
      actor: session.name || 'HR Manager',
      role: 'hr',
      module: 'Applicants',
      action: 'Stage-1 HR Approved (Routed to Super Admin for Dual Approval)',
      target: app.name,
    });
    toast.success(`${app.name} HR-verified and sent to Super Admin for Dual Approval.`);
  };

  const hrUpdateStatus = (appId, status) => {
    updateStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a._id === appId ? { ...a, status, hrApproval: status === 'rejected' ? 'rejected' : a.hrApproval } : a
      ),
    }));
    toast.info(`Applicant status updated to ${status}.`);
  };

  const hrSetRating = (appId, interviewRating) => {
    updateStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) => (a._id === appId ? { ...a, interviewRating } : a)),
    }));
  };

  const resetMeetForm = () => {
    setEditingMeetId(null);
    setMeetForm({
      title: '',
      attendeeName: '',
      attendeeEmail: '',
      scheduledAt: '',
      link: '',
      notes: '',
      status: 'scheduled',
    });
  };

  const openEditMeeting = (m) => {
    setEditingMeetId(m._id);
    setMeetForm({
      title: m.title || '',
      attendeeName: m.attendeeName || '',
      attendeeEmail: m.attendeeEmail || '',
      scheduledAt: toDateTimeLocal(m.scheduledAt),
      link: m.link || '',
      notes: m.notes || '',
      status: m.status || 'scheduled',
    });
    setMeetModal(true);
  };

  const deleteMeeting = async (m) => {
    if (!window.confirm(`Delete meeting “${m.title}”?`)) return;
    try {
      await axios.delete(`${API}/api/meetings/${m._id}`, { timeout: 2500 });
    } catch {
      // Local store deletion handles demo/offline entries
    }
    updateStore((prev) => ({
      ...prev,
      meetings: prev.meetings.filter((x) => x._id !== m._id),
    }));
    addAuditLog({
      actor: session.name || 'HR Manager',
      role: 'hr',
      module: 'Meetings',
      action: `Deleted meeting “${m.title}”`,
      target: m.attendeeName || m.attendeeEmail || 'General',
      severity: 'warning',
    });
    toast.success(`Meeting “${m.title}” deleted.`);
  };

  const scheduleInterview = async (e) => {
    e.preventDefault();
    if (isBlank(meetForm.title) || isBlank(meetForm.scheduledAt)) {
      toast.error('Interview title and date/time are required.');
      return;
    }

    if (editingMeetId) {
      updateStore((prev) => ({
        ...prev,
        meetings: prev.meetings.map((m) =>
          m._id === editingMeetId ? { ...m, ...meetForm } : m
        ),
      }));
      addAuditLog({
        actor: session.name || 'HR Manager',
        role: 'hr',
        module: 'Interviews',
        action: `Updated meeting “${meetForm.title}”`,
        target: meetForm.attendeeName || meetForm.attendeeEmail,
      });
      resetMeetForm();
      setMeetModal(false);
      toast.success('Meeting updated.');
      return;
    }

    const newMeet = {
      _id: `meet-${Date.now()}`,
      type: 'Interview',
      roleTarget: 'Candidate',
      requirementTag: 'HR Screening',
      scope: 'applicant',
      status: 'scheduled',
      createdBy: '',
      ...meetForm,
    };
    updateStore((prev) => ({ ...prev, meetings: [newMeet, ...prev.meetings] }));
    addAuditLog({
      actor: session.name || 'HR Manager',
      role: 'hr',
      module: 'Interviews',
      action: `Scheduled interview “${meetForm.title}”`,
      target: meetForm.attendeeName || meetForm.attendeeEmail,
    });
    let mailRes = { deliveredCount: 0 };
    if (meetForm.attendeeEmail) {
      mailRes = await sendPortalNotification({
        type: 'interview',
        recipients: [{ name: meetForm.attendeeName || 'Candidate', email: meetForm.attendeeEmail }],
        title: meetForm.title,
        scheduledAt: meetForm.scheduledAt,
        link: meetForm.link,
        notes: meetForm.notes,
        actorName: session.name || 'HR Manager',
      });
    }
    resetMeetForm();
    setMeetModal(false);
    toast.success(
      mailRes.deliveredCount > 0
        ? 'Interview scheduled & invite emailed with Meet link.'
        : 'Interview scheduled.'
    );
  };

  const toggleLeaveStatus = (leaveId, status) => {
    updateStore((prev) => ({
      ...prev,
      leaveRequests: prev.leaveRequests.map((l) => (l._id === leaveId ? { ...l, status } : l)),
    }));
    toast.success(`Leave request ${status.toLowerCase()}.`);
  };

  const sendGmail = async (e) => {
    e.preventDefault();
    if (isBlank(mailForm.to) || isBlank(mailForm.subject) || isBlank(mailForm.body)) {
      toast.error('Recipient, subject, and message body are required.');
      return;
    }
    const mailRes = await sendDirectEmail(mailForm);
    updateStore((prev) => ({
      ...prev,
      emails: [
        {
          _id: `mail-${Date.now()}`,
          folder: 'sent',
          to: mailForm.to,
          subject: mailForm.subject,
          body: mailForm.body,
          sentAt: new Date().toISOString(),
          provider: mailRes.delivered ? `Gmail (${mailRes.via || 'SMTP'})` : 'Portal Sent Log',
        },
        ...prev.emails,
      ],
    }));
    addAuditLog({
      actor: session.name || 'HR Manager',
      role: 'hr',
      module: 'Gmail Integration',
      action: `Sent email “${mailForm.subject}”`,
      target: mailForm.to,
    });
    setMailForm({ to: '', subject: '', body: '' });
    setMailFolder('sent');
    if (mailRes.delivered) {
      toast.success('Email delivered via Gmail.');
    } else {
      toast.info(`Saved to Sent log${mailRes.error ? ` (delivery note: ${mailRes.error})` : '.'}`);
    }
  };

  const exportProgressCSV = () => {
    const header = 'Name,Employee ID,Role,Tasks Done,Total Tasks,Attendance Logs\n';
    const rows = approvedStaff.map((s) => {
      const sTasks = tasks.filter((t) => t.internId === s.internId);
      const sDone = sTasks.filter((t) => t.status === 'done').length;
      const sAtt = attendance.filter((a) => a.internId === s.internId).length;
      return `"${s.name}","${s.internId}","${s.role}",${sDone},${sTasks.length},${sAtt}`;
    });
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gspl-hr-progress-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Work progress CSV exported.');
  };

  const totalDone = tasks.filter((t) => t.status === 'done').length;
  const overallProgress = tasks.length ? Math.round((totalDone / tasks.length) * 100) : 0;

  const TABS = [
    { key: 'Teams', icon: 'groups', sub: 'Total teams, leadership coverage, and daily attendance pulse.' },
    { key: 'Applicants', icon: 'person_search', badge: applications.filter((a) => a.hrApproval !== 'approved' && a.status !== 'rejected').length, sub: 'Screen candidates and submit Stage-1 HR verification for Dual Approval.' },
    { key: 'Employees & Access', icon: 'person_add', sub: 'Add joining employees, assign working roles, and send login credentials.' },
    { key: 'Meetings', icon: 'event', sub: 'Schedule candidate interviews and HR check-ins.' },
    { key: 'Progress', icon: 'monitoring', sub: 'Organization-wide work progress, task completion, and leave requests.' },
    { key: 'Daily Report', icon: 'edit_note', sub: 'Submit what you are going to work on today directly to Super Admin.' },
    { key: 'Mail', icon: 'mail', sub: 'Gmail Integration for interview invites, onboarding, and candidate outreach.' },
  ];

  const stats = [
    { label: 'Total Teams', value: teams.length, icon: 'groups', onClick: () => setTab('Teams') },
    { label: 'Work Progress', value: `${overallProgress}%`, icon: 'trending_up', onClick: () => setTab('Progress') },
    { label: 'Interviews', value: meetings.filter((m) => m.type === 'Interview').length, icon: 'record_voice_over', onClick: () => setTab('Meetings') },
    { label: 'Applicants', value: applications.length, icon: 'person_add', onClick: () => setTab('Applicants') },
    { label: 'Gmail Status', value: gmailConnected ? 'Synced' : 'Paused', icon: 'mark_email_read', onClick: () => setTab('Mail') },
  ];

  const filteredApps = applications.filter((a) => {
    if (!matches(a.name, a.email, a.role, a.college)) return false;
    if (appFilter === 'hr-pending') return a.hrApproval !== 'approved' && a.status !== 'rejected';
    if (appFilter === 'hr-approved') return a.hrApproval === 'approved';
    if (appFilter === 'approved') return a.status === 'approved';
    return true;
  });

  return (
    <PortalLayout
      role="hr"
      roleLabel="HR Operations"
      roleIcon="diversity_3"
      tabs={TABS}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={logout}
      userName={session.name || 'Neha Kapoor'}
      userId={session.userId || 'EMP-2026-0002'}
      badgeText="HR Manager"
      notifications={notifications}
      onMarkAllRead={() =>
        updateStore((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => ({ ...n, unread: false })),
        }))
      }
      searchQuery={search}
      onSearchChange={setSearch}
      quickAction={{
        label: 'Schedule Interview',
        icon: 'video_call',
        onClick: () => {
          setTab('Meetings');
          setMeetModal(true);
        },
      }}
      stats={stats}
    >
      {tab === 'Teams' && (
        <div className="card-list">
          {teams
            .filter((t) => matches(t.name, t.department, t.description))
            .map((tm) => {
              const leader = staffMap.get(tm.leaderId);
              const vice = staffMap.get(tm.viceLeaderId);
              const teamProjects = projects.filter((p) => p.teamId === tm._id);
              const presentToday = attendance.filter(
                (a) => a.date === today && tm.members.includes(a.internId)
              ).length;

              return (
                <section className="panel" key={tm._id} style={{ marginBottom: 14 }}>
                  <div className="mini-card-head">
                    <div>
                      <h3 style={{ marginBottom: 2 }}>{tm.name}</h3>
                      <div className="muted small">
                        Department: <strong>{tm.department || 'Engineering'}</strong> · Present today: <strong>{presentToday}/{tm.members.length}</strong>
                      </div>
                    </div>
                    <span className="leader-badge">
                      <span className="material-symbols-outlined">military_tech</span>
                      Lead: {leader ? leader.name : 'Unassigned'}
                    </span>
                  </div>
                  <p className="muted small" style={{ marginTop: 8 }}>{tm.description}</p>
                  <div className="member-chips" style={{ marginTop: 10 }}>
                    {tm.members.map((id) => {
                      const m = staffMap.get(id);
                      const isL = id === tm.leaderId;
                      const isV = id === tm.viceLeaderId;
                      return (
                        <span key={id} className={`member-chip ${isL ? 'is-leader' : isV ? 'is-vice-leader' : ''}`}>
                          {m ? `${m.name} · ${m.role}` : id} {isL ? '👑' : isV ? '⭐' : ''}
                        </span>
                      );
                    })}
                    {vice && <span className="member-chip">Vice Lead: {vice.name}</span>}
                  </div>
                  {teamProjects.length > 0 && (
                    <div className="muted small" style={{ marginTop: 10 }}>
                      Projects: {teamProjects.map((p) => p.name).join(', ')}
                    </div>
                  )}
                </section>
              );
            })}
        </div>
      )}

      {tab === 'Applicants' && (
        <section className="panel">
          <div className="panel-head" style={{ flexWrap: 'wrap' }}>
            <div>
              <h3>Applicant Pipeline &amp; Stage-1 HR Verification</h3>
              <p className="muted small">Approve candidates in Stage 1 to forward them to Super Admin for Final Dual Approval.</p>
            </div>
            <div className="filter-pills">
              {[
                { key: 'all', label: `All (${applications.length})` },
                { key: 'hr-pending', label: 'Needs HR Review' },
                { key: 'hr-approved', label: 'Sent to Super Admin' },
                { key: 'approved', label: 'Hired / Active' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`btn-mini ${appFilter === f.key ? 'approve' : ''}`}
                  onClick={() => setAppFilter(f.key)}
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
                  <th>Role</th>
                  <th>Pipeline Status</th>
                  <th>HR Notes &amp; Rating</th>
                  <th>Dual Approval</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredApps.map((app) => (
                  <tr key={app._id}>
                    <td>
                      <strong>{app.name}</strong>
                      <div className="muted small">{app.email}</div>
                      <div className="muted small">{app.college} · {app.graduationYear}</div>
                    </td>
                    <td>{app.role}</td>
                    <td>
                      <select
                        value={app.status}
                        onChange={(e) => hrUpdateStatus(app._id, e.target.value)}
                        style={{ marginBottom: 6 }}
                      >
                        <option value="pending">pending</option>
                        <option value="reviewing">reviewing</option>
                        <option value="interview">interview</option>
                        <option value="approved">approved</option>
                        <option value="rejected">rejected</option>
                      </select>
                      <div>
                        <span className="status-pill" style={{ background: STATUS_COLORS[app.status] || '#888' }}>
                          {app.status}
                        </span>
                      </div>
                    </td>
                    <td style={{ minWidth: 220 }}>
                      <input
                        placeholder="Add HR screening notes..."
                        value={noteDraft[app._id] ?? app.hrNotes ?? ''}
                        onChange={(e) => setNoteDraft((prev) => ({ ...prev, [app._id]: e.target.value }))}
                        style={{ marginBottom: 6 }}
                      />
                      <select
                        value={app.interviewRating || ''}
                        onChange={(e) => hrSetRating(app._id, e.target.value)}
                        style={{ marginBottom: 0 }}
                      >
                        <option value="">Rating: Not set</option>
                        <option value="Strong Hire">Strong Hire</option>
                        <option value="Hire">Hire</option>
                        <option value="Hold">Hold</option>
                        <option value="No Hire">No Hire</option>
                      </select>
                    </td>
                    <td>
                      <div className="dual-stepper" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                        <span className={`step-chip ${app.hrApproval === 'approved' ? 'done' : 'waiting'}`}>
                          1. HR: {app.hrApproval === 'approved' ? 'Verified' : 'Pending'}
                        </span>
                        <span className={`step-chip ${app.adminApproval === 'approved' ? 'done' : 'waiting'}`}>
                          2. Admin: {app.adminApproval === 'approved' ? 'Final OK' : 'Awaiting'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="row-actions">
                        {app.hrApproval !== 'approved' && app.status !== 'rejected' && (
                          <button type="button" className="btn-mini approve" onClick={() => hrStageApprove(app)}>
                            <span className="material-symbols-outlined">how_to_reg</span>HR Verify
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-mini"
                          onClick={() => {
                            setMailForm({
                              to: app.email,
                              subject: `GSPL Application Update — ${app.role}`,
                              body: `Hi ${app.name},\n\nThank you for applying for ${app.role} at GSPL.\n\nBest regards,\nHR Team`,
                            });
                            setMailFolder('compose');
                            setTab('Mail');
                          }}
                        >
                          <span className="material-symbols-outlined">mail</span>Email
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'Meetings' && (
        <div>
          <div className="content-head">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                resetMeetForm();
                setMeetModal(true);
              }}
            >
              <span className="material-symbols-outlined">video_call</span>
              Schedule Interview
            </button>
          </div>
          <div className="card-list">
            {meetings
              .filter((m) => matches(m.title, m.attendeeName, m.type))
              .map((m) => (
                <section className="panel" key={m._id} style={{ marginBottom: 12 }}>
                  <div className="mini-card-head">
                    <div>
                      <strong>{m.title}</strong>
                      <div className="muted small">
                        {m.type || 'Interview'} · {m.attendeeName} · {new Date(m.scheduledAt).toLocaleString()}
                      </div>
                    </div>
                    <span className="status-pill" style={{ background: m.status === 'completed' ? '#2f9e5b' : '#7b2fb5' }}>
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
                    {m.status !== 'completed' && (
                      <button
                        type="button"
                        className="btn-mini approve"
                        onClick={() =>
                          updateStore((prev) => ({
                            ...prev,
                            meetings: prev.meetings.map((x) => (x._id === m._id ? { ...x, status: 'completed' } : x)),
                          }))
                        }
                      >
                        Mark Done
                      </button>
                    )}
                    <button type="button" className="btn-mini" onClick={() => openEditMeeting(m)}>
                      <span className="material-symbols-outlined">edit</span>Edit
                    </button>
                    <button type="button" className="btn-mini danger" onClick={() => deleteMeeting(m)}>
                      <span className="material-symbols-outlined">delete</span>Delete
                    </button>
                  </div>
                </section>
              ))}
          </div>

          {meetModal && (
            <div className="modal-overlay" onClick={() => setMeetModal(false)}>
              <form className="panel modal" onClick={(e) => e.stopPropagation()} onSubmit={scheduleInterview}>
                <div className="modal-head">
                  <h3>{editingMeetId ? 'Edit Meeting / Interview' : 'Schedule Candidate Interview'}</h3>
                  <button type="button" className="modal-close" onClick={() => setMeetModal(false)}>
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="form-field">
                    <label>Interview Title <span className="req">*</span></label>
                    <input value={meetForm.title} onChange={(e) => setMeetForm({ ...meetForm, title: e.target.value })} placeholder="e.g. Round 1 HR — Siddharth" required />
                  </div>
                  <div className="form-row">
                    <div className="form-field">
                      <label>Candidate Name</label>
                      <input value={meetForm.attendeeName} onChange={(e) => setMeetForm({ ...meetForm, attendeeName: e.target.value })} />
                    </div>
                    <div className="form-field">
                      <label>Candidate Email</label>
                      <input type="email" value={meetForm.attendeeEmail} onChange={(e) => setMeetForm({ ...meetForm, attendeeEmail: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-field">
                      <label>Date &amp; Time <span className="req">*</span></label>
                      <input type="datetime-local" value={meetForm.scheduledAt} onChange={(e) => setMeetForm({ ...meetForm, scheduledAt: e.target.value })} required />
                    </div>
                    {editingMeetId && (
                      <div className="form-field">
                        <label>Status</label>
                        <select value={meetForm.status} onChange={(e) => setMeetForm({ ...meetForm, status: e.target.value })}>
                          <option value="scheduled">scheduled</option>
                          <option value="completed">completed</option>
                        </select>
                      </div>
                    )}
                  </div>
                  <div className="form-field">
                    <label>Google Meet Link</label>
                    <input value={meetForm.link} onChange={(e) => setMeetForm({ ...meetForm, link: e.target.value })} placeholder="https://meet.google.com/..." />
                  </div>
                  <div className="form-field">
                    <label>Notes</label>
                    <textarea value={meetForm.notes} onChange={(e) => setMeetForm({ ...meetForm, notes: e.target.value })} />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-mini" onClick={() => setMeetModal(false)}>Cancel</button>
                  <button type="submit">{editingMeetId ? 'Save Changes' : 'Schedule Interview'}</button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'Progress' && (
        <div className="two-col-equal">
          <section className="panel">
            <div className="panel-head">
              <h3>Employee Work Progress</h3>
              <button type="button" className="btn-mini approve" onClick={exportProgressCSV}>
                <span className="material-symbols-outlined">download</span>Export CSV
              </button>
            </div>
            <div className="card-list">
              {approvedStaff
                .filter((s) => matches(s.name, s.role, s.internId))
                .map((s) => {
                  const sTasks = tasks.filter((t) => t.internId === s.internId);
                  const sDone = sTasks.filter((t) => t.status === 'done').length;
                  const pct = sTasks.length ? Math.round((sDone / sTasks.length) * 100) : 0;
                  const attCount = attendance.filter((a) => a.internId === s.internId).length;
                  return (
                    <div className="mini-card column" key={s._id}>
                      <div className="mini-card-head">
                        <strong>{s.name}</strong>
                        <span className="muted small">{s.role} · {attCount} attendance logs</span>
                      </div>
                      <div className="progress-bar"><span style={{ width: `${pct}%` }} /></div>
                      <div className="muted small">{sDone}/{sTasks.length} tasks done ({pct}%)</div>
                    </div>
                  );
                })}
            </div>
          </section>

          <section className="panel">
            <h3>Leave &amp; Regularization Requests</h3>
            {leaveRequests.length === 0 ? (
              <p className="muted">No pending leave requests.</p>
            ) : (
              <div className="card-list">
                {leaveRequests.map((lv) => (
                  <div className="mini-card column" key={lv._id}>
                    <div className="mini-card-head">
                      <strong>{lv.internName}</strong>
                      <span
                        className="status-pill"
                        style={{ background: lv.status === 'Approved' ? '#2f9e5b' : lv.status === 'Rejected' ? '#b53b2f' : '#b5852f' }}
                      >
                        {lv.status}
                      </span>
                    </div>
                    <div className="muted small">{lv.type} · {lv.fromDate} to {lv.toDate}</div>
                    <p className="muted small" style={{ marginTop: 6 }}>{lv.reason}</p>
                    {lv.status === 'Pending' && (
                      <div className="row-actions" style={{ marginTop: 8 }}>
                        <button type="button" className="btn-mini approve" onClick={() => toggleLeaveStatus(lv._id, 'Approved')}>Approve</button>
                        <button type="button" className="btn-mini danger" onClick={() => toggleLeaveStatus(lv._id, 'Rejected')}>Decline</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'Mail' && (
        <div className="two-col">
          <section className="panel">
            <h3>Gmail Integration</h3>
            <div className="gmail-status-card">
              <div className="mini-card-head">
                <strong>{gmailAccount}</strong>
                <span className="status-pill" style={{ background: gmailConnected ? '#2f9e5b' : '#b53b2f' }}>
                  {gmailConnected ? 'Connected' : 'Paused'}
                </span>
              </div>
              <p className="muted small" style={{ marginTop: 6 }}>
                Two-way Gmail OAuth &amp; Nodemailer relay for candidate interviews and onboarding updates.
              </p>
              <button
                type="button"
                className="btn-mini"
                style={{ marginTop: 10 }}
                onClick={() => {
                  updateStore((prev) => ({ ...prev, gmailConnected: !prev.gmailConnected }));
                  toast.info(gmailConnected ? 'Gmail sync paused.' : 'Gmail sync reconnected.');
                }}
              >
                {gmailConnected ? 'Pause Sync' : 'Reconnect Gmail'}
              </button>
            </div>

            <div className="side-nav" style={{ marginTop: 16 }}>
              {[
                { key: 'compose', label: 'Compose Mail', icon: 'edit_square' },
                { key: 'inbox', label: `Inbox (${emails.filter((e) => e.folder === 'inbox').length})`, icon: 'inbox' },
                { key: 'sent', label: `Sent (${emails.filter((e) => e.folder === 'sent').length})`, icon: 'send' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={mailFolder === f.key ? 'side-link active' : 'side-link'}
                  onClick={() => setMailFolder(f.key)}
                >
                  <span className="material-symbols-outlined">{f.icon}</span>
                  <span>{f.label}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="panel">
            {mailFolder === 'compose' ? (
              <form onSubmit={sendGmail}>
                <div className="panel-head">
                  <h3>Compose via Gmail</h3>
                  <div className="filter-pills">
                    {MAIL_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        className="btn-mini"
                        onClick={() => setMailForm((prev) => ({ ...prev, subject: tpl.subject, body: tpl.body }))}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="email"
                  placeholder="Recipient email (To)"
                  value={mailForm.to}
                  onChange={(e) => setMailForm({ ...mailForm, to: e.target.value })}
                  required
                />
                <input
                  placeholder="Subject"
                  value={mailForm.subject}
                  onChange={(e) => setMailForm({ ...mailForm, subject: e.target.value })}
                  required
                />
                <textarea
                  rows={6}
                  placeholder="Write your message..."
                  value={mailForm.body}
                  onChange={(e) => setMailForm({ ...mailForm, body: e.target.value })}
                  required
                />
                <button type="submit">
                  <span className="material-symbols-outlined">send</span>
                  Send via Gmail
                </button>
              </form>
            ) : (
              <div>
                <h3>{mailFolder === 'inbox' ? 'Synced Inbox' : 'Sent Messages'}</h3>
                <div className="card-list">
                  {emails
                    .filter((e) => e.folder === mailFolder)
                    .map((mail) => (
                      <div className="mini-card column" key={mail._id}>
                        <div className="mini-card-head">
                          <strong>{mail.subject}</strong>
                          <span className="muted small">{new Date(mail.sentAt).toLocaleString()}</span>
                        </div>
                        <div className="muted small">
                          {mailFolder === 'inbox' ? `From: ${mail.from}` : `To: ${mail.to}`} · {mail.provider}
                        </div>
                        <p className="muted small" style={{ marginTop: 8, whiteSpace: 'pre-line' }}>{mail.body}</p>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'Daily Report' && (
        <DailyWorkReportPanel
          store={store}
          updateStore={updateStore}
          addAuditLog={addAuditLog}
          employee={{
            internId: session.userId || 'EMP-2026-0002',
            name: session.name || 'Neha Kapoor',
            email: session.email || 'hr@gspl.in',
            role: 'HR Manager',
          }}
          portalRole="hr"
          searchQuery={search}
        />
      )}

      {tab === 'Employees & Access' && (
        <EmployeeAccessPanel
          store={store}
          updateStore={updateStore}
          addAuditLog={addAuditLog}
          actorName={session.name || 'Neha Kapoor'}
          actorRole="hr"
          searchQuery={search}
        />
      )}
    </PortalLayout>
  );
};

export default HRDashboard;
