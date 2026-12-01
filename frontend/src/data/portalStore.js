import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API } from '../config';

const STORAGE_KEY = 'gspl_internal_portal_clean_v1';

const INITIAL_STATE = {
  roles: [
    { _id: 'role-1', title: 'Full Stack Developer', department: 'Engineering', active: true, headcount: 4 },
    { _id: 'role-2', title: 'UI/UX Designer', department: 'Design', active: true, headcount: 2 },
    { _id: 'role-3', title: 'QA Automation Engineer', department: 'Quality', active: true, headcount: 2 },
    { _id: 'role-4', title: 'Data & AI Analyst', department: 'Analytics', active: true, headcount: 2 },
  ],
  applications: [],
  teams: [],
  projects: [],
  tasks: [],
  meetings: [],
  attendance: [],
  leaveRequests: [],
  emails: [],
  gmailConnected: true,
  gmailAccount: 'alphagspl628@gmail.com',
  documents: [],
  onboardingRecords: [],
  systemServices: [
    { id: 'svc-1', name: 'Portal Web & Auth Gateway', status: 'Operational', uptime: '99.98%', lastCheck: 'Just now' },
    { id: 'svc-2', name: 'PocketBase / SQLite Engine', status: 'Operational', uptime: '99.95%', lastCheck: '2 mins ago' },
    { id: 'svc-3', name: 'Gmail SMTP / OAuth Relay', status: 'Operational', uptime: '99.90%', lastCheck: '5 mins ago' },
    { id: 'svc-4', name: 'Document & Resume Vault', status: 'Operational', uptime: '99.90%', lastCheck: 'Just now' },
  ],
  maintenanceWindows: [],
  auditLogs: [],
  workReports: [],
  notifications: [],
};

function clearLegacyDemoKeys() {
  try {
    localStorage.removeItem('gspl_internal_portal_v2');
    localStorage.removeItem('gspl_internal_portal_live_v1');
    localStorage.removeItem('gspl_allocated_emp_ids');
  } catch {
    // Ignore storage errors
  }
}

function readStore() {
  try {
    clearLegacyDemoKeys();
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

          // Retain local applications (directly onboarded staff) not yet in backend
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
