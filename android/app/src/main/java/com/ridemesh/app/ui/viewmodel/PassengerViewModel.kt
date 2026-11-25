package com.ridemesh.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.ridemesh.app.data.model.*
import com.ridemesh.app.data.repository.AuthRepository
import com.ridemesh.app.data.repository.RideRepository
import com.ridemesh.app.domain.cost.CostCalculator
import com.ridemesh.app.domain.deviation.RouteDeviationMonitor
import com.ridemesh.app.domain.geo.OsmGeocodingService
import com.ridemesh.app.domain.geo.OsmRoutingService
import com.ridemesh.app.domain.geo.RouteResult
import com.ridemesh.app.domain.lifecycle.RideStateMachine
import com.ridemesh.app.domain.matching.MatchingEngine
import com.ridemesh.app.domain.pickup.PickupOptimizer
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.util.Calendar

/**
 * Passenger Experience ViewModel
 * Manages map-first search, service type selection (Bike, Auto, Cab, Cab XL),
 * Ride Now vs Schedule timing, parcel bookings, candidate ranking, and active tracking.
 */
class PassengerViewModel : ViewModel() {

    // Origin & Destination State
    private val _origin = MutableStateFlow(
        RideLocation("Pari Chowk", "Pari Chowk Metro (Gate 1), Greater Noida", 28.4744, 77.5040)
    )
    val origin: StateFlow<RideLocation> = _origin.asStateFlow()

    private val _destination = MutableStateFlow(
        RideLocation("", "", 0.0, 0.0)
    )
    val destination: StateFlow<RideLocation> = _destination.asStateFlow()

    // Transport Service Selection (Bike, Auto, Cab, Cab XL)
    private val _selectedServiceType = MutableStateFlow(ServiceType.CAB)
    val selectedServiceType: StateFlow<ServiceType> = _selectedServiceType.asStateFlow()

    // Booking Timing (Ride Now vs Schedule)
    private val _isRideNow = MutableStateFlow(true)
    val isRideNow: StateFlow<Boolean> = _isRideNow.asStateFlow()

    private val _departureDate = MutableStateFlow("Today")
    val departureDate: StateFlow<String> = _departureDate.asStateFlow()

    private val _departureTime = MutableStateFlow("08:30 AM")
    val departureTime: StateFlow<String> = _departureTime.asStateFlow()

    private val _seatsRequested = MutableStateFlow(1)
    val seatsRequested: StateFlow<Int> = _seatsRequested.asStateFlow()

    private val _selectedPreferences = MutableStateFlow<Set<String>>(emptySet())
    val selectedPreferences: StateFlow<Set<String>> = _selectedPreferences.asStateFlow()

    private val _filterPolicy = MutableStateFlow("best") // "best", "cheapest", "fastest", "closest"
    val filterPolicy: StateFlow<String> = _filterPolicy.asStateFlow()

    // Matching Results State
    private val _availableMatches = MutableStateFlow<List<RideMatch>>(emptyList())
    val availableMatches: StateFlow<List<RideMatch>> = _availableMatches.asStateFlow()

    private val _isSearching = MutableStateFlow(false)
    val isSearching: StateFlow<Boolean> = _isSearching.asStateFlow()

    private val _searchMessage = MutableStateFlow<String?>(null)
    val searchMessage: StateFlow<String?> = _searchMessage.asStateFlow()

    private val _timeValidationError = MutableStateFlow<String?>(null)
    val timeValidationError: StateFlow<String?> = _timeValidationError.asStateFlow()

    // Selected Match & Pickup Point State
    private val _selectedMatch = MutableStateFlow<RideMatch?>(null)
    val selectedMatch: StateFlow<RideMatch?> = _selectedMatch.asStateFlow()

    private val _pickupOptions = MutableStateFlow<List<PickupOption>>(emptyList())
    val pickupOptions: StateFlow<List<PickupOption>> = _pickupOptions.asStateFlow()

    private val _selectedPickup = MutableStateFlow<PickupOption?>(null)
    val selectedPickup: StateFlow<PickupOption?> = _selectedPickup.asStateFlow()

    // Active Booking & Live Telemetry
    val activeBooking: StateFlow<RideBooking?> = RideRepository.activeBooking
    val parcelBookings: StateFlow<List<ParcelBooking>> = RideRepository.parcelBookings

    private val _latestDeviation = MutableStateFlow<RouteDeviationEvent?>(null)
    val latestDeviation: StateFlow<RouteDeviationEvent?> = _latestDeviation.asStateFlow()

