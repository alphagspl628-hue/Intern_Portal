import React, { useState } from 'react';
import axios from 'axios';
import { API } from '../config';
import { useToast } from '../Toast';
import { isBlank } from '../validation';

const DailyWorkReportPanel = ({
  store,
  updateStore,
  addAuditLog,
  employee,
  portalRole = 'employee',
  searchQuery = '',
}) => {
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const { projects = [], tasks = [], teams = [], workReports = [] } = store;

  const empId = employee?.internId || '';
  const empName = employee?.name || 'GSPL Employee';
  const empEmail = employee?.email || '';
  const empRole = employee?.role || 'Staff Member';

  const myTeam = teams.find((t) => (t.members || []).includes(empId) || t.leaderId === empId);
  const myOpenTasks = tasks.filter((t) => t.internId === empId && t.status !== 'done');
  const myReports = (workReports || []).filter((r) => r.employeeId === empId);

  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    reportDate: today,
    workMode: 'Hybrid',
    projectId: '',
    plannedHours: '8',
    todayPlan: '',
    yesterdayCompleted: '',
    blockers: '',
  });

  const q = searchQuery.trim().toLowerCase();
  const visibleReports = myReports.filter(
    (r) =>
      !q ||
      [r.reportDate, r.projectName, r.todayPlan, r.yesterdayCompleted, r.blockers, r.adminFeedback, r.status].some(
        (f) => String(f || '').toLowerCase().includes(q)
      )
  );

  const resetForm = () => {
    setEditingId(null);
    setForm({
      reportDate: today,
      workMode: 'Hybrid',
      projectId: '',
      plannedHours: '8',
      todayPlan: '',
      yesterdayCompleted: '',
      blockers: '',
    });
  };

  const appendTaskToPlan = (taskTitle) => {
    setForm((prev) => {
      const current = prev.todayPlan.trim();
      const bullet = `- ${taskTitle}`;
      if (current.includes(taskTitle)) return prev;
      return {
        ...prev,
        todayPlan: current ? `${current}\n${bullet}` : bullet,
      };
    });
  };

  const startEdit = (rep) => {
    setEditingId(rep._id);
    setForm({
      reportDate: rep.reportDate || today,
      workMode: rep.workMode || 'Hybrid',
      projectId: rep.projectId || '',
      plannedHours: String(rep.plannedHours || '8'),
      todayPlan: rep.todayPlan || '',
      yesterdayCompleted: rep.yesterdayCompleted || '',
      blockers: rep.blockers || '',
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isBlank(form.todayPlan)) {
      toast.error("Please describe what you are going to work on today.");
      return;
    }

    const selectedProject = projects.find((p) => p._id === form.projectId);
    const projectName = selectedProject?.name || (form.projectId === 'general' ? 'General / Operations' : 'General');
    const hoursNum = Math.max(0.5, Math.min(24, Number(form.plannedHours) || 8));
    const nowIso = new Date().toISOString();

    setSubmitting(true);

    if (editingId) {
      const patch = {
        reportDate: form.reportDate || today,
        workMode: form.workMode,
        projectId: form.projectId,
        projectName,
        plannedHours: hoursNum,
        todayPlan: form.todayPlan.trim(),
        yesterdayCompleted: form.yesterdayCompleted.trim(),
        blockers: form.blockers.trim(),
        submittedAt: nowIso,
      };

      try {
        await axios.patch(`${API}/api/work-reports/${editingId}`, patch, { timeout: 3000 });
      } catch {
        // Offline / local store update handles demo resilience
      }

      updateStore((prev) => ({
        ...prev,
        workReports: (prev.workReports || []).map((r) =>
          r._id === editingId ? { ...r, ...patch } : r
        ),
      }));

      addAuditLog({
        actor: empName,
        role: portalRole,
        module: 'Work Reports',
        action: `Updated daily work report (${patch.reportDate})`,
        target: 'Super Admin',
      });

      setSubmitting(false);
      resetForm();
      toast.success('Work report updated for Super Admin.');
      return;
    }

    const newReport = {
      _id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      employeeId: empId,
      employeeName: empName,
      employeeEmail: empEmail,
      role: empRole,
      portalRole,
      teamName: myTeam?.name || 'General Staff',
      reportDate: form.reportDate || today,
      workMode: form.workMode,
      projectId: form.projectId,
      projectName,
      plannedHours: hoursNum,
      todayPlan: form.todayPlan.trim(),
      yesterdayCompleted: form.yesterdayCompleted.trim(),
      blockers: form.blockers.trim(),
      status: 'Submitted',
      adminFeedback: '',
      reviewedBy: '',
      reviewedAt: '',
      submittedAt: nowIso,
    };

    try {
      await axios.post(`${API}/api/work-reports`, newReport, { timeout: 3000 });
    } catch {
      // Offline / local store update handles demo resilience
    }

    updateStore((prev) => ({
      ...prev,
      workReports: [newReport, ...(prev.workReports || [])],
      notifications: [
        {
          _id: `notif-${Date.now()}`,
          title: `Daily Work Report from ${empName}`,
          detail: `${newReport.reportDate} · ${newReport.todayPlan.slice(0, 90)}${newReport.todayPlan.length > 90 ? '…' : ''}`,
          time: 'Just now',
          unread: true,
        },
        ...(prev.notifications || []),
      ],
    }));

    addAuditLog({
      actor: empName,
      role: portalRole,
      module: 'Work Reports',
      action: `Submitted daily work plan (${newReport.reportDate})`,
      target: 'Super Admin',
      severity: 'success',
    });

    setSubmitting(false);
    resetForm();
    toast.success("Daily work report sent to Super Admin.");
  };

  return (
    <div className="two-col-equal">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>{editingId ? 'Edit Daily Work Report' : "Submit Today's Work Report"}</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              Share what you are going to work on today — delivered directly to Super Admin.
            </p>
          </div>
          {editingId && (
            <button type="button" className="btn-mini" onClick={resetForm}>
              Cancel Edit
            </button>
          )}
        </div>

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="wr-date">Report Date <span className="req">*</span></label>
              <input
                id="wr-date"
                type="date"
                value={form.reportDate}
                onChange={(e) => setForm({ ...form, reportDate: e.target.value })}
                required
              />
            </div>
            <div className="form-field">
              <label htmlFor="wr-mode">Work Mode</label>
              <select
                id="wr-mode"
                value={form.workMode}
                onChange={(e) => setForm({ ...form, workMode: e.target.value })}
              >
                <option value="On-Site">On-Site</option>
                <option value="Hybrid">Hybrid</option>
                <option value="Remote">Remote</option>
              </select>
            </div>
          </div>

          <div className="form-row-wide">
            <div className="form-field">
              <label htmlFor="wr-project">Project / Focus Area</label>
              <select
                id="wr-project"
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
              >
                <option value="">General / Daily Operations</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="wr-hours">Planned Focus Hours</label>
              <input
                id="wr-hours"
                type="number"
                min="0.5"
                max="16"
                step="0.5"
                value={form.plannedHours}
                onChange={(e) => setForm({ ...form, plannedHours: e.target.value })}
              />
            </div>
          </div>

          {myOpenTasks.length > 0 && (
            <div>
              <div className="muted small" style={{ marginBottom: 6, fontWeight: 700 }}>
                Quick-add from your assigned open tasks:
              </div>
              <div className="member-chips">
                {myOpenTasks.slice(0, 6).map((t) => (
                  <button
                    key={t._id}
                    type="button"
                    className="btn-mini"
                    onClick={() => appendTaskToPlan(t.title)}
                    style={{ fontSize: '0.75rem', padding: '5px 10px' }}
                  >
                    + {t.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="form-field">
            <label htmlFor="wr-today">
              What are you going to do today? <span className="req">*</span>
            </label>
            <textarea
              id="wr-today"
              rows={4}
              style={{ minHeight: 112, lineHeight: 1.5 }}
              placeholder="List the tasks, deliverables, or meetings you plan to complete today (e.g. Finish attendance API integration, test edge-cases, push PR)..."
              value={form.todayPlan}
              onChange={(e) => setForm({ ...form, todayPlan: e.target.value })}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="wr-yesterday">Completed Yesterday / Ongoing Progress (optional)</label>
            <textarea
              id="wr-yesterday"
              rows={2}
              style={{ minHeight: 74, lineHeight: 1.5 }}
              placeholder="Briefly mention tasks completed yesterday or progress carried forward..."
              value={form.yesterdayCompleted}
              onChange={(e) => setForm({ ...form, yesterdayCompleted: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label htmlFor="wr-blockers">Blockers / Support Needed from Admin (optional)</label>
            <input
              id="wr-blockers"
              placeholder="e.g. Waiting for staging API credentials or design sign-off..."
              value={form.blockers}
              onChange={(e) => setForm({ ...form, blockers: e.target.value })}
            />
          </div>

          <button type="submit" disabled={submitting} style={{ marginTop: 4 }}>
            <span className="material-symbols-outlined">send</span>
            {submitting ? 'Sending...' : editingId ? 'Update Report' : 'Send Report to Admin'}
          </button>
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>My Submitted Work Reports ({visibleReports.length})</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              Track reports sent to Super Admin and check acknowledgements or remarks.
            </p>
          </div>
        </div>

        <div className="card-list">
          {visibleReports.length === 0 ? (
            <p className="muted">No work reports submitted yet. Send today&apos;s plan using the form.</p>
          ) : (
            visibleReports.map((r) => (
              <div className="mini-card column" key={r._id}>
                <div className="mini-card-head">
                  <div>
                    <strong>{r.reportDate}</strong>
                    <div className="muted small">
                      {r.projectName || 'General'} · {r.workMode} · {r.plannedHours || 8}h planned
                    </div>
                  </div>
                  <div className="row-actions">
                    <span
                      className="status-pill"
                      style={{ background: r.status === 'Reviewed' ? '#2f9e5b' : '#2f6fb5' }}
                    >
                      {r.status === 'Reviewed' ? 'Reviewed by Admin' : 'Sent to Admin'}
                    </span>
                    {r.status !== 'Reviewed' && (
                      <button type="button" className="btn-mini" onClick={() => startEdit(r)}>
                        <span className="material-symbols-outlined">edit</span>Edit
                      </button>
                    )}
                  </div>
                </div>

                <div className="req-box" style={{ whiteSpace: 'pre-line', marginTop: 8 }}>
                  <strong>Today&apos;s Plan:</strong>
                  <div style={{ marginTop: 4 }}>{r.todayPlan}</div>
                </div>

                {r.yesterdayCompleted && (
                  <div className="muted small" style={{ marginTop: 6 }}>
                    <strong>Completed Earlier:</strong> {r.yesterdayCompleted}
                  </div>
                )}

                {r.blockers && (
                  <div className="muted small" style={{ marginTop: 4, color: '#b53b2f', fontWeight: 600 }}>
                    <strong>Blockers:</strong> {r.blockers}
                  </div>
                )}

                {r.adminFeedback && (
                  <div
                    className="req-box"
                    style={{
                      marginTop: 8,
                      borderColor: '#b7e3c7',
                      background: '#f2fbf5',
                      color: '#1e5b34',
                    }}
                  >
                    <strong>Admin Remark{r.reviewedBy ? ` (${r.reviewedBy})` : ''}:</strong>{' '}
                    {r.adminFeedback}
                  </div>
                )}

                <div className="muted small" style={{ marginTop: 6 }}>
                  Submitted {r.submittedAt ? new Date(r.submittedAt).toLocaleString() : 'recently'}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

export default DailyWorkReportPanel;
