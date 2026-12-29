// ==============================================================================
// STAGE D2.3: ISOLATED NOTIFICATION EXPRESS ROUTER & STANDALONE APP FACTORY
// Mounts /api/notifications/* routes cleanly with zero Razorpay exposure.
// Uses separate Firebase Admin credentials so OTP service IAM stays untouched.
// ==============================================================================
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { createNotificationDeviceService, NotificationHttpError } from './notificationDeviceService.js';
import { createNotificationDispatchService } from './notificationDispatchService.js';

export function createNotificationRouter({
  config = {},
  notificationAuth = null,
  notificationDb = null,
  notificationMessaging = null,
  fieldValue = null,
  deviceServiceOverride = null,
  dispatchServiceOverride = null,
  nowFn = () => Date.now()
} = {}) {
  const router = express.Router();

  const deviceService =
    deviceServiceOverride ||
    createNotificationDeviceService({
      db: notificationDb,
      config,
      fieldValue,
      nowFn
    });

  const dispatchService =
    dispatchServiceOverride ||
    createNotificationDispatchService({
      db: notificationDb,
      messaging: notificationMessaging,
      deviceService,
      config,
      fieldValue,
      nowFn
    });

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  const ipLimiter = rateLimit({
    windowMs: config?.rateLimitWindowMs || 60000,
    max: config?.rateLimitMaxRequests || 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many notification requests. Please wait briefly and try again.'
    }
  });

  const userActionLimiter = rateLimit({
    windowMs: config?.rateLimitWindowMs || 60000,
    max: config?.userActionRateLimitMax || 30,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator(req) {
      const uid = String(req.authUser?.uid || req.ip || 'anon').slice(0, 80);
      return `${uid}:${req.path}`;
    },
    message: {
      ok: false,
      code: 'USER_RATE_LIMIT_EXCEEDED',
      message: 'Too many requests for this account action. Please wait briefly.'
    }
  });

  router.use(ipLimiter);

  async function requireFirebaseAuth(req, res, next) {
    if (!notificationAuth || typeof notificationAuth.verifyIdToken !== 'function') {
      res.status(503).json({
        ok: false,
        code: 'NOTIFICATION_AUTH_UNAVAILABLE',
        message: 'Notification authentication service is currently unavailable.'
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
      const decoded = await notificationAuth.verifyIdToken(idToken, true);
      req.authUser = { uid: decoded.uid };
      next();
    } catch (err) {
      const rawCode = String(err?.code || '');
      const expired = rawCode.includes('expired') || String(err?.message || '').toLowerCase().includes('expired');
      res.status(401).json({
        ok: false,
        code: expired ? 'TOKEN_EXPIRED' : 'INVALID_AUTH_TOKEN',
        message: expired ? 'Session token expired.' : 'Invalid Firebase authentication token.'
      });
    }
  }

  function handleError(res, err) {
    const status = err instanceof NotificationHttpError ? err.status : 500;
    const body = {
      ok: false,
      code: err?.code || 'NOTIFICATION_INTERNAL_ERROR',
      message:
        err instanceof NotificationHttpError
          ? err.message
          : 'Unable to process notification request right now.'
    };
    if (err instanceof NotificationHttpError && err.extra && Object.keys(err.extra).length > 0) {
      Object.assign(body, err.extra);
    }
    res.status(status).json(body);
  }

  router.get('/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      service: 'ridemesh-notification-module',
      sparkPlanCompatible: true,
      notificationsFeatureEnabled: Boolean(config?.notificationsEnabled),
      notificationAdminReady: Boolean(notificationAuth && notificationDb),
      fcmMessagingReady: Boolean(notificationMessaging && typeof notificationMessaging.sendEachForMulticast === 'function'),
      isolatedFromOtpIam: true,
      timestampMs: nowFn()
    });
  });

  router.post('/devices/register', requireFirebaseAuth, userActionLimiter, async (req, res) => {
    try {
      const out = await deviceService.registerDevice({
        actorUid: req.authUser.uid,
        deviceId: req.body?.deviceId,
        token: req.body?.token,
        platform: req.body?.platform,
        appId: req.body?.appId,
        notificationsEnabled: req.body?.notificationsEnabled,
        appVersion: req.body?.appVersion,
        registrationVersion: req.body?.registrationVersion
      });
      res.status(200).json({ ok: true, ...out });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/devices/revoke', requireFirebaseAuth, userActionLimiter, async (req, res) => {
    try {
      const out = await deviceService.revokeDevice({
        actorUid: req.authUser.uid,
        deviceId: req.body?.deviceId,
        expectedToken: req.body?.token || '',
        expectedTokenHash: req.body?.tokenHash || '',
        reason: req.body?.reason || 'logout'
      });
      res.status(200).json({ ok: true, ...out });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/devices/preferences', requireFirebaseAuth, userActionLimiter, async (req, res) => {
    try {
      const out = await deviceService.updatePreferences({
        actorUid: req.authUser.uid,
        notificationsEnabled: req.body?.notificationsEnabled,
        deviceId: req.body?.deviceId || ''
      });
      res.status(200).json({ ok: true, ...out });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/dispatch', requireFirebaseAuth, userActionLimiter, async (req, res) => {
    try {
      // Strictly ignores any client-supplied recipientId, title, body, or custom data payload
      const out = await dispatchService.dispatchAuthorizedEvent({
        actorUid: req.authUser.uid,
        eventType: req.body?.eventType,
        bookingId: req.body?.bookingId,
        rideId: req.body?.rideId || '',
        expectedGeneration: req.body?.bookingGeneration ?? null
      });
      res.status(200).json(out);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/reconcile', requireFirebaseAuth, userActionLimiter, async (req, res) => {
    try {
      const out = await dispatchService.reconcileDispatchesForActor({
        actorUid: req.authUser.uid,
        limitCount: req.body?.limit
      });
      res.status(200).json(out);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.use((_req, res) => {
    res.status(404).json({
      ok: false,
      code: 'ROUTE_NOT_FOUND',
      message: 'Requested endpoint is not exposed by RideMesh notifications service.'
    });
  });

  return { router, deviceService, dispatchService };
}

// Standalone Express app factory for isolated testing of /api/notifications/*
export function createNotificationApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedSet = new Set((options.config?.allowedOrigins || []).map((o) => String(o).trim()));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedSet.size === 0 || allowedSet.has(origin)) {
          callback(null, true);
          return;
        }
        callback(new NotificationHttpError(403, 'CORS_ORIGIN_FORBIDDEN', 'Origin not allowed by notifications CORS policy.'));
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization']
    })
  );

  app.use(express.json({ limit: '16kb' }));
  const { router, deviceService, dispatchService } = createNotificationRouter(options);
  app.use('/api/notifications', router);

  app.use((err, _req, res, _next) => {
    if (err instanceof NotificationHttpError) {
      res.status(err.status).json({ ok: false, code: err.code, message: err.message });
      return;
    }
    res.status(400).json({ ok: false, code: 'BAD_REQUEST', message: 'Invalid request.' });
  });

  return { app, deviceService, dispatchService };
}
