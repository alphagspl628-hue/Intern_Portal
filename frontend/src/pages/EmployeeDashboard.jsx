import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Navigate, useNavigate } from 'react-router-dom';
import { API } from '../config';
import { useToast } from '../Toast';
import { isBlank } from '../validation';
import PortalLayout from '../components/PortalLayout';
import EmployeeDocumentsPanel, { getEmployeeIssuedDocs } from '../components/EmployeeDocumentsPanel';
import DailyWorkReportPanel from '../components/DailyWorkReportPanel';
import { usePortalStore, clearPortalSession, getSessionUser } from '../data/portalStore';

const EmployeeDashboard = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { store, updateStore, addAuditLog, syncFromBackend } = usePortalStore();
  const session = getSessionUser();
  const empId = localStorage.getItem('internId') || session.userId || 'EMP-2026-0004';
  const authed =
    session.role === 'employee' ||
    session.role === 'team-leader' ||
    session.role === 'super-admin' ||
    !!localStorage.getItem('internId');

  const [tab, setTab] = useState('Teams');
  const [search, setSearch] = useState('');

  // Attendance state
  const [attMode, setAttMode] = useState('Hybrid');
  const [standup, setStandup] = useState('');
  const [leaveForm, setLeaveForm] = useState({ fromDate: '', toDate: '', type: 'Casual Leave', reason: '' });

  // Submission state
  const [subForm, setSubForm] = useState({ projectId: '', taskId: '', title: '', link: '', notes: '' });

  useEffect(() => {
    if (authed) syncFromBackend();
  }, [authed, syncFromBackend]);

  if (!authed) return <Navigate to="/login" replace />;

  const { applications, teams, projects, tasks, submissions, meetings, attendance, leaveRequests, documents, notifications } = store;
  const approvedStaff = applications.filter((a) => a.status === 'approved' && a.internId);
  const staffMap = new Map(approvedStaff.map((s) => [s.internId, s]));
  const me = staffMap.get(empId) || {
    name: session.name || 'Priya Nair',
    internId: empId,
    role: 'Full Stack Developer',
    email: session.email || 'priya@gspl.in',
  };

  const myTeams = teams.filter((t) => t.members.includes(empId));
  const myTeamIds = myTeams.map((t) => t._id);
  const myTasks = tasks.filter((t) => t.internId === empId);
  const myProjectIds = new Set([
    ...myTasks.map((t) => t.projectId).filter(Boolean),
    ...projects.filter((p) => myTeamIds.includes(p.teamId)).map((p) => p._id),
  ]);
  const myProjects = projects.filter((p) => myProjectIds.has(p._id));
  const mySubmissions = submissions.filter((s) => s.internId === empId);
  const myAttendance = attendance.filter((a) => a.internId === empId);
  const myLeaves = leaveRequests.filter((l) => l.internId === empId);
  const myIssuedDocs = getEmployeeIssuedDocs(documents, empId, me.email);

  const today = new Date().toISOString().slice(0, 10);
  const todayAtt = myAttendance.find((a) => a.date === today);

  const now = new Date();
  const isOverdue = (d) => d && new Date(d) < now;
  const deadlines = myTasks
    .filter((t) => t.status !== 'done' && t.dueDate)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

  const q = search.trim().toLowerCase();
  const matches = (...fields) => !q || fields.some((f) => String(f || '').toLowerCase().includes(q));

  const logout = () => {
    clearPortalSession();
    navigate('/login');
  };

  const updateTaskStatus = async (taskId, status) => {
    try {
      await axios.patch(`${API}/api/tasks/${taskId}`, { status }, { timeout: 2500 });
    } catch {
      // Offline mode uses local store
    }
    updateStore((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t._id === taskId ? { ...t, status } : t)),
    }));
    toast.success(status === 'done' ? 'Task marked done!' : 'Task status updated.');
  };

  const clockIn = () => {
    const timeStr = new Date().toTimeString().slice(0, 5);
    if (todayAtt) {
      toast.info('Attendance is already marked for today.');
      return;
    }
    const rec = {
      _id: `att-${Date.now()}`,
      internId: empId,
      internName: me.name,
      date: today,
      clockIn: timeStr,
      clockOut: '',
      mode: attMode,
      status: 'Present',
      standup: standup.trim() || 'Started daily work sprint.',
      hours: 0,
    };
    updateStore((prev) => ({ ...prev, attendance: [rec, ...prev.attendance] }));
    addAuditLog({
      actor: me.name,
      role: 'employee',
      module: 'Attendance',
      action: `Marked Present (${attMode}) at ${timeStr}`,
      target: today,
    });
    setStandup('');
    toast.success(`Marked Present at ${timeStr} (${attMode}).`);
  };

  const clockOut = () => {
    if (!todayAtt || todayAtt.clockOut) return;
    const timeStr = new Date().toTimeString().slice(0, 5);
    const [inH, inM] = todayAtt.clockIn.split(':').map(Number);
    const [outH, outM] = timeStr.split(':').map(Number);
    const hours = Math.max(0.5, Number((((outH * 60 + outM) - (inH * 60 + inM)) / 60).toFixed(2)));
    updateStore((prev) => ({
      ...prev,
      attendance: prev.attendance.map((a) =>
        a._id === todayAtt._id ? { ...a, clockOut: timeStr, hours } : a
      ),
    }));
    addAuditLog({
      actor: me.name,
      role: 'employee',
      module: 'Attendance',
      action: `Checked out at ${timeStr} (${hours}h)`,
      target: today,
    });
    toast.success(`Checked out at ${timeStr} (${hours} hrs logged).`);
  };

  const submitLeave = (e) => {
    e.preventDefault();
    if (isBlank(leaveForm.fromDate) || isBlank(leaveForm.reason)) {
      toast.error('Please pick a date and explain the leave reason.');
      return;
    }
    const req = {
      _id: `lv-${Date.now()}`,
      internId: empId,
      internName: me.name,
      fromDate: leaveForm.fromDate,
      toDate: leaveForm.toDate || leaveForm.fromDate,
      type: leaveForm.type,
      reason: leaveForm.reason,
      status: 'Pending',
    };
    updateStore((prev) => ({ ...prev, leaveRequests: [req, ...prev.leaveRequests] }));
    setLeaveForm({ fromDate: '', toDate: '', type: 'Casual Leave', reason: '' });
    toast.success('Leave / regularization request submitted to HR.');
  };

  const submitWork = (e) => {
    e.preventDefault();
    if (isBlank(subForm.title) || isBlank(subForm.link)) {
      toast.error('Deliverable title and URL link are required.');
      return;
    }
    const newSub = {
      _id: `sub-${Date.now()}`,
      taskId: subForm.taskId,
      projectId: subForm.projectId,
      internId: empId,
      internName: me.name,
      title: subForm.title,
      link: subForm.link,
      notes: subForm.notes,
      submittedAt: new Date().toISOString(),
      status: 'pending',
      feedback: '',
    };
    updateStore((prev) => ({ ...prev, submissions: [newSub, ...prev.submissions] }));
    addAuditLog({
      actor: me.name,
      role: 'employee',
      module: 'Submissions',
      action: `Submitted deliverable “${subForm.title}”`,
      target: me.role,
    });
    setSubForm({ projectId: '', taskId: '', title: '', link: '', notes: '' });
    toast.success('Deliverable submitted to your Team Leader.');
  };

  const TABS = [
    { key: 'Teams', icon: 'groups', sub: 'Your Team Leader, fellow teammates, and scheduled team meetings.' },
    { key: 'Tasks', icon: 'assignment', badge: deadlines.length, sub: 'Assigned projects, task board, and upcoming deadlines.' },
    { key: 'Daily Report', icon: 'edit_note', sub: 'Share what you are going to work on today directly with Super Admin.' },
    { key: 'Submissions', icon: 'upload_file', sub: 'Submit work deliverables and track Team Leader review feedback.' },
    { key: 'Attendance', icon: 'schedule', sub: 'Daily check-in/out, work mode, attendance history, and leave requests.' },
    { key: 'Documents', icon: 'description', badge: myIssuedDocs.length, sub: 'View and download your official Offer Letter & Certificate of Appreciation.' },
  ];

  const stats = [
    { label: 'Assigned Projects', value: myProjects.length, icon: 'folder_open', onClick: () => setTab('Tasks') },
    { label: 'Open Deadlines', value: deadlines.length, icon: 'schedule', onClick: () => setTab('Tasks') },
    { label: 'Submissions', value: mySubmissions.length, icon: 'upload_file', onClick: () => setTab('Submissions') },
    { label: 'Attendance Status', value: todayAtt ? (todayAtt.clockOut ? 'Completed' : 'Present') : 'Not Marked', icon: 'fingerprint', onClick: () => setTab('Attendance') },
  ];

  return (
    <PortalLayout
      role="employee"
      roleLabel="Employee Portal"
      roleIcon="badge"
      tabs={TABS}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={logout}
      userName={me.name}
      userId={me.internId}
      badgeText={`${me.role} · ${me.internId}`}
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
        label: todayAtt ? (todayAtt.clockOut ? 'Attendance Logged' : 'Check Out') : 'Mark Attendance',
        icon: 'fingerprint',
        onClick: () => {
          if (!todayAtt) clockIn();
          else if (!todayAtt.clockOut) clockOut();
          else setTab('Attendance');
        },
      }}
      stats={stats}
    >
      {tab === 'Teams' && (
        <div className="two-col-equal">
          <section className="panel">
            <h3>My Team &amp; Team Leader</h3>
            {myTeams.length === 0 ? (
              <p className="muted">No team assigned yet.</p>
            ) : (
              myTeams.map((tm) => {
                const leader = staffMap.get(tm.leaderId);
                const vice = staffMap.get(tm.viceLeaderId);
                return (
                  <div className="team-block" key={tm._id}>
                    <div className="mini-card-head">
                      <strong>{tm.name}</strong>
                      <span className="leader-badge">
                        <span className="material-symbols-outlined">military_tech</span>
                        TL: {leader ? leader.name : 'Unassigned'}
                      </span>
                    </div>
                    <p className="muted small" style={{ marginTop: 6 }}>{tm.description}</p>
                    {leader && (
                      <div className="muted small" style={{ marginTop: 4 }}>
                        Leader Contact: {leader.email}
                        {vice ? ` · Vice Leader: ${vice.name}` : ''}
                      </div>
                    )}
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
                    </div>
                  </div>
                );
              })
            )}
          </section>

          <section className="panel">
            <h3>Upcoming Team &amp; Role Meetings</h3>
            <div className="card-list">
              {meetings
                .filter((m) => m.status !== 'completed')
                .map((m) => (
                  <div className="mini-card column" key={m._id}>
                    <div className="mini-card-head">
                      <strong>{m.title}</strong>
                      <span className="leader-badge">{m.requirementTag || m.type || 'Meeting'}</span>
                    </div>
                    <div className="muted small">{new Date(m.scheduledAt).toLocaleString()}</div>
                    {m.link && (
                      <div className="meeting-actions">
                        <a className="btn-mini meet-btn" href={m.link} target="_blank" rel="noreferrer">
                          <span className="material-symbols-outlined">videocam</span>Join Meet
                        </a>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'Tasks' && (
        <div>
          <div className="two-col-equal" style={{ marginBottom: 20 }}>
            <section className="panel" style={{ marginBottom: 0 }}>
              <h3>Projects Assigned to Me ({myProjects.length})</h3>
              <div className="card-list">
                {myProjects.map((p) => {
                  const pTasks = myTasks.filter((t) => t.projectId === p._id);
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

            <section className="panel" style={{ marginBottom: 0 }}>
              <h3>Upcoming Deadlines ({deadlines.length})</h3>
              {deadlines.length === 0 ? (
                <p className="muted">All tasks completed — no pending deadlines!</p>
              ) : (
                <div className="card-list">
                  {deadlines.map((t) => {
                    const overdue = isOverdue(t.dueDate);
                    return (
                      <div className={`mini-card ${overdue ? 'overdue' : ''}`} key={t._id}>
                        <div>
                          <strong>{t.title}</strong>
                          <div className="muted small">Priority: {t.priority || 'Medium'}</div>
                        </div>
                        <span className="due-tag">
                          {overdue ? 'OVERDUE · ' : 'Due '}
                          {new Date(t.dueDate).toLocaleDateString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="panel">
            <h3>My Task Board</h3>
            <div className="task-board">
              {[
                { key: 'todo', label: 'To Do' },
                { key: 'in-progress', label: 'In Progress' },
                { key: 'done', label: 'Completed' },
              ].map((col) => {
                const colTasks = myTasks.filter((t) => t.status === col.key && matches(t.title, t.description));
                return (
                  <div className="task-col" key={col.key}>
                    <h4 style={{ marginBottom: 10 }}>{col.label} ({colTasks.length})</h4>
                    {colTasks.length === 0 && <p className="muted small">Empty</p>}
                    {colTasks.map((t) => (
                      <div className="task-item" key={t._id}>
                        <strong>{t.title}</strong>
                        {t.description && <div className="muted small">{t.description}</div>}
                        {t.dueDate && (
                          <div className="due-tag" style={{ marginTop: 4 }}>
                            Due {new Date(t.dueDate).toLocaleDateString()}
                          </div>
                        )}
                        <div className="row-actions" style={{ marginTop: 8 }}>
                          {col.key !== 'in-progress' && (
                            <button type="button" className="btn-mini" onClick={() => updateTaskStatus(t._id, 'in-progress')}>
                              In Progress
                            </button>
                          )}
                          {col.key !== 'done' && (
                            <button type="button" className="btn-mini approve" onClick={() => updateTaskStatus(t._id, 'done')}>
                              Mark Done
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === 'Submissions' && (
        <div className="two-col">
          <section className="panel">
            <h3>Submit Deliverable</h3>
            <form onSubmit={submitWork}>
              <select
                value={subForm.projectId}
                onChange={(e) => setSubForm({ ...subForm, projectId: e.target.value })}
              >
                <option value="">Select Project</option>
                {myProjects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
              <select
                value={subForm.taskId}
                onChange={(e) => setSubForm({ ...subForm, taskId: e.target.value })}
              >
                <option value="">Link Task (optional)</option>
                {myTasks.map((t) => <option key={t._id} value={t._id}>{t.title}</option>)}
              </select>
              <input
                placeholder="Deliverable Title *"
                value={subForm.title}
                onChange={(e) => setSubForm({ ...subForm, title: e.target.value })}
                required
              />
              <input
                type="url"
                placeholder="GitHub PR / Figma / Live Link *"
                value={subForm.link}
                onChange={(e) => setSubForm({ ...subForm, link: e.target.value })}
                required
              />
              <textarea
                placeholder="Implementation notes for your Team Leader..."
                value={subForm.notes}
                onChange={(e) => setSubForm({ ...subForm, notes: e.target.value })}
              />
              <button type="submit">
                <span className="material-symbols-outlined">cloud_upload</span>
                Submit for Review
              </button>
            </form>
          </section>

          <section className="panel">
            <h3>My Submissions ({mySubmissions.length})</h3>
            {mySubmissions.length === 0 ? (
              <p className="muted">You haven’t submitted any deliverables yet.</p>
            ) : (
              <div className="card-list">
                {mySubmissions.map((s) => (
                  <div className="mini-card column" key={s._id}>
                    <div className="mini-card-head">
                      <strong>{s.title}</strong>
                      <span
                        className="status-pill"
                        style={{
                          background:
                            s.status === 'approved' ? '#2f9e5b' : s.status === 'changes-requested' ? '#b53b2f' : '#b5852f',
                        }}
                      >
                        {s.status}
                      </span>
                    </div>
                    <div className="muted small">{new Date(s.submittedAt).toLocaleString()}</div>
                    <p className="muted small" style={{ marginTop: 6 }}>{s.notes}</p>
                    {s.feedback && (
                      <div className="req-box" style={{ marginTop: 8 }}>
                        <strong>TL Feedback:</strong> {s.feedback}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'Attendance' && (
        <div>
          <div className="attendance-grid" style={{ marginBottom: 20 }}>
            <div className="attendance-side-stack">
              <section className="panel" style={{ marginBottom: 0 }}>
                <h3>Today’s Attendance ({today})</h3>
                <div className="attendance-clock-card">
                  <div className="mini-card-head">
                    <div>
                      <strong>
                        {todayAtt
                          ? todayAtt.clockOut
                            ? 'Shift Completed'
                            : 'Checked In · Present'
                          : 'Attendance Pending'}
                      </strong>
                      <div className="muted small" style={{ marginTop: 2 }}>
                        {todayAtt
                          ? `Check-In: ${todayAtt.clockIn}${todayAtt.clockOut ? ` · Check-Out: ${todayAtt.clockOut} (${todayAtt.hours}h)` : ''}`
                          : 'Choose your work mode and standup note to mark present.'}
                      </div>
                    </div>
                    <span
                      className="status-pill"
                      style={{ background: todayAtt ? '#2f9e5b' : '#b5852f' }}
                    >
                      {todayAtt ? todayAtt.mode : 'Not Marked'}
                    </span>
                  </div>

                  {!todayAtt && (
                    <div className="attendance-form-stack">
                      <div className="form-field">
                        <label>Work Mode</label>
                        <div className="work-mode-pills">
                          {[
                            { value: 'On-Site', label: 'On-Site', icon: 'apartment' },
                            { value: 'Hybrid', label: 'Hybrid', icon: 'sync_alt' },
                            { value: 'Remote', label: 'Remote', icon: 'home_work' },
                          ].map((m) => (
                            <button
                              key={m.value}
                              type="button"
                              className={`work-mode-btn ${attMode === m.value ? 'active' : ''}`}
                              onClick={() => setAttMode(m.value)}
                            >
                              <span className="material-symbols-outlined">{m.icon}</span>
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="form-field">
                        <label htmlFor="att-standup">Today’s Standup Plan</label>
                        <textarea
                          id="att-standup"
                          rows={2}
                          placeholder="What are you working on today?"
                          value={standup}
                          onChange={(e) => setStandup(e.target.value)}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ width: '100%', justifyContent: 'center' }}
                        onClick={clockIn}
                      >
                        <span className="material-symbols-outlined">how_to_reg</span>
                        Mark Present (Check In)
                      </button>
                    </div>
                  )}

                  {todayAtt && !todayAtt.clockOut && (
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ width: '100%', justifyContent: 'center' }}
                      onClick={clockOut}
                    >
                      <span className="material-symbols-outlined">logout</span>
                      Check Out &amp; Log Hours
                    </button>
                  )}
                </div>
              </section>

              <section className="panel" style={{ marginBottom: 0 }}>
                <h3>Request Leave / Regularization</h3>
                <form className="attendance-form-stack" onSubmit={submitLeave}>
                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="leave-from">From Date <span className="req">*</span></label>
                      <input
                        id="leave-from"
                        type="date"
                        value={leaveForm.fromDate}
                        onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="leave-to">To Date</label>
                      <input
                        id="leave-to"
                        type="date"
                        value={leaveForm.toDate}
                        onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="form-field">
                    <label htmlFor="leave-type">Request Type</label>
                    <select
                      id="leave-type"
                      value={leaveForm.type}
                      onChange={(e) => setLeaveForm({ ...leaveForm, type: e.target.value })}
                    >
                      <option value="Casual Leave">Casual Leave</option>
                      <option value="Sick Leave">Sick Leave</option>
                      <option value="Academic Exam Leave">Academic Exam Leave</option>
                      <option value="Attendance Regularization">Attendance Regularization</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="leave-reason">Reason <span className="req">*</span></label>
                    <textarea
                      id="leave-reason"
                      rows={3}
                      placeholder="Briefly explain the leave or regularization reason..."
                      value={leaveForm.reason}
                      onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                      required
                    />
                  </div>
                  <button type="submit">
                    <span className="material-symbols-outlined">send</span>
                    Submit Leave Request
                  </button>
                </form>
              </section>
            </div>

            <section className="panel" style={{ marginBottom: 0 }}>
              <h3>Attendance History &amp; Leave Status</h3>
              <div className="table-container">
                <table className="applications-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Mode</th>
                      <th>In / Out</th>
                      <th>Hours</th>
                      <th>Standup</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myAttendance.map((a) => (
                      <tr key={a._id}>
                        <td><strong>{a.date}</strong></td>
                        <td>{a.mode}</td>
                        <td>{a.clockIn} – {a.clockOut || 'Active'}</td>
                        <td>{a.hours ? `${a.hours}h` : '—'}</td>
                        <td className="muted small">{a.standup}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {myLeaves.length > 0 && (
                <>
                  <h4 style={{ marginTop: 18 }}>My Leave Requests</h4>
                  <div className="card-list">
                    {myLeaves.map((lv) => (
                      <div className="mini-card" key={lv._id}>
                        <div>
                          <strong>{lv.type}</strong>
                          <div className="muted small">{lv.fromDate} to {lv.toDate} · {lv.reason}</div>
                        </div>
                        <span
                          className="status-pill"
                          style={{ background: lv.status === 'Approved' ? '#2f9e5b' : lv.status === 'Rejected' ? '#b53b2f' : '#b5852f' }}
                        >
                          {lv.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      )}

      {tab === 'Daily Report' && (
        <DailyWorkReportPanel
          store={store}
          updateStore={updateStore}
          addAuditLog={addAuditLog}
          employee={me}
          portalRole="employee"
          searchQuery={search}
        />
      )}

      {tab === 'Documents' && (
        <EmployeeDocumentsPanel
          documents={documents}
          employeeId={empId}
          employeeEmail={me.email}
          employeeName={me.name}
        />
      )}
    </PortalLayout>
  );
};

export default EmployeeDashboard;
