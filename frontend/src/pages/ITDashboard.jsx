import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useToast } from '../Toast';
import { isBlank } from '../validation';
import PortalLayout from '../components/PortalLayout';
import FutureWorkPanel from '../components/FutureWorkPanel';
import { usePortalStore, clearPortalSession, getSessionUser } from '../data/portalStore';

const IT_FUTURE = [
  {
    id: 'it-f1',
    title: 'Zero-Touch MDM Device Enrollment',
    description: 'Pre-configure laptops, security policies, and VPN profiles automatically before Day 1.',
    status: 'Beta Preview',
    quarter: 'Q3 2026',
    icon: 'devices',
  },
  {
    id: 'it-f2',
    title: 'SAML / OIDC Single Sign-On',
    description: 'Unified Google Workspace & GitHub Enterprise provisioning with automated offboarding.',
    status: 'Planned',
    quarter: 'Q3 2026',
    icon: 'passkey',
  },
  {
    id: 'it-f3',
    title: 'Automated Dependency & Vulnerability Scan',
    description: 'Continuous security alerts across internal portals and PocketBase/Node containers.',
    status: 'In Design',
    quarter: 'Q4 2026',
    icon: 'security',
  },
  {
    id: 'it-f4',
    title: 'QR Hardware Asset Inventory Tracker',
    description: 'Track laptops, monitors, and access cards with instant scan-to-assign & return.',
    status: 'Planned',
    quarter: 'Q4 2026',
    icon: 'qr_code_scanner',
  },
];

