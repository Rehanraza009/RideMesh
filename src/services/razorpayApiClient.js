// ==============================================================================
// STAGE C5: PURE CLIENT RAZORPAY TEST MODE API & CHECKOUT ADAPTER
// Zero Firebase config import so Node tests & Vite client share one implementation.
// ==============================================================================
import { isRazorpayTestEnabled } from './paymentRules.js';

const RAZORPAY_CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let checkoutScriptPromise = null;

export function getPaymentBackendBaseUrl(envObj = null) {
  const source = envObj || (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {});
  const raw = String(source?.VITE_PAYMENT_API_BASE_URL || 'http://localhost:8787').trim();
  return raw.replace(/\/+$/, '');
}

async function resolveFirebaseIdToken(authUser, forceRefresh = false) {
  if (!authUser || typeof authUser.getIdToken !== 'function') {
    throw new Error('Authentication required. Please log in again before starting Razorpay Test Mode.');
  }
  try {
    return await authUser.getIdToken(forceRefresh);
  } catch (err) {
    throw new Error(err?.message || 'Unable to obtain a valid Firebase authentication token.');
  }
}

export async function callRazorpayBackend(
  endpointPath,
  {
    method = 'POST',
    body = null,
    requiresAuth = true,
    apiBaseUrl = null,
    authUser = null,
    fetchImpl = null,
    envObj = null,
    timeoutMs = 15000
  } = {}
) {
  const fetcher = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetcher) {
    throw new Error('Network fetch client is unavailable in this environment.');
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const err = new Error('No internet connection. Please reconnect and try again.');
    err.code = 'OFFLINE';
    throw err;
  }

  const baseUrl = (apiBaseUrl || getPaymentBackendBaseUrl(envObj)).replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('Online payment verification service is currently unavailable.');
  }

  const execRequest = async (forceTokenRefresh = false) => {
    const headers = { 'Content-Type': 'application/json' };
    if (requiresAuth) {
      const token = await resolveFirebaseIdToken(authUser, forceTokenRefresh);
      headers.Authorization = `Bearer ${token}`;
    }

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
        ...(controller ? { signal: controller.signal } : {}),
        ...(body !== null ? { body: JSON.stringify(body) } : {})
      });
    } catch (netErr) {
      if (netErr?.name === 'AbortError') {
        const timeoutErr = new Error(
          'Payment verification request timed out. Check your connection and tap Sync Test Payment Status.'
        );
        timeoutErr.code = 'NETWORK_TIMEOUT';
        throw timeoutErr;
      }
      throw new Error(
        `Cannot reach payment backend at ${baseUrl}. Ensure the Stage C5 server is running and reachable.`
      );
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

  let { response, data } = await execRequest(false);

  if (
    requiresAuth &&
    response.status === 401 &&
    (data?.code === 'TOKEN_EXPIRED' || String(data?.message || '').toLowerCase().includes('expired'))
  ) {
    ({ response, data } = await execRequest(true));
  }

  if (!response.ok || data?.ok === false) {
    const err = new Error(
      data?.message || `Payment verification backend returned status ${response.status}.`
    );
    err.status = response.status;
    err.code = data?.code || 'PAYMENT_BACKEND_ERROR';
    err.payload = data;
    throw err;
  }

  return data;
}

export function loadRazorpayCheckoutScript(timeoutMs = 12000) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser or Capacitor WebView context.'));
  }
  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(window.Razorpay);
  }
  if (checkoutScriptPromise) return checkoutScriptPromise;

  checkoutScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_CHECKOUT_SRC}"]`);
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      checkoutScriptPromise = null;
      reject(new Error('Timed out loading Razorpay Checkout SDK. Check internet connectivity and try again.'));
    }, timeoutMs);

    const onReady = () => {
      if (done) return;
      clearTimeout(timer);
      done = true;
      if (typeof window.Razorpay === 'function') {
        resolve(window.Razorpay);
      } else {
        checkoutScriptPromise = null;
        reject(new Error('Razorpay Checkout SDK loaded but window.Razorpay was unavailable.'));
      }
    };

    const onError = () => {
      if (done) return;
      clearTimeout(timer);
      done = true;
      checkoutScriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout SDK. Please check network connection.'));
    };

    if (existing) {
      existing.addEventListener('load', onReady, { once: true });
      existing.addEventListener('error', onError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SRC;
    script.async = true;
    script.onload = onReady;
    script.onerror = onError;
    document.head.appendChild(script);
  });

  return checkoutScriptPromise;
}

