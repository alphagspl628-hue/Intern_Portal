import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API } from '../config';

const STORAGE_KEY = 'gspl_internal_portal_v2';

const todayISO = () => new Date().toISOString().slice(0, 10);
const addDaysISO = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
};

const INITIAL_STATE = {
  roles: [
    { _id: 'role-1', title: 'Full Stack Developer', department: 'Engineering', active: true, headcount: 4 },
    { _id: 'role-2', title: 'UI/UX Designer', department: 'Design', active: true, headcount: 2 },
    { _id: 'role-3', title: 'QA Automation Engineer', department: 'Quality', active: true, headcount: 2 },
    { _id: 'role-4', title: 'Data & AI Analyst', department: 'Analytics', active: true, headcount: 2 },
  ],
  applications: [
    {
      _id: 'app-1',
      name: 'Aarav Sharma',
      email: 'aarav@gspl.in',
      phone: '+91 98201 44210',
      college: 'IIT Bombay',
      graduationYear: '2026',
      role: 'Full Stack Developer',
      status: 'approved',
      hrApproval: 'approved',
      adminApproval: 'approved',
      hrNotes: 'Strong React & Node architecture fundamentals.',
      interviewRating: 'Strong Hire',
      internId: 'EMP-2026-0003',
      isTeamLeader: true,
    },
    {
      _id: 'app-2',
      name: 'Priya Nair',
      email: 'priya@gspl.in',
      phone: '+91 98201 44211',
      college: 'NIT Surathkal',
      graduationYear: '2026',
      role: 'Full Stack Developer',
      status: 'approved',
      hrApproval: 'approved',
      adminApproval: 'approved',
      hrNotes: 'Great TypeScript & API integration skills.',
      interviewRating: 'Strong Hire',
      internId: 'EMP-2026-0004',
      isTeamLeader: false,
    },
    {
      _id: 'app-3',
      name: 'Rohan Kulkarni',
      email: 'rohan@gspl.in',
      phone: '+91 98201 44212',
      college: 'COEP Pune',
      graduationYear: '2026',
      role: 'UI/UX Designer',
      status: 'approved',
      hrApproval: 'approved',
      adminApproval: 'approved',
      hrNotes: 'Clean design tokens & responsive layouts.',
      interviewRating: 'Hire',
      internId: 'EMP-2026-0006',
      isTeamLeader: false,
    },
    {
      _id: 'app-4',
      name: 'Meera Iyer',
      email: 'meera@gspl.in',
      phone: '+91 98201 44213',
      college: 'VIT Vellore',
      graduationYear: '2026',
      role: 'QA Automation Engineer',
      status: 'approved',
      hrApproval: 'approved',
      adminApproval: 'approved',
      hrNotes: 'Solid Playwright & regression testing workflow.',
      interviewRating: 'Hire',
      internId: 'EMP-2026-0007',
      isTeamLeader: true,
    },
    {
      _id: 'app-5',
      name: 'Kabir Verma',
      email: 'kabir.verma@example.com',
      phone: '+91 98111 22334',
      college: 'BITS Pilani',
      graduationYear: '2027',
      role: 'Full Stack Developer',
      status: 'interview',
      hrApproval: 'approved',
      adminApproval: 'pending',
      hrNotes: 'Cleared HR & technical round. Recommended for Alpha Portal Squad.',
      interviewRating: 'Strong Hire',
      internId: '',
      isTeamLeader: false,
    },
    {
      _id: 'app-6',
      name: 'Ananya Deshmukh',
      email: 'ananya.d@example.com',
      phone: '+91 98222 33445',
      college: 'IIIT Hyderabad',
      graduationYear: '2026',
      role: 'Data & AI Analyst',
      status: 'interview',
      hrApproval: 'approved',
      adminApproval: 'pending',
      hrNotes: 'Excellent SQL & dashboard analytics case study.',
      interviewRating: 'Hire',
      internId: '',
      isTeamLeader: false,
    },
    {
      _id: 'app-7',
      name: 'Siddharth Joshi',
      email: 'siddharth.j@example.com',
      phone: '+91 98333 44556',
      college: 'DTU Delhi',
      graduationYear: '2027',
      role: 'UI/UX Designer',
      status: 'reviewing',
      hrApproval: 'pending',
      adminApproval: 'pending',
      hrNotes: 'Portfolio short-listed; scheduling first interview.',
      interviewRating: '',
      internId: '',
      isTeamLeader: false,
    },
  ],
  teams: [
    {
      _id: 'team-1',
      name: 'Core Attendance Platform',
      department: 'Engineering',
      description: 'Builds attendance tracking, role portals, and analytics modules.',
      leaderId: 'EMP-2026-0003',
      viceLeaderId: 'EMP-2026-0004',
      members: ['EMP-2026-0003', 'EMP-2026-0004', 'EMP-2026-0006'],
    },
    {
      _id: 'team-2',
      name: 'QA & Automation Guild',
      department: 'Quality',
      description: 'End-to-end test automation, release gates, and compliance QA.',
      leaderId: 'EMP-2026-0007',
      viceLeaderId: '',
      members: ['EMP-2026-0007'],
    },
  ],
  projects: [
    {
      _id: 'proj-1',
      name: 'GSPL Attendance & Shift Engine',
      program: 'Internal Ops 2026',
      description: 'Clock-in/out engine, biometric/remote sync, and leave approval flows.',
      requirements: 'React UI, Role-based dashboards, daily standup logging, CSV export.',
      priority: 'High',
      teamId: 'team-1',
      requiredRoles: ['Full Stack Developer', 'UI/UX Designer'],
      deadline: addDaysISO(12),
      status: 'active',
    },
    {
      _id: 'proj-2',
      name: 'Automated Offer & Certificate Vault',
      program: 'HR & IT Modernization',
      description: 'Digital offer letters, QR-verified completion certificates, and onboarding tracker.',
      requirements: 'Printable PDF template, verification hash, IT audit trail integration.',
      priority: 'Medium',
      teamId: 'team-1',
      requiredRoles: ['Full Stack Developer', 'QA Automation Engineer'],
      deadline: addDaysISO(20),
      status: 'active',
    },
    {
      _id: 'proj-3',
      name: 'Portal Regression Suite v2',
      program: 'Quality Assurance',
      description: 'Cross-role smoke tests for Super Admin, HR, TL, Employee, and IT portals.',
      requirements: 'Playwright specs, CI report dashboard, zero-regression gate.',
      priority: 'High',
      teamId: 'team-2',
      requiredRoles: ['QA Automation Engineer'],
      deadline: addDaysISO(7),
      status: 'active',
    },
  ],
  tasks: [
    {
      _id: 'task-1',
      title: 'Implement Daily Clock-In / Clock-Out Widget',
      description: 'Build live timer, remote/onsite selector, and daily standup note capture.',
      projectId: 'proj-1',
      internId: 'EMP-2026-0004',
      assignedBy: 'EMP-2026-0003',
      priority: 'High',
      dueDate: addDaysISO(2),
      status: 'in-progress',
    },
    {
      _id: 'task-2',
      title: 'Design Dual-Approval Card & Badge System',
      description: 'Create clear HR + Super Admin stage indicators with high-contrast accessibility.',
      projectId: 'proj-1',
      internId: 'EMP-2026-0006',
      assignedBy: 'EMP-2026-0003',
      priority: 'Medium',
      dueDate: addDaysISO(4),
      status: 'done',
    },
    {
      _id: 'task-3',
      title: 'Build Leave Regularization Request Modal',
      description: 'Allow employees to submit leave/regularization requests with date validation.',
      projectId: 'proj-1',
      internId: 'EMP-2026-0004',
      assignedBy: 'EMP-2026-0003',
      priority: 'Medium',
      dueDate: addDaysISO(-1),
      status: 'todo',
    },
    {
      _id: 'task-4',
      title: 'Audit Offer Letter Verification Hash Flow',
      description: 'Verify unique document IDs and exportable IT audit records.',
      projectId: 'proj-2',
      internId: 'EMP-2026-0007',
      assignedBy: '',
      priority: 'High',
      dueDate: addDaysISO(5),
      status: 'in-progress',
    },
  ],
  submissions: [
    {
      _id: 'sub-1',
      taskId: 'task-2',
      projectId: 'proj-1',
      internId: 'EMP-2026-0006',
      internName: 'Rohan Kulkarni',
      title: 'Dual Approval Stepper & Figma Spec',
      link: 'https://github.com/gspl/intern-portal/pull/42',
      notes: 'Completed responsive stepper badges and verified contrast ratios.',
      submittedAt: addDaysISO(-1),
      status: 'approved',
      feedback: 'Looks super clean — merged into main.',
    },
    {
      _id: 'sub-2',
      taskId: 'task-1',
      projectId: 'proj-1',
      internId: 'EMP-2026-0004',
      internName: 'Priya Nair',
      title: 'Attendance Clock-In Prototype v1',
      link: 'https://github.com/gspl/intern-portal/pull/48',
      notes: 'Added live timer and work-mode selector. Ready for TL review.',
      submittedAt: new Date().toISOString(),
      status: 'pending',
      feedback: '',
    },
  ],
  meetings: [
    {
      _id: 'meet-1',
      title: 'Frontend & UI/UX Sprint Alignment',
      type: 'Role Sync',
      roleTarget: 'Full Stack Developer',
      requirementTag: 'Sprint Planning',
      scope: 'team',
      teamId: 'team-1',
      attendeeName: 'Core Attendance Platform',
      attendees: [
        { internId: 'EMP-2026-0003', name: 'Aarav Sharma', email: 'aarav@gspl.in' },
        { internId: 'EMP-2026-0004', name: 'Priya Nair', email: 'priya@gspl.in' },
        { internId: 'EMP-2026-0006', name: 'Rohan Kulkarni', email: 'rohan@gspl.in' },
      ],
      scheduledAt: addDaysISO(1),
      link: 'https://meet.google.com/gspl-sprint-sync',
      notes: 'Review attendance portal milestones and pending submissions.',
      status: 'scheduled',
      createdBy: 'EMP-2026-0003',
    },
    {
      _id: 'meet-2',
      title: 'Technical Interview — Kabir Verma',
      type: 'Interview',
      roleTarget: 'Full Stack Developer',
      requirementTag: 'Hiring Round 2',
      scope: 'applicant',
      attendeeName: 'Kabir Verma',
      attendeeEmail: 'kabir.verma@example.com',
      scheduledAt: addDaysISO(2),
      link: 'https://meet.google.com/gspl-hr-kabir',
      notes: 'Final HR + Architecture evaluation before dual approval.',
      status: 'scheduled',
      createdBy: '',
    },
    {
      _id: 'meet-3',
      title: 'All-Programs Monthly Leadership Sync',
      type: 'Program Review',
      roleTarget: 'All Roles',
      requirementTag: 'Leadership Review',
      scope: 'all',
      attendeeName: 'All Team Leaders & HR',
      scheduledAt: addDaysISO(3),
      link: 'https://meet.google.com/gspl-all-programs',
      notes: 'Cross-program deadline review, hiring capacity, and IT readiness.',
      status: 'scheduled',
      createdBy: '',
    },
  ],
  attendance: [
    {
      _id: 'att-1',
      internId: 'EMP-2026-0004',
      internName: 'Priya Nair',
      date: todayISO(),
      clockIn: '09:32',
      clockOut: '',
      mode: 'Hybrid',
      status: 'Present',
      standup: 'Working on Attendance Clock-In PR & submission review.',
      hours: 4.5,
    },
    {
      _id: 'att-2',
      internId: 'EMP-2026-0006',
      internName: 'Rohan Kulkarni',
      date: todayISO(),
      clockIn: '09:45',
      clockOut: '',
      mode: 'On-Site',
      status: 'Present',
      standup: 'Refining Offer Letter preview typography.',
      hours: 4.2,
    },
    {
      _id: 'att-3',
      internId: 'EMP-2026-0003',
      internName: 'Aarav Sharma',
      date: todayISO(),
      clockIn: '09:15',
      clockOut: '',
      mode: 'On-Site',
      status: 'Present',
      standup: 'Reviewing PR #48 and scheduling role-based syncs.',
      hours: 5.0,
    },
    {
      _id: 'att-4',
      internId: 'EMP-2026-0004',
      internName: 'Priya Nair',
      date: addDaysISO(-1).slice(0, 10),
      clockIn: '09:30',
      clockOut: '18:15',
      mode: 'Remote',
      status: 'Present',
      standup: 'Completed API error handler updates.',
      hours: 8.75,
    },
  ],
  leaveRequests: [
    {
      _id: 'lv-1',
      internId: 'EMP-2026-0006',
      internName: 'Rohan Kulkarni',
      fromDate: addDaysISO(5).slice(0, 10),
      toDate: addDaysISO(5).slice(0, 10),
      type: 'Academic Exam Leave',
      reason: 'University final semester viva.',
      status: 'Pending',
    },
  ],
  emails: [
    {
      _id: 'mail-1',
      folder: 'sent',
      to: 'kabir.verma@example.com',
      subject: 'GSPL Interview Confirmation — Full Stack Developer',
      body: 'Hi Kabir, your Round 2 interview is confirmed via Google Meet.',
      sentAt: addDaysISO(-1),
      provider: 'Gmail OAuth Sync',
    },
    {
      _id: 'mail-2',
      folder: 'inbox',
      from: 'kabir.verma@example.com',
      to: 'hr@gspl.in',
      subject: 'Re: GSPL Interview Confirmation — Full Stack Developer',
      body: 'Thank you! Looking forward to speaking with the engineering & HR panel.',
      sentAt: new Date().toISOString(),
      provider: 'Gmail OAuth Sync',
    },
  ],
  gmailConnected: true,
  gmailAccount: 'alphagspl628@gmail.com',
  documents: [
    {
      _id: 'doc-1',
      type: 'Offer Letter',
      recipientId: 'EMP-2026-0004',
      recipientName: 'Priya Nair',
      recipientEmail: 'priya@gspl.in',
      recipientPhone: '+91 98201 44211',
      role: 'Full Stack Developer',
      internshipType: 'an unpaid internship',
      duration: '6 months',
      stipend: 'Unpaid Internship',
      issueDate: '2026-05-25',
      startDate: '2026-06-01',
      endDate: '2026-12-01',
      workingHours: '10:00 AM - 6:00 PM',
      location: 'On-site Thane West',
      acceptByDate: '2026-06-01',
      verificationCode: 'GSPL-OL-2026-8841',
      status: 'Issued',
      adminSigned: true,
      issuedAt: addDaysISO(-15),
    },
    {
      _id: 'doc-2',
      type: 'Certificate of Appreciation',
      recipientId: 'EMP-2026-0006',
      recipientName: 'Rohan Kulkarni',
      recipientEmail: 'rohan@gspl.in',
      recipientPhone: '+91 98201 44212',
      role: 'UI/UX Designer',
      durationPhrase: 'just two months',
      workSummary: 'Core Attendance Platform design tokens & portal UX audit',
      stipend: 'Completion & Merit',
      issueDate: '2026-06-01',
      startDate: '2026-06-01',
      verificationCode: 'GSPL-CERT-2026-3910',
      status: 'Draft',
      adminSigned: false,
      issuedAt: '',
    },
  ],
  onboardingRecords: [
    {
      _id: 'onb-1',
      internId: 'EMP-2026-0004',
      name: 'Priya Nair',
      role: 'Full Stack Developer',
      status: 'Active',
      emailProvisioned: true,
      repoAccess: true,
      vpnAndDevice: true,
      ndaSigned: true,
      idCardIssued: true,
      terminationDate: '',
      terminationReason: '',
    },
    {
      _id: 'onb-2',
      internId: 'EMP-2026-0006',
      name: 'Rohan Kulkarni',
      role: 'UI/UX Designer',
      status: 'Onboarding',
      emailProvisioned: true,
      repoAccess: true,
      vpnAndDevice: false,
      ndaSigned: true,
      idCardIssued: false,
      terminationDate: '',
      terminationReason: '',
    },
  ],
  systemServices: [
    { id: 'svc-1', name: 'Portal Web & Auth Gateway', status: 'Operational', uptime: '99.98%', lastCheck: 'Just now' },
    { id: 'svc-2', name: 'PocketBase / SQLite Engine', status: 'Operational', uptime: '99.95%', lastCheck: '2 mins ago' },
    { id: 'svc-3', name: 'Gmail SMTP / OAuth Relay', status: 'Operational', uptime: '99.90%', lastCheck: '5 mins ago' },
    { id: 'svc-4', name: 'Document & Resume Vault', status: 'Maintenance', uptime: '99.40%', lastCheck: 'Scheduled window' },
  ],
  maintenanceWindows: [
    {
      _id: 'mnt-1',
      title: 'Resume Vault Index Optimization',
      service: 'Document & Resume Vault',
      scheduledFor: addDaysISO(1).slice(0, 16).replace('T', ' '),
      impact: 'Low — Brief read-only mode (5 min)',
      status: 'Scheduled',
    },
  ],
  auditLogs: [
    {
      _id: 'log-1',
      timestamp: addDaysISO(-1),
      actor: 'Super Admin',
      role: 'super-admin',
      module: 'Dual Approval',
      action: 'Final Approved & Generated Employee ID',
      target: 'Priya Nair (EMP-2026-0004)',
      severity: 'info',
    },
    {
      _id: 'log-2',
      timestamp: addDaysISO(-1),
      actor: 'IT Operations',
      role: 'it',
      module: 'Offer Letter & Certificate',
      action: 'Issued Offer Letter GSPL-OL-2026-8841',
      target: 'Priya Nair',
      severity: 'success',
    },
    {
      _id: 'log-3',
      timestamp: new Date().toISOString(),
      actor: 'HR Manager',
      role: 'hr',
      module: 'Applicants',
      action: 'Stage-1 HR Approved (Sent to Super Admin)',
      target: 'Kabir Verma',
      severity: 'info',
    },
  ],
  workReports: [
    {
      _id: 'rep-seed-1',
      employeeId: 'EMP-2026-0004',
      employeeName: 'Priya Nair',
      employeeEmail: 'priya@gspl.in',
      role: 'Full Stack Developer',
      portalRole: 'employee',
      teamName: 'Core Attendance Platform',
      reportDate: todayISO(),
      workMode: 'Hybrid',
      projectId: 'proj-1',
      projectName: 'GSPL Attendance & Shift Engine',
      todayPlan: '1. Complete shift validation edge-cases in Clock-In widget.\n2. Write unit tests for leave regularization API.\n3. Sync with Rohan on responsive table tokens.',
      yesterdayCompleted: 'Delivered Clock-In Prototype v1 and fixed timer display.',
      blockers: '',
      plannedHours: 8,
      status: 'Submitted',
      adminFeedback: '',
      reviewedBy: '',
      reviewedAt: '',
      submittedAt: new Date().toISOString(),
    },
    {
      _id: 'rep-seed-2',
      employeeId: 'EMP-2026-0003',
      employeeName: 'Aarav Sharma',
      employeeEmail: 'aarav@gspl.in',
      role: 'Full Stack Developer',
      portalRole: 'team-leader',
      teamName: 'Core Attendance Platform',
      reportDate: todayISO(),
      workMode: 'On-Site',
      projectId: 'proj-1',
      projectName: 'GSPL Attendance & Shift Engine',
      todayPlan: '1. Review PR #48 from Priya and merge attendance state updates.\n2. Run 15-min sprint alignment sync at 4 PM.\n3. Assign next week deliverables.',
      yesterdayCompleted: 'Reviewed team onboarding milestones and finalized API spec.',
      blockers: 'Need final sign-off on overtime calculation rules.',
      plannedHours: 8,
      status: 'Reviewed',
      adminFeedback: 'Approved — proceed with PR #48 merge. Overtime rules finalized in HR policy doc.',
      reviewedBy: 'Vikramaditya Rao',
      reviewedAt: new Date().toISOString(),
      submittedAt: addDaysISO(-0.1),
    },
    {
      _id: 'rep-seed-3',
      employeeId: 'EMP-2026-0006',
      employeeName: 'Rohan Kulkarni',
      employeeEmail: 'rohan@gspl.in',
      role: 'UI/UX Designer',
      portalRole: 'employee',
      teamName: 'Core Attendance Platform',
      reportDate: addDaysISO(-1).slice(0, 10),
      workMode: 'Remote',
      projectId: 'proj-1',
      projectName: 'GSPL Attendance & Shift Engine',
      todayPlan: '1. Finalize Figma responsive spacing tokens for mobile view.\n2. Share SVG assets with frontend team.',
      yesterdayCompleted: 'Completed card layout audit across HR and IT tabs.',
      blockers: '',
      plannedHours: 7,
      status: 'Reviewed',
      adminFeedback: 'Great spacing cleanup — approved.',
      reviewedBy: 'Vikramaditya Rao',
      reviewedAt: addDaysISO(-1),
      submittedAt: addDaysISO(-1),
    },
  ],
  notifications: [
    {
      _id: 'notif-1',
      title: '2 candidates awaiting Dual Approval',
      detail: 'HR has verified Kabir Verma and Ananya Deshmukh.',
      time: '12m ago',
      unread: true,
    },
    {
      _id: 'notif-2',
      title: 'New deliverable submitted by Priya Nair',
      detail: 'Attendance Clock-In Prototype v1 needs Team Leader review.',
      time: '28m ago',
      unread: true,
    },
  ],
};

function readStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw);
    return { ...INITIAL_STATE, ...parsed };
  } catch {
    return INITIAL_STATE;
  }
}

function writeStore(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('gspl-portal-updated'));
  } catch {
    // Ignore storage quota errors
  }
}

export function usePortalStore() {
  const [store, setStore] = useState(() => readStore());

  useEffect(() => {
    const onSync = () => setStore(readStore());
    window.addEventListener('gspl-portal-updated', onSync);
    window.addEventListener('storage', onSync);
    return () => {
      window.removeEventListener('gspl-portal-updated', onSync);
      window.removeEventListener('storage', onSync);
    };
  }, []);

  const updateStore = useCallback((updater) => {
    setStore((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      writeStore(next);
      return next;
    });
  }, []);

  const addAuditLog = useCallback((entry) => {
    updateStore((prev) => ({
      ...prev,
      auditLogs: [
        {
          _id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          severity: 'info',
          ...entry,
        },
        ...prev.auditLogs,
      ].slice(0, 120),
    }));
  }, [updateStore]);

  // Quietly merges live backend records if the Express server is reachable.
  const syncFromBackend = useCallback(async () => {
    try {
      const [appsRes, projRes, teamRes, roleRes, repRes] = await Promise.allSettled([
        axios.get(`${API}/api/applications`, { timeout: 2500 }),
        axios.get(`${API}/api/projects`, { timeout: 2500 }),
        axios.get(`${API}/api/teams`, { timeout: 2500 }),
        axios.get(`${API}/api/roles`, { timeout: 2500 }),
        axios.get(`${API}/api/work-reports`, { timeout: 2500 }),
      ]);
      updateStore((prev) => {
        const next = { ...prev };
        if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value.data) && appsRes.value.data.length > 0) {
          const apiIds = new Set(appsRes.value.data.map((a) => a._id || a.id));
          const apiEmails = new Set(appsRes.value.data.map((a) => (a.email || '').toLowerCase().trim()));
          const apiInternIds = new Set(appsRes.value.data.map((a) => (a.internId || '').toUpperCase().trim()));

          const existingById = new Map(prev.applications.map((a) => [a._id, a]));
          const merged = appsRes.value.data.map((apiApp) => {
            const local = existingById.get(apiApp._id) || {};
            return {
              ...local,
              ...apiApp,
              hrApproval: local.hrApproval || (apiApp.status === 'approved' ? 'approved' : 'pending'),
              adminApproval: local.adminApproval || (apiApp.status === 'approved' ? 'approved' : 'pending'),
            };
          });

          // Retain local applications (demo staff, directly onboarded staff) not in backend
          const localOnly = prev.applications.filter((a) => {
            const idMatch = apiIds.has(a._id) || (a.id && apiIds.has(a.id));
            const emailMatch = a.email && apiEmails.has(a.email.toLowerCase().trim());
            const internIdMatch = a.internId && apiInternIds.has(a.internId.toUpperCase().trim());
            return !idMatch && !emailMatch && !internIdMatch;
          });

          next.applications = [...merged, ...localOnly];
        }
        if (projRes.status === 'fulfilled' && Array.isArray(projRes.value.data) && projRes.value.data.length > 0) {
          const existingById = new Map(prev.projects.map((p) => [p._id, p]));
          next.projects = projRes.value.data.map((p) => ({ ...(existingById.get(p._id) || {}), ...p }));
        }
        if (teamRes.status === 'fulfilled' && Array.isArray(teamRes.value.data) && teamRes.value.data.length > 0) {
          next.teams = teamRes.value.data;
        }
        if (roleRes.status === 'fulfilled' && Array.isArray(roleRes.value.data) && roleRes.value.data.length > 0) {
          next.roles = roleRes.value.data;
        }
        if (repRes.status === 'fulfilled' && Array.isArray(repRes.value.data) && repRes.value.data.length > 0) {
          const remoteById = new Map(repRes.value.data.map((r) => [r._id, r]));
          const localList = prev.workReports || [];
          const localOnly = localList.filter((r) => !remoteById.has(r._id));
          next.workReports = [...repRes.value.data, ...localOnly].sort(
            (a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0)
          );
        }
        return next;
      });
    } catch {
      // Offline / frontend-only mode keeps using persistent local store.
    }
  }, [updateStore]);

  const resetDemoData = useCallback(() => {
    writeStore(INITIAL_STATE);
    setStore(INITIAL_STATE);
  }, []);

  return { store, updateStore, addAuditLog, syncFromBackend, resetDemoData };
}

export function getSessionUser() {
  return {
    role: localStorage.getItem('portalRole') || '',
    name: localStorage.getItem('portalUserName') || localStorage.getItem('internName') || 'GSPL User',
    email: localStorage.getItem('portalUserEmail') || '',
    userId: localStorage.getItem('internId') || localStorage.getItem('portalUserId') || '',
  };
}

export function clearPortalSession() {
  localStorage.removeItem('adminToken');
  localStorage.removeItem('portalToken');
  localStorage.removeItem('internId');
  localStorage.removeItem('internName');
  localStorage.removeItem('isTeamLeader');
  localStorage.removeItem('portalRole');
  localStorage.removeItem('portalUserName');
  localStorage.removeItem('portalUserEmail');
  localStorage.removeItem('portalUserId');
}
