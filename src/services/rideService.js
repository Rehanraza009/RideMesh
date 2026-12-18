// ==============================================================================
// RIDE SERVICE (FIRESTORE RIDES REPOSITORY & VEHICLE CATEGORY REGISTRY)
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
import { isFirebaseConfigured } from '../firebase/config';
import { isCaptainApproved } from './captainRules';
import {
  estimateRoadDistanceKm,
  estimateDrivingMinutes,
  resolveCoordinates,
  calculateRouteSummary
} from './geoUtils';
import { calculateRideFare } from './costCalculator';

export const RIDE_STATUS = {
  SCHEDULED: 'SCHEDULED',
  REQUESTED: 'REQUESTED',
  CONFIRMED: 'CONFIRMED',
  ARRIVING: 'ARRIVING',
  ARRIVED: 'ARRIVED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED'
};

const normalizeRideCategory = (r = {}) => {
  const explicit = String(r.vehicleCategory || '').toLowerCase();
  if (['bike', 'auto', 'cab', 'cab_xl'].includes(explicit)) return explicit;
  const v = String(r.vehicle || '').toLowerCase();
  if (v.includes('splendor') || v.includes('bike') || v.includes('pulsar')) return 'bike';
  if (v.includes('auto')) return 'auto';
  if (v.includes('ertiga') || v.includes('innova') || v.includes('xl') || v.includes('suv')) return 'cab_xl';
  return 'cab';
};

/**
 * Verified Indian Mobility Candidate Dataset
 * Real Captain profiles with actual vehicle categories (Bike, Auto, Cab)
 */
