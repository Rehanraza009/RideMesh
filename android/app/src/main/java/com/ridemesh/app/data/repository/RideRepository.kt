package com.ridemesh.app.data.repository

import com.ridemesh.app.data.model.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Ride & Parcel Data Repository
 * Manages published carpools across Bike/Auto/Cab/Cab XL, parcel requests, active bookings, and live telemetry.
 */
object RideRepository {

    // Default corridor offers along Greater Noida - Noida Sector 62 across all service types
    private val initialOffers = mutableListOf(
        // Figma Reference Corridor: Jamia Millia Islamia -> Botanical Garden
        RideOffer(
            id = "offer_figma_bike_1",
            driverId = "drv_rohit",
            driverName = "Rohit Kumar",
            driverRating = 4.8,
            origin = RideLocation("Jamia Millia Islamia", "Jamia Nagar, Okhla, New Delhi", 28.5616, 77.2802),
            destination = RideLocation("Botanical Garden", "Botanical Garden (Blue Line), Sector 38, Noida", 28.5644, 77.3344),
            departureDate = "Today",
            departureTime = "08:30 AM",
            serviceType = ServiceType.BIKE,
            availableSeats = 1,
            vehicle = "Hero Splendor Plus",
            plate = "UP16AB1234",
            maxDetourKm = 1.2,
            status = "SCHEDULED",
            pricePerSeat = 42
        ),
        RideOffer(
            id = "offer_figma_cab_1",
            driverId = "drv_aman",
            driverName = "Aman Verma",
            driverRating = 4.9,
            origin = RideLocation("Jamia Millia Islamia", "Jamia Nagar, Okhla, New Delhi", 28.5616, 77.2802),
            destination = RideLocation("Botanical Garden", "Botanical Garden (Blue Line), Sector 38, Noida", 28.5644, 77.3344),
            departureDate = "Today",
            departureTime = "08:35 AM",
            serviceType = ServiceType.CAB,
            availableSeats = 3,
            vehicle = "Maruti Suzuki Swift",
            plate = "UP16AB1234",
            maxDetourKm = 1.5,
            status = "SCHEDULED",
            pricePerSeat = 82
        ),

        // Morning Commute Offers (~08:30 AM)
        RideOffer(
            id = "offer_cab_1",
            driverId = "drv_rahul",
            driverName = "Rahul Sharma",
            driverRating = 4.85,
            origin = RideLocation("Pari Chowk", "Pari Chowk Metro, Greater Noida", 28.4744, 77.5040),
            destination = RideLocation("Sector 62 Noida", "Electronic City Metro", 28.6280, 77.3649),
            departureDate = "Today",
            departureTime = "08:35 AM",
            serviceType = ServiceType.CAB,
            availableSeats = 3,
            vehicle = "Hyundai Creta",
            plate = "UP16AB1234",
            maxDetourKm = 3.5,
            status = "SCHEDULED",
            pricePerSeat = 65
        ),
        RideOffer(
            id = "offer_bike_1",
            driverId = "drv_aman",
            driverName = "Aman Verma",
            driverRating = 4.90,
            origin = RideLocation("Pari Chowk", "Pari Chowk Gate 1", 28.4744, 77.5040),
            destination = RideLocation("Sector 62 Noida", "Sector 62 Institutional", 28.6280, 77.3649),
            departureDate = "Today",
            departureTime = "08:30 AM",
            serviceType = ServiceType.BIKE,
            availableSeats = 1,
            vehicle = "Honda Activa 6G",
            plate = "UP16CD5678",
            maxDetourKm = 2.0,
            status = "SCHEDULED",
            pricePerSeat = 28
        ),
        RideOffer(
            id = "offer_auto_1",
            driverId = "drv_mohan",
            driverName = "Mohan Lal",
            driverRating = 4.75,
            origin = RideLocation("Alpha 1", "Alpha 1 Commercial Belt", 28.4820, 77.5110),
            destination = RideLocation("Sector 62 Noida", "Sector 62 Metro Gate 2", 28.6280, 77.3649),
            departureDate = "Today",
            departureTime = "08:40 AM",
            serviceType = ServiceType.AUTO,
            availableSeats = 2,
            vehicle = "Bajaj Compact Auto",
            plate = "UP14EF9900",
            maxDetourKm = 2.5,
            status = "SCHEDULED",
            pricePerSeat = 42
        ),
        RideOffer(
            id = "offer_xl_1",
            driverId = "drv_sukhwinder",
            driverName = "Sukhwinder Singh",
            driverRating = 4.95,
            origin = RideLocation("Knowledge Park II", "KP II Metro Station", 28.4610, 77.4985),
            destination = RideLocation("Sector 62 Noida", "Sector 62 Block B", 28.6280, 77.3649),
            departureDate = "Today",
            departureTime = "08:45 AM",
            serviceType = ServiceType.CAB_XL,
            availableSeats = 5,
            vehicle = "Toyota Innova Crysta",
            plate = "DL3CBA7788",
            maxDetourKm = 4.0,
            status = "SCHEDULED",
            pricePerSeat = 110
        ),

        // Evening Commute Offers (~06:00 PM - 06:30 PM)
        RideOffer(
            id = "offer_cab_eve_1",
            driverId = "drv_vikram",
            driverName = "Vikram Malhotra",
            driverRating = 4.88,
            origin = RideLocation("Pari Chowk", "Pari Chowk Circle", 28.4744, 77.5040),
            destination = RideLocation("Sector 62 Noida", "Sector 62 Tech Park", 28.6280, 77.3649),
            departureDate = "Today",
            departureTime = "06:15 PM",
            serviceType = ServiceType.CAB,
            availableSeats = 3,
            vehicle = "Maruti Ciaz",
            plate = "UP16GH2233",
            maxDetourKm = 3.0,
            status = "SCHEDULED",
            pricePerSeat = 65
        ),
        RideOffer(
            id = "offer_bike_eve_1",
            driverId = "drv_rohit",
            driverName = "Rohit Kumar",
            driverRating = 4.82,
            origin = RideLocation("Pari Chowk", "Pari Chowk Metro Gate 2", 28.4744, 77.5040),
            destination = RideLocation("Sector 62 Noida", "Sector 62 Metro Gate 1", 28.6280, 77.3649),
            departureDate = "Today",
            departureTime = "06:30 PM",
            serviceType = ServiceType.BIKE,
            availableSeats = 1,
            vehicle = "Yamaha FZ",
            plate = "UP16KL4455",
            maxDetourKm = 1.8,
            status = "SCHEDULED",
            pricePerSeat = 28
        ),

        // Night Return Offers (~08:00 PM) - As specifically highlighted in Prompt
        RideOffer(
            id = "offer_cab_night_1",
            driverId = "drv_neeraj",
            driverName = "Neeraj Saxena",
            driverRating = 4.91,
            origin = RideLocation("Pari Chowk", "Pari Chowk Metro Station", 28.4744, 77.5040),
            destination = RideLocation("Sector 62 Noida", "Sector 62 Institutional Area", 28.6280, 77.3649),
            departureDate = "Today",
            departureTime = "08:00 PM",
            serviceType = ServiceType.CAB,
            availableSeats = 3,
            vehicle = "Honda City",
            plate = "UP16MN7788",
            maxDetourKm = 3.2,
            status = "SCHEDULED",
            pricePerSeat = 68
        ),
        RideOffer(
            id = "offer_auto_night_1",
            driverId = "drv_ramesh",
            driverName = "Ramesh Chand",
            driverRating = 4.70,
            origin = RideLocation("Pari Chowk", "Pari Chowk Auto Stand", 28.4744, 77.5040),
            destination = RideLocation("Sector 62 Noida", "Sector 62 Metro", 28.6280, 77.3649),
            departureDate = "Today",
            departureTime = "08:15 PM",
            serviceType = ServiceType.AUTO,
            availableSeats = 2,
            vehicle = "Bajaj Maxima Auto",
            plate = "UP14OP3344",
            maxDetourKm = 2.0,
            status = "SCHEDULED",
            pricePerSeat = 44
        ),
        RideOffer(
            id = "offer_xl_night_1",
            driverId = "drv_harpreet",
            driverName = "Harpreet Singh",
            driverRating = 4.96,
            origin = RideLocation("Alpha 1", "Alpha 1 Metro Station", 28.4820, 77.5110),
            destination = RideLocation("Sector 62 Noida", "Electronic City", 28.6280, 77.3649),
            departureDate = "Today",
            departureTime = "08:05 PM",
            serviceType = ServiceType.CAB_XL,
            availableSeats = 4,
            vehicle = "Mahindra XUV700",
            plate = "DL1CAB9001",
            maxDetourKm = 3.5,
            status = "SCHEDULED",
            pricePerSeat = 115
        )
    )

