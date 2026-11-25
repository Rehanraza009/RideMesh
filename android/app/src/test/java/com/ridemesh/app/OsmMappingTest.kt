package com.ridemesh.app

import com.ridemesh.app.data.model.RideLocation
import com.ridemesh.app.data.model.ServiceType
import com.ridemesh.app.domain.cost.CostCalculator
import com.ridemesh.app.domain.geo.OsmGeocodingService
import com.ridemesh.app.domain.geo.OsmRoutingService
import com.ridemesh.app.domain.geo.OsmTileConfig
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class OsmMappingTest {

    @Test
    fun testOsmTileConfig_attribution_and_style_valid() {
        assertEquals("© OpenStreetMap contributors", OsmTileConfig.OSM_ATTRIBUTION)
        assertTrue(OsmTileConfig.USER_AGENT.contains("RideMesh-Android"))

        val styleJson = OsmTileConfig.buildStyleJson(OsmTileConfig.TileStyle.OPENSTREETMAP_STANDARD)
        assertTrue("Style JSON must contain tile.openstreetmap.org", styleJson.contains("tile.openstreetmap.org"))
        assertTrue("Style JSON must declare raster source", styleJson.contains("osm-raster-source"))
        assertTrue("Style JSON must include attribution", styleJson.contains(OsmTileConfig.OSM_ATTRIBUTION))
    }

    @Test
    fun testOsmRouting_calibratedFallback_returnsRealisticRoadDistance() {
        val origin = RideLocation("Pari Chowk", "Greater Noida", 28.4744, 77.5040)
        val destination = RideLocation("Sector 62", "Noida", 28.6280, 77.3649)

        val result = OsmRoutingService.generateCalibratedFallback(origin, destination)

        assertTrue("Road distance must be greater than 20km for Noida corridor", result.totalDistanceKm > 20.0)
        assertTrue("Duration must be at least 25 minutes", result.estimatedDurationMinutes >= 25)
        assertTrue("Geometry must contain intermediate road coordinates", result.geometry.size >= 5)
        assertEquals(origin.lat, result.geometry.first().latitude, 0.001)
        assertEquals(destination.lat, result.geometry.last().latitude, 0.001)
        assertTrue(result.isFallback)
    }

    @Test
    fun testOsmGeocoding_verifiedRegionalHubs_available() {
        val hubs = OsmGeocodingService.VERIFIED_NCR_HUBS
        assertTrue("Regional hubs must contain at least 8 verified locations", hubs.size >= 8)

        val pariChowk = hubs.firstOrNull { it.name.contains("Pari Chowk", ignoreCase = true) }
        assertNotNull("Pari Chowk must be available in verified hubs", pariChowk)
        assertEquals(28.4744, pariChowk!!.lat, 0.001)

        val sec62 = hubs.firstOrNull { it.name.contains("Sector 62", ignoreCase = true) }
        assertNotNull("Sector 62 must be available in verified hubs", sec62)
    }

    @Test
    fun testOsmGeocoding_reverseGeocode_nearestHubMatch() = runBlocking {
        // Point right near Pari Chowk metro
        val closeToPariChowk = OsmGeocodingService.reverseGeocode(28.4745, 77.5041)
        assertTrue("Should resolve to Pari Chowk hub", closeToPariChowk.name.contains("Pari Chowk"))
    }

    @Test
    fun testDynamicFareCalculation_acrossServiceTypes() {
        val roadDistance = 28.5 // Real road km between Pari Chowk & Sector 62

        val bikeFare = CostCalculator.calculateFare(
            distanceKm = roadDistance,
            passengerCount = 1,
            serviceType = ServiceType.BIKE,
            isCarpoolSharing = false
        )
        val autoFare = CostCalculator.calculateFare(
            distanceKm = roadDistance,
            passengerCount = 1,
            serviceType = ServiceType.AUTO,
            isCarpoolSharing = false
        )
        val cabFare = CostCalculator.calculateFare(
            distanceKm = roadDistance,
            passengerCount = 1,
            serviceType = ServiceType.CAB,
            isCarpoolSharing = false
        )
        val cabXlFare = CostCalculator.calculateFare(
            distanceKm = roadDistance,
            passengerCount = 1,
            serviceType = ServiceType.CAB_XL,
            isCarpoolSharing = false
        )

        assertTrue("Bike must be cheaper than auto", bikeFare.totalFare < autoFare.totalFare)
        assertTrue("Auto must be cheaper than cab", autoFare.totalFare < cabFare.totalFare)
        assertTrue("Cab must be cheaper than cab XL", cabFare.totalFare < cabXlFare.totalFare)

        // Test carpool cost sharing split
        val carpoolCabFare = CostCalculator.calculateFare(
            distanceKm = roadDistance,
            passengerCount = 1,
            totalVehicleOccupancy = 3,
            serviceType = ServiceType.CAB,
            isCarpoolSharing = true
        )
        assertTrue("Carpool seat share should be lower than booking the entire vehicle", carpoolCabFare.totalFare < cabFare.totalFare)
    }
}
