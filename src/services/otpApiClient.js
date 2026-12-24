// ==============================================================================
// STAGE D1: HOSTED RENDER OTP API CLIENT WITH COLD-START TOLERANCE & RECOVERY
// Zero localhost production dependency. Never caches or logs secrets or OTPs.
// ==============================================================================

const COLD_START_TIMEOUT_MS = 25000;
const COLD_START_RETRY_DELAY_MS = 1500;
const RETRYABLE_HTTP_STATUSES = new Set([502, 503, 504]);

export function getOtpBackendBaseUrl(envObj = null) {
  const source = envObj || (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {});
  const raw = String(source?.VITE_OTP_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  const isProd = String(source?.MODE || source?.VITE_APP_ENV || '').toLowerCase() === 'production';
  const isLocalHostUrl = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw);
  if (isProd && isLocalHostUrl) {
    return '';
  }
  return raw;
}

export function isValidFourDigitOtpInput(value) {
  return typeof value === 'string' && /^\d{4}$/.test(value.trim());
}

export function createVerifyIdempotencyKey(bookingId, nonce = null) {
  const rand =
    nonce ||
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);
  return `v_${String(bookingId || '').slice(0, 48)}_${rand}`.slice(0, 110);
}

async function resolveFirebaseIdToken(authUser, forceRefresh = false) {
  if (!authUser || typeof authUser.getIdToken !== 'function') {
    const err = new Error('Please sign in again before accessing ride OTP verification.');
    err.code = 'MISSING_AUTH_SESSION';
    throw err;
  }
  return authUser.getIdToken(forceRefresh);
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callOtpBackend(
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
    retryDelayMs = COLD_START_RETRY_DELAY_MS,
    onConnectingChange = null
  } = {}
) {
  const fetcher = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetcher) {
    throw new Error('Network client unavailable.');
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const err = new Error('You are offline. Connect to the internet for live OTP verification.');
    err.code = 'OFFLINE';
    throw err;
  }

  const baseUrl = String(apiBaseUrl || getOtpBackendBaseUrl(envObj) || '').replace(/\/+$/, '');
  if (!baseUrl) {
    const err = new Error(
      'Hosted OTP verification service URL (VITE_OTP_API_BASE_URL) is not configured yet.'
    );
    err.code = 'OTP_SERVICE_UNCONFIGURED';
    throw err;
  }

  const emitConnecting = (statusObj) => {
    if (typeof onConnectingChange === 'function') {
      try {
        onConnectingChange(statusObj);
      } catch {
        // Ignore observer callback errors
      }
    }
  };

  const runOnce = async (forceTokenRefresh = false) => {
    const headers = { 'Content-Type': 'application/json' };
    const token = await resolveFirebaseIdToken(authUser, forceTokenRefresh);
    headers.Authorization = `Bearer ${token}`;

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
        headers,
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {}),
        ...(body !== null ? { body: JSON.stringify(body) } : {})
      });
    } catch (netErr) {
      if (netErr?.name === 'AbortError') {
        const timeoutErr = new Error(
          'OTP verification server is waking up or timed out. Please retry shortly.'
        );
        timeoutErr.code = 'COLD_START_TIMEOUT';
        timeoutErr.retryable = true;
        throw timeoutErr;
      }
      const connErr = new Error('Unable to reach the OTP verification server. Check your internet connection.');
      connErr.code = 'OTP_NETWORK_ERROR';
      connErr.retryable = true;
      throw connErr;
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

  emitConnecting({ connecting: true, wakingService: false, attempt: 1 });

  try {
    let attempt = 0;
    while (true) {
      attempt += 1;
      try {
        let { response, data } = await runOnce(false);

        if (
          response.status === 401 &&
          (data?.code === 'TOKEN_EXPIRED' || String(data?.message || '').toLowerCase().includes('expired'))
        ) {
          ({ response, data } = await runOnce(true));
        }

        if (RETRYABLE_HTTP_STATUSES.has(response.status) && attempt <= maxColdStartRetries) {
          emitConnecting({ connecting: true, wakingService: true, attempt: attempt + 1 });
          await waitMs(retryDelayMs);
          continue;
        }

        if (!response.ok || data?.ok === false) {
          const err = new Error(
            data?.message || `OTP verification service returned status ${response.status}.`
          );
          err.status = response.status;
          err.code = data?.code || 'OTP_BACKEND_ERROR';
          err.payload = data;
          throw err;
        }

        return data;
      } catch (err) {
        if (err?.retryable && attempt <= maxColdStartRetries) {
          emitConnecting({ connecting: true, wakingService: true, attempt: attempt + 1 });
          await waitMs(retryDelayMs);
          continue;
        }
        throw err;
      }
    }
  } finally {
    emitConnecting({ connecting: false, wakingService: false, attempt: 0 });
  }
}

export function createOtpClient(getAuthUserFn = () => null, defaults = {}) {
  const resolveAuth = (overrideUser) => overrideUser || getAuthUserFn();

  return {
    issueOrGetPassengerOtp({ bookingId, authUser = null, ...opts } = {}) {
      return callOtpBackend('/api/otp/issue', {
        method: 'POST',
        body: { bookingId },
        authUser: resolveAuth(authUser),
        ...defaults,
        ...opts
      });
    },

    replacePassengerOtp({ bookingId, authUser = null, ...opts } = {}) {
      return callOtpBackend('/api/otp/replace', {
        method: 'POST',
        body: { bookingId },
        authUser: resolveAuth(authUser),
        ...defaults,
        ...opts
      });
    },

    getPassengerOtp({ bookingId, authUser = null, ...opts } = {}) {
      return callOtpBackend(`/api/otp/passenger/${encodeURIComponent(String(bookingId || '').trim())}`, {
        method: 'GET',
        authUser: resolveAuth(authUser),
        ...defaults,
        ...opts
      });
    },

    verifyOtpAndStartBooking({ bookingId, otp, idempotencyKey = '', authUser = null, ...opts } = {}) {
      const cleanOtp = String(otp ?? '').trim();
      if (!isValidFourDigitOtpInput(cleanOtp)) {
        const err = new Error('Please enter the exact 4-digit OTP shared by your passenger.');
        err.code = 'INVALID_OTP_FORMAT';
        return Promise.reject(err);
      }
      const key = idempotencyKey || createVerifyIdempotencyKey(bookingId);
      return callOtpBackend('/api/otp/verify', {
        method: 'POST',
        body: { bookingId, otp: cleanOtp, idempotencyKey: key },
        authUser: resolveAuth(authUser),
        ...defaults,
        ...opts
      });
    }
  };
}