    // Active OpenStreetMap Calculated Road Route
    private val _activeRouteResult = MutableStateFlow<RouteResult?>(null)
    val activeRouteResult: StateFlow<RouteResult?> = _activeRouteResult.asStateFlow()

    private var simulationJob: Job? = null
    private var routeJob: Job? = null
    private var searchJob: Job? = null

    init {
        refreshRoute()
    }

    fun setOrigin(location: RideLocation) {
        _origin.value = location
        _availableMatches.value = emptyList()
        _selectedMatch.value = null
        _selectedPickup.value = null
        _searchMessage.value = null
        refreshRoute()
    }

    fun setDestination(location: RideLocation) {
        _destination.value = location
        _availableMatches.value = emptyList()
        _selectedMatch.value = null
        _selectedPickup.value = null
        _searchMessage.value = null
        refreshRoute()
    }

    private fun refreshRoute() {
        routeJob?.cancel()
        if (isRouteConfigured()) {
            routeJob = viewModelScope.launch {
                val route = OsmRoutingService.calculateRoute(_origin.value, _destination.value)
                _activeRouteResult.value = route
            }
        } else {
            _activeRouteResult.value = null
        }
    }

    /**
     * Search places with OpenStreetMap Photon geocoder and 300ms fair-use debounce.
     */
    fun searchOsmPlaces(query: String, onResults: (List<RideLocation>) -> Unit) {
        searchJob?.cancel()
        searchJob = viewModelScope.launch {
            delay(300)
            val biasLat = if (_origin.value.lat != 0.0) _origin.value.lat else 28.5355
            val biasLng = if (_origin.value.lng != 0.0) _origin.value.lng else 77.3910
            val results = OsmGeocodingService.searchPlaces(query, biasLat, biasLng)
            onResults(results)
        }
    }

    fun isRouteConfigured(): Boolean {
        return _origin.value.name.isNotBlank() &&
                _destination.value.name.isNotBlank() &&
                !_origin.value.name.equals(_destination.value.name, ignoreCase = true)
    }

    fun setServiceType(serviceType: ServiceType) {
        _selectedServiceType.value = serviceType
        // Automatically default seat limit to category max
        if (_seatsRequested.value > serviceType.defaultSeats) {
            _seatsRequested.value = serviceType.defaultSeats
        }
    }

    fun setIsRideNow(isNow: Boolean) {
        _isRideNow.value = isNow
        if (isNow) {
            _departureDate.value = "Today"
            val cal = Calendar.getInstance()
            val hour = cal.get(Calendar.HOUR)
            val min = cal.get(Calendar.MINUTE)
            val ampm = if (cal.get(Calendar.AM_PM) == Calendar.AM) "AM" else "PM"
            _departureTime.value = String.format("%02d:%02d %s", if (hour == 0) 12 else hour, min, ampm)
            _timeValidationError.value = null
        }
    }

    fun setDepartureDate(date: String) {
        _departureDate.value = date
        validateSelectedTime(_departureTime.value, date)
    }

    fun setDepartureTime(time: String) {
        _departureTime.value = time
        validateSelectedTime(time, _departureDate.value)
    }

    fun setSeatsRequested(seats: Int) {
        val maxAllowed = _selectedServiceType.value.defaultSeats
        _seatsRequested.value = seats.coerceIn(1, maxAllowed)
    }

    fun togglePreference(preference: String) {
        val current = _selectedPreferences.value.toMutableSet()
        if (current.contains(preference)) {
            current.remove(preference)
        } else {
            current.add(preference)
        }
        _selectedPreferences.value = current
    }

    fun setFilterPolicy(policy: String) {
        _filterPolicy.value = policy
        if (_availableMatches.value.isNotEmpty()) {
            val request = buildRequest()
            val ranked = MatchingEngine.rankCandidates(RideRepository.offers.value, request)
            _availableMatches.value = ranked
        }
    }

    fun getEstimatedDistanceKm(): Double {
        val route = _activeRouteResult.value
        if (route != null && route.totalDistanceKm > 0.0) {
            return route.totalDistanceKm
        }
        if (!isRouteConfigured()) return 0.0
        return maxOf(1.0, MatchingEngine.haversineDistanceKm(
            _origin.value.lat, _origin.value.lng,
            _destination.value.lat, _destination.value.lng
        ) * 1.32)
    }

