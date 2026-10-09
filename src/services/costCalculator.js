// ==============================================================================
// COST CALCULATION & FARE SPLITTING MODULE
// Layer 2 & 3 (Application & Intelligence Layers) - Transparent Mobility Economics
// ==============================================================================

/**
 * Economic Parameters for Vehicle Operating Costs in India (2026 Baseline)
 * Based on compact sedans / EV hatchbacks (Tata Nexon EV / Maruti Dzire / Hyundai i20)
 */
export const COST_MODEL_CONFIG = {
  // Direct operating cost per kilometer (fuel / electricity + routine wear & tear)
  PER_KM_OPERATING_COST_INR: 6.50,

  // Standard corridor toll allocation (Noida-Greater Noida Expressway / DND Flyway)
  DEFAULT_CORRIDOR_TOLL_INR: 30.00,

  // Platform maintenance & verification fee
  PLATFORM_FEE_INR: 5.00,

  // Maximum allowed driver markup above operational cost (anti-commercial carpooling ceiling)
  MAX_DRIVER_INCENTIVE_RATIO: 1.15,

  // GST / Tax on platform convenience fee (18%)
  PLATFORM_TAX_RATE: 0.18
};

/**
 * Calculate transparent, explainable passenger fare and driver payout.
 * Carpooling principle: Passenger split shares fuel/tolls, reducing individual cost.
 *
 * @param {Object} params
 * @param {number} params.distanceKm - Trip road distance in kilometers
 * @param {number} [params.passengerCount=1] - Passengers booking this request
 * @param {number} [params.totalOccupancy=3] - Total vehicle passengers sharing the ride
 * @param {number} [params.tollCharges=30] - Toll fees on the route
 * @param {number} [params.detourKm=0] - Additional detour driven for this passenger
 * @returns {Object} Transparent cost breakdown
 */
export function calculateRideFare({
  distanceKm,
  passengerCount = 1,
  totalOccupancy = 3,
  tollCharges = COST_MODEL_CONFIG.DEFAULT_CORRIDOR_TOLL_INR,
  detourKm = 0
}) {
  const safeDistance = Math.max(1, Number(distanceKm) || 18.4);
  const safeDetour = Math.max(0, Number(detourKm) || 0);
  const effectiveDistance = safeDistance + safeDetour;

  // 1. Vehicle Direct Energy / Operating Expense
  const fuelOperatingExpense = effectiveDistance * COST_MODEL_CONFIG.PER_KM_OPERATING_COST_INR;

  // 2. Total Shared Trip Expenditure (Fuel + Tolls)
  const grossTripExpenditure = fuelOperatingExpense + tollCharges;

  // 3. Passenger Fair Share (Divided equally amongst driver + co-commuters)
  // E.g., 1 driver + 2 passengers = 3 total occupants sharing fuel
  const sharingDivisor = Math.max(2, totalOccupancy + 1);
  const baseFairSharePerSeat = grossTripExpenditure / sharingDivisor;

  // 4. Platform Service Fee
  const platformFee = COST_MODEL_CONFIG.PLATFORM_FEE_INR;
  const platformTax = Number((platformFee * COST_MODEL_CONFIG.PLATFORM_TAX_RATE).toFixed(2));

  // 5. Total Passenger Contribution
  const seatPrice = Math.round(baseFairSharePerSeat);
  const totalPayable = (seatPrice * passengerCount) + Math.round(platformFee + platformTax);

  // 6. Solo Taxi / Ride-Hailing Comparison Baseline (e.g. ₹18/km Uber/Ola base)
  const soloRideHailingBaseline = Math.round((safeDistance * 17.5) + tollCharges + 40);
  const moneySaved = Math.max(0, soloRideHailingBaseline - totalPayable);
  const savingsPercent = Math.min(75, Math.round((moneySaved / soloRideHailingBaseline) * 100));

  // 7. Driver Net Fuel Offset
  const driverNetEarnings = seatPrice * passengerCount;

  return {
    farePerSeat: seatPrice,
    passengerSeats: passengerCount,
    totalPayable,
    driverEarnings: driverNetEarnings,
    soloBaselineFare: soloRideHailingBaseline,
    moneySaved,
    savingsPercent,
    breakdown: {
      distanceKm: Number(effectiveDistance.toFixed(1)),
      operatingCost: Math.round(fuelOperatingExpense),
      tollShare: Math.round(tollCharges / sharingDivisor),
      baseSharePerSeat: seatPrice,
      platformFee: Math.round(platformFee),
      tax: platformTax
    },
    formulaExplanation: `Cost based on ${effectiveDistance.toFixed(1)} km @ ₹${COST_MODEL_CONFIG.PER_KM_OPERATING_COST_INR}/km + ₹${tollCharges} toll split between ${sharingDivisor} occupants.`
  };
}