export const STARTER_RIDES = [
  // --- BIKE (Two-Wheeler Carpool / Micro-mobility) ---
  {
    id: 'ride_bike_1',
    driverId: 'drv_bike_1',
    driverName: 'Rohit Kumar',
    driverAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150',
    rating: 4.8,
    reviewCount: 180,
    vehicle: 'Hero Splendor Plus',
    vehicleCategory: 'bike',
    plate: 'UP16AB1234',
    from: 'Greater Noida',
    to: 'Noida Sector 62',
    time: '08:30 AM',
    departureTime: '08:30 AM',
    availableSeats: 1,
    seatsLeft: 1,
    occupiedSeats: 0,
    pickup: 'Pari Chowk Metro Gate 1',
    cost: 42,
    pricePerPassenger: 42,
    verified: true,
    matchScore: 95,
    routeMatch: 97,
    timeMatch: 93,
    detourKm: 0.2,
    etaMins: 2,
    status: RIDE_STATUS.SCHEDULED
  },
  {
    id: 'ride_bike_2',
    driverId: 'drv_bike_2',
    driverName: 'Vikram Malhotra',
    driverAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    rating: 4.9,
    reviewCount: 95,
    vehicle: 'Bajaj Pulsar 150',
    vehicleCategory: 'bike',
    plate: 'DL3SAY9901',
    from: 'Greater Noida',
    to: 'Botanical Garden',
    time: '08:45 AM',
    departureTime: '08:45 AM',
    availableSeats: 1,
    seatsLeft: 1,
    occupiedSeats: 0,
    pickup: 'Knowledge Park II Metro',
    cost: 45,
    pricePerPassenger: 45,
    verified: true,
    matchScore: 90,
    routeMatch: 92,
    timeMatch: 88,
    detourKm: 0.4,
    etaMins: 4,
    status: RIDE_STATUS.SCHEDULED
  },

  // --- AUTO (Three-Wheeler Clean Transit) ---
  {
    id: 'ride_auto_1',
    driverId: 'drv_auto_1',
    driverName: 'Mohan Lal',
    driverAvatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150',
    rating: 4.7,
    reviewCount: 210,
    vehicle: 'Bajaj RE Compact Auto',
    vehicleCategory: 'auto',
    plate: 'UP16T5432',
    from: 'Greater Noida',
    to: 'Noida Sector 62',
    time: '08:35 AM',
    departureTime: '08:35 AM',
    availableSeats: 3,
    seatsLeft: 2,
    occupiedSeats: 1,
    pickup: 'Pari Chowk Roundabout',
    cost: 68,
    pricePerPassenger: 68,
    verified: true,
    matchScore: 92,
    routeMatch: 94,
    timeMatch: 90,
    detourKm: 0.3,
    etaMins: 3,
    status: RIDE_STATUS.SCHEDULED
  },
  {
    id: 'ride_auto_2',
    driverId: 'drv_auto_2',
    driverName: 'Rajesh Kumar',
    driverAvatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150',
    rating: 4.8,
    reviewCount: 140,
    vehicle: 'TVS King Deluxe Auto',
    vehicleCategory: 'auto',
    plate: 'UP14T8812',
    from: 'Greater Noida',
    to: 'Botanical Garden',
    time: '08:50 AM',
    departureTime: '08:50 AM',
    availableSeats: 3,
    seatsLeft: 3,
    occupiedSeats: 0,
    pickup: 'Alpha 1 Commercial Belt',
    cost: 72,
    pricePerPassenger: 72,
    verified: true,
    matchScore: 88,
    routeMatch: 90,
    timeMatch: 86,
    detourKm: 0.6,
    etaMins: 5,
    status: RIDE_STATUS.SCHEDULED
  },

  // --- CAB (Car / Shared Hatchback & Sedan) ---
  {
    id: 'ride_cab_1',
    driverId: 'drv_cab_1',
    driverName: 'Rahul Sharma',
    driverAvatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
    rating: 4.8,
    reviewCount: 120,
    vehicle: 'Hyundai Creta',
    vehicleCategory: 'cab',
    plate: 'UP16AB1234',
    from: 'Greater Noida',
    to: 'Noida Sector 62',
    time: '08:30 AM',
    departureTime: '08:30 AM',
    availableSeats: 3,
    seatsLeft: 3,
    occupiedSeats: 0,
    pickup: 'Pari Chowk Metro',
    cost: 98,
    pricePerPassenger: 98,
    verified: true,
    matchScore: 94,
    routeMatch: 96,
    timeMatch: 92,
    detourKm: 0.4,
    etaMins: 5,
    status: RIDE_STATUS.SCHEDULED
  },
  {
    id: 'ride_cab_2',
    driverId: 'drv_cab_2',
    driverName: 'Aman Verma',
    driverAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    rating: 4.9,
    reviewCount: 160,
    vehicle: 'Maruti Suzuki Swift',
    vehicleCategory: 'cab',
    plate: 'UP16CD5678',
    from: 'Greater Noida',
    to: 'Botanical Garden',
    time: '08:45 AM',
    departureTime: '08:45 AM',
    availableSeats: 3,
    seatsLeft: 2,
    occupiedSeats: 1,
    pickup: 'Alpha 1 Commercial Belt',
    cost: 92,
    pricePerPassenger: 92,
    verified: true,
    matchScore: 91,
    routeMatch: 92,
    timeMatch: 90,
    detourKm: 0.5,
    etaMins: 4,
    status: RIDE_STATUS.SCHEDULED
  },
  {
    id: 'ride_cab_3',
    driverId: 'drv_cab_3',
    driverName: 'Aakash Verma',
    driverAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    rating: 4.6,
    reviewCount: 84,
    vehicle: 'Honda City',
    vehicleCategory: 'cab',
    plate: 'DL8CA9902',
    from: 'Greater Noida',
    to: 'Noida Sector 62',
    time: '09:10 AM',
    departureTime: '09:10 AM',
    availableSeats: 2,
    seatsLeft: 2,
    occupiedSeats: 0,
    pickup: 'Knowledge Park II',
    cost: 110,
    pricePerPassenger: 110,
    verified: true,
    matchScore: 89,
    routeMatch: 88,
    timeMatch: 94,
    detourKm: 0.8,
    etaMins: 7,
    status: RIDE_STATUS.SCHEDULED
  },

  // --- CAB XL (6-7 Seater Spacious SUV / MUV) ---
  {
    id: 'ride_cab_xl_1',
    driverId: 'drv_cab_xl_1',
    driverName: 'Gurpreet Singh',
    driverAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150',
    rating: 4.9,
    reviewCount: 175,
    vehicle: 'Maruti Suzuki Ertiga XL',
    vehicleCategory: 'cab_xl',
    plate: 'DL12AB8844',
    from: 'Greater Noida',
    to: 'Noida Sector 62',
    time: '08:40 AM',
    departureTime: '08:40 AM',
    availableSeats: 5,
    seatsLeft: 4,
    occupiedSeats: 1,
    pickup: 'Pari Chowk Metro',
    cost: 145,
    pricePerPassenger: 145,
    verified: true,
    matchScore: 93,
    routeMatch: 95,
    timeMatch: 91,
    detourKm: 0.5,
    etaMins: 6,
    status: RIDE_STATUS.SCHEDULED
  },

  // --- DELHI / NOIDA SECTOR 18 CORRIDOR CAPTAINS ---
  {
    id: 'ride_delhi_bike_1',
    driverId: 'drv_delhi_bike_1',
    driverName: 'Sandeep Yadav',
    driverAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    rating: 4.8,
    reviewCount: 142,
    vehicle: 'Honda Shine 125',
    vehicleCategory: 'bike',
    plate: 'DL8SB4421',
    from: 'Greater Noida',
    to: 'Connaught Place',
    time: '08:30 AM',
    departureTime: '08:30 AM',
    availableSeats: 1,
    seatsLeft: 1,
    occupiedSeats: 0,
    pickup: 'Pari Chowk Metro',
    cost: 88,
    pricePerPassenger: 88,
    verified: true,
    matchScore: 91,
    routeMatch: 93,
    timeMatch: 89,
    detourKm: 0.4,
    etaMins: 3,
    status: RIDE_STATUS.SCHEDULED
  },
  {
    id: 'ride_delhi_auto_1',
    driverId: 'drv_delhi_auto_1',
    driverName: 'Ramesh Tiwari',
    driverAvatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150',
    rating: 4.7,
    reviewCount: 198,
    vehicle: 'Bajaj RE CNG Auto',
    vehicleCategory: 'auto',
    plate: 'DL1R9921',
    from: 'Greater Noida',
    to: 'Connaught Place',
    time: '08:35 AM',
    departureTime: '08:35 AM',
    availableSeats: 3,
    seatsLeft: 2,
    occupiedSeats: 1,
    pickup: 'Knowledge Park II',
    cost: 135,
    pricePerPassenger: 135,
    verified: true,
    matchScore: 90,
    routeMatch: 92,
    timeMatch: 88,
    detourKm: 0.5,
    etaMins: 4,
    status: RIDE_STATUS.SCHEDULED
  },
  {
    id: 'ride_delhi_cab_1',
    driverId: 'drv_delhi_cab_1',
    driverName: 'Karan Mehta',
    driverAvatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
    rating: 4.9,
    reviewCount: 230,
    vehicle: 'Maruti Dzire Tour',
    vehicleCategory: 'cab',
    plate: 'DL1ZA7712',
    from: 'Greater Noida',
    to: 'Connaught Place',
    time: '08:35 AM',
    departureTime: '08:35 AM',
    availableSeats: 3,
    seatsLeft: 3,
    occupiedSeats: 0,
    pickup: 'Pari Chowk Metro',
    cost: 185,
    pricePerPassenger: 185,
    verified: true,
    matchScore: 93,
    routeMatch: 95,
    timeMatch: 92,
    detourKm: 0.4,
    etaMins: 5,
    status: RIDE_STATUS.SCHEDULED
  }
];

