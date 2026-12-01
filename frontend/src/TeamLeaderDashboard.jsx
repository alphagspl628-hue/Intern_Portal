import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Navigate, useNavigate } from 'react-router-dom';
import { API } from './config';
import { useToast } from './Toast';
import { isBlank, toDateTimeLocal } from './validation';
import PortalLayout from './components/PortalLayout';
import EmployeeDocumentsPanel, { getEmployeeIssuedDocs } from './components/EmployeeDocumentsPanel';
import DailyWorkReportPanel from './components/DailyWorkReportPanel';
import { sendPortalNotification } from './utils/portalMail';
import { usePortalStore, clearPortalSession, getSessionUser } from './data/portalStore';

const NEW_MEET_URL = 'https://meet.google.com/new';

const TeamLeaderDashboard = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { store, updateStore, addAuditLog, syncFromBackend } = usePortalStore();
  const session = getSessionUser();
  const tlId = localStorage.getItem('internId') || session.userId || 'EMP-2026-0003';
  const authed =
    session.role === 'team-leader' ||
    localStorage.getItem('isTeamLeader') === 'true' ||
    session.role === 'super-admin';

  const [tab, setTab] = useState('Teams');
  const [search, setSearch] = useState('');
  const [taskForm, setTaskForm] = useState({
    internId: '',
    projectId: '',
    title: '',
    description: '',
    priority: 'Medium',
    dueDate: '',
  });
  const [editingMeetId, setEditingMeetId] = useState(null);
  const [meetForm, setMeetForm] = useState({
    title: '',
    roleTarget: 'All Team',
    requirementTag: 'Sprint Planning',
    memberIds: [],
    scheduledAt: '',
    link: '',
    notes: '',
    status: 'scheduled',
  });
  const [reviewNotes, setReviewNotes] = useState({});

  useEffect(() => {
    if (authed) syncFromBackend();
  }, [authed, syncFromBackend]);

  if (!authed) return <Navigate to="/login" replace />;

  const { applications, teams, projects, tasks, submissions, meetings, attendance, documents, notifications } = store;
  const approvedStaff = applications.filter((a) => a.status === 'approved' && a.internId);
  const staffMap = new Map(approvedStaff.map((s) => [s.internId, s]));
  const leaderProfile = staffMap.get(tlId) || { name: session.name || 'Team Leader', internId: tlId, role: 'Team Leader', email: session.email || '' };
  const myIssuedDocs = getEmployeeIssuedDocs(documents, tlId, leaderProfile.email);

  const ledTeams = teams.filter((t) => t.leaderId === tlId);
  const activeTeams = ledTeams.length > 0 ? ledTeams : teams.slice(0, 1);
  const memberIds = Array.from(new Set(activeTeams.flatMap((t) => t.members)));
  const teamMembers = memberIds.map((id) => staffMap.get(id)).filter(Boolean);

  const teamProjects = projects.filter((p) => activeTeams.some((t) => t._id === p.teamId) || !p.teamId);
  const teamTasks = tasks.filter((t) => memberIds.includes(t.internId) || t.assignedBy === tlId);
  const teamSubmissions = submissions.filter((s) => memberIds.includes(s.internId));
  const pendingSubs = teamSubmissions.filter((s) => s.status === 'pending');

  const today = new Date().toISOString().slice(0, 10);
  const now = new Date();
  const isOverdue = (d) => d && new Date(d) < now;
  const upcomingDeadlines = teamTasks
    .filter((t) => t.status !== 'done' && t.dueDate)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

  const q = search.trim().toLowerCase();
  const matches = (...fields) => !q || fields.some((f) => String(f || '').toLowerCase().includes(q));

  const logout = () => {
    clearPortalSession();
    navigate('/login');
  };

  const setViceLeader = (teamId, viceLeaderId) => {
    updateStore((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => (t._id === teamId ? { ...t, viceLeaderId } : t)),
    }));
    toast.success('Vice Team Leader updated.');
  };

  const assignTask = async (e) => {
    e.preventDefault();
    if (isBlank(taskForm.internId) || isBlank(taskForm.title)) {
      toast.error('Choose a team member and enter a task title.');
      return;
    }
    const newTask = {
      _id: `task-${Date.now()}`,
      ...taskForm,
      assignedBy: tlId,
      status: 'todo',
    };
    try {
      await axios.post(`${API}/api/tasks`, newTask, { timeout: 2500 });
    } catch {
      // Offline mode uses local store
    }
    updateStore((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
    const member = staffMap.get(taskForm.internId);
    addAuditLog({
      actor: leaderProfile.name,
      role: 'team-leader',
      module: 'Project Assignment',
      action: `Assigned task “${taskForm.title}”`,
      target: member ? member.name : taskForm.internId,
    });
    setTaskForm({ internId: '', projectId: '', title: '', description: '', priority: 'Medium', dueDate: '' });
    let mailRes = { deliveredCount: 0 };
    if (member?.email) {
      const proj = projects.find((p) => p._id === newTask.projectId);
      mailRes = await sendPortalNotification({
        type: 'task',
        recipients: [{ name: member.name, email: member.email }],
        title: newTask.title,
        program: proj?.name || '',
        priority: newTask.priority,
        deadline: newTask.dueDate,
        description: newTask.description,
        loginUrl: `${window.location.origin}/login`,
        actorName: leaderProfile.name,
      });
    }
    toast.success(
      mailRes.deliveredCount > 0
        ? `Task assigned & emailed to ${member.name}.`
        : 'Task & project assignment created.'
    );
  };

  const resetMeetForm = () => {
    setEditingMeetId(null);
    setMeetForm({
      title: '',
      roleTarget: 'All Team',
      requirementTag: 'Sprint Planning',
      memberIds: [],
      scheduledAt: '',
      link: '',
      notes: '',
      status: 'scheduled',
    });
  };

  const startEditMeeting = (m) => {
    setEditingMeetId(m._id);
    setMeetForm({
      title: m.title || '',
      roleTarget: m.roleTarget || 'All Team',
      requirementTag: m.requirementTag || 'Sprint Planning',
      memberIds: (m.attendees || []).map((a) => a.internId).filter(Boolean),
      scheduledAt: toDateTimeLocal(m.scheduledAt),
      link: m.link || '',
      notes: m.notes || '',
      status: m.status || 'scheduled',
    });
  };

  const deleteMeeting = async (m) => {
    if (!window.confirm(`Delete meeting “${m.title}”?`)) return;
    try {
      await axios.delete(`${API}/api/meetings/${m._id}`, { timeout: 2500 });
    } catch {
      // Offline / local store deletion
    }
    updateStore((prev) => ({
      ...prev,
      meetings: prev.meetings.filter((x) => x._id !== m._id),
    }));
    addAuditLog({
      actor: leaderProfile.name,
      role: 'team-leader',
      module: 'Role Meetings',
      action: `Deleted meeting “${m.title}”`,
      target: m.roleTarget || 'All Team',
      severity: 'warning',
    });
    if (editingMeetId === m._id) resetMeetForm();
    toast.success(`Meeting “${m.title}” deleted.`);
  };

  const scheduleRoleMeeting = async (e) => {
    e.preventDefault();
    if (isBlank(meetForm.title) || isBlank(meetForm.scheduledAt)) {
      toast.error('Meeting title and date/time are required.');
      return;
    }
    const targetedMembers =
      meetForm.memberIds.length > 0
        ? teamMembers.filter((m) => meetForm.memberIds.includes(m.internId))
        : meetForm.roleTarget === 'All Team'
        ? teamMembers
        : teamMembers.filter((m) => m.role === meetForm.roleTarget);

    if (editingMeetId) {
      updateStore((prev) => ({
        ...prev,
        meetings: prev.meetings.map((m) =>
          m._id === editingMeetId
            ? {
                ...m,
                title: meetForm.title,
                roleTarget: meetForm.roleTarget,
                requirementTag: meetForm.requirementTag,
                attendeeName: `${meetForm.roleTarget} (${meetForm.requirementTag})`,
                attendees: targetedMembers.map((mem) => ({
                  internId: mem.internId,
                  name: mem.name,
                  email: mem.email,
                })),
                scheduledAt: meetForm.scheduledAt,
                link: meetForm.link,
                notes: meetForm.notes,
                status: meetForm.status || m.status || 'scheduled',
              }
            : m
        ),
      }));
      addAuditLog({
        actor: leaderProfile.name,
        role: 'team-leader',
        module: 'Role Meetings',
        action: `Updated meeting “${meetForm.title}”`,
        target: `${targetedMembers.length} members`,
      });
      resetMeetForm();
      toast.success('Meeting updated.');
      return;
    }

    const newMeet = {
      _id: `meet-${Date.now()}`,
      title: meetForm.title,
      type: 'Role Sync',
      roleTarget: meetForm.roleTarget,
      requirementTag: meetForm.requirementTag,
      scope: 'team',
      teamId: activeTeams[0]?._id || '',
      attendeeName: `${meetForm.roleTarget} (${meetForm.requirementTag})`,
      attendees: targetedMembers.map((m) => ({ internId: m.internId, name: m.name, email: m.email })),
      scheduledAt: meetForm.scheduledAt,
      link: meetForm.link,
      notes: meetForm.notes,
      status: 'scheduled',
      createdBy: tlId,
    };
    updateStore((prev) => ({ ...prev, meetings: [newMeet, ...prev.meetings] }));
    addAuditLog({
      actor: leaderProfile.name,
      role: 'team-leader',
      module: 'Role Meetings',
      action: `Scheduled ${meetForm.requirementTag} meeting for ${meetForm.roleTarget}`,
      target: `${targetedMembers.length} members`,
    });
    const mailRes = await sendPortalNotification({
      type: 'meeting',
      recipients: targetedMembers.filter((m) => m.email).map((m) => ({ name: m.name, email: m.email })),
      title: meetForm.title,
      scheduledAt: meetForm.scheduledAt,
      link: meetForm.link,
      notes: meetForm.notes,
      actorName: leaderProfile.name,
    });
    resetMeetForm();
    toast.success(
      mailRes.deliveredCount > 0
        ? `Meeting scheduled & emailed to ${mailRes.deliveredCount} team member(s).`
        : `Meeting scheduled for ${targetedMembers.length} matching team member(s).`
    );
  };

  const reviewSubmission = (sub, nextStatus) => {
    const feedback = reviewNotes[sub._id] ?? sub.feedback ?? '';
    updateStore((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s._id === sub._id ? { ...s, status: nextStatus, feedback } : s
      ),
      tasks:
        nextStatus === 'approved' && sub.taskId
          ? prev.tasks.map((t) => (t._id === sub.taskId ? { ...t, status: 'done' } : t))
          : prev.tasks,
    }));
    addAuditLog({
      actor: leaderProfile.name,
      role: 'team-leader',
      module: 'Submissions',
      action: `${nextStatus === 'approved' ? 'Approved' : 'Requested changes on'} “${sub.title}”`,
      target: sub.internName,
    });
    toast.success(nextStatus === 'approved' ? 'Submission approved & linked task marked Done.' : 'Changes requested from member.');
  };

  const TABS = [
    { key: 'Teams', icon: 'groups', sub: 'Team members, Vice Team Leader assignment, and today’s attendance.' },
    { key: 'Meetings', icon: 'event', sub: 'Schedule meetings targeted by member role and project requirements.' },
    { key: 'Tasks', icon: 'assignment', sub: 'Project assignment, task delegation, and deadline monitoring.' },
    { key: 'Daily Report', icon: 'edit_note', sub: 'Share what you are going to work on today directly with Super Admin.' },
    { key: 'Submissions', icon: 'task_alt', badge: pendingSubs.length, sub: 'Review deliverable submissions from your team members.' },
    { key: 'Documents', icon: 'description', badge: myIssuedDocs.length, sub: 'View and download your official Offer Letter & Certificate of Appreciation.' },
  ];

  const stats = [
    { label: 'Team Members', value: teamMembers.length, icon: 'groups', onClick: () => setTab('Teams') },
    { label: 'Assigned Projects', value: teamProjects.length, icon: 'folder_open', onClick: () => setTab('Tasks') },
    { label: 'Pending Submissions', value: pendingSubs.length, icon: 'pending_actions', onClick: () => setTab('Submissions') },
    { label: 'Open Deadlines', value: upcomingDeadlines.length, icon: 'schedule', onClick: () => setTab('Tasks') },
    { label: 'Present Today', value: attendance.filter((a) => a.date === today && memberIds.includes(a.internId)).length, icon: 'how_to_reg' },
  ];

  const uniqueRoles = Array.from(new Set(teamMembers.map((m) => m.role).filter(Boolean)));

  return (
    <PortalLayout
      role="team-leader"
      roleLabel="Team Leader"
      roleIcon="military_tech"
      tabs={TABS}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={logout}
      userName={leaderProfile.name}
      userId={leaderProfile.internId}
      badgeText={`Team Leader · ${leaderProfile.internId}`}
      notifications={notifications}
      onMarkAllRead={() =>
        updateStore((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => ({ ...n, unread: false })),
        }))
      }
      searchQuery={search}
      onSearchChange={setSearch}
      stats={stats}
    >
      {tab === 'Teams' && (
        <div className="two-col-equal">
          <section className="panel">
            <h3>My Team &amp; Vice Leader</h3>
            {activeTeams.map((tm) => (
              <div className="team-block" key={tm._id}>
                <div className="mini-card-head">
                  <strong>{tm.name}</strong>
                  <span className="member-chip">{tm.members.length} members</span>
                </div>
                <p className="muted small" style={{ marginTop: 4 }}>{tm.description}</p>
                <div className="team-leader-row" style={{ marginTop: 10 }}>
                  <span className="material-symbols-outlined">star</span>
                  <span className="small" style={{ fontWeight: 700 }}>Vice Leader:</span>
                  <select
                    value={tm.viceLeaderId || ''}
                    onChange={(e) => setViceLeader(tm._id, e.target.value)}
                  >
                    <option value="">None assigned</option>
                    {tm.members
                      .filter((id) => id !== tlId)
                      .map((id) => {
                        const m = staffMap.get(id);
                        return <option key={id} value={id}>{m ? m.name : id}</option>;
                      })}
                  </select>
                </div>
              </div>
            ))}

            <h4 style={{ marginTop: 16 }}>Assigned Projects</h4>
            <div className="card-list">
              {teamProjects.map((p) => {
                const pTasks = teamTasks.filter((t) => t.projectId === p._id);
                const done = pTasks.filter((t) => t.status === 'done').length;
                const pct = pTasks.length ? Math.round((done / pTasks.length) * 100) : 0;
                return (
                  <div className="mini-card column" key={p._id}>
                    <div className="mini-card-head">
                      <strong>{p.name}</strong>
                      <span className="muted small">{pct}%</span>
                    </div>
                    <div className="muted small">{p.requirements}</div>
                    <div className="progress-bar"><span style={{ width: `${pct}%` }} /></div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel">
            <h3>Team Members ({teamMembers.length})</h3>
            <div className="card-list">
              {teamMembers
                .filter((m) => matches(m.name, m.role, m.internId))
                .map((m) => {
                  const mTasks = teamTasks.filter((t) => t.internId === m.internId);
                  const mDone = mTasks.filter((t) => t.status === 'done').length;
                  const attToday = attendance.find((a) => a.internId === m.internId && a.date === today);
                  return (
                    <div className="mini-card column" key={m.internId}>
                      <div className="mini-card-head">
                        <div>
                          <strong>{m.name}</strong>
                          <div className="muted small">{m.role} · {m.internId}</div>
                        </div>
                        <span
                          className="status-pill"
                          style={{ background: attToday ? '#2f9e5b' : '#b5852f' }}
                        >
                          {attToday ? `${attToday.mode} (${attToday.clockIn})` : 'Not Clocked In'}
                        </span>
                      </div>
                      <div className="muted small" style={{ marginTop: 6 }}>
                        Tasks completed: {mDone}/{mTasks.length}
                        {attToday?.standup ? ` · Standup: ${attToday.standup}` : ''}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      )}

      {tab === 'Meetings' && (
        <div className="two-col">
          <section className="panel">
            <h3>{editingMeetId ? 'Edit Team / Role Meeting' : 'Schedule Role & Requirement Meeting'}</h3>
            <p className="muted small" style={{ marginBottom: 12 }}>
              Target a specific role and requirement type — matching members are invited automatically.
            </p>
            <form onSubmit={scheduleRoleMeeting}>
              <input
                placeholder="Meeting title *"
                value={meetForm.title}
                onChange={(e) => setMeetForm({ ...meetForm, title: e.target.value })}
                required
              />
              <div className="form-row">
                <div className="form-field">
                  <label>Target Role</label>
                  <select
                    value={meetForm.roleTarget}
                    onChange={(e) => setMeetForm({ ...meetForm, roleTarget: e.target.value })}
                  >
                    <option value="All Team">All Team Roles</option>
                    {uniqueRoles.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div className="form-field">
                  <label>Requirement Category</label>
                  <select
                    value={meetForm.requirementTag}
                    onChange={(e) => setMeetForm({ ...meetForm, requirementTag: e.target.value })}
                  >
                    <option value="Sprint Planning">Sprint Planning</option>
                    <option value="Code Review">Code Review</option>
                    <option value="Architecture Sync">Architecture Sync</option>
                    <option value="UI/UX Critique">UI/UX Critique</option>
                    <option value="Blocker Resolution">Blocker Resolution</option>
                  </select>
                </div>
              </div>

              <div className="form-field">
                <label>Optional Member Override (leave empty to auto-invite by role)</label>
                <div className="checkbox-list" style={{ maxHeight: 140 }}>
                  {teamMembers.map((m) => (
                    <label className="checkbox-row" key={m.internId}>
                      <input
                        type="checkbox"
                        checked={meetForm.memberIds.includes(m.internId)}
                        onChange={() =>
                          setMeetForm((prev) => ({
                            ...prev,
                            memberIds: prev.memberIds.includes(m.internId)
                              ? prev.memberIds.filter((x) => x !== m.internId)
                              : [...prev.memberIds, m.internId],
                          }))
                        }
                      />
                      <span>{m.name} <span className="muted small">· {m.role}</span></span>
                    </label>
                  ))}
                </div>
              </div>

              <input
                type="datetime-local"
                value={meetForm.scheduledAt}
                onChange={(e) => setMeetForm({ ...meetForm, scheduledAt: e.target.value })}
                required
              />
              {editingMeetId && (
                <select
                  value={meetForm.status}
                  onChange={(e) => setMeetForm({ ...meetForm, status: e.target.value })}
                >
                  <option value="scheduled">scheduled</option>
                  <option value="completed">completed</option>
                </select>
              )}
              <div className="meet-row">
                <input
                  placeholder="Google Meet link"
                  value={meetForm.link}
                  onChange={(e) => setMeetForm({ ...meetForm, link: e.target.value })}
                />
                <a className="btn-mini meet-btn" href={NEW_MEET_URL} target="_blank" rel="noreferrer">New Meet</a>
              </div>
              <textarea
                placeholder="Agenda & requirement notes..."
                value={meetForm.notes}
                onChange={(e) => setMeetForm({ ...meetForm, notes: e.target.value })}
              />
              <button type="submit">
                <span className="material-symbols-outlined">{editingMeetId ? 'save' : 'event'}</span>
                {editingMeetId ? 'Save Meeting Changes' : 'Schedule Role Meeting'}
              </button>
              {editingMeetId && (
                <button
                  type="button"
                  className="btn-mini"
                  style={{ width: '100%', marginTop: 8 }}
                  onClick={resetMeetForm}
                >
                  Cancel Edit
                </button>
              )}
            </form>
          </section>

          <section className="panel">
            <h3>Scheduled Team &amp; Role Meetings</h3>
            <div className="card-list">
              {meetings
                .filter((m) => matches(m.title, m.roleTarget, m.requirementTag))
                .map((m) => (
                  <div className="mini-card column" key={m._id}>
                    <div className="mini-card-head">
                      <strong>{m.title}</strong>
                      <div className="row-actions">
                        <span className="leader-badge">{m.requirementTag || m.type || 'Sync'}</span>
                        <span
                          className="status-pill"
                          style={{ background: m.status === 'completed' ? '#2f9e5b' : '#2f6fb5' }}
                        >
                          {m.status || 'scheduled'}
                        </span>
                      </div>
                    </div>
                    <div className="muted small">
                      Role: {m.roleTarget || 'All'} · {new Date(m.scheduledAt).toLocaleString()}
                    </div>
                    {m.notes && <p className="muted small" style={{ marginTop: 6 }}>{m.notes}</p>}
                    {m.attendees?.length > 0 && (
                      <div className="member-chips" style={{ marginTop: 6 }}>
                        {m.attendees.map((a) => (
                          <span className="member-chip" key={a.internId || a.name}>{a.name}</span>
                        ))}
                      </div>
                    )}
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
                              meetings: prev.meetings.map((x) =>
                                x._id === m._id ? { ...x, status: 'completed' } : x
                              ),
                            }))
                          }
                        >
                          Mark Completed
                        </button>
                      )}
                      <button type="button" className="btn-mini" onClick={() => startEditMeeting(m)}>
                        <span className="material-symbols-outlined">edit</span>Edit
                      </button>
                      <button type="button" className="btn-mini danger" onClick={() => deleteMeeting(m)}>
                        <span className="material-symbols-outlined">delete</span>Delete
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'Tasks' && (
        <div className="two-col">
          <section className="panel">
            <h3>Project Assignment &amp; Delegation</h3>
            <form onSubmit={assignTask}>
              <select
                value={taskForm.internId}
                onChange={(e) => setTaskForm({ ...taskForm, internId: e.target.value })}
                required
              >
                <option value="">Assign to team member *</option>
                {teamMembers.map((m) => (
                  <option key={m.internId} value={m.internId}>{m.name} ({m.role})</option>
                ))}
              </select>
              <select
                value={taskForm.projectId}
                onChange={(e) => setTaskForm({ ...taskForm, projectId: e.target.value })}
              >
                <option value="">Link to project</option>
                {teamProjects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
              <input
                placeholder="Task / Deliverable Title *"
                value={taskForm.title}
                onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                required
              />
              <textarea
                placeholder="Requirements & acceptance criteria..."
                value={taskForm.description}
                onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
              />
              <div className="form-row">
                <div className="form-field">
                  <label>Priority</label>
                  <select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>Deadline</label>
                  <input type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })} />
                </div>
              </div>
              <button type="submit">
                <span className="material-symbols-outlined">assignment_add</span>
                Assign Project Task
              </button>
            </form>
          </section>

          <section className="panel">
            <h3>Team Tasks &amp; Deadlines ({teamTasks.length})</h3>
            <div className="card-list">
              {teamTasks
                .filter((t) => matches(t.title, t.description))
                .map((t) => {
                  const assignee = staffMap.get(t.internId);
                  const proj = projects.find((p) => p._id === t.projectId);
                  const overdue = t.status !== 'done' && isOverdue(t.dueDate);
                  return (
                    <div className={`mini-card column ${overdue ? 'overdue' : ''}`} key={t._id}>
                      <div className="mini-card-head">
                        <strong>{t.title}</strong>
                        <span
                          className="status-pill"
                          style={{
                            background: t.status === 'done' ? '#2f9e5b' : overdue ? '#b53b2f' : '#2f6fb5',
                          }}
                        >
                          {overdue ? 'Overdue' : t.status}
                        </span>
                      </div>
                      <div className="muted small">
                        Assignee: <strong>{assignee ? assignee.name : t.internId}</strong>
                        {proj ? ` · ${proj.name}` : ''}
                        {t.priority ? ` · ${t.priority} Priority` : ''}
                      </div>
                      {t.dueDate && (
                        <div className="due-tag" style={{ marginTop: 4 }}>
                          Deadline: {new Date(t.dueDate).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      )}

      {tab === 'Submissions' && (
        <section className="panel">
          <h3>Member Deliverable Submissions ({teamSubmissions.length})</h3>
          {teamSubmissions.length === 0 ? (
            <p className="muted">No submissions from your team yet.</p>
          ) : (
            <div className="card-list">
              {teamSubmissions
                .filter((s) => matches(s.title, s.internName, s.notes))
                .map((sub) => {
                  const proj = projects.find((p) => p._id === sub.projectId);
                  return (
                    <div className="mini-card column" key={sub._id}>
                      <div className="mini-card-head">
                        <div>
                          <strong>{sub.title}</strong>
                          <div className="muted small">
                            Submitted by <strong>{sub.internName}</strong>
                            {proj ? ` · ${proj.name}` : ''} · {new Date(sub.submittedAt).toLocaleString()}
                          </div>
                        </div>
                        <span
                          className="status-pill"
                          style={{
                            background:
                              sub.status === 'approved'
                                ? '#2f9e5b'
                                : sub.status === 'changes-requested'
                                ? '#b53b2f'
                                : '#b5852f',
                          }}
                        >
                          {sub.status}
                        </span>
                      </div>
                      <p className="muted small" style={{ marginTop: 6 }}>{sub.notes}</p>
                      {sub.link && (
                        <div style={{ marginTop: 6 }}>
                          <a href={sub.link} target="_blank" rel="noreferrer" className="btn-mini">
                            <span className="material-symbols-outlined">open_in_new</span>
                            Inspect Deliverable Link
                          </a>
                        </div>
                      )}

                      <div className="form-row" style={{ marginTop: 10, alignItems: 'center' }}>
                        <input
                          placeholder="Review feedback for employee..."
                          value={reviewNotes[sub._id] ?? sub.feedback ?? ''}
                          onChange={(e) => setReviewNotes((prev) => ({ ...prev, [sub._id]: e.target.value }))}
                          style={{ marginBottom: 0 }}
                        />
                        <div className="row-actions">
                          <button type="button" className="btn-mini approve" onClick={() => reviewSubmission(sub, 'approved')}>
                            <span className="material-symbols-outlined">check</span>Approve
                          </button>
                          <button type="button" className="btn-mini danger" onClick={() => reviewSubmission(sub, 'changes-requested')}>
                            Request Changes
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {tab === 'Daily Report' && (
        <DailyWorkReportPanel
          store={store}
          updateStore={updateStore}
          addAuditLog={addAuditLog}
          employee={leaderProfile}
          portalRole="team-leader"
          searchQuery={search}
        />
      )}

      {tab === 'Documents' && (
        <EmployeeDocumentsPanel
          documents={documents}
          employeeId={tlId}
          employeeEmail={leaderProfile.email}
          employeeName={leaderProfile.name}
        />
      )}
    </PortalLayout>
  );
};

export default TeamLeaderDashboard;