export async function openRazorpayTestCheckout({
  order,
  user = null,
  bookingId = '',
  routeLabel = 'RideMesh Test Settlement',
  RazorpayConstructor = null
}) {
  if (!order?.keyId || !order?.orderId || !order?.amountInPaise) {
    throw new Error('Invalid Razorpay Test order response from backend.');
  }
  if (!String(order.keyId).startsWith('rzp_test_')) {
    throw new Error('Blocked non-test Razorpay key in Stage C5 Test Mode.');
  }

  const Rzp = RazorpayConstructor || (await loadRazorpayCheckoutScript());

  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true;
      resolve(payload);
    };

    try {
      const rzp = new Rzp({
        key: order.keyId,
        amount: order.amountInPaise,
        currency: order.currency || 'INR',
        name: 'RideMesh (Test Mode)',
        description: `TEST ONLY — No real charge (${routeLabel})`,
        order_id: order.orderId,
        prefill: {
          name: user?.fullName || user?.name || 'RideMesh Passenger',
          email: user?.email || '',
          contact: user?.phoneNumber || user?.phone || ''
        },
        notes: {
          bookingId: String(bookingId || order.bookingId || ''),
          environment: 'TEST',
          disclaimer: 'No real money charged'
        },
        theme: { color: '#235347' },
        handler(response) {
          finish({
            outcome: 'captured_callback',
            razorpayOrderId: response?.razorpay_order_id || order.orderId,
            razorpayPaymentId: response?.razorpay_payment_id || '',
            razorpaySignature: response?.razorpay_signature || ''
          });
        },
        modal: {
          confirm_close: true,
          ondismiss() {
            finish({
              outcome: 'dismissed',
              reason: 'Razorpay Test Checkout dismissed before completing payment.'
            });
          }
        }
      });

      if (typeof rzp.on === 'function') {
        rzp.on('payment.failed', (failResp) => {
          finish({
            outcome: 'failed',
            reason:
              failResp?.error?.description ||
              failResp?.error?.reason ||
              'Razorpay Test payment failed.',
            paymentId: failResp?.error?.metadata?.payment_id || ''
          });
        });
      }

      rzp.open();
    } catch (err) {
      finish({
        outcome: 'failed',
        reason: err?.message || 'Unable to launch Razorpay Test Checkout modal.'
      });
    }
  });
}

export function createRazorpayTestClient(getDefaultAuthUser = () => null) {
  return {
    isEnabled(envObj = null) {
      return isRazorpayTestEnabled(envObj);
    },

    async checkHealth(opts = {}) {
      return callRazorpayBackend('/api/payments/razorpay/health', {
        method: 'GET',
        requiresAuth: false,
        ...opts
      });
    },

    async createOrder({ bookingId, ...opts }) {
      if (!this.isEnabled(opts.envObj)) {
        throw new Error('Razorpay Test Mode is currently disabled.');
      }
      return callRazorpayBackend('/api/payments/razorpay/create-order', {
        method: 'POST',
        body: { bookingId },
        authUser: opts.authUser || getDefaultAuthUser(),
        ...opts
      });
    },

    async verifyPayment({
      bookingId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      ...opts
    }) {
      return callRazorpayBackend('/api/payments/razorpay/verify', {
        method: 'POST',
        body: {
          bookingId,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: razorpaySignature
        },
        authUser: opts.authUser || getDefaultAuthUser(),
        ...opts
      });
    },

    async syncPaymentStatus({ bookingId, ...opts }) {
      return callRazorpayBackend('/api/payments/razorpay/sync-status', {
        method: 'POST',
        body: { bookingId },
        authUser: opts.authUser || getDefaultAuthUser(),
        ...opts
      });
    },

    async markCancelledOrFailed({ bookingId, outcome = 'CANCELLED', reason = '', ...opts }) {
      return callRazorpayBackend('/api/payments/razorpay/cancel', {
        method: 'POST',
        body: { bookingId, outcome, reason },
        authUser: opts.authUser || getDefaultAuthUser(),
        ...opts
      });
    },

    async executeCheckoutAndVerify({
      bookingId,
      user = null,
      routeLabel = '',
      RazorpayConstructor = null,
      ...opts
    }) {
      const order = await this.createOrder({ bookingId, ...opts });
      const checkoutOutcome = await openRazorpayTestCheckout({
        order,
        user,
        bookingId,
        routeLabel,
        RazorpayConstructor
      });

      if (checkoutOutcome.outcome === 'dismissed') {
        await this.markCancelledOrFailed({
          bookingId,
          outcome: 'CANCELLED',
          reason: checkoutOutcome.reason,
          ...opts
        }).catch(() => {});
        return {
          status: 'CANCELLED',
          verified: false,
          cancelled: true,
          orderId: order.orderId,
          message: 'Razorpay Test checkout cancelled. No real charge was made.'
        };
      }

      if (checkoutOutcome.outcome === 'failed') {
        await this.markCancelledOrFailed({
          bookingId,
          outcome: 'FAILED',
          reason: checkoutOutcome.reason,
          ...opts
        }).catch(() => {});
        return {
          status: 'FAILED',
          verified: false,
          failed: true,
          orderId: order.orderId,
          message: checkoutOutcome.reason || 'Razorpay Test payment failed.'
        };
      }

      const verifiedRes = await this.verifyPayment({
        bookingId,
        razorpayOrderId: checkoutOutcome.razorpayOrderId,
        razorpayPaymentId: checkoutOutcome.razorpayPaymentId,
        razorpaySignature: checkoutOutcome.razorpaySignature,
        ...opts
      });

      return {
        status: verifiedRes?.testPayment?.paymentStatus || 'PAID',
        verified: Boolean(verifiedRes?.verified),
        testPayment: verifiedRes?.testPayment || null,
        orderId: order.orderId,
        message: 'Razorpay Test payment verified by server (Simulated — not real money).'
      };
    }
  };
}