const ITDashboard = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { store, updateStore, addAuditLog, syncFromBackend } = usePortalStore();
  const session = getSessionUser();
  const authed = session.role === 'it' || session.role === 'super-admin';

  const [tab, setTab] = useState('Offer letter and Certificate');
  const [search, setSearch] = useState('');
  const [onbSubTab, setOnbSubTab] = useState('onboarding'); // 'onboarding' | 'termination' | 'maintenance'

  // Document generator modal
  const [docModal, setDocModal] = useState(false);
  const [docForm, setDocForm] = useState({
    type: 'Offer Letter',
    recipientId: '',
    stipend: '₹25,000 / month',
    startDate: new Date().toISOString().slice(0, 10),
  });
  const [previewDoc, setPreviewDoc] = useState(null);

  // Termination modal
  const [termTarget, setTermTarget] = useState(null);
  const [termReason, setTermReason] = useState('');
  const [termDate, setTermDate] = useState(new Date().toISOString().slice(0, 10));

  // Maintenance window form
  const [maintForm, setMaintForm] = useState({
    title: '',
    service: 'Portal Web & Auth Gateway',
    scheduledFor: '',
    impact: 'Low — 5 min window',
  });

  // Audit filter
  const [auditSeverity, setAuditSeverity] = useState('all');

  useEffect(() => {
    if (authed) syncFromBackend();
  }, [authed, syncFromBackend]);

  if (!authed) return <Navigate to="/login" replace />;

  const { applications, documents, onboardingRecords, systemServices, maintenanceWindows, auditLogs, notifications } = store;
  const approvedStaff = applications.filter((a) => a.status === 'approved' && a.internId);
  const staffMap = new Map(approvedStaff.map((s) => [s.internId, s]));

  const q = search.trim().toLowerCase();
  const matches = (...fields) => !q || fields.some((f) => String(f || '').toLowerCase().includes(q));

  const logout = () => {
    clearPortalSession();
    navigate('/login');
  };

  const generateDocument = (e) => {
    e.preventDefault();
    const staff = staffMap.get(docForm.recipientId);
    if (!staff) {
      toast.error('Please select an approved employee.');
      return;
    }
    const prefix = docForm.type === 'Offer Letter' ? 'GSPL-OL' : 'GSPL-CERT';
    const newDoc = {
      _id: `doc-${Date.now()}`,
      type: docForm.type,
      recipientId: staff.internId,
      recipientName: staff.name,
      recipientEmail: staff.email,
      role: staff.role,
      stipend: docForm.type === 'Certificate' ? 'Completion & Merit' : docForm.stipend,
      startDate: docForm.startDate,
      verificationCode: `${prefix}-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'Issued',
      adminSigned: true,
      issuedAt: new Date().toISOString(),
    };
    updateStore((prev) => ({ ...prev, documents: [newDoc, ...prev.documents] }));
    addAuditLog({
      actor: session.name || 'IT Operations',
      role: 'it',
      module: 'Offer Letter & Certificate',
      action: `Generated & Issued ${newDoc.type} (${newDoc.verificationCode})`,
      target: staff.name,
      severity: 'success',
    });
    setDocModal(false);
    toast.success(`${newDoc.type} issued for ${staff.name}.`);
  };

  const issueExistingDoc = (doc) => {
    updateStore((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d._id === doc._id ? { ...d, status: 'Issued', issuedAt: new Date().toISOString() } : d
      ),
    }));
    addAuditLog({
      actor: session.name || 'IT Operations',
      role: 'it',
      module: 'Offer Letter & Certificate',
      action: `Issued ${doc.type} (${doc.verificationCode})`,
      target: doc.recipientName,
      severity: 'success',
    });
    toast.success(`${doc.type} issued to ${doc.recipientName}.`);
  };

  const toggleOnboardingField = (recId, field) => {
    updateStore((prev) => ({
      ...prev,
      onboardingRecords: prev.onboardingRecords.map((r) => {
        if (r._id !== recId) return r;
        const updated = { ...r, [field]: !r[field] };
        const allDone =
          updated.emailProvisioned &&
          updated.repoAccess &&
          updated.vpnAndDevice &&
          updated.ndaSigned &&
          updated.idCardIssued;
        return {
          ...updated,
          status: r.status === 'Terminated' ? 'Terminated' : allDone ? 'Active' : 'Onboarding',
        };
      }),
    }));
    toast.info('Onboarding checklist updated.');
  };

  const executeTermination = (e) => {
    e.preventDefault();
    if (!termTarget || isBlank(termReason)) {
      toast.error('Please enter a termination / offboarding reason.');
      return;
    }
    updateStore((prev) => ({
      ...prev,
      onboardingRecords: prev.onboardingRecords.map((r) =>
        r._id === termTarget._id
          ? {
              ...r,
              status: 'Terminated',
              emailProvisioned: false,
              repoAccess: false,
              vpnAndDevice: false,
              terminationDate: termDate,
              terminationReason: termReason,
            }
          : r
      ),
      applications: prev.applications.map((a) =>
        a.internId === termTarget.internId ? { ...a, status: 'rejected' } : a
      ),
    }));
    addAuditLog({
      actor: session.name || 'IT Operations',
      role: 'it',
      module: 'Termination & Offboarding',
      action: `Revoked IT access & terminated (${termDate}): ${termReason}`,
      target: `${termTarget.name} (${termTarget.internId})`,
      severity: 'warning',
    });
    setTermTarget(null);
    setTermReason('');
    toast.success(`Offboarding & access revocation logged for ${termTarget.name}.`);
  };

  const toggleServiceStatus = (serviceId) => {
    updateStore((prev) => ({
      ...prev,
      systemServices: prev.systemServices.map((s) =>
        s.id === serviceId
          ? { ...s, status: s.status === 'Operational' ? 'Maintenance' : 'Operational', lastCheck: 'Just now' }
          : s
      ),
    }));
    addAuditLog({
      actor: session.name || 'IT Operations',
      role: 'it',
      module: 'System Maintenance',
      action: 'Toggled service operational status',
      target: systemServices.find((s) => s.id === serviceId)?.name || serviceId,
    });
    toast.info('System service status updated.');
  };

  const addMaintenanceWindow = (e) => {
    e.preventDefault();
    if (isBlank(maintForm.title) || isBlank(maintForm.scheduledFor)) {
      toast.error('Maintenance title and date/time are required.');
      return;
    }
    const win = { _id: `mnt-${Date.now()}`, ...maintForm, status: 'Scheduled' };
    updateStore((prev) => ({ ...prev, maintenanceWindows: [win, ...prev.maintenanceWindows] }));
    addAuditLog({
      actor: session.name || 'IT Operations',
      role: 'it',
      module: 'System Maintenance',
      action: `Scheduled maintenance “${maintForm.title}”`,
      target: maintForm.service,
    });
    setMaintForm({ title: '', service: 'Portal Web & Auth Gateway', scheduledFor: '', impact: 'Low — 5 min window' });
    toast.success('Maintenance window scheduled.');
  };

  const exportAuditCSV = () => {
    const header = 'Timestamp,Actor,Role,Module,Action,Target,Severity\n';
    const rows = auditLogs.map(
      (l) =>
        `"${l.timestamp}","${l.actor}","${l.role}","${l.module}","${String(l.action).replace(/"/g, '""')}","${l.target}","${l.severity}"`
    );
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gspl-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Audit logs exported.');
  };

  const TABS = [
    { key: 'Offer letter and Certificate', icon: 'workspace_premium', sub: 'Generate, verify, and issue GSPL Offer Letters and Certificates.' },
    { key: 'Employee Onboarding', icon: 'badge', badge: onboardingRecords.filter((r) => r.status === 'Onboarding').length, sub: 'IT provisioning checklists, employee termination, and system maintenance.' },
    { key: 'Audit Logs', icon: 'policy', sub: 'Immutable security & operational audit trail across all portals.' },
    { key: 'Future Work', icon: 'rocket_launch', sub: 'Upcoming IT automation, MDM, and SAML SSO modules.' },
  ];

  const stats = [
    { label: 'Issued Documents', value: documents.filter((d) => d.status === 'Issued').length, icon: 'description', onClick: () => setTab('Offer letter and Certificate') },
    { label: 'Pending Onboarding', value: onboardingRecords.filter((r) => r.status === 'Onboarding').length, icon: 'person_add', onClick: () => { setTab('Employee Onboarding'); setOnbSubTab('onboarding'); } },
    { label: 'Terminated / Revoked', value: onboardingRecords.filter((r) => r.status === 'Terminated').length, icon: 'person_off', onClick: () => { setTab('Employee Onboarding'); setOnbSubTab('termination'); } },
    { label: 'Audit Events', value: auditLogs.length, icon: 'history', onClick: () => setTab('Audit Logs') },
  ];

  return (
    <PortalLayout
      role="it"
      roleLabel="IT & Compliance"
      roleIcon="admin_panel_settings"
      tabs={TABS}
      activeTab={tab}
      onSelectTab={setTab}
      onLogout={logout}
      userName={session.name || 'Siddharth Menon'}
      userId={session.userId || 'EMP-2026-0005'}
      badgeText="IT Operations"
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
        label: 'Issue Document',
        icon: 'note_add',
        onClick: () => {
          setTab('Offer letter and Certificate');
          setDocModal(true);
        },
      }}
      stats={stats}
    >
      {tab === 'Offer letter and Certificate' && (
        <div>
          <div className="content-head">
            <button type="button" className="btn-primary" onClick={() => setDocModal(true)}>
              <span className="material-symbols-outlined">add_circle</span>
              Generate Offer Letter / Certificate
            </button>
          </div>

          <section className="panel">
            <h3>Offer Letters &amp; Completion Certificates ({documents.length})</h3>
            <div className="table-container">
              <table className="applications-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Employee</th>
                    <th>Verification Code</th>
                    <th>Terms / Track</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {documents
                    .filter((d) => matches(d.type, d.recipientName, d.recipientId, d.verificationCode))
                    .map((doc) => (
                      <tr key={doc._id}>
                        <td><strong>{doc.type}</strong></td>
                        <td>
                          <div>{doc.recipientName}</div>
                          <div className="muted small">{doc.recipientId} · {doc.role}</div>
                        </td>
                        <td><code>{doc.verificationCode}</code></td>
                        <td>{doc.stipend}</td>
                        <td>
                          <span
                            className="status-pill"
                            style={{ background: doc.status === 'Issued' ? '#2f9e5b' : doc.adminSigned ? '#2f6fb5' : '#b5852f' }}
                          >
                            {doc.status}
                          </span>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button type="button" className="btn-mini" onClick={() => setPreviewDoc(doc)}>
                              <span className="material-symbols-outlined">visibility</span>Preview
                            </button>
                            {doc.status !== 'Issued' && (
                              <button
                                type="button"
                                className="btn-mini approve"
                                disabled={!doc.adminSigned}
                                title={!doc.adminSigned ? 'Requires Super Admin co-signature first' : 'Issue document'}
                                onClick={() => issueExistingDoc(doc)}
                              >
                                <span className="material-symbols-outlined">send</span>Issue
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>

          {docModal && (
            <div className="modal-overlay" onClick={() => setDocModal(false)}>
              <form className="panel modal" onClick={(e) => e.stopPropagation()} onSubmit={generateDocument}>
                <div className="modal-head">
                  <h3>Generate Offer Letter or Certificate</h3>
                  <button type="button" className="modal-close" onClick={() => setDocModal(false)}>
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="form-field">
                    <label>Document Type</label>
                    <select value={docForm.type} onChange={(e) => setDocForm({ ...docForm, type: e.target.value })}>
                      <option value="Offer Letter">Offer Letter</option>
                      <option value="Certificate">Completion Certificate</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label>Employee <span className="req">*</span></label>
                    <select value={docForm.recipientId} onChange={(e) => setDocForm({ ...docForm, recipientId: e.target.value })} required>
                      <option value="">Select Employee</option>
                      {approvedStaff.map((s) => (
                        <option key={s.internId} value={s.internId}>{s.name} ({s.internId})</option>
                      ))}
                    </select>
                  </div>
                  {docForm.type === 'Offer Letter' && (
                    <div className="form-field">
                      <label>Stipend / Compensation</label>
                      <input value={docForm.stipend} onChange={(e) => setDocForm({ ...docForm, stipend: e.target.value })} />
                    </div>
                  )}
                  <div className="form-field">
                    <label>Effective / Issue Date</label>
                    <input type="date" value={docForm.startDate} onChange={(e) => setDocForm({ ...docForm, startDate: e.target.value })} />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-mini" onClick={() => setDocModal(false)}>Cancel</button>
                  <button type="submit">Generate &amp; Issue</button>
                </div>
              </form>
            </div>
          )}

          {previewDoc && (
            <div className="modal-overlay" onClick={() => setPreviewDoc(null)}>
              <div className="panel modal modal-wide" onClick={(e) => e.stopPropagation()}>
                <div className="modal-head">
                  <h3>GSPL {previewDoc.type}</h3>
                  <button type="button" className="modal-close" onClick={() => setPreviewDoc(null)}>
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="letter-preview">
                    <div className="letter-head">
                      <div>
                        <strong style={{ color: '#ae2f34', fontSize: '1.2rem' }}>GENIUS SOFTTECH PVT. LTD. (GSPL)</strong>
                        <div className="muted small">Verified Document · Hash ID: {previewDoc.verificationCode}</div>
                      </div>
                      <span className="leader-badge">{previewDoc.status}</span>
                    </div>
                    <p style={{ marginTop: 14 }}>
                      {previewDoc.type === 'Certificate'
                        ? `This certifies that ${previewDoc.recipientName} (${previewDoc.recipientId}) successfully fulfilled their responsibilities as ${previewDoc.role} at GSPL.`
                        : `We are pleased to offer ${previewDoc.recipientName} (${previewDoc.recipientId}) the role of ${previewDoc.role} at GSPL (${previewDoc.stipend}) effective ${previewDoc.startDate}.`}
                    </p>
                    <div className="letter-sigs">
                      <div>
                        <div className="sig-line">✓ IT &amp; Compliance Issuance</div>
                        <span className="muted small">Code: {previewDoc.verificationCode}</span>
                      </div>
                      <div>
                        <div className="sig-line">{previewDoc.adminSigned ? '✓ Super Admin Co-Signed' : 'Pending Co-Sign'}</div>
                        <span className="muted small">Executive Authorization</span>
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
        </div>
      )}

      {tab === 'Employee Onboarding' && (
        <div>
          <div className="filter-pills" style={{ marginBottom: 18 }}>
            {[
              { key: 'onboarding', label: 'Employee Onboarding Checklist', icon: 'checklist' },
              { key: 'termination', label: 'Termination & Offboarding', icon: 'person_off' },
              { key: 'maintenance', label: 'System Maintenance', icon: 'build' },
            ].map((sub) => (
              <button
                key={sub.key}
                type="button"
                className={`btn-mini ${onbSubTab === sub.key ? 'approve' : ''}`}
                onClick={() => setOnbSubTab(sub.key)}
              >
                <span className="material-symbols-outlined">{sub.icon}</span>
                {sub.label}
              </button>
            ))}
          </div>

          {onbSubTab === 'onboarding' && (
            <div className="card-list">
              {onboardingRecords
                .filter((r) => r.status !== 'Terminated' && matches(r.name, r.internId, r.role))
                .map((rec) => {
                  const steps = [
                    { field: 'emailProvisioned', label: 'GSPL Email' },
                    { field: 'repoAccess', label: 'Git & Repo Access' },
                    { field: 'vpnAndDevice', label: 'VPN & Device' },
                    { field: 'ndaSigned', label: 'NDA Signed' },
                    { field: 'idCardIssued', label: 'ID Card Issued' },
                  ];
                  const doneCount = steps.filter((s) => rec[s.field]).length;
                  const pct = Math.round((doneCount / steps.length) * 100);
                  return (
                    <section className="panel" key={rec._id} style={{ marginBottom: 14 }}>
                      <div className="mini-card-head">
                        <div>
                          <strong>{rec.name}</strong>
                          <div className="muted small">{rec.internId} · {rec.role}</div>
                        </div>
                        <span className="status-pill" style={{ background: rec.status === 'Active' ? '#2f9e5b' : '#2f6fb5' }}>
                          {rec.status} ({pct}%)
                        </span>
                      </div>
                      <div className="progress-bar"><span style={{ width: `${pct}%` }} /></div>
                      <div className="member-chips" style={{ marginTop: 10 }}>
                        {steps.map((s) => (
                          <button
                            key={s.field}
                            type="button"
                            className={`btn-mini ${rec[s.field] ? 'approve' : ''}`}
                            onClick={() => toggleOnboardingField(rec._id, s.field)}
                          >
                            <span className="material-symbols-outlined">
                              {rec[s.field] ? 'check_box' : 'check_box_outline_blank'}
                            </span>
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                })}
            </div>
          )}

          {onbSubTab === 'termination' && (
            <section className="panel">
              <h3>Employee Termination &amp; IT Access Revocation</h3>
              <p className="muted small" style={{ marginBottom: 14 }}>
                Revoke corporate email, repository access, VPN credentials, and record formal offboarding clearance.
              </p>
              <div className="card-list">
                {onboardingRecords
                  .filter((r) => matches(r.name, r.internId, r.role))
                  .map((rec) => (
                    <div className={`mini-card ${rec.status === 'Terminated' ? 'overdue' : ''}`} key={rec._id}>
                      <div>
                        <strong>{rec.name}</strong>
                        <div className="muted small">{rec.internId} · {rec.role}</div>
                        {rec.status === 'Terminated' && (
                          <div className="muted small">
                            Terminated on {rec.terminationDate}: {rec.terminationReason}
                          </div>
                        )}
                      </div>
                      {rec.status === 'Terminated' ? (
                        <span className="status-pill" style={{ background: '#b53b2f' }}>Access Revoked</span>
                      ) : (
                        <button type="button" className="btn-mini danger" onClick={() => setTermTarget(rec)}>
                          <span className="material-symbols-outlined">person_off</span>
                          Terminate &amp; Revoke
                        </button>
                      )}
                    </div>
                  ))}
              </div>

              {termTarget && (
                <div className="modal-overlay" onClick={() => setTermTarget(null)}>
                  <form className="panel modal" onClick={(e) => e.stopPropagation()} onSubmit={executeTermination}>
                    <div className="modal-head">
                      <h3>Confirm Offboarding — {termTarget.name}</h3>
                      <button type="button" className="modal-close" onClick={() => setTermTarget(null)}>
                        <span className="material-symbols-outlined">close</span>
                      </button>
                    </div>
                    <div className="modal-body">
                      <p className="muted small">
                        This revokes GSPL Email, Git Repo, and VPN access and records an immutable Audit Log entry.
                      </p>
                      <div className="form-field">
                        <label>Effective Date</label>
                        <input type="date" value={termDate} onChange={(e) => setTermDate(e.target.value)} required />
                      </div>
                      <div className="form-field">
                        <label>Reason / Clearance Note <span className="req">*</span></label>
                        <textarea
                          value={termReason}
                          onChange={(e) => setTermReason(e.target.value)}
                          placeholder="e.g. Internship completed / Contract ended / Policy violation"
                          required
                        />
                      </div>
                    </div>
                    <div className="modal-footer">
                      <button type="button" className="btn-mini" onClick={() => setTermTarget(null)}>Cancel</button>
                      <button type="submit" className="btn-mini danger">Revoke Access &amp; Terminate</button>
                    </div>
                  </form>
                </div>
              )}
            </section>
          )}

          {onbSubTab === 'maintenance' && (
            <div className="two-col">
              <section className="panel">
                <h3>Schedule System Maintenance</h3>
                <form onSubmit={addMaintenanceWindow}>
                  <input
                    placeholder="Maintenance Title *"
                    value={maintForm.title}
                    onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })}
                    required
                  />
                  <select
                    value={maintForm.service}
                    onChange={(e) => setMaintForm({ ...maintForm, service: e.target.value })}
                  >
                    {systemServices.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                  </select>
                  <input
                    type="datetime-local"
                    value={maintForm.scheduledFor}
                    onChange={(e) => setMaintForm({ ...maintForm, scheduledFor: e.target.value })}
                    required
                  />
                  <input
                    placeholder="Expected Impact"
                    value={maintForm.impact}
                    onChange={(e) => setMaintForm({ ...maintForm, impact: e.target.value })}
                  />
                  <button type="submit">Schedule Maintenance</button>
                </form>
              </section>

              <section className="panel">
                <h3>Live Infrastructure &amp; Maintenance Windows</h3>
                <div className="card-list">
                  {systemServices.map((svc) => (
                    <div className="mini-card" key={svc.id}>
                      <div>
                        <strong>{svc.name}</strong>
                        <div className="muted small">Uptime: {svc.uptime} · Checked: {svc.lastCheck}</div>
                      </div>
                      <div className="row-actions">
                        <span
                          className="status-pill"
                          style={{ background: svc.status === 'Operational' ? '#2f9e5b' : '#b5852f' }}
                        >
                          {svc.status}
                        </span>
                        <button type="button" className="btn-mini" onClick={() => toggleServiceStatus(svc.id)}>
                          Toggle
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <h4 style={{ marginTop: 18 }}>Scheduled Windows</h4>
                <div className="card-list">
                  {maintenanceWindows.map((w) => (
                    <div className="mini-card column" key={w._id}>
                      <div className="mini-card-head">
                        <strong>{w.title}</strong>
                        <span className="status-pill" style={{ background: '#5847d2' }}>{w.status}</span>
                      </div>
                      <div className="muted small">{w.service} · {w.scheduledFor} · {w.impact}</div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {tab === 'Audit Logs' && (
        <section className="panel">
          <div className="panel-head" style={{ flexWrap: 'wrap' }}>
            <div>
              <h3>Security &amp; Operations Audit Logs ({auditLogs.length})</h3>
              <p className="muted small">Every approval, issuance, attendance, onboarding, and termination event is logged here.</p>
            </div>
            <div className="row-actions">
              {['all', 'info', 'success', 'warning'].map((sev) => (
                <button
                  key={sev}
                  type="button"
                  className={`btn-mini ${auditSeverity === sev ? 'approve' : ''}`}
                  onClick={() => setAuditSeverity(sev)}
                >
                  {sev.toUpperCase()}
                </button>
              ))}
              <button type="button" className="btn-mini approve" onClick={exportAuditCSV}>
                <span className="material-symbols-outlined">download</span>Export CSV
              </button>
            </div>
          </div>

          <div className="table-container">
            <table className="applications-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor &amp; Role</th>
                  <th>Module</th>
                  <th>Action</th>
                  <th>Target</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs
                  .filter((l) => (auditSeverity === 'all' || l.severity === auditSeverity) && matches(l.actor, l.module, l.action, l.target))
                  .map((log) => (
                    <tr key={log._id}>
                      <td className="muted small">{new Date(log.timestamp).toLocaleString()}</td>
                      <td>
                        <strong>{log.actor}</strong>
                        <div className="muted small">{log.role}</div>
                      </td>
                      <td><span className="member-chip">{log.module}</span></td>
                      <td>{log.action}</td>
                      <td>{log.target}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'Future Work' && <FutureWorkPanel roleName="IT" items={IT_FUTURE} />}
    </PortalLayout>
  );
};

export default ITDashboard;
