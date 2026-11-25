package com.ridemesh.app

import com.ridemesh.app.data.model.*
import com.ridemesh.app.domain.cost.CostCalculator
import com.ridemesh.app.domain.deviation.RouteDeviationMonitor
import com.ridemesh.app.domain.lifecycle.RideStateMachine
import com.ridemesh.app.domain.matching.MatchingEngine
import com.ridemesh.app.domain.pickup.PickupOptimizer
import org.junit.Assert.*
import org.junit.Test

class MatchingEngineTest {

    private val sampleDriverOffer = RideOffer(
        id = "offer_test_1",
        driverId = "drv_1",
        driverName = "Rahul Sharma",
        origin = RideLocation("Pari Chowk", "Pari Chowk Metro", 28.4744, 77.5040),
        destination = RideLocation("Sector 62", "Sector 62 Metro", 28.6280, 77.3649),
        departureTime = "08:30 AM",
        availableSeats = 3,
        vehicle = "Hyundai Creta",
        plate = "UP16AB1234",
        maxDetourKm = 3.5,
        status = "SCHEDULED",
        pricePerSeat = 65
    )

    private val samplePassengerRequest = RideRequest(
        id = "req_test_1",
        passengerId = "usr_1",
        passengerName = "Mohd Rehan",
        origin = RideLocation("Pari Chowk", "Pari Chowk Gate 1", 28.4744, 77.5040),
        destination = RideLocation("Sector 62", "Sector 62 Gate 2", 28.6280, 77.3649),
        departureTime = "08:35 AM",
        seatsRequested = 1,
        maxDetourKm = 2.0,
        filterPolicy = "best"
    )

    @Test
    fun testFeasibility_validInputs_returnsFeasible() {
        val (isFeasible, reason) = MatchingEngine.evaluateFeasibility(sampleDriverOffer, samplePassengerRequest)
        assertTrue("Expected match to be feasible, but was rejected with: $reason", isFeasible)
        assertEquals("FEASIBLE", reason)
    }

    @Test
    fun testFeasibility_insufficientSeats_rejected() {
        val highSeatRequest = samplePassengerRequest.copy(seatsRequested = 4)
        val (isFeasible, reason) = MatchingEngine.evaluateFeasibility(sampleDriverOffer, highSeatRequest)
        assertFalse("Expected candidate to be rejected due to capacity", isFeasible)
        assertTrue("Reason should indicate capacity constraint", reason.contains("CAPACITY_INSUFFICIENT"))
    }

    @Test
    fun testFeasibility_timeDeltaExceeded_rejected() {
        val lateRequest = samplePassengerRequest.copy(departureTime = "10:30 AM") // 2 hours difference
        val (isFeasible, reason) = MatchingEngine.evaluateFeasibility(sampleDriverOffer, lateRequest)
        assertFalse("Expected candidate to be rejected due to departure time window", isFeasible)
        assertTrue("Reason should indicate time window", reason.contains("TIME_WINDOW_EXCEEDED"))
    }

    @Test
    fun testMatchingScore_reproducibleAndWithinRange() {
        val match1 = MatchingEngine.evaluateMatch(sampleDriverOffer, samplePassengerRequest)
        val match2 = MatchingEngine.evaluateMatch(sampleDriverOffer, samplePassengerRequest)

        assertEquals("Same inputs must produce deterministic score", match1.compatibilityScore, match2.compatibilityScore)
        assertTrue("Feasible score must be >= 48", match1.compatibilityScore >= 48)
        assertTrue("Feasible score must be <= 98", match1.compatibilityScore <= 98)
        assertTrue("Route overlap must be high along identical corridor", match1.routeOverlapPercent >= 80)
    }

    @Test
    fun testRankingPolicies_sortsCorrectly() {
        val offerA = sampleDriverOffer.copy(id = "A", departureTime = "08:35 AM") // closer time
        val offerB = sampleDriverOffer.copy(id = "B", departureTime = "09:00 AM") // 25 min diff

        val rankedBest = MatchingEngine.rankCandidates(listOf(offerB, offerA), samplePassengerRequest.copy(filterPolicy = "best"))
        assertEquals("Best match policy should rank highest compatibility first", "A", rankedBest.first().offer.id)
    }

