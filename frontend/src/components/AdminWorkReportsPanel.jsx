import React, { useMemo, useState } from 'react';
import axios from 'axios';
import { API } from '../config';
import { useToast } from '../Toast';

const PORTAL_ROLE_LABELS = {
  employee: 'Employee',
  'team-leader': 'Team Leader',
  hr: 'HR',
  it: 'IT',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatMonthLabel(year, monthIndex) {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function formatReadableDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function buildCalendarDays(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = firstDay.getDay(); // 0 (Sun) - 6 (Sat)
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(year, monthIndex, 1 - startOffset + i);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    cells.push({
      iso: `${yyyy}-${mm}-${dd}`,
      dayNum: dt.getDate(),
      isCurrentMonth: dt.getMonth() === monthIndex,
    });
  }
  return cells;
}

const AdminWorkReportsPanel = ({
  store,
  updateStore,
  addAuditLog,
  actorName = 'Super Admin',
  searchQuery = '',
}) => {
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const [todayY, todayM] = today.split('-').map(Number);

  const { workReports = [], applications = [] } = store;

  // 'received' = shows all marked-received reports in the Received section
  // 'date' = shows all reports (received + incoming) for the selected calendar date
  const [rightViewMode, setRightViewMode] = useState('received');
  const [selectedDate, setSelectedDate] = useState(today);
  const [calYear, setCalYear] = useState(todayY);
  const [calMonth, setCalMonth] = useState(todayM - 1);
  const [roleFilter, setRoleFilter] = useState('all');
  const [feedbackDraft, setFeedbackDraft] = useState({});

  const approvedStaff = applications.filter((a) => a.status === 'approved' && a.internId);
  const todayReports = workReports.filter((r) => r.reportDate === today);
  const submittedTodayIds = new Set(todayReports.map((r) => r.employeeId));

  const q = searchQuery.trim().toLowerCase();
  const matchesFilters = (r) => {
    if (roleFilter !== 'all' && (r.portalRole || 'employee') !== roleFilter) return false;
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
  };

  // Incoming queue: strictly unreviewed reports; marking moves them out into Received
  const incomingReports = workReports.filter((r) => r.status !== 'Reviewed' && matchesFilters(r));
  const allReceivedReports = workReports.filter((r) => r.status === 'Reviewed' && matchesFilters(r));
  const dayReports = workReports.filter(
    (r) => r.reportDate === selectedDate && matchesFilters(r)
  );

  // Per-date counts for calendar indicators
  const reportsByDate = useMemo(() => {
    const map = new Map();
    workReports.forEach((r) => {
      if (!r.reportDate) return;
      const cur = map.get(r.reportDate) || { total: 0, pending: 0, reviewed: 0 };
      cur.total += 1;
      if (r.status === 'Reviewed') cur.reviewed += 1;
      else cur.pending += 1;
      map.set(r.reportDate, cur);
    });
    return map;
  }, [workReports]);

  const calendarCells = useMemo(() => buildCalendarDays(calYear, calMonth), [calYear, calMonth]);

  const goPrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const handlePickDate = (isoDate) => {
    setSelectedDate(isoDate);
    setRightViewMode('date');
    const [y, m] = isoDate.split('-').map(Number);
    if (y && m) {
      setCalYear(y);
      setCalMonth(m - 1);
    }
  };

  const handleJumpToday = () => {
    handlePickDate(today);
  };

  const markReceived = async (rep) => {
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
      action: `Marked work report as received (${rep.reportDate})`,
      target: `${rep.employeeName} (${rep.employeeId})`,
      severity: 'success',
    });

    toast.success(`${rep.employeeName}'s report moved to Received Section.`);
  };

  const exportCSV = () => {
    const source = rightViewMode === 'date' ? dayReports : [...incomingReports, ...allReceivedReports];
    const header =
      'Date,Employee Name,Employee ID,Role,Portal Access,Team,Project,Work Mode,Planned Hours,Today Plan,Completed Earlier,Blockers,Status,Admin Feedback\n';
    const esc = (v) => `"${String(v || '').replace(/"/g, '""').replace(/\r?\n/g, ' | ')}"`;
    const rows = source.map((r) =>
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
        esc(r.status === 'Reviewed' ? 'Received' : 'Pending'),
        esc(r.adminFeedback),
      ].join(',')
    );
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gspl-work-reports-${rightViewMode === 'date' ? selectedDate : today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Work reports CSV exported.');
  };

  const renderReportCard = (rep) => {
    const isReceived = rep.status === 'Reviewed';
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
            {rep.projectName && <span className="member-chip">{rep.projectName}</span>}
            <span
              className="status-pill"
              style={{ background: isReceived ? '#2f9e5b' : '#2f6fb5' }}
            >
              {isReceived ? 'Received' : 'New Report'}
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
            style={{ marginBottom: 0, flex: '1 1 240px', minWidth: 0 }}
          />
          <div className="row-actions" style={{ flexShrink: 0 }}>
            <button
              type="button"
              className={`btn-mini ${isReceived ? '' : 'approve'}`}
              onClick={() => markReceived(rep)}
            >
              <span className="material-symbols-outlined">done_all</span>
              {isReceived ? 'Update Remark' : 'Mark Received'}
            </button>
          </div>
        </div>

        <div className="muted small" style={{ marginTop: 8 }}>
          Submitted {rep.submittedAt ? new Date(rep.submittedAt).toLocaleString() : 'recently'}
          {isReceived && rep.reviewedAt
            ? ` · Received by ${rep.reviewedBy || 'Super Admin'} at ${new Date(rep.reviewedAt).toLocaleString()}`
            : ''}
        </div>
      </div>
    );
  };

  const displayedRightReports = rightViewMode === 'date' ? dayReports : allReceivedReports;

  return (
    <div>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Today&apos;s Team Reporting Pulse ({today})</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              {todayReports.length} report{todayReports.length === 1 ? '' : 's'} submitted today ·{' '}
              {incomingReports.length} waiting in Incoming · {allReceivedReports.length} moved to Received
            </p>
          </div>
          <div className="row-actions">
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
            <button type="button" className="btn-mini approve" onClick={exportCSV}>
              <span className="material-symbols-outlined">download</span>
              Export CSV
            </button>
          </div>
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

      {/* Section 1: Incoming Reports (moves out once marked received) */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Incoming Work Reports ({incomingReports.length})</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              New daily work plans awaiting acknowledgement — mark any report to move it to the Received section.
            </p>
          </div>
          {incomingReports.length > 0 && (
            <span className="status-pill" style={{ background: '#2f6fb5' }}>
              {incomingReports.length} Pending
            </span>
          )}
        </div>

        {incomingReports.length === 0 ? (
          <div
            className="req-box"
            style={{
              marginTop: 0,
              borderColor: '#b7e3c7',
              background: '#f2fbf5',
              color: '#1e5b34',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              check_circle
            </span>
            All incoming employee work reports have been marked received. View them below or pick any date on the calendar.
          </div>
        ) : (
          <div className="card-list">{incomingReports.map(renderReportCard)}</div>
        )}
      </section>

      {/* Section 2: Work Report Calendar + Received Section */}
      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Work Report Calendar</h3>
              <p className="muted small" style={{ marginTop: 4 }}>
                Pick any date to view all employee reports for that day.
              </p>
            </div>
            <button type="button" className="btn-mini" onClick={handleJumpToday}>
              Today
            </button>
          </div>

          <div className="wr-calendar-nav">
            <button
              type="button"
              className="btn-mini"
              onClick={goPrevMonth}
              aria-label="Previous Month"
            >
              <span className="material-symbols-outlined">chevron_left</span>
            </button>
            <span className="wr-calendar-month">{formatMonthLabel(calYear, calMonth)}</span>
            <button
              type="button"
              className="btn-mini"
              onClick={goNextMonth}
              aria-label="Next Month"
            >
              <span className="material-symbols-outlined">chevron_right</span>
            </button>
          </div>

          <div className="wr-calendar-weekdays">
            {WEEKDAYS.map((wd) => (
              <div className="wr-calendar-weekday" key={wd}>
                {wd}
              </div>
            ))}
          </div>

          <div className="wr-calendar-grid">
            {calendarCells.map((cell) => {
              const info = reportsByDate.get(cell.iso);
              const isSelected = rightViewMode === 'date' && selectedDate === cell.iso;
              const isTodayCell = cell.iso === today;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handlePickDate(cell.iso)}
                  className={`wr-cal-day ${cell.isCurrentMonth ? '' : 'is-outside'} ${
                    isTodayCell ? 'is-today' : ''
                  } ${isSelected ? 'is-selected' : ''}`}
                  title={
                    info
                      ? `${cell.iso}: ${info.total} report(s) (${info.reviewed} received, ${info.pending} pending)`
                      : `${cell.iso}: No reports`
                  }
                >
                  <span>{cell.dayNum}</span>
                  {info && (
                    <span className={`wr-cal-badge ${info.pending > 0 ? 'has-pending' : ''}`}>
                      {info.total}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="wr-cal-legend">
            <span>
              <span className="wr-cal-legend-dot" style={{ background: '#2f9e5b' }} />
              All Received
            </span>
            <span>
              <span className="wr-cal-legend-dot" style={{ background: '#2f6fb5' }} />
              Has Incoming
            </span>
            <span>
              <span className="wr-cal-legend-dot" style={{ background: '#ae2f34' }} />
              Selected Date
            </span>
          </div>

          <button
            type="button"
            className="btn-mini"
            style={{ width: '100%', marginTop: 14 }}
            onClick={() => setRightViewMode('received')}
          >
            <span className="material-symbols-outlined">inventory_2</span>
            Show All Received Reports ({allReceivedReports.length})
          </button>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                {rightViewMode === 'date'
                  ? `Reports for ${formatReadableDate(selectedDate)} (${dayReports.length})`
                  : `Received Work Reports (${allReceivedReports.length})`}
              </h3>
              <p className="muted small" style={{ marginTop: 4 }}>
                {rightViewMode === 'date'
                  ? `Showing all reports submitted for ${selectedDate} (both received and pending).`
                  : 'All work reports marked as received from Incoming.'}
              </p>
            </div>

            <div className="filter-pills">
              <button
                type="button"
                className={`btn-mini ${rightViewMode === 'received' ? 'approve' : ''}`}
                onClick={() => setRightViewMode('received')}
              >
                Received Section ({allReceivedReports.length})
              </button>
              <button
                type="button"
                className={`btn-mini ${rightViewMode === 'date' ? 'approve' : ''}`}
                onClick={() => setRightViewMode('date')}
              >
                Day: {selectedDate} ({dayReports.length})
              </button>
            </div>
          </div>

          <div className="card-list">
            {displayedRightReports.length === 0 ? (
              <p className="muted">
                {rightViewMode === 'date'
                  ? `No employee work reports were submitted for ${selectedDate}.`
                  : 'No work reports have been marked received yet. Mark an incoming report above to move it here.'}
              </p>
            ) : (
              displayedRightReports.map(renderReportCard)
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default AdminWorkReportsPanel;
