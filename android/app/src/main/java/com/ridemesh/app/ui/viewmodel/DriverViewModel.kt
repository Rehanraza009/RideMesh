package com.ridemesh.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.ridemesh.app.data.model.*
import com.ridemesh.app.data.repository.AuthRepository
import com.ridemesh.app.data.repository.RideRepository
import com.ridemesh.app.domain.lifecycle.RideStateMachine
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * Driver Experience ViewModel
 * Manages ride publishing, incoming passenger requests, ride lifecycle execution, and earnings.
 */
class DriverViewModel : ViewModel() {

    private val _isOnline = MutableStateFlow(true)
    val isOnline: StateFlow<Boolean> = _isOnline.asStateFlow()

    val offers: StateFlow<List<RideOffer>> = RideRepository.offers
    val activeBooking: StateFlow<RideBooking?> = RideRepository.activeBooking

    // Incoming passenger request candidates for the driver to review
    private val _incomingRequests = MutableStateFlow<List<RideRequest>>(
        listOf(
            RideRequest(
                id = "req_101",
                passengerId = "usr_pass_1",
                passengerName = "Aman Gupta",
                origin = RideLocation("Alpha 1 Commercial", "Near City Park", 28.4820, 77.5110),
                destination = RideLocation("Sector 62 Metro", "Electronic City", 28.6280, 77.3649),
                departureTime = "08:35 AM",
                seatsRequested = 1,
                maxDetourKm = 1.8,
                status = RideState.REQUESTED
            ),
            RideRequest(
                id = "req_102",
                passengerId = "usr_pass_2",
                passengerName = "Sneha Roy",
                origin = RideLocation("Knowledge Park II", "KP II Metro Gate 2", 28.4610, 77.4985),
                destination = RideLocation("Sector 62 Noida", "Sector 62 Block B", 28.6280, 77.3649),
                departureTime = "08:40 AM",
                seatsRequested = 1,
                maxDetourKm = 2.0,
                status = RideState.REQUESTED
            )
        )
    )
    val incomingRequests: StateFlow<List<RideRequest>> = _incomingRequests.asStateFlow()

    private val _todayEarnings = MutableStateFlow(420)
    val todayEarnings: StateFlow<Int> = _todayEarnings.asStateFlow()

    private val _completedRidesCount = MutableStateFlow(3)
    val completedRidesCount: StateFlow<Int> = _completedRidesCount.asStateFlow()

    private val _statusMessage = MutableStateFlow<String?>(null)
    val statusMessage: StateFlow<String?> = _statusMessage.asStateFlow()

    fun toggleOnline(status: Boolean) {
        _isOnline.value = status
    }

    fun publishOffer(
        originName: String,
        destinationName: String,
        date: String = "Today",
        time: String,
        serviceType: ServiceType = ServiceType.CAB,
        seats: Int,
        pricePerSeat: Int,
        maxDetourKm: Double,
        onSuccess: () -> Unit
    ) {
        val user = AuthRepository.currentUser.value
        val offer = RideOffer(
            id = "offer_${System.currentTimeMillis()}",
            driverId = user?.uid ?: "drv_demo",
            driverName = user?.name ?: "Rahul Sharma",
            driverAvatar = "",
            driverRating = user?.rating ?: 4.85,
            origin = RideLocation(originName, "$originName, Greater Noida", 28.4744, 77.5040),
            destination = RideLocation(destinationName, "$destinationName, Noida", 28.6280, 77.3649),
            departureDate = date,
            departureTime = time,
            serviceType = serviceType,
            availableSeats = seats,
            vehicle = user?.vehicleModel ?: if (serviceType == ServiceType.BIKE) "Honda Activa" else "Hyundai Creta",
            plate = user?.vehiclePlate ?: "UP16AB1234",
            maxDetourKm = maxDetourKm,
            status = "SCHEDULED",
            pricePerSeat = pricePerSeat
        )

        RideRepository.publishOffer(offer)
        _statusMessage.value = "Carpool published successfully along corridor."
        onSuccess()
    }

    fun acceptRequest(request: RideRequest) {
        // Driver explicitly accepts passenger request
        val currentRequests = _incomingRequests.value.toMutableList()
        currentRequests.remove(request)
        _incomingRequests.value = currentRequests

        val booking = RideBooking(
            id = "bk_${System.currentTimeMillis()}",
            rideId = "offer_active",
            passengerId = request.passengerId,
            passengerName = request.passengerName,
            driverId = AuthRepository.currentUser.value?.uid ?: "drv_current",
            driverName = AuthRepository.currentUser.value?.name ?: "Rahul Sharma",
            destination = request.destination,
            seats = request.seatsRequested,
            totalFare = 65,
            state = RideState.CONFIRMED,
            driverCurrentLat = 28.4744,
            driverCurrentLng = 77.5040,
            driverEtaMinutes = 5
        )
        RideRepository.createBooking(booking)
        _statusMessage.value = "Accepted request from ${request.passengerName}. Ride confirmed!"
    }

    fun rejectRequest(request: RideRequest) {
        val currentRequests = _incomingRequests.value.toMutableList()
        currentRequests.remove(request)
        _incomingRequests.value = currentRequests
        _statusMessage.value = "Declined request from ${request.passengerName}."
    }

    fun transitionActiveRide(targetState: RideState) {
        val currentBooking = RideRepository.activeBooking.value ?: return
        val transition = RideStateMachine.transition(
            currentState = currentBooking.state,
            targetState = targetState,
            actor = UserRole.DRIVER,
            notes = "Driver advanced ride state to ${targetState.name}"
        )

        if (transition.isSuccess) {
            RideRepository.updateBookingState(targetState)
            if (targetState == RideState.COMPLETED) {
                _todayEarnings.value += currentBooking.totalFare
                _completedRidesCount.value += 1
                _statusMessage.value = "Ride completed! ₹${currentBooking.totalFare} added to wallet earnings."
            } else {
                _statusMessage.value = "Ride state updated to ${targetState.name}."
            }
        } else {
            _statusMessage.value = transition.rejectionReason
        }
    }
}
