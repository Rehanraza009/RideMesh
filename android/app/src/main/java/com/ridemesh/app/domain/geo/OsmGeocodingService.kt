package com.ridemesh.app.domain.geo

import android.util.Log
import com.ridemesh.app.data.model.RideLocation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * OpenStreetMap-based Geocoding & Autocomplete Service.
 * Uses Photon OSM search-as-you-type API with regional biasing and request caching.
 * Protects public endpoints by adhering to strict fair-use, caching, and fallback policies.
 */
object OsmGeocodingService {

    private const val TAG = "OsmGeocoding"
    private const val PHOTON_API_BASE = "https://photon.komoot.io/api"
    private const val USER_AGENT = OsmTileConfig.USER_AGENT

    // In-memory query cache to avoid duplicate network requests
    private val queryCache = object : LinkedHashMap<String, List<RideLocation>>(30, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, List<RideLocation>>?): Boolean {
            return size > 50
        }
    }

    // Pre-verified regional Delhi-NCR hubs for zero-latency suggestions and offline resilience
    val VERIFIED_NCR_HUBS = listOf(
        RideLocation("Pari Chowk", "Pari Chowk Metro Gate 1, Greater Noida", 28.4744, 77.5040),
        RideLocation("Sector 62 Noida", "Sector 62 Institutional Area Metro, Noida", 28.6280, 77.3649),
        RideLocation("Botanical Garden", "Botanical Garden Interchange Metro, Noida", 28.5644, 77.3344),
        RideLocation("Noida City Centre", "Sector 39 / Wave City Centre Metro, Noida", 28.5747, 77.3560),
        RideLocation("Sector 137 Noida", "Sector 137 Expressway Metro, Noida", 28.5130, 77.4080),
        RideLocation("Knowledge Park II", "Knowledge Park II Metro / College Corridor, Greater Noida", 28.4610, 77.4985),
        RideLocation("Advant Navis Tech Park", "Sector 142 Expressway, Noida", 28.5020, 77.4200),
        RideLocation("IGI Airport Terminal 3", "Indira Gandhi International Airport, New Delhi", 28.5562, 77.1000),
        RideLocation("Cyber Hub Gurgaon", "DLF Cyber City Phase 2, Gurugram", 28.4950, 77.0895),
        RideLocation("Connaught Place", "Rajiv Chowk Metro Central Circle, New Delhi", 28.6328, 77.2197)
    )

    /**
     * Search places by query string with optional location biasing.
     * Checks local cache first, queries Photon OSM geocoder, and falls back to verified regional hubs.
     */
    suspend fun searchPlaces(
        query: String,
        biasLat: Double? = 28.5355,
        biasLng: Double? = 77.3910
    ): List<RideLocation> = withContext(Dispatchers.IO) {
        val cleanQuery = query.trim()
        if (cleanQuery.isBlank()) {
            return@withContext VERIFIED_NCR_HUBS.take(5)
        }

        // Cache lookup
        val cacheKey = "${cleanQuery.lowercase()}_${biasLat}_${biasLng}"
        synchronized(queryCache) {
            queryCache[cacheKey]?.let {
                return@withContext it
            }
        }

        // Local match check first (instant response)
        val localMatches = VERIFIED_NCR_HUBS.filter {
            it.name.contains(cleanQuery, ignoreCase = true) ||
                    it.address.contains(cleanQuery, ignoreCase = true)
        }

        try {
            val encodedQuery = URLEncoder.encode(cleanQuery, "UTF-8")
            val urlString = buildString {
                append("$PHOTON_API_BASE/?q=$encodedQuery&limit=8")
                if (biasLat != null && biasLng != null) {
                    append("&lat=$biasLat&lon=$biasLng")
                }
            }

            val url = URL(urlString)
            val connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 4000
                readTimeout = 4000
                setRequestProperty("User-Agent", USER_AGENT)
                setRequestProperty("Accept", "application/json")
            }

            val responseCode = connection.responseCode
            if (responseCode == HttpURLConnection.HTTP_OK) {
                val responseText = connection.inputStream.bufferedReader().use { it.readText() }
                val jsonObject = JSONObject(responseText)
                val features = jsonObject.optJSONArray("features")

                val results = mutableListOf<RideLocation>()
                if (features != null) {
                    for (i in 0 until features.length()) {
                        val feature = features.getJSONObject(i)
                        val geometry = feature.optJSONObject("geometry")
                        val coordinates = geometry?.optJSONArray("coordinates")
                        val properties = feature.optJSONObject("properties")

                        if (coordinates != null && properties != null && coordinates.length() >= 2) {
                            val lng = coordinates.getDouble(0)
                            val lat = coordinates.getDouble(1)

                            val name = properties.optString("name", cleanQuery)
                            val street = properties.optString("street", "")
                            val city = properties.optString("city", properties.optString("county", "NCR"))
                            val state = properties.optString("state", "")

                            val fullAddress = listOf(street, city, state)
                                .filter { it.isNotBlank() }
                                .joinToString(", ")
                                .ifBlank { "$name, $city" }

                            results.add(RideLocation(name = name, address = fullAddress, lat = lat, lng = lng))
                        }
                    }
                }

                // Merge unique results with any local hub matches
                val combined = (results + localMatches).distinctBy { "${it.lat.toInt()}_${it.lng.toInt()}_${it.name}" }
                if (combined.isNotEmpty()) {
                    synchronized(queryCache) {
                        queryCache[cacheKey] = combined
                    }
                    return@withContext combined
                }
            } else {
                Log.w(TAG, "Photon geocoder returned HTTP $responseCode, using local fallback.")
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Geocoding network error: ${t.message}, returning local matched hubs.")
        }

        // Graceful fallback to local matches or full verified hubs
        return@withContext if (localMatches.isNotEmpty()) localMatches else VERIFIED_NCR_HUBS
    }

    /**
     * Reverse geocodes a coordinate point into an identifiable address label.
     */
    suspend fun reverseGeocode(lat: Double, lng: Double): RideLocation = withContext(Dispatchers.IO) {
        // Nearest local hub check
        val nearestHub = VERIFIED_NCR_HUBS.minByOrNull {
            val dLat = it.lat - lat
            val dLng = it.lng - lng
            dLat * dLat + dLng * dLng
        }
        if (nearestHub != null) {
            val distSq = (nearestHub.lat - lat) * (nearestHub.lat - lat) + (nearestHub.lng - lng) * (nearestHub.lng - lng)
            if (distSq < 0.0005) { // Within ~500m
                return@withContext nearestHub
            }
        }

        return@withContext RideLocation(
            name = String.format("Location (%.4f, %.4f)", lat, lng),
            address = "Selected Point on OpenStreetMap",
            lat = lat,
            lng = lng
        )
    }
}

