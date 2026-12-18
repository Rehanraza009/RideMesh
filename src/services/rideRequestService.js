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
  COLLECTIONS
} from '../firebase/firestore';
import { auth, isFirebaseConfigured } from '../firebase/config';
import { isCaptainApproved } from './captainRules';
import { notificationService } from './notificationService';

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
    if (!requestData?.rideId) {
      throw new Error('Valid ride ID is required to send a booking request.');
    }
    const seatsRequested = Math.max(1, Number(requestData.seatsRequested || requestData.seats || 1));

    // Verify ride exists and check duplicate active requests
    const ride = await firestoreGetDoc(COLLECTIONS.RIDES, requestData.rideId);
    if (!ride) {
      throw new Error('Selected ride listing is no longer available.');
    }
    if (ride.driverId === passengerId) {
      throw new Error('You cannot book your own published ride.');
    }
    if (ride.status !== 'SCHEDULED' && ride.status !== 'CONFIRMED') {
      throw new Error('This ride is no longer accepting booking requests.');
    }
    if (Number(ride.availableSeats ?? 0) < seatsRequested) {
      throw new Error('Not enough seats left on this ride.');
    }

    const deterministicId = `${requestData.rideId}_${passengerId}`;
    const existingSnap = await firestoreGetDoc(COLLECTIONS.RIDE_REQUESTS, deterministicId).catch(() => null);
    if (existingSnap && ACTIVE_REQUEST_STATUSES.includes(existingSnap.status)) {
      throw new Error('You already have an active booking request for this ride.');
    }

    const expectedTotalCost = Number(ride.pricePerPassenger || 0) * seatsRequested;
    const payload = {
      rideId: requestData.rideId,
      passengerId,
      passengerName: requestData.passengerName || auth?.currentUser?.displayName || 'RideMesh Passenger',
      passengerAvatar: requestData.passengerAvatar || '',
      driverId: ride.driverId || requestData.driverId,
      driverName: ride.driverName || requestData.driverName || 'Assigned Captain',
      from: requestData.from || ride.from || '',
      pickupPoint: requestData.pickupPoint || ride.from || '',
      destination: requestData.destination || ride.to || '',
      vehicle: ride.vehicle || requestData.vehicle || '',
      vehicleCategory: ride.vehicleCategory || requestData.vehicleCategory || 'cab',
      plate: ride.plate || requestData.plate || '',
      seatsRequested,
      matchScore: Number(requestData.matchScore || 0),
      routeMatch: Number(requestData.routeMatch || 0),
      timeMatch: Number(requestData.timeMatch || 0),
      detour: Number(requestData.detour || 0),
      estimatedCost: expectedTotalCost,
      distanceKm: Number(requestData.distanceKm || ride.distanceKm || 0),
      durationMin: Number(requestData.durationMin || ride.durationMins || 0),
      date: ride.date || requestData.date || 'Today',
      time: ride.departureTime || ride.time || requestData.time || '',
      status: REQUEST_STATUS.PENDING
    };

    const request = await firestoreSetDoc(COLLECTIONS.RIDE_REQUESTS, deterministicId, payload, false);

    notificationService
      .createNotification({
        recipientId: payload.driverId,
        title: 'New Ride Request',
        message: `${payload.passengerName} requested ${seatsRequested} seat(s).`,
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
  async advanceRideLifecycle({ rideId, nextStatus, driverId }) {
    const actorUid = isFirebaseConfigured ? auth?.currentUser?.uid : driverId;
    if (!actorUid || (driverId && actorUid !== driverId)) {
      throw new Error('Unauthorized: Captain session mismatch.');
    }
    const driverProfile = await firestoreGetDoc(COLLECTIONS.USERS, actorUid).catch(() => null);
    if ((isFirebaseConfigured || driverProfile) && !isCaptainApproved(driverProfile)) {
      throw new Error('Trip controls require authorized Captain verification.');
    }

    const allowedNext = ['ARRIVING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
    if (!allowedNext.includes(nextStatus)) {
      throw new Error(`Unsupported ride status transition: ${nextStatus}`);
    }

    const relatedReqs = await firestoreQueryDocs(COLLECTIONS.RIDE_REQUESTS, [
      { field: 'rideId', op: '==', value: rideId },
      { field: 'driverId', op: '==', value: actorUid }
    ]).catch(() => []);

    const activePassengerReqs = (relatedReqs || []).filter((r) =>
      ['ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(r.status)
    );

    if (rideId) {
      await firestoreSetDoc(COLLECTIONS.RIDES, rideId, { status: nextStatus });
    }

    await Promise.all(
      activePassengerReqs.map((r) =>
        firestoreSetDoc(COLLECTIONS.RIDE_REQUESTS, r.id, { status: nextStatus })
      )
    );

    return { success: true, status: nextStatus, updatedRequests: activePassengerReqs.length };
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
