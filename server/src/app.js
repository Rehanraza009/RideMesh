// ==============================================================================
// STAGE C5: EXPRESS APP FOR ISOLATED RAZORPAY TEST MODE ENDPOINTS
// Features: Firebase ID token verification, restricted CORS, rate limiting,
// raw-body webhook signature check, zero secret leakage in responses/logs.
// ==============================================================================
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { HttpApiError, createRazorpayBackendService } from './razorpayBackendService.js';

export function createPaymentApp({
  config,
  adminAuth,
  db,
  razorpayClient,
  serviceOverride = null
}) {
  const app = express();
  app.disable('x-powered-by');

  const service =
    serviceOverride ||
    createRazorpayBackendService({
      db,
      razorpayClient,
      config
    });

  const allowedSet = new Set((config?.allowedOrigins || []).map((o) => String(o).trim()));
  const corsMiddleware = cors({
    origin(origin, callback) {
      // Allow native mobile/same-origin requests without Origin header, plus explicit allowlist
      if (!origin || allowedSet.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new HttpApiError(403, 'CORS_ORIGIN_FORBIDDEN', 'Origin is not permitted by CORS policy.'));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  });

  app.use(corsMiddleware);

  const limiter = rateLimit({
    windowMs: config?.rateLimitWindowMs || 60000,
    max: config?.rateLimitMaxRequests || 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many payment requests. Please wait briefly and try again.'
    }
  });

  app.use('/api/payments/razorpay', limiter);

  // Webhook MUST read raw bytes BEFORE express.json parses other routes
  app.post(
    '/api/payments/razorpay/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req, res) => {
      try {
        const result = await service.handleWebhook({
          rawBody: req.body,
          signatureHeader: req.get('x-razorpay-signature') || '',
          eventIdHeader: req.get('x-razorpay-event-id') || ''
        });
        res.status(200).json(result);
      } catch (err) {
        const status = err instanceof HttpApiError ? err.status : 500;
        res.status(status).json({
          ok: false,
          code: err?.code || 'WEBHOOK_ERROR',
          message: err?.message || 'Unable to process webhook.'
        });
      }
    }
  );

  app.use(express.json({ limit: '64kb' }));

  async function requireFirebaseAuth(req, res, next) {
    if (!adminAuth || typeof adminAuth.verifyIdToken !== 'function') {
      res.status(503).json({
        ok: false,
        code: 'FIREBASE_ADMIN_UNAVAILABLE',
        message: 'Firebase Authentication verification service is not initialized.'
      });
      return;
    }

    const authHeader = String(req.get('authorization') || '');
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        ok: false,
        code: 'MISSING_AUTH_TOKEN',
        message: 'Firebase ID token is required.'
      });
      return;
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      res.status(401).json({
        ok: false,
        code: 'MISSING_AUTH_TOKEN',
        message: 'Firebase ID token is empty.'
      });
      return;
    }

    try {
      const decoded = await adminAuth.verifyIdToken(idToken, true);
      req.authUser = { uid: decoded.uid, email: decoded.email || null };
      next();
    } catch (err) {
      const rawCode = String(err?.code || '');
      const expired = rawCode.includes('expired') || String(err?.message || '').toLowerCase().includes('expired');
      res.status(401).json({
        ok: false,
        code: expired ? 'TOKEN_EXPIRED' : 'INVALID_AUTH_TOKEN',
        message: expired
          ? 'Your session token expired. Please retry to refresh authentication.'
          : 'Invalid Firebase authentication token.'
      });
    }
  }

  app.get('/api/payments/razorpay/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      testModeOnly: true,
      razorpayTestModeFlag: Boolean(config?.razorpayTestMode),
      razorpayConfigured: Boolean(config?.isRazorpayConfigured),
      webhookConfigured: Boolean(config?.isWebhookConfigured),
      firebaseAdminReady: Boolean(adminAuth && db),
      sparkPlanCompatible: true
    });
  });

  app.post('/api/payments/razorpay/create-order', requireFirebaseAuth, async (req, res) => {
    try {
      const result = await service.createOrder({
        bookingId: req.body?.bookingId,
        actorUid: req.authUser.uid,
        requestedAmountInPaise: req.body?.amountInPaise ?? req.body?.amount ?? null
      });
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      const status = err instanceof HttpApiError ? err.status : 500;
      res.status(status).json({
        ok: false,
        code: err?.code || 'ORDER_CREATE_ERROR',
        message: err?.message || 'Unable to create Razorpay Test order.'
      });
    }
  });

  app.post('/api/payments/razorpay/verify', requireFirebaseAuth, async (req, res) => {
    try {
      const result = await service.verifyPayment({
        bookingId: req.body?.bookingId,
        actorUid: req.authUser.uid,
        razorpayOrderId: req.body?.razorpay_order_id || req.body?.razorpayOrderId,
        razorpayPaymentId: req.body?.razorpay_payment_id || req.body?.razorpayPaymentId,
        razorpaySignature: req.body?.razorpay_signature || req.body?.razorpaySignature,
        clientBody: req.body || {}
      });
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      const status = err instanceof HttpApiError ? err.status : 500;
      res.status(status).json({
        ok: false,
        code: err?.code || 'VERIFY_ERROR',
        message: err?.message || 'Unable to verify Razorpay Test payment.'
      });
    }
  });

  app.post('/api/payments/razorpay/sync-status', requireFirebaseAuth, async (req, res) => {
    try {
      const result = await service.syncPaymentStatus({
        bookingId: req.body?.bookingId,
        actorUid: req.authUser.uid
      });
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      const status = err instanceof HttpApiError ? err.status : 500;
      res.status(status).json({
        ok: false,
        code: err?.code || 'SYNC_ERROR',
        message: err?.message || 'Unable to sync test payment status.'
      });
    }
  });

  app.post('/api/payments/razorpay/cancel', requireFirebaseAuth, async (req, res) => {
    try {
      const result = await service.markCancelledOrFailed({
        bookingId: req.body?.bookingId,
        actorUid: req.authUser.uid,
        outcome: req.body?.outcome === 'FAILED' ? 'FAILED' : 'CANCELLED',
        reason: req.body?.reason || ''
      });
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      const status = err instanceof HttpApiError ? err.status : 500;
      res.status(status).json({
        ok: false,
        code: err?.code || 'CANCEL_UPDATE_ERROR',
        message: err?.message || 'Unable to record cancelled test payment attempt.'
      });
    }
  });

  app.use((err, _req, res, _next) => {
    const status = err instanceof HttpApiError ? err.status : 500;
    res.status(status).json({
      ok: false,
      code: err?.code || 'INTERNAL_SERVER_ERROR',
      message: status >= 500 ? 'Unexpected payment server error.' : err.message
    });
  });

  return app;
}