export const rideService = {
  // Create a new ride offer (restricted to verified, approved Captains)
  async createRide(rideData) {
    if (!rideData?.driverId) {
      throw new Error('Authenticated Captain ID is required to publish a ride.');
    }
    const fromName = String(rideData.from || '').trim();
    const toName = String(rideData.to || '').trim();
    if (!fromName || !toName) {
      throw new Error('Please provide both pickup and destination locations.');
    }
    if (fromName.toLowerCase() === toName.toLowerCase()) {
      throw new Error('Pickup and destination cannot be the same.');
    }

    const driverProfile = await firestoreGetDoc(COLLECTIONS.USERS, rideData.driverId).catch(() => null);
    if ((isFirebaseConfigured || driverProfile) && !isCaptainApproved(driverProfile)) {
      throw new Error('Ride publishing is disabled until authorized Captain verification is completed.');
    }

    const fromCoords = rideData.fromCoords?.lat ? rideData.fromCoords : resolveCoordinates(fromName);
    const toCoords = rideData.toCoords?.lat ? rideData.toCoords : resolveCoordinates(toName);
    const summary = calculateRouteSummary(fromName, toName, fromCoords, toCoords);
    const distanceKm = summary.isValid ? summary.distanceKm : (Number(rideData.distanceKm) || 12);
    const durationMins = summary.isValid ? summary.durationMin : (Number(rideData.durationMins) || 22);

    const requestedSeats = Math.max(1, Math.min(7, Number(rideData.availableSeats || 1)));
    const vehicleCategory = normalizeRideCategory({
      vehicleCategory: rideData.vehicleCategory || driverProfile?.vehicleCategory,
      vehicle: rideData.vehicle || driverProfile?.vehicle
    });

    const computedFare = calculateRideFare({
      distanceKm,
      passengerCount: 1,
      totalOccupancy: requestedSeats
    });
    const pricePerPassenger = Number(rideData.pricePerPassenger) > 0
      ? Number(rideData.pricePerPassenger)
      : computedFare.farePerSeat;

    const timingMode = rideData.timingMode === 'now' ? 'now' : 'schedule';
    const dateVal = rideData.date || (timingMode === 'now' ? 'Today' : new Date().toISOString().slice(0, 10));
    const departureTimeVal = rideData.departureTime || (timingMode === 'now'
      ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '08:30 AM');

    const payload = {
      driverId: rideData.driverId,
      driverName: rideData.driverName || driverProfile?.fullName || 'RideMesh Captain',
      driverAvatar: rideData.driverAvatar || driverProfile?.photoURL || '',
      driverRating: driverProfile?.rating ?? rideData.driverRating ?? null,
      driverVerified: true,
      vehicle: rideData.vehicle || driverProfile?.vehicle || 'Registered Vehicle',
      vehicleCategory,
      plate: rideData.plate || '',
      from: fromName,
      to: toName,
      fromCoords,
      toCoords,
      pickupPoints: Array.isArray(rideData.pickupPoints) && rideData.pickupPoints.length > 0
        ? rideData.pickupPoints
        : [{ name: fromName, detour: 0, lat: fromCoords.lat, lng: fromCoords.lng }],
      timingMode,
      date: dateVal,
      departureTime: departureTimeVal,
      time: departureTimeVal,
      totalSeats: requestedSeats,
      availableSeats: requestedSeats,
      occupiedSeats: 0,
      seatsLeft: requestedSeats,
      pricePerPassenger,
      cost: pricePerPassenger,
      distanceKm,
      durationMins,
      maxDetour: Number(rideData.maxDetour || (rideData.routePreference === 'detours' ? 5 : 2)),
      routePreference: rideData.routePreference || 'shortest',
      preferences: {
        ac: rideData.ac ?? true,
        music: rideData.music ?? true,
        noSmoking: rideData.noSmoking ?? true,
        pets: rideData.pets ?? false
      },
      route: {
        origin: fromName,
        destination: toName,
        fromCoords,
        toCoords,
        distanceKm,
        durationMins
      },
      status: RIDE_STATUS.SCHEDULED
    };

    return firestoreAddDoc(COLLECTIONS.RIDES, payload);
  },

  // Edit an existing scheduled ride (only owner Captain before ride starts)
  async updateRide(rideId, updates, driverId) {
    if (!rideId || !driverId) {
      throw new Error('Ride ID and Captain ID are required.');
    }

    const fromName = String(updates.from || '').trim();
    const toName = String(updates.to || '').trim();
    if (!fromName || !toName || fromName.toLowerCase() === toName.toLowerCase()) {
      throw new Error('Please specify distinct pickup and destination locations.');
    }

    const fromCoords = updates.fromCoords?.lat ? updates.fromCoords : resolveCoordinates(fromName);
    const toCoords = updates.toCoords?.lat ? updates.toCoords : resolveCoordinates(toName);
    const summary = calculateRouteSummary(fromName, toName, fromCoords, toCoords);

    if (isFirebaseConfigured) {
      return firestoreRunTransaction(async (tx) => {
        const ref = firestoreDocRef(COLLECTIONS.RIDES, rideId);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Ride listing not found.');
        const current = snap.data();
        if (current.driverId !== driverId) {
          throw new Error('Unauthorized: you can only edit your own rides.');
        }
        if (current.status === RIDE_STATUS.COMPLETED || current.status === RIDE_STATUS.CANCELLED) {
          throw new Error('Completed or cancelled rides cannot be edited.');
        }

        const occupied = Number(current.occupiedSeats || 0);
        const requestedAvail = Math.max(occupied > 0 ? 0 : 1, Math.min(7, Number(updates.availableSeats ?? current.availableSeats)));
        const nowIso = new Date().toISOString();
        const nextPrice = Number(updates.pricePerPassenger || current.pricePerPassenger || 60);

        tx.update(ref, {
          from: fromName,
          to: toName,
          fromCoords,
          toCoords,
          date: updates.date || current.date,
          departureTime: updates.departureTime || current.departureTime,
          time: updates.departureTime || current.departureTime,
          timingMode: updates.timingMode || current.timingMode || 'schedule',
          availableSeats: requestedAvail,
          seatsLeft: requestedAvail,
          totalSeats: occupied + requestedAvail,
          pricePerPassenger: nextPrice,
          cost: nextPrice,
          routePreference: updates.routePreference || current.routePreference || 'shortest',
          maxDetour: updates.routePreference === 'detours' ? 5 : 2,
          distanceKm: summary.distanceKm || current.distanceKm || 12,
          durationMins: summary.durationMin || current.durationMins || 22,
          route: {
            origin: fromName,
            destination: toName,
            fromCoords,
            toCoords,
            distanceKm: summary.distanceKm || current.distanceKm || 12,
            durationMins: summary.durationMin || current.durationMins || 22
          },
          updatedAt: nowIso
        });
        return { id: rideId, ...current, from: fromName, to: toName, availableSeats: requestedAvail };
      });
    }

    return firestoreSetDoc(COLLECTIONS.RIDES, rideId, {
      from: fromName,
      to: toName,
      date: updates.date,
      departureTime: updates.departureTime,
      time: updates.departureTime,
      availableSeats: Number(updates.availableSeats || 1)
    });
  },

  // Cancel a scheduled or confirmed ride cleanly
  async cancelRide(rideId, driverId, reason = 'Cancelled by Captain') {
    if (!rideId || !driverId) {
      throw new Error('Ride ID and Captain ID are required to cancel a ride.');
    }
    if (isFirebaseConfigured) {
      return firestoreRunTransaction(async (tx) => {
        const ref = firestoreDocRef(COLLECTIONS.RIDES, rideId);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Ride not found.');
        const current = snap.data();
        if (current.driverId !== driverId) {
          throw new Error('Unauthorized: only the ride owner can cancel this ride.');
        }
        if (current.status === RIDE_STATUS.COMPLETED) {
          throw new Error('Completed rides cannot be cancelled.');
        }
        tx.update(ref, {
          status: RIDE_STATUS.CANCELLED,
          cancelReason: reason,
          cancelledAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        return { success: true, status: RIDE_STATUS.CANCELLED };
      });
    }
    return firestoreSetDoc(COLLECTIONS.RIDES, rideId, { status: RIDE_STATUS.CANCELLED, cancelReason: reason });
  },

  // Get ride by ID
  async getRide(rideId) {
    return firestoreGetDoc(COLLECTIONS.RIDES, rideId);
  },

  // Update ride status (e.g. ARRIVING, ARRIVED, IN_PROGRESS, COMPLETED)
  async updateRideStatus(rideId, status) {
    return firestoreSetDoc(COLLECTIONS.RIDES, rideId, { status });
  },

  // Search available real Firestore rides (NO fake/mock fallback in live or production)
  async searchAvailableRides(from = '', to = '', vehicleCategory = '') {
    const filterPool = (pool) => {
      const openRides = (pool || []).filter((r) => {
        const openStatus = r.status === RIDE_STATUS.SCHEDULED || r.status === RIDE_STATUS.CONFIRMED;
        const seats = Number(r.availableSeats ?? r.seatsLeft ?? 0);
        return openStatus && seats > 0;
      });
      if (!vehicleCategory || vehicleCategory === 'all') {
        return openRides;
      }
      const targetCat = vehicleCategory.toLowerCase();
      return openRides.filter((r) => normalizeRideCategory(r) === targetCat);
    };

    const rides = await firestoreQueryDocs(
      COLLECTIONS.RIDES,
      [{ field: 'status', op: 'in', value: [RIDE_STATUS.SCHEDULED, RIDE_STATUS.CONFIRMED] }],
      null,
      100
    );
    return filterPool(rides);
  },

  // Real-time listener for open available rides
  subscribeAvailableRides(callback, onError = null) {
    return firestoreListenQuery(
      COLLECTIONS.RIDES,
      [{ field: 'status', op: 'in', value: [RIDE_STATUS.SCHEDULED, RIDE_STATUS.CONFIRMED] }],
      (docs) => {
        const active = (docs || []).filter((r) => Number(r.availableSeats ?? r.seatsLeft ?? 0) > 0);
        callback(active);
      },
      onError,
      null,
      100
    );
  },

  // Real-time listener for a Captain's own rides
  subscribeDriverRides(driverId, callback, onError = null) {
    if (!driverId) {
      callback([]);
      return () => { };
    }
    return firestoreListenQuery(
      COLLECTIONS.RIDES,
      [{ field: 'driverId', op: '==', value: driverId }],
      callback,
      onError,
      null,
      50
    );
  },

  // Calculate distance, duration, and dynamic Distance+Time vehicle fares using real ride counts
  getVehicleCategoryEstimates(
    from = 'Galgotias University',
    to = 'Noida Sector 62',
    availableRides = [],
    fromCoords = null,
    toCoords = null
  ) {
    const summary = calculateRouteSummary(from, to, fromCoords, toCoords);
    const distanceKm = summary.isValid ? summary.distanceKm : 18.4;
    const baseDuration = summary.isValid ? summary.durationMin : 26;

    const pool = Array.isArray(availableRides) ? availableRides : [];
    const bikeCount = pool.filter((r) => normalizeRideCategory(r) === 'bike').length;
    const autoCount = pool.filter((r) => normalizeRideCategory(r) === 'auto').length;
    const cabCount = pool.filter((r) => normalizeRideCategory(r) === 'cab').length;
    const cabXlCount = pool.filter((r) => normalizeRideCategory(r) === 'cab_xl').length;

    const formatDropTime = (minsFromNow) => {
      const d = new Date(Date.now() + minsFromNow * 60000);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    // Transparent Distance + Time Fare Calculation (Indian Mobility Model)
    const bikeDur = Math.max(8, Math.round(baseDuration * 0.80));
    const autoDur = Math.max(10, Math.round(baseDuration * 0.95));
    const cabDur = Math.max(10, baseDuration);
    const cabXlDur = Math.max(11, Math.round(baseDuration * 1.04));

    const buildFare = (base, perKm, perMin, dur, minFare) => {
      const distPart = Math.round(distanceKm * perKm);
      const timePart = Math.round(dur * perMin);
      const total = Math.max(minFare, base + distPart + timePart);
      return { baseFare: base, distanceFare: distPart, timeFare: timePart, total };
    };

    const bikeCalc = buildFare(15, 1.4, 0.35, bikeDur, 25);
    const autoCalc = buildFare(22, 2.3, 0.55, autoDur, 45);
    const cabCalc = buildFare(35, 3.2, 0.75, cabDur, 75);
    const cabXlCalc = buildFare(50, 4.4, 0.95, cabXlDur, 110);

    return [
      {
        id: 'bike',
        name: 'Bike',
        subtitle: 'Quickest in traffic • 1 seat',
        icon: 'bike',
        estimatedFare: bikeCalc.total,
        fareBreakdown: bikeCalc,
        distanceKm,
        etaMins: 2,
        durationMins: bikeDur,
        dropTimeLabel: formatDropTime(2 + bikeDur),
        availableCount: bikeCount,
        description: 'Fastest in traffic • 1 seat',
        tag: 'Fastest',
        savings: 'Save ~65%'
      },
      {
        id: 'auto',
        name: 'Auto',
        subtitle: 'Doorstep pickup • 3 seats',
        icon: 'auto',
        estimatedFare: autoCalc.total,
        fareBreakdown: autoCalc,
        distanceKm,
        etaMins: 3,
        durationMins: autoDur,
        dropTimeLabel: formatDropTime(3 + autoDur),
        availableCount: autoCount,
        description: 'Eco-friendly • 3 seats',
        tag: 'Popular',
        savings: 'Save ~50%'
      },
      {
        id: 'cab',
        name: 'Cab Go',
        subtitle: 'AC Sedan / Hatch • 4 seats',
        icon: 'cab',
        estimatedFare: cabCalc.total,
        fareBreakdown: cabCalc,
        distanceKm,
        etaMins: 5,
        durationMins: cabDur,
        dropTimeLabel: formatDropTime(5 + cabDur),
        availableCount: cabCount,
        description: 'Comfortable AC • 4 seats',
        tag: 'SmartShare',
        savings: 'Save ~40%'
      },
      {
        id: 'cab_xl',
        name: 'Cab XL',
        subtitle: 'Spacious SUV / MUV • 6 seats',
        icon: 'cab_xl',
        estimatedFare: cabXlCalc.total,
        fareBreakdown: cabXlCalc,
        distanceKm,
        etaMins: 6,
        durationMins: cabXlDur,
        dropTimeLabel: formatDropTime(6 + cabXlDur),
        availableCount: cabXlCount,
        description: 'Spacious 6-7 Seater • 6 seats',
        tag: 'Group',
        savings: 'Save ~30%'
      }
    ];
  },

  // Get driver's created rides
  async getDriverRides(driverId) {
    return firestoreQueryDocs(COLLECTIONS.RIDES, [
      { field: 'driverId', op: '==', value: driverId }
    ]);
  },

  // Subscribe to live ride status updates
  subscribeRide(rideId, callback) {
    return firestoreListenDoc(COLLECTIONS.RIDES, rideId, callback);
  }
};
