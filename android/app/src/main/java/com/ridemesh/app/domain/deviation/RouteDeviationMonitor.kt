package com.ridemesh.app.domain.deviation

import com.ridemesh.app.data.model.RideLocation
import com.ridemesh.app.data.model.RouteDeviationEvent
import com.ridemesh.app.domain.matching.MatchingEngine
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Route-Deviation Monitoring Service
 * Evaluates real-time vehicle GPS against planned corridor polyline waypoints.
 */
object RouteDeviationMonitor {

    const val DEFAULT_THRESHOLD_METERS = 500

    // Planned Corridor Polyline: Greater Noida to Noida Sector 62
    val PLANNED_CORRIDOR_WAYPOINTS = listOf(
        RideLocation("Galgotias University", "", 28.4595, 77.5336),
        RideLocation("Pari Chowk", "", 28.4744, 77.5040),
        RideLocation("Alpha 1 Commercial", "", 28.4820, 77.5110),
        RideLocation("Expressway Toll", "", 28.5020, 77.4480),
        RideLocation("Sector 137 Metro", "", 28.5130, 77.4080),
        RideLocation("Botanical Garden", "", 28.5644, 77.3344),
        RideLocation("Sector 18 Noida", "", 28.5672, 77.3211),
        RideLocation("Sector 62 Noida", "", 28.6280, 77.3649)
    )

    fun checkDeviation(
        currentLat: Double,
        currentLng: Double,
        isRealGPS: Boolean = true,
        thresholdMeters: Int = DEFAULT_THRESHOLD_METERS
    ): RouteDeviationEvent {
        var minDistanceKm = Double.MAX_VALUE

        // Minimum distance to nearest waypoint or segment
        for (wp in PLANNED_CORRIDOR_WAYPOINTS) {
            val dist = MatchingEngine.haversineDistanceKm(currentLat, currentLng, wp.lat, wp.lng)
            if (dist < minDistanceKm) {
                minDistanceKm = dist
            }
        }

        val crossTrackMeters = (minDistanceKm * 1000).roundToInt()
        val isDeviation = crossTrackMeters > thresholdMeters
        val timestamp = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())

        val message = if (isDeviation) {
            "Route Deviation Detected: Vehicle is ${crossTrackMeters}m off planned route (Threshold: ${thresholdMeters}m)."
        } else {
            "Vehicle on corridor (${crossTrackMeters}m from planned centerline)."
        }

        return RouteDeviationEvent(
            timestamp = timestamp,
            crossTrackMeters = crossTrackMeters,
            thresholdMeters = thresholdMeters,
            isDeviation = isDeviation,
            isRealGPS = isRealGPS,
            message = message
        )
    }

    fun checkCurrentPoint(
        lat: Double,
        lng: Double,
        isRealGps: Boolean = true,
        thresholdMeters: Int = DEFAULT_THRESHOLD_METERS
    ): RouteDeviationEvent = checkDeviation(lat, lng, isRealGps, thresholdMeters)
}
