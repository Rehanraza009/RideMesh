// ==============================================================================
// RIDE REQUEST SERVICE (FIRESTORE RIDE REQUESTS REPOSITORY)
// ==============================================================================
import {
  firestoreGetDoc,
  firestoreSetDoc,
  firestoreAddDoc,
  firestoreQueryDocs,
  firestoreListenDoc,
  firestoreListenQuery,
  firestoreRunTransaction,
  firestoreDocRef,
  firestoreServerTimestamp,
  COLLECTIONS
} from '../firebase/firestore';
import { auth, isFirebaseConfigured } from '../firebase/config';
import { isCaptainApproved } from './captainRules';
import { notificationService } from './notificationService';
import { isValidUpiId, STAGE_C1_PAYMENT_METHODS } from './paymentRules';
import { stopAndCleanupRideTracking } from './rideTrackingService';
import { stopForegroundGpsWatch } from './locationService';

function normalizeBookingPaymentMethod(method) {
  const upper = String(method || '').trim().toUpperCase();
  if (upper === 'CASH') return STAGE_C1_PAYMENT_METHODS.CASH;
  return STAGE_C1_PAYMENT_METHODS.DIRECT_UPI;
}

export const REQUEST_STATUS = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  ARRIVING: 'ARRIVING',
  ARRIVED: 'ARRIVED',
  IN_PROGRESS: 'IN_PROGRESS',
  DECLINED: 'DECLINED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED'
};

const ACTIVE_REQUEST_STATUSES = [
  REQUEST_STATUS.PENDING,
  REQUEST_STATUS.ACCEPTED,
  REQUEST_STATUS.ARRIVING,
  REQUEST_STATUS.ARRIVED,
  REQUEST_STATUS.IN_PROGRESS
];