    fun getEstimatedDurationMinutes(): Int {
        val route = _activeRouteResult.value
        if (route != null && route.estimatedDurationMinutes > 0) {
            return route.estimatedDurationMinutes
        }
        if (!isRouteConfigured()) return 0
        val distance = getEstimatedDistanceKm()
        return (distance / 35.0 * 60.0).toInt() + 4
    }

    fun getEstimatedFareForService(serviceType: ServiceType): Int {
        if (!isRouteConfigured()) return 0
        val distance = getEstimatedDistanceKm()
        val cost = CostCalculator.calculateFare(
            distanceKm = distance,
            passengerCount = _seatsRequested.value,
            totalVehicleOccupancy = serviceType.defaultSeats,
            serviceType = serviceType
        )
        return cost.totalFare
    }

    fun getAvailableDriverCountForService(serviceType: ServiceType): Int {
        val request = buildRequest().copy(serviceType = serviceType)
        val allOffers = RideRepository.offers.value
        return allOffers.count { MatchingEngine.evaluateFeasibility(it, request).first }
    }

    fun validateSelectedTime(timeStr: String, dateStr: String): Boolean {
        if (_isRideNow.value) {
            _timeValidationError.value = null
            return true
        }

        if (dateStr == "Today") {
            val cal = Calendar.getInstance()
            val nowMinutes = (cal.get(Calendar.HOUR_OF_DAY) * 60) + cal.get(Calendar.MINUTE)
            val selectedMinutes = MatchingEngine.parseTimeToMinutes(timeStr)

            if (selectedMinutes < nowMinutes - 5) {
                _timeValidationError.value = "Selected time has already passed for Today. Please select an upcoming departure."
                return false
            }
        }
        _timeValidationError.value = null
        return true
    }

    private fun buildRequest(): RideRequest {
        val user = AuthRepository.currentUser.value
        return RideRequest(
            id = "req_${System.currentTimeMillis()}",
            passengerId = user?.uid ?: "usr_pass",
            passengerName = user?.name ?: "Mohd Rehan",
            origin = _origin.value,
            destination = _destination.value,
            departureDate = _departureDate.value,
            departureTime = _departureTime.value,
            serviceType = _selectedServiceType.value,
            isRideNow = _isRideNow.value,
            seatsRequested = _seatsRequested.value,
            filterPolicy = _filterPolicy.value
        )
    }

    fun searchRides(onSuccess: (() -> Unit)? = null) {
        if (_origin.value.name.isBlank() || _destination.value.name.isBlank()) {
            _searchMessage.value = "Please select both pickup and destination."
            return
        }

        // Prevent invalid request where pickup and destination are the same
        if (_origin.value.name.equals(_destination.value.name, ignoreCase = true) ||
            (_origin.value.lat == _destination.value.lat && _origin.value.lng == _destination.value.lng)
        ) {
            _searchMessage.value = "Pickup and destination cannot be identical. Please select a valid destination."
            return
        }

        if (!validateSelectedTime(_departureTime.value, _departureDate.value)) {
            _searchMessage.value = _timeValidationError.value
            return
        }

        viewModelScope.launch {
            _isSearching.value = true
            _searchMessage.value = null
            delay(300)

            val request = buildRequest()
            val allOffers = RideRepository.offers.value
            val ranked = MatchingEngine.rankCandidates(allOffers, request)

            _availableMatches.value = ranked
            _isSearching.value = false

            if (ranked.isEmpty()) {
                _searchMessage.value = "No ${request.serviceType.displayName} rides currently match around ${request.departureTime}. Try selecting another vehicle or time."
            } else {
                _searchMessage.value = "Found ${ranked.size} verified ${request.serviceType.displayName} ride(s)."
                onSuccess?.invoke()
            }
        }
    }

    fun selectMatch(match: RideMatch) {
        _selectedMatch.value = match
        val options = PickupOptimizer.optimizePickupPoints(
            passengerOrigin = _origin.value,
            driverOrigin = match.offer.origin
        )
        _pickupOptions.value = options
        val recommended = options.firstOrNull { it.isRecommended } ?: options.firstOrNull()
        _selectedPickup.value = recommended
    }

    fun selectPickup(option: PickupOption) {
        _selectedPickup.value = option
    }