    private val _offers = MutableStateFlow<List<RideOffer>>(initialOffers)
    val offers: StateFlow<List<RideOffer>> = _offers.asStateFlow()

    private val _activeBooking = MutableStateFlow<RideBooking?>(null)
    val activeBooking: StateFlow<RideBooking?> = _activeBooking.asStateFlow()

    // Parcel Bookings List
    private val initialParcels = mutableListOf(
        ParcelBooking(
            id = "pcl_101",
            senderId = "usr_prod_101",
            senderName = "Mohd Rehan",
            senderPhone = "+91 98765 43210",
            recipientName = "Karan Sharma",
            recipientPhone = "+91 91234 56789",
            pickupLocation = RideLocation("Pari Chowk", "Pari Chowk Metro, Greater Noida", 28.4744, 77.5040),
            deliveryLocation = RideLocation("Sector 62 Noida", "Tech Park Sector 62", 28.6280, 77.3649),
            category = ParcelCategory.DOCUMENTS,
            weightKg = 0.5,
            instructions = "Hand over to office security at Tower B",
            estimatedCost = 45,
            status = "IN_TRANSIT",
            createdAt = "Today, 08:15 AM"
        )
    )
    private val _parcelBookings = MutableStateFlow<List<ParcelBooking>>(initialParcels)
    val parcelBookings: StateFlow<List<ParcelBooking>> = _parcelBookings.asStateFlow()

    fun publishOffer(offer: RideOffer) {
        val updated = _offers.value.toMutableList()
        updated.add(0, offer)
        _offers.value = updated
    }

    fun createBooking(booking: RideBooking) {
        _activeBooking.value = booking
    }

    fun updateBookingState(state: RideState) {
        _activeBooking.value = _activeBooking.value?.copy(state = state)
    }

    fun updateDriverLocation(lat: Double, lng: Double, etaMin: Int) {
        _activeBooking.value = _activeBooking.value?.copy(
            driverCurrentLat = lat,
            driverCurrentLng = lng,
            driverEtaMinutes = etaMin
        )
    }

    fun clearActiveBooking() {
        _activeBooking.value = null
    }

    // Parcel actions
    fun createParcelBooking(booking: ParcelBooking) {
        val updated = _parcelBookings.value.toMutableList()
        updated.add(0, booking)
        _parcelBookings.value = updated
    }
}
