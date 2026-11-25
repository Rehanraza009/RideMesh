package com.ridemesh.app.domain.cost

import com.ridemesh.app.data.model.CostBreakdown
import com.ridemesh.app.data.model.ParcelCategory
import com.ridemesh.app.data.model.ServiceType
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Transparent Carpooling & Parcel Fare Calculation Module
 * Calibrated for multi-modal mobility categories (Bike, Auto, Cab, Cab XL) and corridor parcel delivery.
 */
object CostCalculator {

    const val DEFAULT_CORRIDOR_TOLL_INR = 30.00

    fun calculateFare(
        distanceKm: Double,
        passengerCount: Int = 1,
        totalVehicleOccupancy: Int = 1,
        detourKm: Double = 0.0,
        serviceType: ServiceType = ServiceType.CAB,
        isCarpoolSharing: Boolean = (totalVehicleOccupancy > 1)
    ): CostBreakdown {
        val effectiveDistance = max(1.0, distanceKm + max(0.0, detourKm))
        val estimatedDurationMin = (effectiveDistance / 35.0 * 60.0).roundToInt() + 4

        // Multi-modal rates calibrated for urban corridors (Bike < Auto < Cab < Cab XL)
        val (baseFare, ratePerKm, ratePerMinute, platformFee, soloRatePerKm, includeToll) = when (serviceType) {
            ServiceType.BIKE -> Sextuple(20.0, 5.50, 0.50, 3.0, 9.00, false)
            ServiceType.AUTO -> Sextuple(30.0, 8.50, 0.75, 5.0, 13.00, false)
            ServiceType.CAB -> Sextuple(50.0, 12.00, 1.20, 8.0, 18.50, true)
            ServiceType.CAB_XL -> Sextuple(80.0, 16.50, 1.80, 12.0, 26.00, true)
        }

        // 1. Vehicle road energy expenditure & duration charge
        val distanceCharge = effectiveDistance * ratePerKm
        val durationCharge = estimatedDurationMin * ratePerMinute
        val tollShare = if (includeToll) (DEFAULT_CORRIDOR_TOLL_INR / max(1, if (isCarpoolSharing) totalVehicleOccupancy else 1)) else 0.0

        // 2. Normal vehicle fare vs Carpool shared allocation (Phase 9 requirement)
        val divisor = if (isCarpoolSharing && totalVehicleOccupancy > 1) totalVehicleOccupancy else 1
        val vehicleTotalOperatingCost = distanceCharge + durationCharge
        val allocatedVehicleCost = vehicleTotalOperatingCost / divisor
        val perPassengerFare = (baseFare + allocatedVehicleCost + tollShare) * max(1, passengerCount)
        val totalFare = (perPassengerFare + platformFee).roundToInt()

        // 3. Solo cab comparison
        val soloCabFare = ((effectiveDistance * soloRatePerKm) + (if (includeToll) DEFAULT_CORRIDOR_TOLL_INR else 10.0)).roundToInt()
        val savings = max(0, soloCabFare - totalFare)
        val savingsPercent = min(80, max(50, ((savings.toDouble() / max(1, soloCabFare)) * 100).roundToInt()))

        val driverEarnings = (allocatedVehicleCost * max(1, passengerCount)).roundToInt()

        val roundedDist = kotlin.math.round(effectiveDistance * 10.0) / 10.0
        val explanation = "${serviceType.displayName}: ₹${baseFare.toInt()} base + $roundedDist km @ ₹$ratePerKm/km + ${estimatedDurationMin}m @ ₹$ratePerMinute/m"

        return CostBreakdown(
            distanceKm = kotlin.math.round(effectiveDistance * 10.0) / 10.0,
            durationMinutes = estimatedDurationMin,
            baseFare = baseFare.toInt(),
            energyOperatingCost = distanceCharge.roundToInt(),
            tollShare = tollShare.roundToInt(),
            platformFee = platformFee.toInt(),
            totalFare = max(20, totalFare),
            driverEarnings = driverEarnings,
            soloCabComparison = soloCabFare,
            savingsPercent = savingsPercent,
            formulaExplanation = explanation,
            isEstimate = true
        )
    }

    private data class Sextuple<A, B, C, D, E, F>(
        val first: A, val second: B, val third: C, val fourth: D, val fifth: E, val sixth: F
    )

    fun calculateParcelCost(
        distanceKm: Double,
        category: ParcelCategory,
        weightKg: Double
    ): Int {
        val baseFee = when (category) {
            ParcelCategory.DOCUMENTS -> 35
            ParcelCategory.FOOD_GROCERY -> 45
            ParcelCategory.SMALL_BOX -> 55
            ParcelCategory.LARGE_PACKAGE -> 85
        }
        val distanceRate = max(1.0, distanceKm) * 3.5
        val weightRate = max(0.5, weightKg) * 6.0

        return (baseFee + distanceRate + weightRate).roundToInt()
    }

    private data class Quadruple<A, B, C, D>(val first: A, val second: B, val third: C, val fourth: D)
}