    fun confirmBooking(onSuccess: () -> Unit) {
        val match = _selectedMatch.value ?: return
        val pickup = _selectedPickup.value ?: return
        val user = AuthRepository.currentUser.value

        if (match.offer.availableSeats < _seatsRequested.value) {
            _searchMessage.value = "Seat no longer available. Please select another driver."
            return
        }

        val transition = RideStateMachine.transition(
            currentState = RideState.MATCH_AVAILABLE,
            targetState = RideState.CONFIRMED,
            actor = UserRole.PASSENGER,
            notes = "Passenger explicitly confirmed booking with ${match.offer.driverName}"
        )

        if (!transition.isSuccess) {
            _searchMessage.value = transition.rejectionReason
            return
        }

        val booking = RideBooking(
            id = "bk_${System.currentTimeMillis()}",
            rideId = match.offer.id,
            passengerId = user?.uid ?: "usr_pass",
            passengerName = user?.name ?: "Mohd Rehan",
            driverId = match.offer.driverId,
            driverName = match.offer.driverName,
            serviceType = _selectedServiceType.value,
            pickupPoint = pickup,
            destination = _destination.value,
            seats = _seatsRequested.value,
            totalFare = match.costBreakdown.totalFare,
            state = RideState.CONFIRMED,
            driverCurrentLat = match.offer.origin.lat,
            driverCurrentLng = match.offer.origin.lng,
            driverEtaMinutes = 5
        )

        RideRepository.createBooking(booking)
        startTelemetryMonitoring(booking)
        onSuccess()
    }

    // Parcel Booking Submission
    fun submitParcelBooking(
        recipientName: String,
        recipientPhone: String,
        category: ParcelCategory,
        weightKg: Double,
        instructions: String,
        onSuccess: () -> Unit
    ) {
        val user = AuthRepository.currentUser.value
        val distance = maxOf(3.0, MatchingEngine.haversineDistanceKm(
            _origin.value.lat, _origin.value.lng,
            _destination.value.lat, _destination.value.lng
        ) * 1.35)

        val cost = CostCalculator.calculateParcelCost(distance, category, weightKg)

        val parcel = ParcelBooking(
            id = "pcl_${System.currentTimeMillis()}",
            senderId = user?.uid ?: "usr_prod_101",
            senderName = user?.name ?: "Mohd Rehan",
            senderPhone = user?.phone ?: "+91 98765 43210",
            recipientName = recipientName.trim(),
            recipientPhone = recipientPhone.trim(),
            pickupLocation = _origin.value,
            deliveryLocation = _destination.value,
            category = category,
            weightKg = weightKg,
            instructions = instructions.trim(),
            estimatedCost = cost,
            status = "REQUESTED",
            createdAt = "Just Now"
        )

        RideRepository.createParcelBooking(parcel)
        onSuccess()
    }

    private fun startTelemetryMonitoring(booking: RideBooking) {
        simulationJob?.cancel()
        simulationJob = viewModelScope.launch {
            val pickupLat = booking.pickupPoint?.location?.lat ?: 28.4744
            val pickupLng = booking.pickupPoint?.location?.lng ?: 77.5040

            var currentLat = booking.driverCurrentLat
            var currentLng = booking.driverCurrentLng
            var eta = booking.driverEtaMinutes

            while (eta > 0) {
                delay(3000)
                eta = (eta - 1).coerceAtLeast(1)
                currentLat += (pickupLat - currentLat) * 0.25
                currentLng += (pickupLng - currentLng) * 0.25

                RideRepository.updateDriverLocation(currentLat, currentLng, eta)

                val deviation = RouteDeviationMonitor.checkCurrentPoint(
                    lat = currentLat,
                    lng = currentLng,
                    isRealGps = false
                )
                _latestDeviation.value = deviation
            }
        }
    }

    fun completeRide() {
        simulationJob?.cancel()
        val current = RideRepository.activeBooking.value?.state ?: RideState.IN_PROGRESS
        RideStateMachine.transition(
            currentState = current,
            targetState = RideState.COMPLETED,
            actor = UserRole.PASSENGER,
            notes = "Ride marked completed by passenger with OTP confirmation."
        )
        RideRepository.updateBookingState(RideState.COMPLETED)
    }

    fun cancelRide(reason: String) {
        simulationJob?.cancel()
        val current = RideRepository.activeBooking.value?.state ?: RideState.CONFIRMED
        RideStateMachine.transition(
            currentState = current,
            targetState = RideState.CANCELLED,
            actor = UserRole.PASSENGER,
            notes = reason
        )
        RideRepository.updateBookingState(RideState.CANCELLED)
    }

    override fun onCleared() {
        super.onCleared()
        simulationJob?.cancel()
    }
}
