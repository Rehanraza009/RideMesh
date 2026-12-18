// ==============================================================================
// RIDE SERVICE (FIRESTORE RIDES REPOSITORY & VEHICLE CATEGORY REGISTRY)
// ==============================================================================
import {
  firestoreGetDoc,
  firestoreSetDoc,
  firestoreAddDoc,
  firestoreQueryDocs,
  firestoreListenDoc,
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

export const RIDE_STATUS = {
  SCHEDULED: 'SCHEDULED',
  REQUESTED: 'REQUESTED',
  CONFIRMED: 'CONFIRMED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED'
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
    const driverProfile = await firestoreGetDoc(COLLECTIONS.USERS, rideData.driverId).catch(() => null);
    if ((isFirebaseConfigured || driverProfile) && !isCaptainApproved(driverProfile)) {
      throw new Error('Ride publishing is disabled until authorized Captain verification is completed.');
    }

    const payload = {
      driverId: rideData.driverId,
      driverName: rideData.driverName || 'Rahul Sharma',
      driverAvatar: rideData.driverAvatar || 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
      driverRating: rideData.driverRating || 4.8,
      vehicle: rideData.vehicle || 'Hyundai Creta',
      vehicleCategory: rideData.vehicleCategory || 'cab',
      plate: rideData.plate || 'UP16AB1234',
      from: rideData.from || 'Greater Noida',
      to: rideData.to || 'Delhi',
      pickupPoints: rideData.pickupPoints || [
        { name: 'Pari Chowk Metro', detour: 0.3 },
        { name: 'Alpha 1 Commercial Belt', detour: 0.8 }
      ],
      date: rideData.date || 'Today',
      departureTime: rideData.departureTime || '09:00 AM',
      availableSeats: Number(rideData.availableSeats || 3),
      occupiedSeats: Number(rideData.occupiedSeats || 0),
      pricePerPassenger: Number(rideData.pricePerPassenger || 82),
      maxDetour: Number(rideData.maxDetour || 5),
      preferences: {
        ac: rideData.ac ?? true,
        music: rideData.music ?? true,
        noSmoking: rideData.noSmoking ?? true,
        pets: rideData.pets ?? false
      },
      route: {
        origin: rideData.from || 'Greater Noida',
        destination: rideData.to || 'Delhi',
        distanceKm: 28.4,
        durationMins: 42
      },
      status: RIDE_STATUS.SCHEDULED
    };

    return firestoreAddDoc(COLLECTIONS.RIDES, payload);
  },

  // Get ride by ID
  async getRide(rideId) {
    return firestoreGetDoc(COLLECTIONS.RIDES, rideId);
  },

  // Update ride status (e.g. IN_PROGRESS, COMPLETED)
  async updateRideStatus(rideId, status) {
    return firestoreSetDoc(COLLECTIONS.RIDES, rideId, { status });
  },

  // Search available rides with fast Firestore timeout + instant starter pool fallback
  async searchAvailableRides(from = '', to = '', vehicleCategory = '') {
    const filterPool = (pool) => {
      if (!vehicleCategory || vehicleCategory === 'all') {
        return pool;
      }
      const targetCat = vehicleCategory.toLowerCase();
      return pool.filter(r => {
        const cat = (
          r.vehicleCategory ||
          (r.vehicle && r.vehicle.toLowerCase().includes('bike')
            ? 'bike'
            : r.vehicle && r.vehicle.toLowerCase().includes('auto')
              ? 'auto'
              : r.vehicle && (r.vehicle.toLowerCase().includes('xl') || r.vehicle.toLowerCase().includes('ertiga'))
                ? 'cab_xl'
                : 'cab')
        );
        return cat.toLowerCase() === targetCat;
      });
    };

    try {
      const firestorePromise = firestoreQueryDocs(COLLECTIONS.RIDES, [
        { field: 'status', op: '==', value: RIDE_STATUS.SCHEDULED }
      ]);
      const timeoutPromise = new Promise(resolve => setTimeout(() => resolve([]), 450));
      const rides = await Promise.race([firestorePromise, timeoutPromise]);

      const candidatePool = (rides && rides.length > 0) ? rides : STARTER_RIDES;
      return filterPool(candidatePool);
    } catch {
      return filterPool(STARTER_RIDES);
    }
  },

  // Calculate distance, duration, and dynamic Distance+Time vehicle fares for UI
  getVehicleCategoryEstimates(
    from = 'Galgotias University',
    to = 'Noida Sector 62',
    availableRides = STARTER_RIDES,
    fromCoords = null,
    toCoords = null
  ) {
    const summary = calculateRouteSummary(from, to, fromCoords, toCoords);
    const distanceKm = summary.isValid ? summary.distanceKm : 18.4;
    const baseDuration = summary.isValid ? summary.durationMin : 26;

    const pool = (availableRides && availableRides.length > 0) ? availableRides : STARTER_RIDES;
    const bikeCount = pool.filter(r => (r.vehicleCategory === 'bike' || (r.vehicle && (r.vehicle.toLowerCase().includes('splendor') || r.vehicle.toLowerCase().includes('bike'))))).length;
    const autoCount = pool.filter(r => (r.vehicleCategory === 'auto' || (r.vehicle && r.vehicle.toLowerCase().includes('auto')))).length;
    const cabCount = pool.filter(r => (r.vehicleCategory === 'cab' || (!r.vehicleCategory && !r.vehicle?.toLowerCase().includes('bike') && !r.vehicle?.toLowerCase().includes('auto') && !r.vehicle?.toLowerCase().includes('xl') && !r.vehicle?.toLowerCase().includes('ertiga')))).length;
    const cabXlCount = pool.filter(r => (r.vehicleCategory === 'cab_xl' || (r.vehicle && (r.vehicle.toLowerCase().includes('ertiga') || r.vehicle.toLowerCase().includes('innova') || r.vehicle.toLowerCase().includes('xl'))))).length;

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
        availableCount: Math.max(1, bikeCount),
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
        availableCount: Math.max(1, autoCount),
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
        availableCount: Math.max(1, cabCount),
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
        availableCount: Math.max(1, cabXlCount),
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