export const rideRequestService = {
  // Passenger sends a request to join a real ride (blocks duplicates, self-booking, and full rides)
  async sendRequest(requestData) {
    const passengerId = isFirebaseConfigured ? auth?.currentUser?.uid : requestData.passengerId;
    if (!passengerId) {
      throw new Error('Please sign in to send a booking request.');
    }
    const rideId = String(requestData?.rideId || '').trim();
    if (!rideId) {
      throw new Error('Valid ride ID is required to send a booking request.');
    }
    const seatsRequested = Math.max(1, Number(requestData.seatsRequested || requestData.seats || 1));

    const deterministicId = `${rideId}_${passengerId}`;
    const buildPayload = (rideDoc, createdAtOverride = null, nextGeneration = 1) => {
      const unitFare = Number(rideDoc.pricePerPassenger ?? rideDoc.cost ?? 0);
      const nowIso = new Date().toISOString();
      const passengerFrom = String(requestData.from || requestData.pickupPoint || rideDoc.from || '').trim();
      const passengerPickupPoint = String(requestData.pickupPoint || passengerFrom || rideDoc.from || '').trim();
      const passengerDestination = String(requestData.destination || rideDoc.to || '').trim();
      const normalizeCoords = (c) =>
        c && typeof c.lat === 'number' && typeof c.lng === 'number'
          ? { lat: c.lat, lng: c.lng }
          : null;
      return {
        rideId,
        passengerId,
        passengerName: requestData.passengerName || auth?.currentUser?.displayName || 'RideMesh Passenger',
        passengerAvatar: requestData.passengerAvatar || '',
        driverId: rideDoc.driverId,
        driverName: rideDoc.driverName || requestData.driverName || 'Assigned Captain',
        from: passengerFrom,
        pickupPoint: passengerPickupPoint,
        destination: passengerDestination,
        fromCoords: normalizeCoords(requestData.fromCoords),
        toCoords: normalizeCoords(requestData.toCoords),
        pickupCoords: normalizeCoords(requestData.pickupCoords) || normalizeCoords(requestData.fromCoords),
        captainFrom: rideDoc.from || '',
        captainTo: rideDoc.to || '',
        vehicle: rideDoc.vehicle || requestData.vehicle || '',
        vehicleCategory: rideDoc.vehicleCategory || requestData.vehicleCategory || 'cab',
        plate: rideDoc.plate || requestData.plate || '',
        seatsRequested,
        matchScore: Number(requestData.matchScore || 0),
        routeMatch: Number(requestData.routeMatch || 0),
        timeMatch: Number(requestData.timeMatch || 0),
        detour: Number(requestData.detour || 0),
        estimatedCost: unitFare * seatsRequested,
        paymentMethod: normalizeBookingPaymentMethod(requestData.paymentMethod),
        distanceKm: Number(requestData.distanceKm || rideDoc.distanceKm || 0),
        durationMin: Number(requestData.durationMin || rideDoc.durationMins || 0),
        date: rideDoc.date || requestData.date || 'Today',
        time: rideDoc.departureTime || rideDoc.time || requestData.time || '',
        status: REQUEST_STATUS.PENDING,
        bookingGeneration: Math.max(1, Number(nextGeneration || 1)),
        createdAt: createdAtOverride || nowIso,
        updatedAt: nowIso
      };
    };

    let request = null;
    if (isFirebaseConfigured) {
      request = await firestoreRunTransaction(async (tx) => {
        const rideRef = firestoreDocRef(COLLECTIONS.RIDES, rideId);
        const reqRef = firestoreDocRef(COLLECTIONS.RIDE_REQUESTS, deterministicId);
        const rideSnap = await tx.get(rideRef);
        if (!rideSnap.exists()) {
          throw new Error('Selected ride listing is no longer available.');
        }
        const ride = rideSnap.data();
        if (!ride.driverId) {
          throw new Error('Ride listing is missing verified Captain ownership.');
        }
        if (ride.driverId === passengerId) {
          throw new Error('You cannot book your own published ride.');
        }
        if (ride.status !== 'SCHEDULED' && ride.status !== 'CONFIRMED') {
          throw new Error('This ride is no longer accepting booking requests.');
        }
        if (Number(ride.availableSeats ?? ride.seatsLeft ?? 0) < seatsRequested) {
          throw new Error('Not enough seats left on this ride.');
        }

        const existingSnap = await tx.get(reqRef);
        const existingData = existingSnap.exists() ? existingSnap.data() : null;
        if (existingData && ACTIVE_REQUEST_STATUSES.includes(existingData.status)) {
          throw new Error('You already have an active booking request for this ride.');
        }
        if (existingData && existingData.status === REQUEST_STATUS.COMPLETED) {
          throw new Error('This ride booking is already completed.');
        }

        const nextGeneration = existingData
          ? Math.max(2, Number(existingData.bookingGeneration || 1) + 1)
          : 1;
        const payload = buildPayload(ride, existingData?.createdAt || null, nextGeneration);
        // Full document replacement (no merge) strips any stale acceptedAt/cancelledAt/completedAt/cancelReason/otpVerified fields on rebook
        tx.set(reqRef, {
          ...payload,
          serverCreatedAt: existingData?.serverCreatedAt || firestoreServerTimestamp(),
          serverUpdatedAt: firestoreServerTimestamp()
        });
        return { id: deterministicId, ...payload };
      });
    } else {
      const ride = await firestoreGetDoc(COLLECTIONS.RIDES, rideId);
      if (!ride) throw new Error('Selected ride listing is no longer available.');
      if (!ride.driverId) throw new Error('Ride listing is missing verified Captain ownership.');
      if (ride.driverId === passengerId) throw new Error('You cannot book your own published ride.');
      if (ride.status !== 'SCHEDULED' && ride.status !== 'CONFIRMED') {
        throw new Error('This ride is no longer accepting booking requests.');
      }
      if (Number(ride.availableSeats ?? ride.seatsLeft ?? 0) < seatsRequested) {
        throw new Error('Not enough seats left on this ride.');
      }
      const existingSnap = await firestoreGetDoc(COLLECTIONS.RIDE_REQUESTS, deterministicId).catch(() => null);
      if (existingSnap && ACTIVE_REQUEST_STATUSES.includes(existingSnap.status)) {
        throw new Error('You already have an active booking request for this ride.');
      }
      if (existingSnap && existingSnap.status === REQUEST_STATUS.COMPLETED) {
        throw new Error('This ride booking is already completed.');
      }
      const nextGeneration = existingSnap
        ? Math.max(2, Number(existingSnap.bookingGeneration || 1) + 1)
        : 1;
      const payload = buildPayload(ride, existingSnap?.createdAt || null, nextGeneration);
      request = await firestoreSetDoc(COLLECTIONS.RIDE_REQUESTS, deterministicId, payload, false);
    }

    notificationService
      .createNotification({
        recipientId: request.driverId,
        title: 'New Ride Request',
        message: `${request.passengerName} requested ${seatsRequested} seat(s).`,
        type: 'ride',
        relatedId: request.id
      })
      .catch(() => {});

    return request;
  },

  // Captain accepts request with atomic seat allocation transaction (prevents overbooking races)
  async acceptRequest(requestId, driverId, passengerId) {
    const actorUid = isFirebaseConfigured ? auth?.currentUser?.uid : driverId;
    if (!actorUid || (driverId && driverId !== actorUid)) {
      throw new Error('Unauthorized: Captain session mismatch.');
    }

    const driverProfile = await firestoreGetDoc(COLLECTIONS.USERS, actorUid).catch(() => null);
    if ((isFirebaseConfigured || driverProfile) && !isCaptainApproved(driverProfile)) {
      throw new Error('Accepting bookings is disabled until authorized Captain verification is completed.');
    }

    if (isFirebaseConfigured) {
      const driverProfile = actorUid
        ? await firestoreGetDoc(COLLECTIONS.USERS, actorUid).catch(() => null)
        : null;
      const captainUpiId =
        driverProfile?.upiId && isValidUpiId(driverProfile.upiId) ? driverProfile.upiId.trim() : null;
      const captainUpiName = driverProfile?.upiPayeeName || driverProfile?.fullName || driverProfile?.name || null;

      await firestoreRunTransaction(async (tx) => {
        const reqRef = firestoreDocRef(COLLECTIONS.RIDE_REQUESTS, requestId);
        const reqSnap = await tx.get(reqRef);
        if (!reqSnap.exists()) {
          throw new Error('Booking request not found.');
        }
        const reqData = reqSnap.data();
        if (reqData.driverId !== actorUid) {
          throw new Error('Unauthorized: you can only accept requests for your own rides.');
        }
        if (reqData.status !== REQUEST_STATUS.PENDING) {
          throw new Error(`Request is already ${reqData.status.toLowerCase()}.`);
        }

        const rideRef = firestoreDocRef(COLLECTIONS.RIDES, reqData.rideId);
        const rideSnap = await tx.get(rideRef);
        if (!rideSnap.exists()) {
          throw new Error('Associated ride no longer exists.');
        }
        const rideData = rideSnap.data();
        if (rideData.driverId !== actorUid) {
          throw new Error('Unauthorized ride ownership.');
        }
        if (rideData.status !== 'SCHEDULED' && rideData.status !== 'CONFIRMED') {
          throw new Error('This ride is no longer accepting passengers.');
        }

        const seatsRequested = Math.max(1, Number(reqData.seatsRequested || 1));
        const currentAvailable = Number(rideData.availableSeats ?? 0);
        if (currentAvailable < seatsRequested) {
          throw new Error('Not enough available seats remaining on this ride.');
        }

        const nowIso = new Date().toISOString();
        const nextAvail = currentAvailable - seatsRequested;
        tx.update(rideRef, {
          availableSeats: nextAvail,
          seatsLeft: nextAvail,
          occupiedSeats: Number(rideData.occupiedSeats || 0) + seatsRequested,
          lastBookingRequestId: requestId,
          status: 'CONFIRMED',
          updatedAt: nowIso
        });
        tx.update(reqRef, {
          status: REQUEST_STATUS.ACCEPTED,
          ...(captainUpiId ? { captainUpiId, captainUpiName } : {}),
          acceptedAt: nowIso,
          updatedAt: nowIso
        });
      });
    } else {
      await firestoreSetDoc(COLLECTIONS.RIDE_REQUESTS, requestId, { status: REQUEST_STATUS.ACCEPTED });
    }

    if (passengerId) {
      notificationService
        .createNotification({
          recipientId: passengerId,
          title: 'Ride Request Accepted',
          message: 'Your Captain confirmed your seat.',
          type: 'ride',
          relatedId: requestId
        })
        .catch(() => {});
    }

    return { success: true };
  },

  // Captain declines pending request
  async declineRequest(requestId, passengerId, driverId = null) {
    const actorUid = isFirebaseConfigured ? auth?.currentUser?.uid : driverId;
    const driverProfile = actorUid
      ? await firestoreGetDoc(COLLECTIONS.USERS, actorUid).catch(() => null)
      : null;
    if (actorUid && (isFirebaseConfigured || driverProfile) && !isCaptainApproved(driverProfile)) {
      throw new Error('Managing booking requests is disabled until authorized Captain verification is completed.');
    }

    if (isFirebaseConfigured) {
      const driverProfile = actorUid
        ? await firestoreGetDoc(COLLECTIONS.USERS, actorUid).catch(() => null)
        : null;
      const captainUpiId =
        driverProfile?.upiId && isValidUpiId(driverProfile.upiId) ? driverProfile.upiId.trim() : null;
      const captainUpiName = driverProfile?.upiPayeeName || driverProfile?.fullName || driverProfile?.name || null;

      await firestoreRunTransaction(async (tx) => {
        const reqRef = firestoreDocRef(COLLECTIONS.RIDE_REQUESTS, requestId);
        const reqSnap = await tx.get(reqRef);
        if (!reqSnap.exists()) throw new Error('Booking request not found.');
        const reqData = reqSnap.data();
        if (actorUid && reqData.driverId !== actorUid) {
          throw new Error('Unauthorized: only the assigned Captain can decline this request.');
        }
        if (reqData.status !== REQUEST_STATUS.PENDING) {
          throw new Error(`Cannot decline a request that is ${reqData.status.toLowerCase()}.`);
        }
        tx.update(reqRef, {
          status: REQUEST_STATUS.DECLINED,
          updatedAt: new Date().toISOString()
        });
      });
    } else {
      await firestoreSetDoc(COLLECTIONS.RIDE_REQUESTS, requestId, { status: REQUEST_STATUS.DECLINED });
    }

    if (passengerId) {
      notificationService
        .createNotification({
          recipientId: passengerId,
          title: 'Ride Request Update',
          message: 'The Captain could not accommodate this request.',
          type: 'ride',
          relatedId: requestId
        })
        .catch(() => {});
    }

    return { success: true };
  },

  // Passenger (or Captain) cancels request
  async cancelRequest(requestId, reason = 'Cancelled') {
    if (isFirebaseConfigured) {
      const actorUid = auth?.currentUser?.uid;
      if (!actorUid) throw new Error('Sign in required to cancel booking.');

      return firestoreRunTransaction(async (tx) => {
        const reqRef = firestoreDocRef(COLLECTIONS.RIDE_REQUESTS, requestId);
        const reqSnap = await tx.get(reqRef);
        if (!reqSnap.exists()) return { success: true };
        const reqData = reqSnap.data();
        if (reqData.passengerId !== actorUid && reqData.driverId !== actorUid) {
          throw new Error('Unauthorized booking cancellation attempt.');
        }
        if (!['PENDING', 'ACCEPTED', 'ARRIVING', 'ARRIVED'].includes(reqData.status)) {
          return { success: true, status: reqData.status };
        }

        const nowIso = new Date().toISOString();
        // When cancelling an already-accepted booking (by Passenger OR Captain), restore seats atomically
        if (['ACCEPTED', 'ARRIVING', 'ARRIVED'].includes(reqData.status) && reqData.rideId) {
          const rideRef = firestoreDocRef(COLLECTIONS.RIDES, reqData.rideId);
          const rideSnap = await tx.get(rideRef);
          if (rideSnap.exists()) {
            const rideData = rideSnap.data();
            const seatsToRestore = Math.max(1, Number(reqData.seatsRequested || 1));
            const nextAvail = Number(rideData.availableSeats || 0) + seatsToRestore;
            const nextOcc = Math.max(0, Number(rideData.occupiedSeats || 0) - seatsToRestore);
            tx.update(rideRef, {
              availableSeats: nextAvail,
              seatsLeft: nextAvail,
              occupiedSeats: nextOcc,
              lastBookingRequestId: requestId,
              updatedAt: nowIso
            });
          }
        }

        tx.update(reqRef, {
          status: REQUEST_STATUS.CANCELLED,
          cancelReason: reason,
          updatedAt: nowIso
        });
        return { success: true, status: REQUEST_STATUS.CANCELLED };
      });
    }

    return firestoreSetDoc(COLLECTIONS.RIDE_REQUESTS, requestId, {
      status: REQUEST_STATUS.CANCELLED,
      cancelReason: reason
    });
  },

  // Captain updates live progression stage across ride + accepted passenger bookings
  async advanceRideLifecycle({ rideId, nextStatus, driverId, targetBookingId = null }) {
    const actorUid = isFirebaseConfigured ? auth?.currentUser?.uid : driverId;
    if (!actorUid || (driverId && actorUid !== driverId)) {
      throw new Error('Unauthorized: Captain session mismatch.');
    }
    if (!rideId) {
      throw new Error('Valid ride ID is required to update ride lifecycle.');
    }
    const driverProfile = await firestoreGetDoc(COLLECTIONS.USERS, actorUid).catch(() => null);
    if ((isFirebaseConfigured || driverProfile) && !isCaptainApproved(driverProfile)) {
      throw new Error('Trip controls require authorized Captain verification.');
    }

    const allowedNext = ['ARRIVING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
    if (!allowedNext.includes(nextStatus)) {
      throw new Error(`Unsupported ride status transition: ${nextStatus}`);
    }

    const rideDoc = await firestoreGetDoc(COLLECTIONS.RIDES, rideId);
    if (!rideDoc) {
      throw new Error('Ride listing not found.');
    }
    if (rideDoc.driverId && rideDoc.driverId !== actorUid) {
      throw new Error('Unauthorized: you can only update your own rides.');
    }

    const currentRideStatus = String(rideDoc.status || 'CONFIRMED').toUpperCase();
    if (currentRideStatus === 'COMPLETED' || currentRideStatus === 'CANCELLED') {
      if (currentRideStatus === nextStatus) {
        return { success: true, status: nextStatus, updatedRequests: 0, alreadyAtStatus: true };
      }
      throw new Error(`Ride is already ${currentRideStatus.toLowerCase()}.`);
    }

    if (currentRideStatus === nextStatus) {
      return { success: true, status: nextStatus, updatedRequests: 0, alreadyAtStatus: true };
    }

    // Strict lifecycle progression guard:
    // SCHEDULED/CONFIRMED/ACCEPTED -> ARRIVING -> ARRIVED -> IN_PROGRESS -> COMPLETED
    const allowedFromByTarget = {
      ARRIVING: ['SCHEDULED', 'CONFIRMED', 'ACCEPTED'],
      ARRIVED: ['SCHEDULED', 'CONFIRMED', 'ACCEPTED', 'ARRIVING'],
      IN_PROGRESS: ['ARRIVED'],
      COMPLETED: ['IN_PROGRESS'],
      CANCELLED: ['SCHEDULED', 'CONFIRMED', 'ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS']
    };
    const isSharedPassengerApproachUpdate =
      currentRideStatus === 'IN_PROGRESS' && (nextStatus === 'ARRIVING' || nextStatus === 'ARRIVED');
    const validPredecessors = allowedFromByTarget[nextStatus] || [];
    if (!validPredecessors.includes(currentRideStatus) && !isSharedPassengerApproachUpdate) {
      if (nextStatus === 'IN_PROGRESS') {
        throw new Error('Confirm "At Pickup" (ARRIVED) before verifying the Passenger OTP.');
      }
      if (nextStatus === 'COMPLETED') {
        throw new Error('Verify at least one Passenger OTP to start the ride before marking it completed.');
      }
      throw new Error(`Cannot change ride from ${currentRideStatus} to ${nextStatus}.`);
    }

    if (nextStatus === 'IN_PROGRESS') {
      throw new Error('Ride start requires server verification of the Passenger 4-digit OTP.');
    }

    // Query strictly by single indexed field driverId (avoids requiring composite rideId+driverId index on live Firestore)
    const driverOwnedReqs = await firestoreQueryDocs(COLLECTIONS.RIDE_REQUESTS, [
      { field: 'driverId', op: '==', value: actorUid }
    ]);

    const lifecycleRank = {
      ACCEPTED: 2,
      ARRIVING: 3,
      ARRIVED: 4,
      IN_PROGRESS: 5,
      COMPLETED: 6
    };
    const targetRank = lifecycleRank[nextStatus] || 99;
    const rideScopedReqs = (driverOwnedReqs || []).filter((r) => r.rideId === rideId);

    if (nextStatus === 'COMPLETED') {
      const unstartedBoarded = rideScopedReqs.filter((r) =>
        ['ACCEPTED', 'ARRIVING', 'ARRIVED'].includes(r.status)
      );
      if (unstartedBoarded.length > 0) {
        throw new Error(
          `${unstartedBoarded.length} accepted booking(s) have not started via Passenger OTP yet. Verify OTP or cancel unboarded booking(s) before completing the ride.`
        );
      }
    }

    const activePassengerReqs = rideScopedReqs.filter(
      (r) =>
        ['ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(r.status) &&
        (!targetBookingId || r.id === targetBookingId) &&
        (nextStatus === 'CANCELLED' ||
          (nextStatus === 'COMPLETED' ? r.status === 'IN_PROGRESS' : (lifecycleRank[r.status] || 0) < targetRank))
    );

    const captainUpiId =
      driverProfile?.upiId && isValidUpiId(driverProfile.upiId) ? driverProfile.upiId.trim() : null;
    const captainUpiName = driverProfile?.upiPayeeName || driverProfile?.fullName || driverProfile?.name || null;
    const nowIso = new Date().toISOString();

    // Shared rides: never downgrade an already-IN_PROGRESS parent ride when advancing another booking to ARRIVING/ARRIVED
    const shouldKeepInProgressRide =
      currentRideStatus === 'IN_PROGRESS' && (nextStatus === 'ARRIVING' || nextStatus === 'ARRIVED');
    if (!shouldKeepInProgressRide) {
      await firestoreSetDoc(COLLECTIONS.RIDES, rideId, {
        status: nextStatus,
        updatedAt: nowIso
      });
    }

    await Promise.all(
      activePassengerReqs.map((r) =>
        firestoreSetDoc(COLLECTIONS.RIDE_REQUESTS, r.id, {
          status: nextStatus,
          updatedAt: nowIso,
          ...(nextStatus === 'ARRIVING' ? { arrivingAt: nowIso } : {}),
          ...(nextStatus === 'ARRIVED' ? { arrivedAt: nowIso } : {}),
          ...(nextStatus === 'IN_PROGRESS' ? { startedAt: nowIso } : {}),
          ...(nextStatus === 'COMPLETED' ? { completedAt: nowIso } : {}),
          ...(captainUpiId ? { captainUpiId, captainUpiName } : {})
        })
      )
    );

    if (nextStatus === 'COMPLETED' || nextStatus === 'CANCELLED') {
      stopForegroundGpsWatch('captain_active_ride');
      await stopAndCleanupRideTracking(rideId).catch(() => {});
    }

    return { success: true, status: nextStatus, updatedRequests: activePassengerReqs.length };
  },

  // Attach verified Captain UPI ID exclusively onto participant-only COMPLETED/active booking doc
  async syncCaptainUpiToBooking({ bookingId, upiId, upiPayeeName = '' }) {
    if (!isFirebaseConfigured || !bookingId) return;
    const actorUid = auth?.currentUser?.uid;
    if (!actorUid) throw new Error('Authentication required.');
    const cleanUpi = upiId && isValidUpiId(upiId) ? upiId.trim() : null;
    const reqDoc = await firestoreGetDoc(COLLECTIONS.RIDE_REQUESTS, bookingId);
    if (!reqDoc || reqDoc.driverId !== actorUid) {
      throw new Error('Unauthorized booking UPI update.');
    }
    await firestoreSetDoc(COLLECTIONS.RIDE_REQUESTS, bookingId, {
      captainUpiId: cleanUpi,
      captainUpiName: cleanUpi ? (upiPayeeName || reqDoc.driverName || 'RideMesh Captain') : null,
      updatedAt: new Date().toISOString()
    });
  },

  // Real-time listener for a single request
  subscribeRequest(requestId, callback) {
    return firestoreListenDoc(COLLECTIONS.RIDE_REQUESTS, requestId, callback);
  },

  // Real-time listener for a Captain's incoming & accepted requests
  subscribeDriverRequests(driverId, callback, onError = null) {
    if (!driverId) {
      callback([]);
      return () => {};
    }
    return firestoreListenQuery(
      COLLECTIONS.RIDE_REQUESTS,
      [{ field: 'driverId', op: '==', value: driverId }],
      callback,
      onError,
      null,
      50
    );
  },

  // Real-time listener for a Passenger's own booking requests
  subscribePassengerRequests(passengerId, callback, onError = null) {
    if (!passengerId) {
      callback([]);
      return () => {};
    }
    return firestoreListenQuery(
      COLLECTIONS.RIDE_REQUESTS,
      [{ field: 'passengerId', op: '==', value: passengerId }],
      callback,
      onError,
      null,
      50
    );
  }
};
