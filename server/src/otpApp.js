// ==============================================================================
// STAGE D1: ISOLATED EXPRESS APP FOR RENDER HOSTED DYNAMIC OTP VERIFICATION
// Strictly exposes ONLY /api/otp/* routes. Never mounts Razorpay endpoints.
// Verifies Firebase ID tokens, sets Cache-Control: no-store, enforces CORS,
// strict payload bounds & IP + user+booking rate limits with zero secret logs.
// ==============================================================================
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { OtpHttpError, createOtpBackendService } from './otpBackendService.js';

export function createOtpApp({
  config,
  adminAuth,
  db,
  fieldValue = null,
  serviceOverride = null,
  onOtpVerifiedHook = null,
  notificationRouter = null
}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const service =
    serviceOverride ||
    createOtpBackendService({
      db,
      config,
      fieldValue,
      onOtpVerifiedHook
    });

  const allowedSet = new Set((config?.allowedOrigins || []).map((o) => String(o).trim()));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedSet.has(origin)) {
          callback(null, true);
          return;
        }
        callback(new OtpHttpError(403, 'CORS_ORIGIN_FORBIDDEN', 'Origin is not permitted by OTP CORS policy.'));
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization']
    })
  );

  app.use('/api/otp', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use(express.json({ limit: '16kb' }));

  const ipLimiter = rateLimit({
    windowMs: config?.rateLimitWindowMs || 60000,
    max: config?.rateLimitMaxRequests || 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many OTP verification requests. Please wait briefly and try again.'
    }
  });

  const userBookingLimiter = rateLimit({
    windowMs: config?.rateLimitWindowMs || 60000,
    max: config?.userBookingRateLimitMax || 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator(req) {
      const uid = String(req.authUser?.uid || req.ip || 'anon').slice(0, 80);
      const bookingId = String(req.body?.bookingId || req.params?.bookingId || 'none').slice(0, 100);
      return `${uid}:${bookingId}`;
    },
    message: {
      ok: false,
      code: 'BOOKING_RATE_LIMIT_EXCEEDED',
      message: 'Too many requests for this booking. Please wait briefly and try again.'
    }
  });

  app.use('/api/otp', ipLimiter);

  async function requireFirebaseAuth(req, res, next) {
    if (!adminAuth || typeof adminAuth.verifyIdToken !== 'function') {
      res.status(503).json({
        ok: false,
        code: 'FIREBASE_ADMIN_UNAVAILABLE',
        message: 'Firebase authentication verifier is currently unavailable.'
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
      req.authUser = { uid: decoded.uid };
      next();
    } catch (err) {
      const rawCode = String(err?.code || '');
      const expired = rawCode.includes('expired') || String(err?.message || '').toLowerCase().includes('expired');
      res.status(401).json({
        ok: false,
        code: expired ? 'TOKEN_EXPIRED' : 'INVALID_AUTH_TOKEN',
        message: expired
          ? 'Your session token expired. Retrying authentication.'
          : 'Invalid Firebase authentication token.'
      });
    }
  }

  function handleOtpError(res, err) {
    const status = err instanceof OtpHttpError ? err.status : 500;
    const body = {
      ok: false,
      code: err?.code || 'OTP_INTERNAL_ERROR',
      message: err instanceof OtpHttpError ? err.message : 'Unable to process OTP request right now.'
    };
    if (err instanceof OtpHttpError && err.extra && Object.keys(err.extra).length > 0) {
      Object.assign(body, err.extra);
    }
    res.status(status).json(body);
  }

  app.get('/api/otp/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      service: 'ridemesh-otp-backend',
      sparkPlanCompatible: true,
      firebaseAdminReady: Boolean(adminAuth && db),
      otpCryptoConfigured: Boolean(config?.isOtpConfigured),
      timestampMs: Date.now()
    });
  });

  app.post('/api/otp/issue', requireFirebaseAuth, userBookingLimiter, async (req, res) => {
    try {
      const result = await service.issueOrGetPassengerOtp({
        bookingId: req.body?.bookingId,
        actorUid: req.authUser.uid,
        replace: false
      });
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      handleOtpError(res, err);
    }
  });

  app.post('/api/otp/replace', requireFirebaseAuth, userBookingLimiter, async (req, res) => {
    try {
      const result = await service.issueOrGetPassengerOtp({
        bookingId: req.body?.bookingId,
        actorUid: req.authUser.uid,
        replace: true
      });
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      handleOtpError(res, err);
    }
  });

  app.get('/api/otp/passenger/:bookingId', requireFirebaseAuth, userBookingLimiter, async (req, res) => {
    try {
      const result = await service.getPassengerOtp({
        bookingId: req.params?.bookingId,
        actorUid: req.authUser.uid
      });
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      handleOtpError(res, err);
    }
  });

  app.post('/api/otp/verify', requireFirebaseAuth, userBookingLimiter, async (req, res) => {
    try {
      const result = await service.verifyOtpAndStartBooking({
        bookingId: req.body?.bookingId,
        actorUid: req.authUser.uid,
        otp: req.body?.otp,
        idempotencyKey: req.body?.idempotencyKey || ''
      });
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      handleOtpError(res, err);
    }
  });

  if (notificationRouter) {
    app.use('/api/notifications', notificationRouter);
  }

  app.use((_req, res) => {
    res.status(404).json({
      ok: false,
      code: 'ROUTE_NOT_FOUND',
      message: 'Requested endpoint is not exposed by RideMesh OTP service.'
    });
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof OtpHttpError) {
      handleOtpError(res, err);
      return;
    }
    if (err?.type === 'entity.too.large') {
      res.status(413).json({
        ok: false,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds maximum allowed size.'
      });
      return;
    }
    res.status(400).json({
      ok: false,
      code: 'BAD_REQUEST',
      message: 'Invalid request format.'
    });
  });

  return app;
}
