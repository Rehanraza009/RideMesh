// ==============================================================================
// STAGE D2.3: HOSTED NOTIFICATION BACKEND API CLIENT (COLD-START RESILIENT)
// Calls /api/notifications/* with Firebase ID tokens and zero localhost leaks.
// Feature-gated via VITE_ENABLE_PUSH_NOTIFICATIONS === 'true'.
// ==============================================================================
import { getOtpBackendBaseUrl } from './otpApiClient.js';
import { isPushNotificationsEnabled, maskSecretForLogs } from './pushNotificationRules.js';

async function resolveDefaultAuthUser() {
  try {
    const mod = await import('../firebase/config.js');
    return mod?.auth?.currentUser || null;
  } catch {
    return null;
  }
}

const COLD_START_TIMEOUT_MS = 25000;
const COLD_START_RETRY_DELAY_MS = 1500;
const RETRYABLE_HTTP_STATUSES = new Set([502, 503, 504]);

export function getNotificationBackendBaseUrl(envObj = null) {
  const source = envObj || (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {});
  const explicit = String(source?.VITE_NOTIFICATION_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (explicit) {
    const isProd = String(source?.MODE || source?.VITE_APP_ENV || '').toLowerCase() === 'production';
    const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(explicit);
    if (isProd && isLocal) return '';
    return explicit;
  }
  return getOtpBackendBaseUrl(source);
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callNotificationBackend(
  endpointPath,
  {
    method = 'POST',
    body = null,
    authUser = null,
    apiBaseUrl = null,
    fetchImpl = null,
    envObj = null,
    timeoutMs = COLD_START_TIMEOUT_MS,
    maxColdStartRetries = 1,
    retryDelayMs = COLD_START_RETRY_DELAY_MS
  } = {}
) {
  if (!isPushNotificationsEnabled(envObj)) {
    return { ok: false, skipped: true, reason: 'PUSH_FEATURE_DISABLED' };
  }

  const fetcher = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetcher) {
    throw new Error('Network client unavailable.');
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const offlineErr = new Error('Offline.');
    offlineErr.code = 'OFFLINE';
    throw offlineErr;
  }

  const baseUrl = String(apiBaseUrl || getNotificationBackendBaseUrl(envObj) || '').replace(/\/+$/, '');
  if (!baseUrl) {
    return { ok: false, skipped: true, reason: 'NOTIFICATION_API_UNCONFIGURED' };
  }

  const activeUser = authUser || (await resolveDefaultAuthUser());
  if (!activeUser || typeof activeUser.getIdToken !== 'function') {
    const authErr = new Error('Authenticated Firebase session required.');
    authErr.code = 'MISSING_AUTH_SESSION';
    throw authErr;
  }

  const execOnce = async (forceRefresh = false) => {
    const token = await activeUser.getIdToken(forceRefresh);
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer =
      controller && timeoutMs > 0
        ? setTimeout(() => {
            controller.abort();
          }, timeoutMs)
        : null;

    let response;
    try {
      response = await fetcher(`${baseUrl}${endpointPath}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {}),
        ...(body !== null ? { body: JSON.stringify(body) } : {})
      });
    } catch (netErr) {
      const e = new Error(maskSecretForLogs(netErr?.message || 'Notification server unreachable.'));
      e.code = netErr?.name === 'AbortError' ? 'COLD_START_TIMEOUT' : 'NOTIFICATION_NETWORK_ERROR';
      e.retryable = true;
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return { response, data };
  };

  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      let { response, data } = await execOnce(false);
      if (response.status === 401) {
        ({ response, data } = await execOnce(true));
      }
      if (RETRYABLE_HTTP_STATUSES.has(response.status) && attempt <= maxColdStartRetries) {
        await waitMs(retryDelayMs);
        continue;
      }
      if (!response.ok) {
        const err = new Error(maskSecretForLogs(data?.message || `Notification request failed (${response.status}).`));
        err.code = data?.code || 'NOTIFICATION_API_ERROR';
        err.status = response.status;
        throw err;
      }
      return data || { ok: true };
    } catch (err) {
      if (err?.retryable && attempt <= maxColdStartRetries) {
        await waitMs(retryDelayMs);
        continue;
      }
      throw err;
    }
  }
}

export function createNotificationApiClient({
  getAuthUser = null,
  apiBaseUrl = null,
  fetchImpl = null,
  envObj = null
} = {}) {
  const resolveUser = async () => {
    if (typeof getAuthUser === 'function') return getAuthUser();
    return resolveDefaultAuthUser();
  };
  return {
    async registerDevice(payload) {
      return callNotificationBackend('/api/notifications/devices/register', {
        method: 'POST',
        body: payload,
        authUser: await resolveUser(),
        apiBaseUrl,
        fetchImpl,
        envObj
      });
    },

    async revokeDevice(payload) {
      return callNotificationBackend('/api/notifications/devices/revoke', {
        method: 'POST',
        body: payload,
        authUser: await resolveUser(),
        apiBaseUrl,
        fetchImpl,
        envObj
      });
    },

    async updatePreferences(payload) {
      return callNotificationBackend('/api/notifications/devices/preferences', {
        method: 'POST',
        body: payload,
        authUser: await resolveUser(),
        apiBaseUrl,
        fetchImpl,
        envObj
      });
    },

    async dispatchEvent(payload) {
      return callNotificationBackend('/api/notifications/dispatch', {
        method: 'POST',
        body: payload,
        authUser: await resolveUser(),
        apiBaseUrl,
        fetchImpl,
        envObj
      });
    },

    async reconcileDispatches(payload = {}) {
      return callNotificationBackend('/api/notifications/reconcile', {
        method: 'POST',
        body: payload,
        authUser: await resolveUser(),
        apiBaseUrl,
        fetchImpl,
        envObj
      });
    }
  };
}

export const notificationApiClient = createNotificationApiClient();
