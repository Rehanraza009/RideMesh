package com.ridemesh.app.domain.matching

import com.ridemesh.app.data.model.RideMatch
import com.ridemesh.app.data.model.RideOffer
import com.ridemesh.app.data.model.RideRequest
import com.ridemesh.app.domain.cost.CostCalculator
import kotlin.math.*

/**
 * RideMesh Multi-Factor Route-Aware Matching Engine
 * Layer 3 (Intelligence Layer) - Explainable Decision Support System
 */
object MatchingEngine {

    data class Weights(
        val wRoute: Double = 0.35,
        val wTime: Double = 0.25,
        val wPickup: Double = 0.15,
        val wCapacity: Double = 0.10,
        val wWaitPenalty: Double = 0.08,
        val wDetourPenalty: Double = 0.07
    )

    val DEFAULT_WEIGHTS = Weights()

    const val MAX_TIME_WINDOW_MINUTES = 45
    const val MAX_ORIGIN_PROXIMITY_KM = 5.0
    const val MAX_DEST_PROXIMITY_KM = 6.0
    const val MAX_DETOUR_KM = 4.5

    /**
     * Parse human departure time (e.g., "08:30 AM", "8:45") to minutes from midnight.
     */
    fun parseTimeToMinutes(timeStr: String): Int {
        val clean = timeStr.trim().uppercase()
        val isPM = clean.contains("PM")
        val isAM = clean.contains("AM")
        val numbersOnly = clean.replace(Regex("[^0-9:]"), "")
        val parts = numbersOnly.split(":")
        var hours = parts.getOrNull(0)?.toIntOrNull() ?: 8
        val minutes = parts.getOrNull(1)?.toIntOrNull() ?: 30

        if (isPM && hours < 12) hours += 12
        if (isAM && hours == 12) hours = 0

        return (hours * 60) + minutes
    }

