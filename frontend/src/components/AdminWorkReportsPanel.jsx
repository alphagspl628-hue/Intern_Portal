import React, { useState } from 'react';
import axios from 'axios';
import { API } from '../config';
import { useToast } from '../Toast';

const PORTAL_ROLE_LABELS = {
  employee: 'Employee',
  'team-leader': 'Team Leader',
  hr: 'HR',
  it: 'IT',
};

const AdminWorkReportsPanel = ({
  store,
  updateStore,
  addAuditLog,
  actorName = 'Super Admin',
  searchQuery = '',
}) => {
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const { workReports = [], applications = [] } = store;

  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'today' | 'reviewed'
  const [roleFilter, setRoleFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [feedbackDraft, setFeedbackDraft] = useState({});

  const approvedStaff = applications.filter((a) => a.status === 'approved' && a.internId);
  const todayReports = workReports.filter((r) => r.reportDate === today);
  const submittedTodayIds = new Set(todayReports.map((r) => r.employeeId));
  const pendingReviewCount = workReports.filter((r) => r.status !== 'Reviewed').length;

  const q = searchQuery.trim().toLowerCase();
  const filteredReports = workReports.filter((r) => {
    if (statusFilter === 'pending' && r.status === 'Reviewed') return false;
    if (statusFilter === 'reviewed' && r.status !== 'Reviewed') return false;
    if (statusFilter === 'today' && r.reportDate !== today) return false;
    if (roleFilter !== 'all' && (r.portalRole || 'employee') !== roleFilter) return false;
    if (dateFilter && r.reportDate !== dateFilter) return false;
    if (
      q &&
      ![
        r.employeeName,
        r.employeeId,
        r.role,
        r.portalRole,
        r.teamName,
        r.projectName,
        r.todayPlan,
        r.yesterdayCompleted,
        r.blockers,
        r.adminFeedback,
        r.reportDate,
      ].some((f) => String(f || '').toLowerCase().includes(q))
    ) {
      return false;
    }
    return true;
  });

  const markReviewed = async (rep) => {
    const remark = (feedbackDraft[rep._id] ?? rep.adminFeedback ?? '').trim();
    const nowIso = new Date().toISOString();
    const patch = {
      status: 'Reviewed',
      adminFeedback: remark,
      reviewedBy: actorName,
      reviewedAt: nowIso,
    };

    try {
      await axios.patch(`${API}/api/work-reports/${rep._id}`, patch, { timeout: 3000 });
    } catch {
      // Local store remains authoritative in offline/demo mode
    }

    updateStore((prev) => ({
      ...prev,
      workReports: (prev.workReports || []).map((r) =>
        r._id === rep._id ? { ...r, ...patch } : r
      ),
    }));

    addAuditLog({
      actor: actorName,
      role: 'super-admin',
      module: 'Work Reports',
      action: `Reviewed work report for ${rep.reportDate}`,
      target: `${rep.employeeName} (${rep.employeeId})`,
      severity: 'success',
    });

    toast.success(`Marked ${rep.employeeName}'s report as Received & Reviewed.`);
  };

  const exportCSV = () => {
    const header =
      'Date,Employee Name,Employee ID,Role,Portal Access,Team,Project,Work Mode,Planned Hours,Today Plan,Completed Earlier,Blockers,Status,Admin Feedback\n';
    const esc = (v) => `"${String(v || '').replace(/"/g, '""').replace(/\r?\n/g, ' | ')}"`;
    const rows = filteredReports.map((r) =>
      [
        esc(r.reportDate),
        esc(r.employeeName),
        esc(r.employeeId),
        esc(r.role),
        esc(r.portalRole || 'employee'),
        esc(r.teamName),
        esc(r.projectName),
        esc(r.workMode),
        r.plannedHours || 8,
        esc(r.todayPlan),
        esc(r.yesterdayCompleted),
        esc(r.blockers),
        esc(r.status),
        esc(r.adminFeedback),
      ].join(',')
    );
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gspl-work-reports-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Work reports CSV exported.');
  };

  return (
    <div>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Today&apos;s Team Reporting Pulse ({today})</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              {todayReports.length} report{todayReports.length === 1 ? '' : 's'} received today ·{' '}
              {pendingReviewCount} awaiting review across all dates
            </p>
          </div>
          <button type="button" className="btn-mini approve" onClick={exportCSV}>
            <span className="material-symbols-outlined">download</span>
            Export CSV
          </button>
        </div>

        {approvedStaff.length > 0 && (
          <div className="member-chips">
            {approvedStaff.map((s) => {
              const submitted = submittedTodayIds.has(s.internId);
              return (
                <span
                  key={s.internId}
                  className="member-chip"
                  style={
                    submitted
                      ? { background: '#e7f6ec', color: '#1e6e3c', borderColor: '#b7e3c7' }
                      : { background: '#faf6ef', color: '#8f651d', borderColor: '#eadbc0' }
                  }
                >
                  {submitted ? '✓' : '•'} {s.name} ({s.internId})
                </span>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Incoming Employee Work Reports ({filteredReports.length})</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              Daily work plans submitted by Employees, Team Leaders, HR, and IT staff.
            </p>
          </div>

          <div className="row-actions" style={{ flexWrap: 'wrap' }}>
            <div className="filter-pills">
              {[
                { key: 'all', label: `All (${workReports.length})` },
                { key: 'pending', label: `Pending Review (${pendingReviewCount})` },
                { key: 'today', label: `Today (${todayReports.length})` },
                { key: 'reviewed', label: 'Reviewed' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`btn-mini ${statusFilter === f.key ? 'approve' : ''}`}
                  onClick={() => setStatusFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              style={{ marginBottom: 0, width: 'auto', minWidth: 140 }}
              aria-label="Filter by portal role"
            >
              <option value="all">All Roles</option>
              <option value="employee">Employee</option>
              <option value="team-leader">Team Leader</option>
              <option value="hr">HR</option>
              <option value="it">IT</option>
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              style={{ marginBottom: 0, width: 'auto' }}
              aria-label="Filter by report date"
            />
            {dateFilter && (
              <button type="button" className="btn-mini" onClick={() => setDateFilter('')}>
                Clear Date
              </button>
            )}
          </div>
        </div>

        <div className="card-list">
          {filteredReports.length === 0 ? (
            <p className="muted">No work reports match your current filters.</p>
          ) : (
            filteredReports.map((rep) => {
              const isReviewed = rep.status === 'Reviewed';
              const roleBadge = PORTAL_ROLE_LABELS[rep.portalRole] || rep.portalRole || 'Employee';
              return (
                <div className="mini-card column" key={rep._id}>
                  <div className="mini-card-head">
                    <div>
                      <strong>{rep.employeeName}</strong>{' '}
                      <span className="muted small">({rep.employeeId})</span>
                      <div className="muted small" style={{ marginTop: 2 }}>
                        {rep.role} · {roleBadge} · {rep.teamName || 'General Staff'} ·{' '}
                        <strong>{rep.reportDate}</strong> · {rep.workMode || 'Hybrid'} ·{' '}
                        {rep.plannedHours || 8}h planned
                      </div>
                    </div>
                    <div className="row-actions">
                      {rep.projectName && (
                        <span className="member-chip">{rep.projectName}</span>
                      )}
                      <span
                        className="status-pill"
                        style={{ background: isReviewed ? '#2f9e5b' : '#2f6fb5' }}
                      >
                        {isReviewed ? 'Reviewed' : 'New Report'}
                      </span>
                    </div>
                  </div>

                  <div className="req-box" style={{ whiteSpace: 'pre-line', marginTop: 10 }}>
                    <strong>Today&apos;s Work Plan:</strong>
                    <div style={{ marginTop: 4 }}>{rep.todayPlan}</div>
                  </div>

                  {rep.yesterdayCompleted && (
                    <div className="muted small" style={{ marginTop: 8 }}>
                      <strong>Completed Earlier:</strong> {rep.yesterdayCompleted}
                    </div>
                  )}

                  {rep.blockers && (
                    <div
                      className="req-box"
                      style={{
                        marginTop: 8,
                        borderColor: '#f2c4bf',
                        background: '#fdf4f3',
                        color: '#9b2c23',
                      }}
                    >
                      <strong>Blocker / Support Needed:</strong> {rep.blockers}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      marginTop: 12,
                      alignItems: 'center',
                    }}
                  >
                    <input
                      placeholder="Add optional remark or acknowledgement for employee..."
                      value={feedbackDraft[rep._id] ?? rep.adminFeedback ?? ''}
                      onChange={(e) =>
                        setFeedbackDraft((prev) => ({ ...prev, [rep._id]: e.target.value }))
                      }
                      style={{ marginBottom: 0, flex: '1 1 260px', minWidth: 0 }}
                    />
                    <div className="row-actions" style={{ flexShrink: 0 }}>
                      <button
                        type="button"
                        className={`btn-mini ${isReviewed ? '' : 'approve'}`}
                        onClick={() => markReviewed(rep)}
                      >
                        <span className="material-symbols-outlined">done_all</span>
                        {isReviewed ? 'Update Remark' : 'Mark Received & Reviewed'}
                      </button>
                    </div>
                  </div>

                  <div className="muted small" style={{ marginTop: 8 }}>
                    Submitted {rep.submittedAt ? new Date(rep.submittedAt).toLocaleString() : 'recently'}
                    {isReviewed && rep.reviewedAt
                      ? ` · Reviewed by ${rep.reviewedBy || 'Super Admin'} at ${new Date(rep.reviewedAt).toLocaleString()}`
                      : ''}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};

export default AdminWorkReportsPanel;
