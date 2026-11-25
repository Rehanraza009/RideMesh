package com.ridemesh.app.domain.pickup

import com.ridemesh.app.data.model.PickupOption
import com.ridemesh.app.data.model.RideLocation
import com.ridemesh.app.domain.matching.MatchingEngine
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Dynamic Pickup-Point Optimization Module
 * Evaluates candidate transit hubs along the corridor to balance passenger walking
 * distance against driver detour.
 */
object PickupOptimizer {

    data class VerifiedHub(
        val id: String,
        val name: String,
        val lat: Double,
        val lng: Double,
        val accessibilityScore: Double
    )

    // Standard multi-modal transit corridor hubs in Delhi NCR / Expressway
    val VERIFIED_HUBS = listOf(
        VerifiedHub("hub_pari_chowk", "Pari Chowk Metro (Gate 1)", 28.4744, 77.5040, 4.9),
        VerifiedHub("hub_alpha_1", "Alpha 1 Commercial Belt", 28.4820, 77.5110, 4.6),
        VerifiedHub("hub_knowledge_park", "Knowledge Park II Hub", 28.4610, 77.4985, 4.7),
        VerifiedHub("hub_sec_137", "Sector 137 Metro Station", 28.5130, 77.4080, 4.8),
        VerifiedHub("hub_botanical", "Botanical Garden Interchange", 28.5644, 77.3344, 5.0)
    )

    fun optimizePickupPoints(
        passengerOrigin: RideLocation,
        driverOrigin: RideLocation,
        maxWalkingMeters: Int = 1200
    ): List<PickupOption> {
        val candidates = mutableListOf<PickupOption>()

        // 1. Baseline: Doorstep requested location (Zero walking, higher detour)
        val baselineDetourKm = kotlin.math.round(
            MatchingEngine.haversineDistanceKm(
                driverOrigin.lat, driverOrigin.lng,
                passengerOrigin.lat, passengerOrigin.lng
            ) * 0.40 * 10.0
        ) / 10.0

        candidates.add(
            PickupOption(
                id = "baseline_doorstep",
                name = passengerOrigin.name.ifBlank { "Doorstep Pickup" },
                location = passengerOrigin,
                walkMeters = 0,
                walkMinutes = 0,
                driverDetourKm = baselineDetourKm,
                timeSavedMinutes = 0,
                utilityScore = 75,
                rationale = "Zero walking required for passenger, but driver incurs higher detour.",
                isRecommended = false
            )
        )

        // 2. Evaluate nearby corridor transit hubs
        for (hub in VERIFIED_HUBS) {
            val distKm = MatchingEngine.haversineDistanceKm(
                passengerOrigin.lat, passengerOrigin.lng,
                hub.lat, hub.lng
            )
            val walkMeters = (distKm * 1000 * 1.15).roundToInt()

            if (walkMeters <= maxWalkingMeters + 400) {
                val hubDetourKm = kotlin.math.round(
                    MatchingEngine.haversineDistanceKm(driverOrigin.lat, driverOrigin.lng, hub.lat, hub.lng) * 0.20 * 10.0
                ) / 10.0

                val walkMinutes = max(1, (walkMeters / 80.0).roundToInt())
                val timeSaved = max(2, ((baselineDetourKm - hubDetourKm) * 2.5).roundToInt())

                // Multi-criteria utility: 40% walking comfort, 40% detour reduction, 20% accessibility
                val normWalk = min(1.0, walkMeters.toDouble() / maxWalkingMeters)
                val normDetour = min(1.0, hubDetourKm / max(0.5, baselineDetourKm))
                val utility = ((0.40 * (1.0 - normWalk)) + (0.40 * (1.0 - normDetour)) + (0.20 * (hub.accessibilityScore / 5.0))) * 100
                val utilityScore = max(50, min(99, utility.roundToInt()))

                val savedKm = kotlin.math.round(max(0.2, baselineDetourKm - hubDetourKm) * 10.0) / 10.0
                val rationale = if (walkMeters < 500 && timeSaved >= 4) {
                    "Optimal Meeting Point: Saves ~$timeSaved min driver traffic for only ${walkMeters}m walk."
                } else if (hub.accessibilityScore >= 4.8) {
                    "Designated transit hub with wide curbside pickup and pedestrian walkways."
                } else {
                    "Reduces detour by $savedKm km along primary corridor."
                }

                candidates.add(
                    PickupOption(
                        id = hub.id,
                        name = hub.name,
                        location = RideLocation(name = hub.name, address = hub.name, lat = hub.lat, lng = hub.lng),
                        walkMeters = walkMeters,
                        walkMinutes = walkMinutes,
                        driverDetourKm = hubDetourKm,
                        timeSavedMinutes = timeSaved,
                        utilityScore = utilityScore,
                        rationale = rationale,
                        isRecommended = false
                    )
                )
            }
        }

        // Rank by utility descending
        val sorted = candidates.sortedByDescending { it.utilityScore }
        if (sorted.isNotEmpty()) {
            return sorted.mapIndexed { index, option ->
                if (index == 0) option.copy(isRecommended = true) else option
            }
        }
        return sorted
    }
}
