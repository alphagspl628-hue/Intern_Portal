import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Navigate, useNavigate } from 'react-router-dom';
import { API } from '../config';
import { useToast } from '../Toast';
import { isBlank, toDateTimeLocal } from '../validation';
import PortalLayout from '../components/PortalLayout';
import EmployeeAccessPanel from '../components/EmployeeAccessPanel';
import AdminWorkReportsPanel from '../components/AdminWorkReportsPanel';
import { sendPortalNotification } from '../utils/portalMail';
import DocumentTemplate, {
  groupDocumentsByEmployee,
  upsertDocument,
  printSinglePagePdf,
} from '../components/DocumentTemplate';
import { usePortalStore, clearPortalSession, getSessionUser } from '../data/portalStore';
import { getNextEmployeeId } from '../utils/employeeId';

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

  // Meeting creation / edit modal state
  const [meetModal, setMeetModal] = useState(false);
  const [editingMeetId, setEditingMeetId] = useState(null);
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
    status: 'scheduled',
  });

  // Offer letter & certificate builder + preview modals
  const [previewDoc, setPreviewDoc] = useState(null);
  const [docModal, setDocModal] = useState(false);
  const [docForm, setDocForm] = useState({
    type: 'Offer Letter',
    recipientId: '',
    issueDate: new Date().toISOString().slice(0, 10),
    internshipType: 'an unpaid internship',
    duration: '6 months',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '2026-12-01',
    workingHours: '10:00 AM - 6:00 PM',
    location: 'On-site Thane West',
    acceptByDate: new Date().toISOString().slice(0, 10),
    durationPhrase: 'just two months',
    workSummary: '',
    stipend: 'Unpaid Internship',
  });
  const [assignTeamChoice, setAssignTeamChoice] = useState({});

  useEffect(() => {
    if (authed) syncFromBackend();
  }, [authed, syncFromBackend]);

  if (!authed) return <Navigate to="/login" replace />;

  const { applications, projects, teams, tasks, meetings, documents, attendance, notifications, workReports = [] } = store;
  const approvedStaff = applications.filter((a) => a.status === 'approved' && a.internId);
  const pendingDual = applications.filter(
    (a) => a.hrApproval === 'approved' && a.adminApproval !== 'approved' && a.status !== 'rejected'
  );
  const pendingWorkReportsCount = workReports.filter((r) => r.status !== 'Reviewed').length;

  const q = search.trim().toLowerCase();
  const matchesQuery = (...fields) =>
    !q || fields.some((f) => String(f || '').toLowerCase().includes(q));

  const logout = () => {
    clearPortalSession();
    navigate('/login');
  };

  // Dual Approval final step
  const finalApproveApplicant = async (app) => {
    const newId = app.internId || getNextEmployeeId(store);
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
              recipientPhone: app.phone || '',
              role: app.role,
              internshipType: 'an unpaid internship',
              duration: '6 months',
              stipend: 'Unpaid Internship',
              issueDate: new Date().toISOString().slice(0, 10),
              startDate: new Date().toISOString().slice(0, 10),
              endDate: '2026-12-01',
              workingHours: '10:00 AM - 6:00 PM',
              location: 'On-site Thane West',
              acceptByDate: new Date().toISOString().slice(0, 10),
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
    const mailRes = await sendPortalNotification({
      type: 'approval',
      recipients: [{ name: app.name, email: app.email }],
      role: app.role,
      internId: newId,
      loginUrl: `${window.location.origin}/login`,
      actorName: session.name || 'Super Admin',
    });
    toast.success(
      mailRes.deliveredCount > 0
        ? `Dual Approval complete — ${app.name} assigned ${newId} & emailed.`
        : `Dual Approval complete — ${app.name} assigned ${newId}.`
    );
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

    const assignedTeam = teams.find((t) => t._id === newProj.teamId);
    const recipients = assignedTeam
      ? assignedTeam.members.map((id) => staffById.get(id)).filter((m) => m && m.email)
      : approvedStaff.filter((m) => m.email);
    const mailRes = await sendPortalNotification({
      type: 'project',
      recipients: recipients.map((m) => ({ name: m.name, email: m.email })),
      title: newProj.name,
      program: newProj.program,
      priority: newProj.priority,
      deadline: newProj.deadline,
      description: newProj.requirements || newProj.description,
      loginUrl: `${window.location.origin}/login`,
      actorName: session.name || 'Super Admin',
    });
    toast.success(
      mailRes.deliveredCount > 0
        ? `Project published & emailed to ${mailRes.deliveredCount} member(s).`
        : 'New project requirement published.'
    );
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

  const resetMeetForm = () => {
    setEditingMeetId(null);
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
      status: 'scheduled',
    });
  };

  const openEditMeeting = (m) => {
    setEditingMeetId(m._id);
    setMeetForm({
      title: m.title || '',
      type: m.type || 'Program Review',
      roleTarget: m.roleTarget || 'All Roles',
      requirementTag: m.requirementTag || 'Leadership Sync',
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
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Meetings',
      action: `Deleted meeting “${m.title}”`,
      target: m.attendeeName || 'All Staff',
      severity: 'warning',
    });
    toast.success(`Meeting “${m.title}” deleted.`);
  };

  const scheduleMeeting = async (e) => {
    e.preventDefault();
    if (isBlank(meetForm.title) || isBlank(meetForm.scheduledAt)) {
      toast.error('Meeting title and date/time are required.');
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
        actor: session.name || 'Super Admin',
        role: 'super-admin',
        module: 'Meetings',
        action: `Updated meeting “${meetForm.title}”`,
        target: meetForm.attendeeName || 'All Staff',
      });
      resetMeetForm();
      setMeetModal(false);
      toast.success('Meeting updated.');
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

    const explicitEmails = meetForm.attendeeEmail
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x.includes('@'))
      .map((email) => ({ name: meetForm.attendeeName || 'Team Member', email }));

    const recipients =
      explicitEmails.length > 0
        ? explicitEmails
        : (meetForm.attendeeName || '').toLowerCase().includes('leader')
          ? approvedStaff.filter((s) => s.isTeamLeader && s.email).map((s) => ({ name: s.name, email: s.email }))
          : approvedStaff.filter((s) => s.email).map((s) => ({ name: s.name, email: s.email }));

    const mailRes = await sendPortalNotification({
      type: 'meeting',
      recipients,
      title: meetForm.title,
      scheduledAt: meetForm.scheduledAt,
      link: meetForm.link,
      notes: meetForm.notes,
      actorName: session.name || 'Super Admin',
    });

    resetMeetForm();
    setMeetModal(false);
    toast.success(
      mailRes.deliveredCount > 0
        ? `Meeting scheduled & invite emailed to ${mailRes.deliveredCount} attendee(s).`
        : 'Meeting scheduled.'
    );
  };

  const markMeetingDone = (id) => {
    updateStore((prev) => ({
      ...prev,
      meetings: prev.meetings.map((m) => (m._id === id ? { ...m, status: 'completed' } : m)),
    }));
    toast.success('Meeting marked completed.');
  };

  const coSignDocument = (doc) => {
    const nowIso = new Date().toISOString();
    updateStore((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d._id === doc._id
          ? {
              ...d,
              adminSigned: true,
              status: 'Issued',
              issuedAt: d.issuedAt || nowIso,
            }
          : d
      ),
      notifications: [
        {
          _id: `notif-${Date.now()}`,
          title: `${doc.type} assigned to ${doc.recipientName}`,
          detail: `Your ${doc.type} (${doc.verificationCode}) is ready in your Documents tab.`,
          time: 'Just now',
          unread: true,
          recipientId: doc.recipientId,
        },
        ...prev.notifications,
      ],
    }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Offer Letter',
      action: `Co-signed & sent ${doc.type} (${doc.verificationCode})`,
      target: doc.recipientName,
      severity: 'success',
    });
    sendPortalNotification({
      type: 'document',
      recipients: [{ name: doc.recipientName, email: doc.recipientEmail }],
      docType: doc.type,
      role: doc.role,
      verificationCode: doc.verificationCode,
      loginUrl: `${window.location.origin}/login`,
      actorName: session.name || 'Super Admin',
    });
    toast.success(`${doc.type} co-signed and sent to ${doc.recipientName}'s portal.`);
  };

  const buildEmployeeWorkSummary = (staff) => {
    if (!staff) return '';
    const empProjects = projects.filter((p) => {
      const team = teams.find((t) => t._id === p.teamId);
      return (team?.members || []).includes(staff.internId) || (p.assignedInterns || []).includes(staff.internId);
    });
    const doneTasks = tasks.filter((t) => t.internId === staff.internId && t.status === 'done');
    const parts = [];
    if (empProjects.length) parts.push(empProjects.map((p) => p.name).join(', '));
    if (doneTasks.length) parts.push(`${doneTasks.length} completed task${doneTasks.length > 1 ? 's' : ''}`);
    return parts.join(' · ');
  };

  const openDocModalFor = (staff, type = 'Offer Letter', existingDoc = null) => {
    const targetStaff = staff || approvedStaff[0];
    setDocForm({
      type,
      recipientId: targetStaff?.internId || '',
      issueDate: existingDoc?.issueDate || new Date().toISOString().slice(0, 10),
      internshipType: existingDoc?.internshipType || 'an unpaid internship',
      duration: existingDoc?.duration || '6 months',
      startDate: existingDoc?.startDate || new Date().toISOString().slice(0, 10),
      endDate: existingDoc?.endDate || '2026-12-01',
      workingHours: existingDoc?.workingHours || '10:00 AM - 6:00 PM',
      location: existingDoc?.location || 'On-site Thane West',
      acceptByDate: existingDoc?.acceptByDate || existingDoc?.startDate || new Date().toISOString().slice(0, 10),
      durationPhrase: existingDoc?.durationPhrase || 'just two months',
      workSummary: existingDoc?.workSummary || buildEmployeeWorkSummary(targetStaff),
      stipend: existingDoc?.stipend || 'Unpaid Internship',
    });
    setDocModal(true);
  };

  const handleSelectDocRecipient = (internId) => {
    const staff = staffById.get(internId);
    setDocForm((prev) => ({
      ...prev,
      recipientId: internId,
      workSummary: buildEmployeeWorkSummary(staff),
    }));
  };

  const buildDraftDocument = () => {
    const staff = staffById.get(docForm.recipientId);
    if (!staff) return null;
    const isCert = docForm.type === 'Certificate of Appreciation';
    const prefix = isCert ? 'GSPL-CERT' : 'GSPL-OL';
    const existing = documents.find(
      (d) =>
        d.recipientId === staff.internId &&
        (isCert
          ? d.type === 'Certificate' || d.type === 'Certificate of Appreciation'
          : d.type === 'Offer Letter')
    );
    return {
      _id: existing?._id || `doc-${Date.now()}`,
      type: docForm.type,
      recipientId: staff.internId,
      recipientName: staff.name,
      recipientEmail: staff.email,
      recipientPhone: staff.phone || staff.internId,
      role: staff.role,
      issueDate: docForm.issueDate,
      internshipType: docForm.internshipType,
      duration: docForm.duration,
      startDate: docForm.startDate,
      endDate: docForm.endDate,
      workingHours: docForm.workingHours,
      location: docForm.location,
      acceptByDate: docForm.acceptByDate,
      durationPhrase: docForm.durationPhrase,
      workSummary: docForm.workSummary,
      stipend: isCert ? 'Certificate of Appreciation' : docForm.stipend,
      verificationCode:
        existing?.verificationCode || `${prefix}-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'Issued',
      adminSigned: true,
      issuedAt: new Date().toISOString(),
    };
  };

  const createDocumentRecord = async (e) => {
    e.preventDefault();
    const newDoc = buildDraftDocument();
    if (!newDoc) {
      toast.error('Please select an approved employee.');
      return;
    }
    updateStore((prev) => ({
      ...prev,
      documents: upsertDocument(prev.documents, newDoc),
      notifications: [
        {
          _id: `notif-${Date.now()}`,
          title: `${newDoc.type} assigned to ${newDoc.recipientName}`,
          detail: `Your ${newDoc.type} (${newDoc.verificationCode}) is now available in your Documents tab.`,
          time: 'Just now',
          unread: true,
          recipientId: newDoc.recipientId,
        },
        ...prev.notifications,
      ],
    }));
    addAuditLog({
      actor: session.name || 'Super Admin',
      role: 'super-admin',
      module: 'Offer Letter',
      action: `Assigned & signed ${newDoc.type} (${newDoc.verificationCode})`,
      target: newDoc.recipientName,
      severity: 'success',
    });
    setDocModal(false);
    setPreviewDoc(newDoc);
    const mailRes = await sendPortalNotification({
      type: 'document',
      recipients: [{ name: newDoc.recipientName, email: newDoc.recipientEmail }],
      docType: newDoc.type,
      role: newDoc.role,
      verificationCode: newDoc.verificationCode,
      loginUrl: `${window.location.origin}/login`,
      actorName: session.name || 'Super Admin',
    });
    toast.success(
      mailRes.deliveredCount > 0
        ? `${newDoc.type} assigned, delivered to portal & emailed to ${newDoc.recipientName}.`
        : `${newDoc.type} assigned and delivered to ${newDoc.recipientName}.`
    );
  };

  const TABS = [
    { key: 'All Programs', icon: 'dashboard', sub: 'Executive overview of dual approvals, projects, leadership & attendance.' },
    { key: 'Application Approval', icon: 'verified', badge: pendingDual.length, sub: 'Stage-2 Final Approval after HR verification (Dual Approval).' },
    { key: 'Projects', icon: 'folder_open', sub: 'Create new project requirements and track program delivery.' },
    { key: 'Team Leaders', icon: 'groups', sub: 'Manage Team Leaders, Vice Leaders, and their assigned members.' },
    { key: 'Employees & Access', icon: 'person_add', sub: 'Onboard joining employees, assign working roles, and send login credentials.' },
    { key: 'Work Reports', icon: 'fact_check', badge: pendingWorkReportsCount, sub: 'Receive and review daily work plans submitted by employees, Team Leaders, HR, and IT.' },
    { key: 'Meetings', icon: 'event', sub: 'Schedule all-programs, leadership, and review meetings.' },
    { key: 'Offer Letter', icon: 'description', sub: 'Co-sign offer letters and monitor IT document issuance.' },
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
        <div>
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

          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>Latest Daily Work Reports Received</h3>
                <p className="muted small" style={{ marginTop: 4 }}>
                  What employees plan to work on today · {pendingWorkReportsCount} awaiting your review
                </p>
              </div>
              <button type="button" className="btn-mini approve" onClick={() => setTab('Work Reports')}>
                <span className="material-symbols-outlined">fact_check</span>
                Open Work Reports ({workReports.length})
              </button>
            </div>
            {workReports.length === 0 ? (
              <p className="muted">No daily work reports submitted yet.</p>
            ) : (
              <div className="card-list">
                {workReports.slice(0, 3).map((rep) => (
                  <div className="mini-card column" key={rep._id}>
                    <div className="mini-card-head">
                      <div>
                        <strong>{rep.employeeName}</strong>{' '}
                        <span className="muted small">({rep.employeeId}) · {rep.role} · {rep.reportDate}</span>
                      </div>
                      <span
                        className="status-pill"
                        style={{ background: rep.status === 'Reviewed' ? '#2f9e5b' : '#2f6fb5' }}
                      >
                        {rep.status === 'Reviewed' ? 'Reviewed' : 'New Report'}
                      </span>
                    </div>
                    <div className="muted small" style={{ marginTop: 6, whiteSpace: 'pre-line' }}>
                      {rep.todayPlan}
                    </div>
                  </div>
                ))}
              </div>
            )}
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
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                resetMeetForm();
                setMeetModal(true);
              }}
            >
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
              <form className="panel modal" onClick={(e) => e.stopPropagation()} onSubmit={scheduleMeeting}>
                <div className="modal-head">
                  <h3>{editingMeetId ? 'Edit Meeting' : 'Schedule Meeting'}</h3>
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
                      <label>Attendee Email(s) (optional)</label>
                      <input
                        value={meetForm.attendeeEmail}
                        onChange={(e) => setMeetForm({ ...meetForm, attendeeEmail: e.target.value })}
                        placeholder="Leave blank to email group"
                      />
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
                  <button type="submit">{editingMeetId ? 'Save Changes' : 'Schedule'}</button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'Offer Letter' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Offer Letters &amp; Certificates of Appreciation</h3>
              <p className="muted small" style={{ marginTop: 4 }}>
                One row per employee with dedicated Offer Letter &amp; Appreciation Certificate PDF slots.
              </p>
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => openDocModalFor(approvedStaff[0], 'Offer Letter')}
            >
              <span className="material-symbols-outlined">note_add</span>
              Create Filled PDF
            </button>
          </div>
          <div className="table-container">
            <table className="applications-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Offer Letter</th>
                  <th>Certificate of Appreciation</th>
                </tr>
              </thead>
              <tbody>
                {groupDocumentsByEmployee(approvedStaff, documents)
                  .filter(({ employee, offerDoc, certDoc }) =>
                    matchesQuery(
                      employee.name,
                      employee.internId,
                      employee.role,
                      offerDoc?.verificationCode,
                      certDoc?.verificationCode
                    )
                  )
                  .map(({ employee, offerDoc, certDoc }) => (
                    <tr key={employee.internId}>
                      <td>
                        <strong>{employee.name}</strong>
                        <div className="muted small">{employee.internId}</div>
                        <div className="muted small">{employee.role}</div>
                      </td>
                      <td>
                        {offerDoc ? (
                          <div className="doc-slot-cell">
                            <div className="doc-slot-meta">
                              <span
                                className="status-pill"
                                style={{ background: offerDoc.adminSigned ? '#2f9e5b' : '#b5852f' }}
                              >
                                {offerDoc.status}
                              </span>
                              <code className="small">{offerDoc.verificationCode}</code>
                            </div>
                            <div className="row-actions">
                              <button type="button" className="btn-mini" onClick={() => setPreviewDoc(offerDoc)}>
                                <span className="material-symbols-outlined">picture_as_pdf</span>PDF
                              </button>
                              <button
                                type="button"
                                className="btn-mini"
                                onClick={() => openDocModalFor(employee, 'Offer Letter', offerDoc)}
                              >
                                <span className="material-symbols-outlined">edit</span>Edit
                              </button>
                              {(!offerDoc.adminSigned || offerDoc.status !== 'Issued') && (
                                <button
                                  type="button"
                                  className="btn-mini approve"
                                  onClick={() => coSignDocument(offerDoc)}
                                >
                                  <span className="material-symbols-outlined">send</span>
                                  {offerDoc.adminSigned ? 'Send to Employee' : 'Sign & Send'}
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="doc-empty-box">
                            <span className="doc-empty-msg">
                              <span className="material-symbols-outlined">info</span>
                              Offer letter not assigned yet
                            </span>
                            <button
                              type="button"
                              className="btn-mini approve"
                              onClick={() => openDocModalFor(employee, 'Offer Letter')}
                            >
                              <span className="material-symbols-outlined">add</span>Create Offer Letter
                            </button>
                          </div>
                        )}
                      </td>
                      <td>
                        {certDoc ? (
                          <div className="doc-slot-cell">
                            <div className="doc-slot-meta">
                              <span
                                className="status-pill"
                                style={{ background: certDoc.adminSigned ? '#2f9e5b' : '#b5852f' }}
                              >
                                {certDoc.status}
                              </span>
                              <code className="small">{certDoc.verificationCode}</code>
                            </div>
                            <div className="row-actions">
                              <button type="button" className="btn-mini" onClick={() => setPreviewDoc(certDoc)}>
                                <span className="material-symbols-outlined">picture_as_pdf</span>PDF
                              </button>
                              <button
                                type="button"
                                className="btn-mini"
                                onClick={() => openDocModalFor(employee, 'Certificate of Appreciation', certDoc)}
                              >
                                <span className="material-symbols-outlined">edit</span>Edit
                              </button>
                              {(!certDoc.adminSigned || certDoc.status !== 'Issued') && (
                                <button
                                  type="button"
                                  className="btn-mini approve"
                                  onClick={() => coSignDocument(certDoc)}
                                >
                                  <span className="material-symbols-outlined">send</span>
                                  {certDoc.adminSigned ? 'Send to Employee' : 'Sign & Send'}
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="doc-empty-box">
                            <span className="doc-empty-msg">
                              <span className="material-symbols-outlined">info</span>
                              Certificate not assigned yet
                            </span>
                            <button
                              type="button"
                              className="btn-mini approve"
                              onClick={() => openDocModalFor(employee, 'Certificate of Appreciation')}
                            >
                              <span className="material-symbols-outlined">add</span>Create Certificate
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {docModal && (
            <div className="modal-overlay" onClick={() => setDocModal(false)}>
              <form className="panel modal modal-wide" onClick={(e) => e.stopPropagation()} onSubmit={createDocumentRecord}>
                <div className="modal-head">
                  <h3>Generate Filled PDF Document</h3>
                  <button type="button" className="modal-close" onClick={() => setDocModal(false)}>
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="form-row">
                    <div className="form-field">
                      <label>Document Type</label>
                      <select
                        value={docForm.type}
                        onChange={(e) => setDocForm({ ...docForm, type: e.target.value })}
                      >
                        <option value="Offer Letter">Offer Letter</option>
                        <option value="Certificate of Appreciation">Certificate of Appreciation</option>
                      </select>
                    </div>
                    <div className="form-field">
                      <label>Employee <span className="req">*</span></label>
                      <select
                        value={docForm.recipientId}
                        onChange={(e) => handleSelectDocRecipient(e.target.value)}
                        required
                      >
                        <option value="">Select Employee</option>
                        {approvedStaff.map((s) => (
                          <option key={s.internId} value={s.internId}>
                            {s.name} — {s.role} ({s.internId})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-field">
                      <label>Issue Date</label>
                      <input
                        type="date"
                        value={docForm.issueDate}
                        onChange={(e) => setDocForm({ ...docForm, issueDate: e.target.value })}
                      />
                    </div>
                    {docForm.type === 'Offer Letter' ? (
                      <div className="form-field">
                        <label>Duration</label>
                        <input
                          value={docForm.duration}
                          onChange={(e) => setDocForm({ ...docForm, duration: e.target.value })}
                          placeholder="e.g. 6 months"
                        />
                      </div>
                    ) : (
                      <div className="form-field">
                        <label>Duration Phrase (Paragraph 1)</label>
                        <input
                          value={docForm.durationPhrase}
                          onChange={(e) => setDocForm({ ...docForm, durationPhrase: e.target.value })}
                          placeholder="e.g. just two months"
                        />
                      </div>
                    )}
                  </div>

                  {docForm.type === 'Offer Letter' ? (
                    <>
                      <div className="form-row">
                        <div className="form-field">
                          <label>Start Date</label>
                          <input
                            type="date"
                            value={docForm.startDate}
                            onChange={(e) => setDocForm({ ...docForm, startDate: e.target.value })}
                          />
                        </div>
                        <div className="form-field">
                          <label>End Date</label>
                          <input
                            type="date"
                            value={docForm.endDate}
                            onChange={(e) => setDocForm({ ...docForm, endDate: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="form-row">
                        <div className="form-field">
                          <label>Working Hours</label>
                          <input
                            value={docForm.workingHours}
                            onChange={(e) => setDocForm({ ...docForm, workingHours: e.target.value })}
                          />
                        </div>
                        <div className="form-field">
                          <label>Location</label>
                          <input
                            value={docForm.location}
                            onChange={(e) => setDocForm({ ...docForm, location: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="form-row">
                        <div className="form-field">
                          <label>Internship Phrase</label>
                          <input
                            value={docForm.internshipType}
                            onChange={(e) => setDocForm({ ...docForm, internshipType: e.target.value })}
                            placeholder="an unpaid internship"
                          />
                        </div>
                        <div className="form-field">
                          <label>Accept By Date</label>
                          <input
                            type="date"
                            value={docForm.acceptByDate}
                            onChange={(e) => setDocForm({ ...docForm, acceptByDate: e.target.value })}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="form-field">
                      <label>Employee Work / Project Highlight (auto-filled)</label>
                      <input
                        value={docForm.workSummary}
                        onChange={(e) => setDocForm({ ...docForm, workSummary: e.target.value })}
                        placeholder="e.g. Core Attendance Platform · 2 completed tasks"
                      />
                    </div>
                  )}
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-mini" onClick={() => setDocModal(false)}>Cancel</button>
                  <button
                    type="button"
                    className="btn-mini"
                    onClick={() => {
                      const draft = buildDraftDocument();
                      if (!draft) {
                        toast.error('Please select an approved employee first.');
                        return;
                      }
                      setPreviewDoc(draft);
                    }}
                  >
                    <span className="material-symbols-outlined">visibility</span>Live Preview
                  </button>
                  <button type="submit">Generate &amp; Preview PDF</button>
                </div>
              </form>
            </div>
          )}

          {previewDoc && (
            <div className="modal-overlay" onClick={() => setPreviewDoc(null)}>
              <div className="panel modal modal-pdf" onClick={(e) => e.stopPropagation()}>
                <div className="modal-head">
                  <h3>{previewDoc.type} — {previewDoc.recipientName}</h3>
                  <button type="button" className="modal-close" onClick={() => setPreviewDoc(null)}>
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="pdf-preview-stage">
                    <DocumentTemplate doc={previewDoc} />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-mini" onClick={() => printSinglePagePdf('.pdf-preview-stage .pdf-sheet')}>
                    <span className="material-symbols-outlined">picture_as_pdf</span>Print / Save PDF
                  </button>
                  <button type="button" className="btn-mini approve" onClick={() => setPreviewDoc(null)}>Close</button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'Work Reports' && (
        <AdminWorkReportsPanel
          store={store}
          updateStore={updateStore}
          addAuditLog={addAuditLog}
          actorName={session.name || 'Super Admin'}
          searchQuery={search}
        />
      )}

      {tab === 'Employees & Access' && (
        <EmployeeAccessPanel
          store={store}
          updateStore={updateStore}
          addAuditLog={addAuditLog}
          actorName={session.name || 'Super Admin'}
          actorRole="super-admin"
          searchQuery={search}
        />
      )}
    </PortalLayout>
  );
};

export default SuperAdminDashboard;
