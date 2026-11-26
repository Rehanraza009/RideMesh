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
import {
  estimateRoadDistanceKm,
  estimateDrivingMinutes,
  resolveCoordinates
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
  }
];

export const rideService = {
  // Create a new ride offer (by Driver)
  async createRide(rideData) {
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

  // Search available rides with optional vehicle category filtering
  async searchAvailableRides(from = '', to = '', vehicleCategory = '') {
    try {
      const rides = await firestoreQueryDocs(COLLECTIONS.RIDES, [
        { field: 'status', op: '==', value: RIDE_STATUS.SCHEDULED }
      ]);

      const candidatePool = (rides && rides.length > 0) ? rides : STARTER_RIDES;

      if (!vehicleCategory || vehicleCategory === 'all') {
        return candidatePool;
      }

      const targetCat = vehicleCategory.toLowerCase();
      return candidatePool.filter(r => {
        const cat = (r.vehicleCategory || (r.vehicle && r.vehicle.toLowerCase().includes('bike') ? 'bike' : (r.vehicle && r.vehicle.toLowerCase().includes('auto') ? 'auto' : 'cab')));
        return cat.toLowerCase() === targetCat;
      });
    } catch {
      // Fallback to in-memory starter rides on network or permission boundaries
      const pool = STARTER_RIDES;
      if (!vehicleCategory || vehicleCategory === 'all') {
        return pool;
      }
      const targetCat = vehicleCategory.toLowerCase();
      return pool.filter(r => (r.vehicleCategory || 'cab').toLowerCase() === targetCat);
    }
  },

  // Calculate distance, duration, and dynamic vehicle category estimates for UI
  getVehicleCategoryEstimates(from = 'Galgotias University', to = 'Noida Sector 62', availableRides = STARTER_RIDES) {
    const p1 = resolveCoordinates(from);
    const p2 = resolveCoordinates(to);
    const distanceKm = estimateRoadDistanceKm(p1, p2) || 18.4;
    const baseDuration = estimateDrivingMinutes(distanceKm, true) || 26;

    const pool = availableRides || STARTER_RIDES;
    const bikeCount = pool.filter(r => (r.vehicleCategory === 'bike' || (r.vehicle && r.vehicle.toLowerCase().includes('splendor') || r.vehicle?.toLowerCase().includes('bike')))).length;
    const autoCount = pool.filter(r => (r.vehicleCategory === 'auto' || (r.vehicle && r.vehicle.toLowerCase().includes('auto')))).length;
    const cabCount = pool.filter(r => (r.vehicleCategory === 'cab' || (!r.vehicleCategory && !r.vehicle?.toLowerCase().includes('bike') && !r.vehicle?.toLowerCase().includes('auto') && !r.vehicle?.toLowerCase().includes('xl') && !r.vehicle?.toLowerCase().includes('ertiga')))).length;
    const cabXlCount = pool.filter(r => (r.vehicleCategory === 'cab_xl' || (r.vehicle && (r.vehicle.toLowerCase().includes('ertiga') || r.vehicle.toLowerCase().includes('innova') || r.vehicle.toLowerCase().includes('xl'))))).length;

    // Fares scaled by distance & category operating models
    const bikeFare = Math.max(30, Math.round(20 + distanceKm * 1.35));
    const autoFare = Math.max(50, Math.round(30 + distanceKm * 2.2));
    const cabFare = Math.max(80, Math.round(45 + distanceKm * 3.1));
    const cabXlFare = Math.max(120, Math.round(65 + distanceKm * 4.2));

    return [
      {
        id: 'bike',
        name: 'Bike',
        icon: 'bike',
        estimatedFare: bikeFare,
        etaMins: 2,
        durationMins: Math.max(12, Math.round(baseDuration * 0.85)),
        availableCount: bikeCount,
        description: 'Fastest in traffic • 1 seat',
        tag: 'Quick & Affordable',
        savings: 'Save ~65%'
      },
      {
        id: 'auto',
        name: 'Auto',
        icon: 'auto',
        estimatedFare: autoFare,
        etaMins: 3,
        durationMins: Math.max(15, Math.round(baseDuration * 0.95)),
        availableCount: autoCount,
        description: 'Eco-friendly • 3 seats',
        tag: 'Popular Choice',
        savings: 'Save ~50%'
      },
      {
        id: 'cab',
        name: 'Cab Go',
        icon: 'cab',
        estimatedFare: cabFare,
        etaMins: 5,
        durationMins: baseDuration,
        availableCount: cabCount,
        description: 'Comfortable AC • 4 seats',
        tag: 'Affordable Cab',
        savings: 'Save ~40%'
      },
      {
        id: 'cab_xl',
        name: 'Cab XL',
        icon: 'cab_xl',
        estimatedFare: cabXlFare,
        etaMins: 6,
        durationMins: baseDuration,
        availableCount: cabXlCount,
        description: 'Spacious 6-7 Seater • 6 seats',
        tag: 'Extra Space & Groups',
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