    @Test
    fun testPickupOptimization_generatesParetoAlternatives() {
        val options = PickupOptimizer.optimizePickupPoints(
            passengerOrigin = samplePassengerRequest.origin,
            driverOrigin = sampleDriverOffer.origin
        )

        assertTrue("Must generate at least 2 pickup alternatives", options.size >= 2)
        val doorstep = options.firstOrNull { it.walkMeters == 0 }
        assertNotNull("Must include doorstep baseline with zero walking", doorstep)

        val recommended = options.firstOrNull { it.isRecommended }
        assertNotNull("Must flag a recommended Pareto-optimal hub", recommended)
    }

    @Test
    fun testCostCalculation_producesValidFareAndSavings() {
        val cost = CostCalculator.calculateFare(
            distanceKm = 24.0,
            passengerCount = 1,
            totalVehicleOccupancy = 3,
            detourKm = 1.0
        )

        assertTrue("Total fare must be greater than 0", cost.totalFare > 0)
        assertTrue("Savings percentage should be substantial vs solo cab", cost.savingsPercent >= 50)
        assertTrue("Formula explanation should be non-empty", cost.formulaExplanation.isNotBlank())
    }

    @Test
    fun testStateTransitions_validForwardLifecycle() {
        val t1 = RideStateMachine.transition(RideState.MATCH_AVAILABLE, RideState.CONFIRMED, UserRole.PASSENGER)
        assertTrue("MATCH_AVAILABLE -> CONFIRMED should succeed for passenger", t1.isSuccess)

        val t2 = RideStateMachine.transition(RideState.CONFIRMED, RideState.DRIVER_EN_ROUTE, UserRole.DRIVER)
        assertTrue("CONFIRMED -> DRIVER_EN_ROUTE should succeed for driver", t2.isSuccess)

        val t3 = RideStateMachine.transition(RideState.DRIVER_EN_ROUTE, RideState.PICKED_UP, UserRole.DRIVER)
        assertTrue("DRIVER_EN_ROUTE -> PICKED_UP should succeed for driver", t3.isSuccess)

        val t4 = RideStateMachine.transition(RideState.PICKED_UP, RideState.IN_PROGRESS, UserRole.DRIVER)
        assertTrue("PICKED_UP -> IN_PROGRESS should succeed for driver", t4.isSuccess)

        val t5 = RideStateMachine.transition(RideState.IN_PROGRESS, RideState.COMPLETED, UserRole.DRIVER)
        assertTrue("IN_PROGRESS -> COMPLETED should succeed for driver", t5.isSuccess)
    }

    @Test
    fun testStateTransitions_invalidTransition_rejected() {
        val invalid = RideStateMachine.transition(RideState.DRAFT, RideState.COMPLETED, UserRole.DRIVER)
        assertFalse("DRAFT -> COMPLETED directly should be rejected", invalid.isSuccess)
    }

    @Test
    fun testStateTransitions_unauthorizedActor_rejected() {
        // Driver cannot confirm passenger booking on behalf of passenger
        val unauthorized = RideStateMachine.transition(RideState.MATCH_AVAILABLE, RideState.CONFIRMED, UserRole.DRIVER)
        assertFalse("Driver cannot execute passenger booking confirmation", unauthorized.isSuccess)
    }

    @Test
    fun testRouteDeviationMonitor_accuracy() {
        // Test waypoint directly on Greater Noida Expressway (e.g. Pari Chowk lat: 28.4744, lng: 77.5040)
        val onRoute = RouteDeviationMonitor.checkCurrentPoint(28.4744, 77.5040, isRealGps = true)
        assertFalse("Point on corridor should not trigger deviation alert", onRoute.isDeviation)
        assertTrue("Cross-track error on route should be under 500m", onRoute.crossTrackMeters < 500)

        // Point far off corridor (e.g., Delhi Connaught Place lat: 28.6315, lng: 77.2167, ~15km away)
        val offRoute = RouteDeviationMonitor.checkCurrentPoint(28.6315, 77.2167, isRealGps = true)
        assertTrue("Point far from corridor must trigger deviation alert", offRoute.isDeviation)
        assertTrue("Cross-track error should exceed 500m", offRoute.crossTrackMeters >= 500)
    }