    /**
     * Great Circle Geodesic Distance via Haversine
     */
    fun haversineDistanceKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val r = 6371.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2).pow(2) +
                cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2).pow(2)
        val c = 2 * atan2(sqrt(a), sqrt(1 - a))
        return r * c
    }

    /**
     * Step A: Hard Constraint Candidate Filtering
     */
    fun evaluateFeasibility(offer: RideOffer, request: RideRequest): Pair<Boolean, String> {
        // 0. Service Category Match (Bike, Auto, Cab, Cab XL)
        if (offer.serviceType != request.serviceType) {
            return false to "SERVICE_TYPE_MISMATCH: Request is ${request.serviceType.displayName}, driver offers ${offer.serviceType.displayName}"
        }

        // 1. Availability check
        if (offer.status != "SCHEDULED" && offer.status != "ACTIVE") {
            return false to "DRIVER_UNAVAILABLE: Driver is currently ${offer.status}"
        }

        // 2. Capacity constraint
        if (offer.availableSeats < request.seatsRequested) {
            return false to "CAPACITY_INSUFFICIENT: Needs ${request.seatsRequested} seat(s), driver has ${offer.availableSeats}"
        }

        // 3. Time Window constraint
        val driverTime = parseTimeToMinutes(offer.departureTime)
        val passTime = parseTimeToMinutes(request.departureTime)
        val timeDiff = abs(driverTime - passTime)
        if (timeDiff > MAX_TIME_WINDOW_MINUTES) {
            return false to "TIME_WINDOW_EXCEEDED: Time delta ($timeDiff min) exceeds $MAX_TIME_WINDOW_MINUTES min"
        }

        // 4. Spatial Corridor Proximity
        val originOffset = haversineDistanceKm(
            request.origin.lat, request.origin.lng,
            offer.origin.lat, offer.origin.lng
        )
        if (originOffset > MAX_ORIGIN_PROXIMITY_KM) {
            val dist = kotlin.math.round(originOffset * 10.0) / 10.0
            return false to "ORIGIN_TOO_DISTANT: Pickup is $dist km from driver route"
        }

        val destOffset = haversineDistanceKm(
            request.destination.lat, request.destination.lng,
            offer.destination.lat, offer.destination.lng
        )
        if (destOffset > MAX_DEST_PROXIMITY_KM) {
            val dist = kotlin.math.round(destOffset * 10.0) / 10.0
            return false to "DESTINATION_TOO_DISTANT: Dropoff is $dist km from driver route"
        }

        // 5. Driver Detour Limit
        val estimatedDetour = originOffset * 0.45
        if (estimatedDetour > offer.maxDetourKm) {
            val dist = kotlin.math.round(estimatedDetour * 10.0) / 10.0
            return false to "DETOUR_LIMIT_EXCEEDED: Detour ($dist km) exceeds driver limit"
        }

        return true to "FEASIBLE"
    }

    /**
     * Step B & C: Feature Calculation & Multi-Factor Compatibility Scoring
     */
    fun evaluateMatch(
        offer: RideOffer,
        request: RideRequest,
        weights: Weights = DEFAULT_WEIGHTS
    ): RideMatch {
        val (isFeasible, rejectionReason) = evaluateFeasibility(offer, request)

        val originOffset = haversineDistanceKm(
            request.origin.lat, request.origin.lng,
            offer.origin.lat, offer.origin.lng
        )
        val destOffset = haversineDistanceKm(
            request.destination.lat, request.destination.lng,
            offer.destination.lat, offer.destination.lng
        )
        val directDistance = max(5.0, haversineDistanceKm(
            request.origin.lat, request.origin.lng,
            request.destination.lat, request.destination.lng
        ) * 1.35)

        val driverTime = parseTimeToMinutes(offer.departureTime)
        val passTime = parseTimeToMinutes(request.departureTime)
        val timeDiff = abs(driverTime - passTime)
        val waitTime = max(0, driverTime - passTime)
        val detourKm = ((originOffset * 0.35) + (destOffset * 0.20))

        // Normalized features in [0.0, 1.0]
        val routeCompatibility = max(0.0, min(1.0, 1.0 - (((originOffset * 0.6) + (destOffset * 0.4)) / directDistance) * 2.0))
        val timeCompatibility = max(0.0, min(1.0, 1.0 - (timeDiff.toDouble() / MAX_TIME_WINDOW_MINUTES)))
        val pickupFeasibility = max(0.0, min(1.0, 1.0 - (originOffset / MAX_ORIGIN_PROXIMITY_KM)))
        val capacityFit = max(0.0, min(1.0, 1.0 - ((offer.availableSeats - request.seatsRequested).toDouble() / 4.0)))

        val waitPenalty = max(0.0, min(1.0, waitTime / 30.0))
        val detourPenalty = max(0.0, min(1.0, detourKm / MAX_DETOUR_KM))

        // Formula: Score = w1*Route + w2*Time + w3*Pickup + w4*Capacity - w5*Wait - w6*Detour
        val rawScore = (
                (weights.wRoute * routeCompatibility) +
                (weights.wTime * timeCompatibility) +
                (weights.wPickup * pickupFeasibility) +
                (weights.wCapacity * capacityFit) -
                (weights.wWaitPenalty * waitPenalty) -
                (weights.wDetourPenalty * detourPenalty)
        ) * 100

        val finalScore = if (isFeasible) {
            max(48, min(98, rawScore.roundToInt()))
        } else {
            max(20, min(44, rawScore.roundToInt()))
        }

        val fare = CostCalculator.calculateFare(
            distanceKm = directDistance,
            passengerCount = request.seatsRequested,
            totalVehicleOccupancy = 4 - offer.availableSeats + request.seatsRequested,
            detourKm = detourKm,
            serviceType = request.serviceType
        )

        val roundedDetour = kotlin.math.round(detourKm * 10.0) / 10.0
        val explanation = if (isFeasible) {
            "$finalScore% Match: High route alignment (${(routeCompatibility * 100).roundToInt()}%), " +
                    "departure within $timeDiff min, minimal driver detour ($roundedDetour km)."
        } else {
            "Infeasible Match: $rejectionReason"
        }

        return RideMatch(
            offer = offer,
            compatibilityScore = finalScore,
            routeOverlapPercent = (routeCompatibility * 100).roundToInt(),
            timeMatchPercent = (timeCompatibility * 100).roundToInt(),
            pickupFeasibilityPercent = (pickupFeasibility * 100).roundToInt(),
            capacityFitPercent = (capacityFit * 100).roundToInt(),
            detourKm = kotlin.math.round(detourKm * 10.0) / 10.0,
            estimatedWaitMinutes = max(3, waitTime),
            costBreakdown = fare,
            explanation = explanation,
            isFeasible = isFeasible
        )
    }

    /**
     * Step D: Candidate Ranking based on configured decision policy
     */
    fun rankCandidates(
        offers: List<RideOffer>,
        request: RideRequest,
        weights: Weights = DEFAULT_WEIGHTS
    ): List<RideMatch> {
        val matches = offers.map { evaluateMatch(it, request, weights) }
        val feasible = matches.filter { it.isFeasible }

        return when (request.filterPolicy) {
            "cheapest" -> feasible.sortedWith(compareBy<RideMatch> { it.costBreakdown.totalFare }.thenByDescending { it.compatibilityScore })
            "fastest" -> feasible.sortedWith(compareBy<RideMatch> { it.estimatedWaitMinutes }.thenByDescending { it.compatibilityScore })
            "closest" -> feasible.sortedWith(compareBy<RideMatch> { it.detourKm }.thenByDescending { it.compatibilityScore })
            else -> feasible.sortedWith(
                compareByDescending<RideMatch> { it.compatibilityScore }
                    .thenBy { it.detourKm }
                    .thenByDescending { it.offer.driverRating }
            )
        }
    }
}
