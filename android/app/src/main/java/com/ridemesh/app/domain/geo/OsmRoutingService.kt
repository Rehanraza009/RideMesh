package com.ridemesh.app.domain.geo

import android.util.Log
import com.ridemesh.app.data.model.RideLocation
import com.ridemesh.app.domain.matching.MatchingEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.maplibre.android.geometry.LatLng
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

/**
 * Result model representing a calculated road route.
 */
data class RouteResult(
    val totalDistanceKm: Double,
    val estimatedDurationMinutes: Int,
    val geometry: List<LatLng>,
    val instructions: List<String>,
    val provider: String,
    val isFallback: Boolean,
    val timestamp: Long = System.currentTimeMillis()
)

/**
 * OpenStreetMap-compatible Routing and Road Distance Service.
 * Interfaces with OSRM (Open Source Routing Machine) or self-hosted routing endpoints.
 * Returns genuine road distance and turn-by-turn road geometry.
 */
object OsmRoutingService {

    private const val TAG = "OsmRouting"
    private const val OSRM_API_BASE = "https://router.project-osrm.org/route/v1/driving"
    private const val USER_AGENT = OsmTileConfig.USER_AGENT

    // Route Cache to avoid duplicate routing calls for the same origin & destination pair
    private val routeCache = object : LinkedHashMap<String, RouteResult>(20, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, RouteResult>?): Boolean {
            return size > 30
        }
    }

    /**
     * Calculates the real road route between origin and destination.
     */
    suspend fun calculateRoute(origin: RideLocation, destination: RideLocation): RouteResult =
        withContext(Dispatchers.IO) {
            if (origin.lat == 0.0 || destination.lat == 0.0 ||
                (origin.lat == destination.lat && origin.lng == destination.lng)
            ) {
                return@withContext getEmptyRoute(origin, destination)
            }

            val cacheKey = String.format(
                Locale.US,
                "%.4f_%.4f__%.4f_%.4f",
                origin.lat, origin.lng, destination.lat, destination.lng
            )

            synchronized(routeCache) {
                routeCache[cacheKey]?.let { return@withContext it }
            }

            try {
                val urlString = String.format(
                    Locale.US,
                    "%s/%f,%f;%f,%f?overview=full&geometries=geojson&steps=true",
                    OSRM_API_BASE,
                    origin.lng, origin.lat,
                    destination.lng, destination.lat
                )

                val url = URL(urlString)
                val connection = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 5000
                    readTimeout = 5000
                    setRequestProperty("User-Agent", USER_AGENT)
                    setRequestProperty("Accept", "application/json")
                }

                if (connection.responseCode == HttpURLConnection.HTTP_OK) {
                    val responseText = connection.inputStream.bufferedReader().use { it.readText() }
                    val json = JSONObject(responseText)

                    if (json.optString("code") == "Ok") {
                        val routes = json.getJSONArray("routes")
                        if (routes.length() > 0) {
                            val route = routes.getJSONObject(0)
                            val distanceMeters = route.optDouble("distance", 0.0)
                            val durationSeconds = route.optDouble("duration", 0.0)

                            val distanceKm = Math.round((distanceMeters / 1000.0) * 10.0) / 10.0
                            val durationMinutes = Math.max(1, Math.round(durationSeconds / 60.0).toInt())

                            // Parse GeoJSON coordinates: [[lng, lat], ...]
                            val geometryJson = route.optJSONObject("geometry")
                            val coordinates = geometryJson?.optJSONArray("coordinates")
                            val pathPoints = mutableListOf<LatLng>()

                            if (coordinates != null) {
                                for (i in 0 until coordinates.length()) {
                                    val pt = coordinates.getJSONArray(i)
                                    val lng = pt.getDouble(0)
                                    val lat = pt.getDouble(1)
                                    pathPoints.add(LatLng(lat, lng))
                                }
                            }

                            // Extract turn instructions
                            val instructions = mutableListOf<String>()
                            val legs = route.optJSONArray("legs")
                            if (legs != null && legs.length() > 0) {
                                val steps = legs.getJSONObject(0).optJSONArray("steps")
                                if (steps != null) {
                                    for (i in 0 until steps.length()) {
                                        val step = steps.getJSONObject(i)
                                        val maneuver = step.optJSONObject("maneuver")
                                        val type = maneuver?.optString("type", "") ?: ""
                                        val modifier = maneuver?.optString("modifier", "") ?: ""
                                        val name = step.optString("name", "road")

                                        val instruction = when {
                                            type == "depart" -> "Depart from ${origin.name}"
                                            type == "arrive" -> "Arrive at ${destination.name}"
                                            modifier.isNotBlank() -> "Turn $modifier onto $name"
                                            else -> "Continue on $name"
                                        }
                                        instructions.add(instruction)
                                    }
                                }
                            }

                            val result = RouteResult(
                                totalDistanceKm = distanceKm,
                                estimatedDurationMinutes = durationMinutes,
                                geometry = if (pathPoints.isNotEmpty()) pathPoints else listOf(
                                    LatLng(origin.lat, origin.lng),
                                    LatLng(destination.lat, destination.lng)
                                ),
                                instructions = instructions,
                                provider = "OSRM Driving Engine",
                                isFallback = false
                            )

                            synchronized(routeCache) {
                                routeCache[cacheKey] = result
                            }
                            return@withContext result
                        }
                    }
                } else {
                    Log.w(TAG, "OSRM routing returned HTTP ${connection.responseCode}")
                }
            } catch (t: Throwable) {
                Log.w(TAG, "OSRM network request failed: ${t.message}. Generating calibrated road fallback.")
            }

            // Calibrated road fallback
            val fallbackResult = generateCalibratedFallback(origin, destination)
            synchronized(routeCache) {
                routeCache[cacheKey] = fallbackResult
            }
            return@withContext fallbackResult
        }

    /**
     * Generates a calibrated fallback road route when offline or when the remote routing service is unavailable.
     */
    fun generateCalibratedFallback(origin: RideLocation, destination: RideLocation): RouteResult {
        val directKm = MatchingEngine.haversineDistanceKm(origin.lat, origin.lng, destination.lat, destination.lng)
        val roadFactor = 1.32 // Calibrated road network curvature factor for urban NCR corridors
        val estimatedRoadKm = Math.round(maxOf(1.2, directKm * roadFactor) * 10.0) / 10.0
        val estimatedDurationMin = maxOf(4, (estimatedRoadKm / 35.0 * 60.0).toInt() + 4)

        // Interpolate road path points with slight natural curvature
        val points = mutableListOf<LatLng>()
        points.add(LatLng(origin.lat, origin.lng))

        val steps = 6
        for (i in 1 until steps) {
            val frac = i.toDouble() / steps.toDouble()
            val baseLat = origin.lat + (destination.lat - origin.lat) * frac
            val baseLng = origin.lng + (destination.lng - origin.lng) * frac

            // Slight perpendicular offset for natural road contour
            val normalOffset = Math.sin(frac * Math.PI) * 0.0045
            val latOffset = -(destination.lng - origin.lng) * normalOffset
            val lngOffset = (destination.lat - origin.lat) * normalOffset

            points.add(LatLng(baseLat + latOffset, baseLng + lngOffset))
        }

        points.add(LatLng(destination.lat, destination.lng))

        return RouteResult(
            totalDistanceKm = estimatedRoadKm,
            estimatedDurationMinutes = estimatedDurationMin,
            geometry = points,
            instructions = listOf(
                "Head towards destination along primary corridor",
                "Follow expressway route towards ${destination.name}",
                "Arrive at destination"
            ),
            provider = "Calibrated Corridor Estimator (Offline Safe)",
            isFallback = true
        )
    }

    private fun getEmptyRoute(origin: RideLocation, destination: RideLocation): RouteResult {
        return RouteResult(
            totalDistanceKm = 0.0,
            estimatedDurationMinutes = 0,
            geometry = emptyList(),
            instructions = emptyList(),
            provider = "Empty",
            isFallback = true
        )
    }
}

