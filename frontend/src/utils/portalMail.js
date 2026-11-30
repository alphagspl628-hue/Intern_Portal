import axios from 'axios';
import { API } from '../config';

/**
 * Send a structured portal notification email (meeting, interview, project, task, document, approval)
 * via the Express backend's `/api/portal/notify` endpoint.
 */
export async function sendPortalNotification(payload) {
  try {
    const res = await axios.post(`${API}/api/portal/notify`, payload, { timeout: 15000 });
    return {
      ok: !!res.data?.ok,
      deliveredCount: res.data?.deliveredCount || 0,
      total: res.data?.total || 0,
      error: res.data?.error || '',
    };
  } catch (err) {
    return {
      ok: false,
      deliveredCount: 0,
      total: Array.isArray(payload?.recipients) ? payload.recipients.length : 1,
      error: err.response?.data?.error || err.message || 'Backend mail service unreachable.',
    };
  }
}

/**
 * Send a direct email (used by HR Gmail Compose) via `/api/sendMail`.
 */
export async function sendDirectEmail({ to, subject, body, html }) {
  try {
    const res = await axios.post(
      `${API}/api/sendMail`,
      { to, subject, body, html },
      { timeout: 15000 }
    );
    return {
      ok: !!res.data?.ok,
      delivered: !!res.data?.delivered,
      via: res.data?.via || '',
      error: res.data?.error || res.data?.message || '',
    };
  } catch (err) {
    return {
      ok: false,
      delivered: false,
      via: '',
      error: err.response?.data?.error || err.message || 'Backend mail service unreachable.',
    };
  }
}
