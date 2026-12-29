// ==============================================================================
// STAGE D2.3: AUTHORITATIVE DURABLE NOTIFICATION DISPATCH & RECONCILIATION
// Validates Firestore lifecycle state, prevents spoofing & stale generations,
// claims bounded transactional leases without holding TX open across FCM calls,
// persists /notifications inbox independently of push success, & handles partial sends.
// ==============================================================================
import {
  DISPATCH_STATES,
  NOTIFICATION_EVENTS,
  buildDeterministicEventKey,
  buildSafeNotificationContent,
  classifyFcmError,
  computeNextBackoffMs,
  haversineDistanceMeters,
  isValidEntityId,
  resolveBookingGeneration
} from './notificationRules.js';
import {
  NotificationHttpError,
  PUSH_DEVICES_SUBCOLLECTION,
  USERS_COLLECTION
} from './notificationDeviceService.js';

export const NOTIFICATIONS_COLLECTION = 'notifications';
export const DISPATCHES_COLLECTION = 'notificationDispatches';
export const RIDE_REQUESTS_COLLECTION = 'rideRequests';
export const RIDES_COLLECTION = 'rides';
export const RIDE_TRACKING_COLLECTION = 'rideTracking';
export const PAYMENTS_COLLECTION = 'payments';

export function createNotificationDispatchService({
  db,
  messaging = null,
  deviceService = null,
  config = {},
  fieldValue = null,
  nowFn = () => Date.now()
}) {
  const leaseMs = Math.max(5000, Number(config.dispatchLeaseMs || 30000));
  const maxAttempts = Math.max(1, Math.min(8, Number(config.dispatchMaxAttempts || 4)));
  const baseBackoffMs = Math.max(1000, Number(config.dispatchBaseBackoffMs || 15000));
  const nearbyRadiusMeters = Math.max(50, Number(config.nearbyThresholdMeters || 250));
  const gpsMaxStalenessMs = Math.max(10000, Number(config.gpsMaxStalenessMs || 75000));
  const gpsMaxAccuracyMeters = Math.max(20, Number(config.gpsMaxAccuracyMeters || 80));

  function serverTs(nowMs) {
    return fieldValue && typeof fieldValue.serverTimestamp === 'function'
      ? fieldValue.serverTimestamp()
      : new Date(nowMs);
  }

  function ensureDb() {
    if (!db) {
      throw new NotificationHttpError(
        503,
        'NOTIFICATION_DB_UNAVAILABLE',
        'Notification Firestore datastore is not configured.'
      );
    }
  }

  // Validates the rightful actor, current Firestore lifecycle state, and booking generation.
  async function authorizeAndBuildEvent({
    actorUid,
    eventType,
    bookingId,
    rideId = '',
    expectedGeneration = null,
    bypassActorRoleCheckForTrustedServer = false,
    nowMs
  }) {
    const cleanEvent = String(eventType || '').trim().toUpperCase();
    if (!Object.values(NOTIFICATION_EVENTS).includes(cleanEvent)) {
      throw new NotificationHttpError(400, 'UNSUPPORTED_EVENT_TYPE', 'Unsupported notification event type.');
    }
    if (!isValidEntityId(bookingId)) {
      throw new NotificationHttpError(400, 'INVALID_BOOKING_ID', 'Valid bookingId is required.');
    }

    const reqSnap = await db.collection(RIDE_REQUESTS_COLLECTION).doc(bookingId).get();
    if (!reqSnap.exists) {
      throw new NotificationHttpError(404, 'BOOKING_NOT_FOUND', 'Booking record was not found.');
    }
    const bookingData = reqSnap.data() || {};
    const targetRideId = String(bookingData.rideId || rideId || '').trim();
    if (!targetRideId) {
      throw new NotificationHttpError(409, 'INVALID_BOOKING_STATE', 'Booking is missing rideId.');
    }
    if (rideId && rideId !== targetRideId) {
      throw new NotificationHttpError(400, 'RIDE_BOOKING_MISMATCH', 'Provided rideId does not match booking.');
    }

    const bookingGeneration = resolveBookingGeneration(bookingData);
    if (expectedGeneration !== null && Number(expectedGeneration) !== bookingGeneration) {
      throw new NotificationHttpError(
        409,
        'STALE_BOOKING_GENERATION',
        'Event references an outdated booking generation.'
      );
    }

    const bookingStatus = String(bookingData.status || '').trim().toUpperCase();
    const passengerId = String(bookingData.passengerId || '').trim();
    const captainId = String(bookingData.driverId || '').trim();
    if (!passengerId || !captainId) {
      throw new NotificationHttpError(409, 'INVALID_BOOKING_PARTICIPANTS', 'Booking is missing participants.');
    }

    if (!bypassActorRoleCheckForTrustedServer && actorUid !== passengerId && actorUid !== captainId) {
      throw new NotificationHttpError(403, 'UNAUTHORIZED_PARTICIPANT', 'Actor does not belong to this booking.');
    }

    const rideSnap = await db.collection(RIDES_COLLECTION).doc(targetRideId).get();
    const rideData = rideSnap.exists ? rideSnap.data() || {} : {};

    let recipientId = '';
    let requiredStatusMatches = false;
    let paymentAttemptKey = '';

    switch (cleanEvent) {
      case NOTIFICATION_EVENTS.NEW_BOOKING_REQUEST:
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== passengerId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the booking Passenger may emit NEW_BOOKING_REQUEST.');
        }
        requiredStatusMatches = bookingStatus === 'PENDING';
        recipientId = captainId;
        break;

      case NOTIFICATION_EVENTS.BOOKING_ACCEPTED:
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== captainId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the assigned Captain may emit BOOKING_ACCEPTED.');
        }
        requiredStatusMatches = bookingStatus === 'ACCEPTED';
        recipientId = passengerId;
        break;

      case NOTIFICATION_EVENTS.BOOKING_DECLINED:
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== captainId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the assigned Captain may emit BOOKING_DECLINED.');
        }
        requiredStatusMatches = bookingStatus === 'DECLINED';
        recipientId = passengerId;
        break;

      case NOTIFICATION_EVENTS.CAPTAIN_ARRIVING:
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== captainId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the assigned Captain may emit CAPTAIN_ARRIVING.');
        }
        requiredStatusMatches = bookingStatus === 'ARRIVING';
        recipientId = passengerId;
        break;

      case NOTIFICATION_EVENTS.CAPTAIN_NEARBY_250M: {
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== captainId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the assigned Captain may emit CAPTAIN_NEARBY_250M.');
        }
        if (!['ACCEPTED', 'ARRIVING'].includes(bookingStatus)) {
          throw new NotificationHttpError(409, 'INVALID_LIFECYCLE_STATE', `Nearby alert invalid while booking is ${bookingStatus}.`);
        }
        const trackingSnap = await db.collection(RIDE_TRACKING_COLLECTION).doc(targetRideId).get();
        if (!trackingSnap.exists) {
          throw new NotificationHttpError(409, 'GPS_TRACKING_UNAVAILABLE', 'No live GPS sample exists for nearby alert verification.');
        }
        const tracking = trackingSnap.data() || {};
        if (tracking.captainId !== captainId || tracking.trackingActive !== true) {
          throw new NotificationHttpError(409, 'GPS_TRACKING_INACTIVE', 'GPS tracking is inactive.');
        }
        const capturedAtMs = Number(tracking.capturedAt || 0);
        if (!Number.isFinite(capturedAtMs) || nowMs - capturedAtMs > gpsMaxStalenessMs) {
          throw new NotificationHttpError(409, 'STALE_GPS_SAMPLE', 'Latest GPS fix is too stale for nearby arrival alert.');
        }
        const accuracy = Number(tracking.accuracy ?? 0);
        if (!Number.isFinite(accuracy) || accuracy > gpsMaxAccuracyMeters) {
          throw new NotificationHttpError(409, 'LOW_GPS_ACCURACY', 'Latest GPS fix accuracy is too coarse for 250 m arrival alert.');
        }
        const pickupCoords = bookingData.pickupCoords || bookingData.fromCoords || null;
        const distMeters = haversineDistanceMeters(
          { lat: tracking.latitude, lng: tracking.longitude },
          pickupCoords
        );
        if (!Number.isFinite(distMeters) || distMeters > nearbyRadiusMeters) {
          throw new NotificationHttpError(
            409,
            'OUTSIDE_NEARBY_RADIUS',
            'Captain coordinates are not within 250 m of Passenger pickup.'
          );
        }
        requiredStatusMatches = true;
        recipientId = passengerId;
        break;
      }

      case NOTIFICATION_EVENTS.CAPTAIN_AT_PICKUP:
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== captainId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the assigned Captain may emit CAPTAIN_AT_PICKUP.');
        }
        requiredStatusMatches = bookingStatus === 'ARRIVED';
        recipientId = passengerId;
        break;

      case NOTIFICATION_EVENTS.RIDE_STARTED:
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== captainId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the assigned Captain may emit RIDE_STARTED.');
        }
        requiredStatusMatches =
          bookingStatus === 'IN_PROGRESS' &&
          bookingData.otpVerified === true &&
          Number(bookingData.otpVerifiedGeneration || 1) === bookingGeneration;
        recipientId = passengerId;
        break;

      case NOTIFICATION_EVENTS.RIDE_CANCELLED:
        requiredStatusMatches = bookingStatus === 'CANCELLED';
        if (bypassActorRoleCheckForTrustedServer) {
          recipientId = passengerId;
        } else {
          recipientId = actorUid === passengerId ? captainId : passengerId;
        }
        break;

      case NOTIFICATION_EVENTS.RIDE_COMPLETED:
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== captainId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the assigned Captain may emit RIDE_COMPLETED.');
        }
        requiredStatusMatches = bookingStatus === 'COMPLETED';
        recipientId = passengerId;
        break;

      case NOTIFICATION_EVENTS.PAYMENT_PENDING: {
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== passengerId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the booking Passenger may emit PAYMENT_PENDING.');
        }
        if (bookingStatus !== 'COMPLETED') {
          throw new NotificationHttpError(409, 'INVALID_LIFECYCLE_STATE', 'Booking must be COMPLETED for payment notifications.');
        }
        const paySnap = await db.collection(PAYMENTS_COLLECTION).doc(bookingId).get();
        const payData = paySnap.exists ? paySnap.data() || {} : {};
        requiredStatusMatches = payData.paymentStatus === 'AWAITING_CONFIRMATION';
        paymentAttemptKey = payData.attemptStartedAt || payData.updatedAt || '1';
        recipientId = captainId;
        break;
      }

      case NOTIFICATION_EVENTS.PAYMENT_RECEIVED: {
        if (!bypassActorRoleCheckForTrustedServer && actorUid !== captainId) {
          throw new NotificationHttpError(403, 'UNAUTHORIZED_EVENT_ACTOR', 'Only the assigned Captain may emit PAYMENT_RECEIVED.');
        }
        if (bookingStatus !== 'COMPLETED') {
          throw new NotificationHttpError(409, 'INVALID_LIFECYCLE_STATE', 'Booking must be COMPLETED for payment confirmation notifications.');
        }
        const paySnap = await db.collection(PAYMENTS_COLLECTION).doc(bookingId).get();
        const payData = paySnap.exists ? paySnap.data() || {} : {};
        requiredStatusMatches =
          payData.paymentStatus === 'PAID' &&
          payData.verificationType === 'CAPTAIN_MANUAL_CONFIRMATION';
        recipientId = passengerId;
        break;
      }

      default:
        throw new NotificationHttpError(400, 'UNSUPPORTED_EVENT_TYPE', 'Unsupported notification event type.');
    }

    if (!requiredStatusMatches) {
      throw new NotificationHttpError(
        409,
        'INVALID_LIFECYCLE_STATE',
        `Authoritative booking state (${bookingStatus || 'unknown'}) does not match ${cleanEvent}.`
      );
    }

    const eventKey = buildDeterministicEventKey({
      eventType: cleanEvent,
      bookingId,
      bookingGeneration,
      paymentAttemptKey
    });

    const content = buildSafeNotificationContent({
      eventType: cleanEvent,
      bookingId,
      rideId: targetRideId,
      recipientId,
      bookingGeneration,
      eventKey,
      bookingData,
      rideData
    });

    return {
      eventType: cleanEvent,
      eventKey,
      bookingId,
      rideId: targetRideId,
      bookingGeneration,
      recipientId,
      actorId: actorUid || captainId,
      content
    };
  }

  // Claims a transactional dispatch lease (creates persistent inbox record once), never making FCM calls inside TX.
  async function claimDispatchLease({ eventDescriptor, nowMs }) {
    const dispatchRef = db.collection(DISPATCHES_COLLECTION).doc(eventDescriptor.eventKey);
    const inboxId = `${eventDescriptor.recipientId}__${eventDescriptor.eventKey}`;
    const inboxRef = db.collection(NOTIFICATIONS_COLLECTION).doc(inboxId);
    const recipientUserRef = db.collection(USERS_COLLECTION).doc(eventDescriptor.recipientId);
    const recipientDevicesCol = recipientUserRef.collection(PUSH_DEVICES_SUBCOLLECTION);
    const ts = serverTs(nowMs);

    return db.runTransaction(async (tx) => {
      const [dispatchSnap, inboxSnap, recipientSnap, devicesSnap] = await Promise.all([
        tx.get(dispatchRef),
        tx.get(inboxRef),
        tx.get(recipientUserRef),
        tx.get(recipientDevicesCol)
      ]);

      // Persist notification inbox document independently of push delivery success
      if (!inboxSnap.exists) {
        tx.create(inboxRef, {
          notificationId: inboxId,
          eventKey: eventDescriptor.eventKey,
          recipientId: eventDescriptor.recipientId,
          actorId: eventDescriptor.actorId,
          eventType: eventDescriptor.eventType,
          category: eventDescriptor.content.category,
          title: eventDescriptor.content.title,
          message: eventDescriptor.content.body,
          relatedId: eventDescriptor.bookingId,
          bookingId: eventDescriptor.bookingId,
          rideId: eventDescriptor.rideId,
          bookingGeneration: eventDescriptor.bookingGeneration,
          read: false,
          readAt: null,
          createdAt: new Date(nowMs).toISOString(),
          createdAtMs: nowMs,
          serverCreatedAt: ts,
          serverUpdatedAt: ts
        });
      }

      const existing = dispatchSnap.exists ? dispatchSnap.data() : null;
      if (existing) {
        if (existing.state === DISPATCH_STATES.SENT || existing.state === DISPATCH_STATES.PERMANENT_FAILED) {
          return { action: 'ALREADY_SETTLED', dispatch: existing, inboxId };
        }
        if (existing.state === DISPATCH_STATES.SENDING && Number(existing.leaseExpiresAtMs || 0) > nowMs) {
          return { action: 'LEASE_IN_FLIGHT', dispatch: existing, inboxId };
        }
        if (existing.state === DISPATCH_STATES.RETRYABLE_FAILED) {
          const prevAttempts = Number(existing.attemptCount || 0);
          if (prevAttempts >= maxAttempts) {
            tx.set(
              dispatchRef,
              {
                state: DISPATCH_STATES.PERMANENT_FAILED,
                lastErrorCode: existing.lastErrorCode || 'MAX_RETRIES_EXCEEDED',
                updatedAtMs: nowMs,
                serverUpdatedAt: ts
              },
              { merge: true }
            );
            return { action: 'MAX_RETRIES_REACHED', inboxId };
          }
          if (Number(existing.nextRetryAtMs || 0) > nowMs) {
            return { action: 'BACKOFF_WAITING', nextRetryAtMs: existing.nextRetryAtMs, inboxId };
          }
        }
      }

      const recipientProfile = recipientSnap.exists ? recipientSnap.data() || {} : {};
      const userMuted = recipientProfile.notificationsEnabled === false;
      const existingOutcomes = existing?.deviceOutcomes || {};

      const allActiveDevices = (devicesSnap.docs || [])
        .map((d) => ({ id: d.id, ...(d.data() || {}) }))
        .filter((d) => d.active !== false && Boolean(d.token));

      // Skip devices whose device preference is OFF or that already succeeded in partial multicast
      const targetDevices = userMuted
        ? []
        : allActiveDevices.filter((d) => {
            if (d.notificationsEnabled === false) return false;
            const prevOutcome = existingOutcomes[d.id];
            if (prevOutcome && prevOutcome.status === 'SENT' && prevOutcome.tokenHash === d.tokenHash) {
              return false;
            }
            return true;
          });

      const nextAttemptCount = Number(existing?.attemptCount || 0) + 1;
      const leaseId = `lease_${nowMs}_${Math.random().toString(36).slice(2, 10)}`;

      if (userMuted || targetDevices.length === 0) {
        const finalReason = userMuted
          ? 'USER_PREFERENCE_DISABLED'
          : allActiveDevices.length > 0
            ? 'ALL_DEVICES_DISABLED_OR_ALREADY_SENT'
            : 'NO_REGISTERED_DEVICES';

        tx.set(
          dispatchRef,
          {
            eventKey: eventDescriptor.eventKey,
            eventType: eventDescriptor.eventType,
            bookingId: eventDescriptor.bookingId,
            rideId: eventDescriptor.rideId,
            bookingGeneration: eventDescriptor.bookingGeneration,
            recipientId: eventDescriptor.recipientId,
            actorId: eventDescriptor.actorId,
            participants: [eventDescriptor.recipientId, eventDescriptor.actorId],
            inboxId,
            content: eventDescriptor.content,
            state: DISPATCH_STATES.SENT,
            deliveryAcceptance: 'NO_ELIGIBLE_PUSH_TARGET',
            skipReason: finalReason,
            attemptCount: nextAttemptCount,
            leaseId: null,
            leaseExpiresAtMs: 0,
            deviceOutcomes: existingOutcomes,
            createdAtMs: Number(existing?.createdAtMs || nowMs),
            updatedAtMs: nowMs,
            serverUpdatedAt: ts
          },
          { merge: true }
        );
        return { action: 'SKIPPED_NO_TARGETS', reason: finalReason, inboxId };
      }

      tx.set(
        dispatchRef,
        {
          eventKey: eventDescriptor.eventKey,
          eventType: eventDescriptor.eventType,
          bookingId: eventDescriptor.bookingId,
          rideId: eventDescriptor.rideId,
          bookingGeneration: eventDescriptor.bookingGeneration,
          recipientId: eventDescriptor.recipientId,
          actorId: eventDescriptor.actorId,
          participants: [eventDescriptor.recipientId, eventDescriptor.actorId],
          inboxId,
          content: eventDescriptor.content,
          state: DISPATCH_STATES.SENDING,
          attemptCount: nextAttemptCount,
          leaseId,
          leaseExpiresAtMs: nowMs + leaseMs,
          deviceOutcomes: existingOutcomes,
          createdAtMs: Number(existing?.createdAtMs || nowMs),
          updatedAtMs: nowMs,
          serverUpdatedAt: ts
        },
        { merge: true }
      );

      return {
        action: 'CLAIMED',
        leaseId,
        attemptCount: nextAttemptCount,
        inboxId,
        content: eventDescriptor.content,
        targetDevices,
        existingOutcomes
      };
    });
  }

  async function executeClaimedSend({ eventDescriptor, claim, nowMs }) {
    const dispatchRef = db.collection(DISPATCHES_COLLECTION).doc(eventDescriptor.eventKey);
    const ts = serverTs(nowMs);

    if (!config.notificationsEnabled || !messaging || typeof messaging.sendEachForMulticast !== 'function') {
      const reason = !config.notificationsEnabled ? 'PUSH_FEATURE_DISABLED' : 'FCM_MESSAGING_UNCONFIGURED';
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(dispatchRef);
        const cur = snap.exists ? snap.data() : null;
        if (!cur || cur.leaseId !== claim.leaseId) return;
        tx.set(
          dispatchRef,
          {
            state: DISPATCH_STATES.RETRYABLE_FAILED,
            lastErrorCode: reason,
            nextRetryAtMs: nowMs + computeNextBackoffMs(claim.attemptCount, baseBackoffMs),
            leaseId: null,
            leaseExpiresAtMs: 0,
            updatedAtMs: nowMs,
            serverUpdatedAt: ts
          },
          { merge: true }
        );
      });
      return {
        dispatched: false,
        inboxCreated: true,
        inboxId: claim.inboxId,
        state: DISPATCH_STATES.RETRYABLE_FAILED,
        reason
      };
    }

    const messagePayload = {
      tokens: claim.targetDevices.map((d) => d.token),
      notification: {
        title: claim.content.title,
        body: claim.content.body
      },
      data: claim.content.data,
      android: {
        priority: claim.content.channelId === 'ridemesh_rides_urgent' ? 'high' : 'normal',
        notification: {
          channelId: claim.content.channelId,
          icon: 'ic_stat_ridemesh',
          color: '#235347'
        }
      }
    };

    let fcmRes;
    try {
      fcmRes = await messaging.sendEachForMulticast(messagePayload);
    } catch (err) {
      const classified = classifyFcmError(err);
      const nextState =
        !classified.retryable || claim.attemptCount >= maxAttempts
          ? DISPATCH_STATES.PERMANENT_FAILED
          : DISPATCH_STATES.RETRYABLE_FAILED;

      await db.runTransaction(async (tx) => {
        const snap = await tx.get(dispatchRef);
        const cur = snap.exists ? snap.data() : null;
        if (!cur || cur.leaseId !== claim.leaseId) return;
        tx.set(
          dispatchRef,
          {
            state: nextState,
            lastErrorCode: String(err?.code || classified.kind || 'FCM_SEND_ERROR'),
            nextRetryAtMs:
              nextState === DISPATCH_STATES.RETRYABLE_FAILED
                ? nowMs + computeNextBackoffMs(claim.attemptCount, baseBackoffMs)
                : 0,
            leaseId: null,
            leaseExpiresAtMs: 0,
            updatedAtMs: nowMs,
            serverUpdatedAt: ts
          },
          { merge: true }
        );
      });

      return {
        dispatched: false,
        inboxCreated: true,
        inboxId: claim.inboxId,
        state: nextState,
        errorKind: classified.kind
      };
    }

    const responses = Array.isArray(fcmRes?.responses) ? fcmRes.responses : [];
    const nextOutcomes = { ...(claim.existingOutcomes || {}) };
    const invalidTokenCandidates = [];
    let successCount = 0;
    let retryableCount = 0;
    let permanentFailCount = 0;

    claim.targetDevices.forEach((dev, idx) => {
      const r = responses[idx] || { success: false, error: { code: 'messaging/internal-error' } };
      if (r.success) {
        successCount += 1;
        nextOutcomes[dev.id] = {
          status: 'SENT',
          tokenHash: dev.tokenHash,
          messageId: r.messageId || null,
          updatedAtMs: nowMs
        };
      } else {
        const cls = classifyFcmError(r.error);
        nextOutcomes[dev.id] = {
          status: cls.retryable ? 'RETRYABLE_FAILED' : 'PERMANENT_FAILED',
          tokenHash: dev.tokenHash,
          errorCode: String(r.error?.code || cls.kind),
          updatedAtMs: nowMs
        };
        if (cls.shouldPruneToken) {
          invalidTokenCandidates.push({
            uid: eventDescriptor.recipientId,
            deviceId: dev.id,
            tokenHash: dev.tokenHash,
            ownershipVersion: dev.ownershipVersion || 0
          });
        }
        if (cls.retryable) retryableCount += 1;
        else permanentFailCount += 1;
      }
    });

    if (invalidTokenCandidates.length > 0 && deviceService) {
      await deviceService.pruneUnregisteredTokens(invalidTokenCandidates).catch(() => {});
    }

    let finalState = DISPATCH_STATES.SENT;
    if (retryableCount > 0) {
      finalState =
        claim.attemptCount >= maxAttempts ? DISPATCH_STATES.PERMANENT_FAILED : DISPATCH_STATES.RETRYABLE_FAILED;
    } else if (successCount === 0 && permanentFailCount > 0) {
      finalState = DISPATCH_STATES.PERMANENT_FAILED;
    }

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(dispatchRef);
      const cur = snap.exists ? snap.data() : null;
      if (!cur || cur.leaseId !== claim.leaseId) return;
      tx.set(
        dispatchRef,
        {
          state: finalState,
          deliveryAcceptance: successCount > 0 ? 'ACCEPTED_BY_FCM' : 'NO_FCM_ACCEPTANCE',
          fcmSuccessCount: Number(cur.fcmSuccessCount || 0) + successCount,
          fcmFailureCount: retryableCount + permanentFailCount,
          deviceOutcomes: nextOutcomes,
          nextRetryAtMs:
            finalState === DISPATCH_STATES.RETRYABLE_FAILED
              ? nowMs + computeNextBackoffMs(claim.attemptCount, baseBackoffMs)
              : 0,
          leaseId: null,
          leaseExpiresAtMs: 0,
          updatedAtMs: nowMs,
          serverUpdatedAt: ts
        },
        { merge: true }
      );
    });

    return {
      dispatched: successCount > 0,
      partialSuccess: successCount > 0 && (retryableCount > 0 || permanentFailCount > 0),
      inboxCreated: true,
      inboxId: claim.inboxId,
      state: finalState,
      fcmAcceptedCount: successCount,
      prunedInvalidTokens: invalidTokenCandidates.length
    };
  }

  async function dispatchAuthorizedEvent({
    actorUid,
    eventType,
    bookingId,
    rideId = '',
    expectedGeneration = null,
    bypassActorRoleCheckForTrustedServer = false
  }) {
    ensureDb();
    const nowMs = nowFn();
    const eventDescriptor = await authorizeAndBuildEvent({
      actorUid,
      eventType,
      bookingId,
      rideId,
      expectedGeneration,
      bypassActorRoleCheckForTrustedServer,
      nowMs
    });

    const claim = await claimDispatchLease({ eventDescriptor, nowMs });
    if (claim.action === 'ALREADY_SETTLED') {
      return {
        ok: true,
        duplicateSuppressed: true,
        state: claim.dispatch?.state || DISPATCH_STATES.SENT,
        inboxId: claim.inboxId,
        eventKey: eventDescriptor.eventKey
      };
    }
    if (claim.action === 'LEASE_IN_FLIGHT') {
      return {
        ok: true,
        inFlightLease: true,
        state: DISPATCH_STATES.SENDING,
        inboxId: claim.inboxId,
        eventKey: eventDescriptor.eventKey
      };
    }
    if (claim.action === 'BACKOFF_WAITING' || claim.action === 'MAX_RETRIES_REACHED') {
      return {
        ok: true,
        deferredRetry: claim.action === 'BACKOFF_WAITING',
        state: claim.action === 'MAX_RETRIES_REACHED' ? DISPATCH_STATES.PERMANENT_FAILED : DISPATCH_STATES.RETRYABLE_FAILED,
        inboxId: claim.inboxId,
        eventKey: eventDescriptor.eventKey
      };
    }
    if (claim.action === 'SKIPPED_NO_TARGETS') {
      return {
        ok: true,
        inboxCreated: true,
        pushSkipped: true,
        reason: claim.reason,
        state: DISPATCH_STATES.SENT,
        inboxId: claim.inboxId,
        eventKey: eventDescriptor.eventKey
      };
    }

    const sendOutcome = await executeClaimedSend({ eventDescriptor, claim, nowMs });
    return {
      ok: true,
      eventKey: eventDescriptor.eventKey,
      ...sendOutcome
    };
  }

  // Bounded authenticated reconciliation for expired leases or retryable dispatches involving actorUid.
  async function reconcileDispatchesForActor({ actorUid, limitCount = 10 }) {
    ensureDb();
    if (!isValidEntityId(actorUid)) {
      throw new NotificationHttpError(401, 'INVALID_AUTH_UID', 'Authenticated user identity required.');
    }
    const cleanLimit = Math.max(1, Math.min(20, Number(limitCount || config.reconcileLimit || 10)));
    const nowMs = nowFn();

    const snap = await db
      .collection(DISPATCHES_COLLECTION)
      .where('participants', 'array-contains', actorUid)
      .limit(cleanLimit)
      .get();

    let checked = 0;
    let recovered = 0;
    for (const docSnap of snap.docs || []) {
      const d = docSnap.data() || {};
      const isExpiredLease = d.state === DISPATCH_STATES.SENDING && Number(d.leaseExpiresAtMs || 0) <= nowMs;
      const isEligibleRetry =
        d.state === DISPATCH_STATES.RETRYABLE_FAILED &&
        Number(d.nextRetryAtMs || 0) <= nowMs &&
        Number(d.attemptCount || 0) < maxAttempts;

      if (!isExpiredLease && !isEligibleRetry) continue;
      checked += 1;

      try {
        const eventDescriptor = await authorizeAndBuildEvent({
          actorUid: d.actorId,
          eventType: d.eventType,
          bookingId: d.bookingId,
          rideId: d.rideId,
          expectedGeneration: d.bookingGeneration,
          bypassActorRoleCheckForTrustedServer: true,
          nowMs
        });
        const claim = await claimDispatchLease({ eventDescriptor, nowMs });
        if (claim.action === 'CLAIMED') {
          await executeClaimedSend({ eventDescriptor, claim, nowMs });
          recovered += 1;
        }
      } catch {
        // Authoritative ride/booking state changed (e.g. cancelled/completed/rebooked); mark stale dispatch settled
        await docSnap.ref
          .set(
            {
              state: DISPATCH_STATES.PERMANENT_FAILED,
              lastErrorCode: 'STALE_DURING_RECONCILE',
              leaseId: null,
              leaseExpiresAtMs: 0,
              updatedAtMs: nowMs
            },
            { merge: true }
          )
          .catch(() => {});
      }
    }

    return { ok: true, checked, recovered };
  }

  return {
    authorizeAndBuildEvent,
    claimDispatchLease,
    dispatchAuthorizedEvent,
    reconcileDispatchesForActor
  };
}