    @Test
    fun testTimeWindowValidation_timeParsing() {
        val morning = MatchingEngine.parseTimeToMinutes("08:30 AM")
        assertEquals(8 * 60 + 30, morning)

        val evening = MatchingEngine.parseTimeToMinutes("06:15 PM")
        assertEquals(18 * 60 + 15, evening)
    }

    @Test
    fun testServiceTypeMatching_bikeRequestWithCabOffer_rejected() {
        val bikeRequest = samplePassengerRequest.copy(serviceType = ServiceType.BIKE)
        val cabOffer = sampleDriverOffer.copy(serviceType = ServiceType.CAB)

        val (isFeasible, reason) = MatchingEngine.evaluateFeasibility(cabOffer, bikeRequest)
        assertFalse("Cab offer should be rejected for Bike request", isFeasible)
        assertTrue("Reason should indicate service type mismatch", reason.contains("SERVICE_TYPE_MISMATCH"))
    }

    @Test
    fun testServiceTypeMatching_sameServiceType_isFeasible() {
        val autoRequest = samplePassengerRequest.copy(serviceType = ServiceType.AUTO)
        val autoOffer = sampleDriverOffer.copy(serviceType = ServiceType.AUTO)

        val (isFeasible, reason) = MatchingEngine.evaluateFeasibility(autoOffer, autoRequest)
        assertTrue("Auto offer should match Auto request", isFeasible)
        assertEquals("FEASIBLE", reason)
    }

    @Test
    fun testMultiModalCostCalculation_tiersReflectCorrectFares() {
        val distance = 15.0
        val bikeFare = CostCalculator.calculateFare(distance, serviceType = ServiceType.BIKE).totalFare
        val autoFare = CostCalculator.calculateFare(distance, serviceType = ServiceType.AUTO).totalFare
        val cabFare = CostCalculator.calculateFare(distance, serviceType = ServiceType.CAB).totalFare
        val cabXlFare = CostCalculator.calculateFare(distance, serviceType = ServiceType.CAB_XL).totalFare

        assertTrue("Bike fare (₹$bikeFare) should be less than Auto fare (₹$autoFare)", bikeFare < autoFare)
        assertTrue("Auto fare (₹$autoFare) should be less than Cab fare (₹$cabFare)", autoFare < cabFare)
        assertTrue("Cab fare (₹$cabFare) should be less than Cab XL fare (₹$cabXlFare)", cabFare < cabXlFare)
    }

    @Test
    fun testParcelCostCalculation_validFareAndDeliveryEstimates() {
        val parcelCost = CostCalculator.calculateParcelCost(
            distanceKm = 12.0,
            category = ParcelCategory.DOCUMENTS,
            weightKg = 2.5
        )

        assertTrue("Parcel total cost must be positive", parcelCost > 0)
        // 35 base + 12*3.5 (42) + 2.5*6 (15) = 92
        assertEquals(92, parcelCost)
    }

    @Test
    fun testRoleSwitching_unverifiedDriverRejected() {
        // Reset user to passenger without vehicle details
        com.ridemesh.app.data.repository.AuthRepository.login("test@ridemesh.com", UserRole.PASSENGER)
        val (canSwitch, reason) = com.ridemesh.app.data.repository.AuthRepository.canSwitchRole(UserRole.DRIVER)
        assertFalse("Unverified passenger should not switch to driver without vehicle info", canSwitch)
        assertTrue("Reason should require vehicle registration", reason.contains("Vehicle registration required"))
    }

    @Test
    fun testRoleSwitching_withVehicleDetails_succeeds() {
        com.ridemesh.app.data.repository.AuthRepository.login("test@ridemesh.com", UserRole.PASSENGER)
        val (switched, _) = com.ridemesh.app.data.repository.AuthRepository.switchRoleSafely(
            targetRole = UserRole.DRIVER,
            vehicleModel = "Tata Nexon EV",
            vehiclePlate = "UP16ZZ5555"
        )
        assertTrue("Safe role switch with valid vehicle details must succeed", switched)
        val currentUser = com.ridemesh.app.data.repository.AuthRepository.currentUser.value
        assertEquals(UserRole.DRIVER, currentUser?.role)
        assertEquals("Tata Nexon EV", currentUser?.vehicleModel)
    }
}
