import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { API } from './config';
import { useToast, apiError } from './Toast';
import { isBlank } from './validation';
import { usePortalStore } from './data/portalStore';

const ROLE_ROUTES = {
  'super-admin': '/super-admin',
  hr: '/hr',
  'team-leader': '/team-leader',
  employee: '/employee',
  it: '/it',
};

const ADMIN_DEFAULT_PASSWORD = 'admin123';

const Login = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { store } = usePortalStore();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const persistSession = (role, user, token = '') => {
    localStorage.setItem('portalRole', role);
    localStorage.setItem('portalUserName', user.name);
    localStorage.setItem('portalUserEmail', user.email);
    localStorage.setItem('portalUserId', user.id);
    if (token) {
      localStorage.setItem('portalToken', token);
    }

    if (role === 'super-admin') {
      localStorage.setItem('adminToken', token || 'admin');
    } else if (role === 'team-leader') {
      localStorage.setItem('internId', user.id);
      localStorage.setItem('internName', user.name);
      localStorage.setItem('isTeamLeader', 'true');
    } else if (role === 'employee') {
      localStorage.setItem('internId', user.id);
      localStorage.setItem('internName', user.name);
      localStorage.removeItem('isTeamLeader');
    }
  };

  const resolvePortalAccount = (rawId) => {
    const val = rawId.trim().toLowerCase();

    if (val === 'admin' || val === 'superadmin' || val === 'emp-2026-0001' || val.startsWith('superadmin@') || val.startsWith('admin@')) {
      return {
        role: 'super-admin',
        name: 'Vikramaditya Rao',
        email: val.includes('@') ? val : 'superadmin@gspl.in',
        id: 'EMP-2026-0001',
        password: ADMIN_DEFAULT_PASSWORD,
      };
    }

    const staffMatch = (store.applications || []).find(
      (a) =>
        a.status === 'approved' &&
        ((a.email && a.email.toLowerCase() === val) ||
          (a.internId && a.internId.toLowerCase() === val))
    );

    if (staffMatch) {
      const assignedRole =
        staffMatch.portalRole ||
        (staffMatch.isSuperAdmin ? 'super-admin' : staffMatch.isTeamLeader ? 'team-leader' : 'employee');
      return {
        role: assignedRole,
        name: staffMatch.name,
        email: staffMatch.email,
        id: staffMatch.internId,
        password: staffMatch.password || '',
        fromLocalStore: true,
      };
    }

    return null;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (isBlank(identifier) || isBlank(password)) {
      const msg = 'Employee Code / Work Email ID and Password are both required.';
      setError(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    setError('');

    const trimmedId = identifier.trim();
    const localAccount = resolvePortalAccount(trimmedId);

    try {
      // If this user was created/updated in the local portal store with a custom password or role,
      // verify against their assigned credentials first so newly onboarded employees can log in immediately.
      if (localAccount?.fromLocalStore && localAccount.password) {
        if (password !== localAccount.password) {
          throw new Error('Invalid password for this account.');
        }
        persistSession(localAccount.role, localAccount);
        toast.success(`Welcome, ${localAccount.name}.`);
        navigate(ROLE_ROUTES[localAccount.role] || '/employee');
        setLoading(false);
        return;
      }

      // 1. Try unified backend portal login endpoint
      try {
        const portalRes = await axios.post(
          `${API}/api/portal/login`,
          { identifier: trimmedId, password },
          { timeout: 3500 }
        );
        if (portalRes.data?.ok && portalRes.data?.role) {
          const user = {
            name: portalRes.data.name,
            email: portalRes.data.email,
            id: portalRes.data.id,
          };
          persistSession(portalRes.data.role, user, portalRes.data.token);
          toast.success(`Welcome, ${user.name}.`);
          navigate(ROLE_ROUTES[portalRes.data.role] || '/employee');
          setLoading(false);
          return;
        }
      } catch (portalErr) {
        // Fall back to local store when backend doesn't have the record or PocketBase isn't configured.
        const st = portalErr.response?.status;
        if (portalErr.response && st !== 404 && !(localAccount?.fromLocalStore && st === 500)) {
          throw portalErr;
        }
      }

      // 2. Offline / local fallback: only Admin / Super Admin or onboarded employees in local store
      if (!localAccount) {
        throw new Error('Account not found. Only Admin / Super Admin or onboarded employees can sign in.');
      }

      if (localAccount.role === 'super-admin') {
        try {
          await axios.post(`${API}/api/admin/login`, { password }, { timeout: 3000 });
        } catch (err) {
          if (err.response && !localAccount.fromLocalStore) throw err;
          if (password !== ADMIN_DEFAULT_PASSWORD) {
            throw new Error('Invalid Admin / Super Admin password.');
          }
        }
      } else {
        if (!localAccount.password || password !== localAccount.password) {
          throw new Error('Invalid credentials. Please check your ID/email and password.');
        }
      }

      persistSession(localAccount.role, localAccount);
      toast.success(`Welcome, ${localAccount.name}.`);
      navigate(ROLE_ROUTES[localAccount.role] || '/employee');
    } catch (err) {
      const msg = apiError(err, 'Invalid credentials. Please check your ID/email and password.');
      setError(msg);
      toast.error(msg);
    }

    setLoading(false);
  };

  return (
    <div className="auth-screen">
      <div className="auth-card auth-card-wide">
        <div className="auth-brand-badge">
          {/* <span className="brand-mark" style={{ width: 42, height: 42, fontSize: '0.95rem' }}>GS</span> */}
          <div>
            <h1>GSPL Internal Portal</h1>
            <p className="auth-sub" style={{ marginBottom: 0 }}>Sign in to your Attendance &amp; Operations workspace</p>
          </div>
        </div>

        <form onSubmit={submit} noValidate style={{ marginTop: 22 }}>
          <div className="form-field" style={{ marginBottom: 14 }}>
            <label htmlFor="login-identifier">Employee Code / Work Email ID <span className="req">*</span></label>
            <input
              id="login-identifier"
              type="text"
              placeholder="e.g. EMP-2026-0001 or superadmin@gspl.in"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="form-field" style={{ marginBottom: 18 }}>
            <label htmlFor="login-password">Password <span className="req">*</span></label>
            <input
              id="login-password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && <p className="auth-error">{error}</p>}

          <button type="submit" disabled={loading}>
            <span className="material-symbols-outlined">login</span>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
