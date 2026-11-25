package com.ridemesh.app.data.repository

import com.ridemesh.app.data.model.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Authentication & Profile Repository
 * Manages authenticated user profiles, credentials, role authorization, and safe role transitions.
 * Supports Passenger, Captain (Driver), and Operations Admin roles.
 */
object AuthRepository {

    private val _currentUser = MutableStateFlow<UserProfile?>(
        UserProfile(
            uid = "usr_prod_101",
            name = "Mohd Rehan",
            email = "rehan@ridemesh.com",
            phone = "+91 98765 43210",
            role = UserRole.PASSENGER,
            rating = 4.9,
            totalRides = 24,
            vehicleModel = null,
            vehiclePlate = null,
            isVerifiedDriver = false,
            verificationStatus = VerificationStatus.NOT_SUBMITTED
        )
    )
    val currentUser: StateFlow<UserProfile?> = _currentUser.asStateFlow()

    fun login(email: String, role: UserRole, phone: String = "+91 98765 43210"): UserProfile {
        val user = when (role) {
            UserRole.DRIVER -> UserProfile(
                uid = "drv_aman",
                name = "Aman Verma",
                email = email,
                phone = if (phone.isNotBlank()) phone else "+91 98765 09876",
                role = UserRole.DRIVER,
                rating = 4.90,
                totalRides = 42,
                vehicleCategory = "Car",
                vehicleManufacturer = "Maruti Suzuki",
                vehicleModel = "Swift",
                vehiclePlate = "UP16AB1234",
                vehicleColour = "White",
                seatingCapacity = 4,
                isVerifiedDriver = true,
                verificationStatus = VerificationStatus.VERIFIED,
                dlNumber = "UP16 20180012345",
                operatingCity = "Greater Noida",
                todayEarnings = 1280,
                todayRidesCount = 5,
                totalKmDriven = 42.6
            )
            UserRole.ADMIN -> UserProfile(
                uid = "adm_ops_01",
                name = "Operations Admin",
                email = email.ifBlank { "admin@ridemesh.com" },
                phone = "+91 99999 88888",
                role = UserRole.ADMIN,
                rating = 5.0,
                totalRides = 0
            )
            UserRole.PASSENGER -> UserProfile(
                uid = "usr_rehan",
                name = "Mohd Rehan",
                email = email.ifBlank { "rehan@ridemesh.com" },
                phone = if (phone.isNotBlank()) phone else "+91 98765 43210",
                role = UserRole.PASSENGER,
                rating = 4.9,
                totalRides = 24
            )
        }
        _currentUser.value = user
        return user
    }

    fun submitCaptainOnboarding(
        name: String,
        phone: String,
        city: String,
        dob: String,
        dlNumber: String,
        vehicleCategory: String,
        manufacturer: String,
        model: String,
        plate: String,
        colour: String,
        seatingCapacity: Int
    ) {
        val current = _currentUser.value ?: return
        val updated = current.copy(
            name = name,
            phone = phone,
            operatingCity = city,
            dlNumber = dlNumber,
            vehicleCategory = vehicleCategory,
            vehicleManufacturer = manufacturer,
            vehicleModel = model,
            vehiclePlate = plate,
            vehicleColour = colour,
            seatingCapacity = seatingCapacity,
            verificationStatus = VerificationStatus.UNDER_REVIEW,
            isVerifiedDriver = false
        )
        _currentUser.value = updated

        // Push application to Admin Verification Queue
        AdminRepository.submitNewApplication(
            CaptainVerificationApplication(
                id = "app_${System.currentTimeMillis()}",
                captainId = current.uid,
                captainName = name,
                phone = phone,
                operatingCity = city,
                dob = dob,
                dlNumber = dlNumber,
                vehicleCategory = vehicleCategory,
                vehicleManufacturer = manufacturer,
                vehicleModel = model,
                vehiclePlate = plate,
                vehicleColour = colour,
                seatingCapacity = seatingCapacity,
                overallStatus = VerificationStatus.UNDER_REVIEW,
                progressPercent = 80,
                submissionDate = "Just Now"
            )
        )
    }

    fun setCaptainVerified(verified: Boolean) {
        val current = _currentUser.value ?: return
        _currentUser.value = current.copy(
            isVerifiedDriver = verified,
            verificationStatus = if (verified) VerificationStatus.VERIFIED else VerificationStatus.REJECTED
        )
    }

    fun updateProfile(
        name: String,
        phone: String,
        vehicleModel: String? = null,
        vehiclePlate: String? = null
    ) {
        val current = _currentUser.value ?: return
        _currentUser.value = current.copy(
            name = name.trim(),
            phone = phone.trim(),
            vehicleModel = vehicleModel?.trim(),
            vehiclePlate = vehiclePlate?.trim(),
            isVerifiedDriver = if (!vehiclePlate.isNullOrBlank()) true else current.isVerifiedDriver
        )
    }

    fun updateSavedPlaces(places: List<SavedPlace>) {
        val current = _currentUser.value ?: return
        _currentUser.value = current.copy(savedPlaces = places)
    }

    fun addSavedPlace(place: SavedPlace) {
        val current = _currentUser.value ?: return
        val updated = current.savedPlaces.filter { it.id != place.id } + place
        _currentUser.value = current.copy(savedPlaces = updated)
    }

    fun removeSavedPlace(placeId: String) {
        val current = _currentUser.value ?: return
        _currentUser.value = current.copy(savedPlaces = current.savedPlaces.filter { it.id != placeId })
    }

    /**
     * Safe role transition rule:
     * - Cannot switch if an active trip is currently in progress.
     */
    fun canSwitchRole(
        targetRole: UserRole,
        proposedModel: String? = null,
        proposedPlate: String? = null
    ): Pair<Boolean, String> {
        val currentBooking = RideRepository.activeBooking.value
        if (currentBooking != null &&
            currentBooking.state != RideState.COMPLETED &&
            currentBooking.state != RideState.CANCELLED
        ) {
            return false to "Cannot change account role while a ride is active (${currentBooking.state.name}). Complete or cancel current trip first."
        }

        val profile = _currentUser.value
        if (targetRole == UserRole.DRIVER) {
            val model = proposedModel ?: profile?.vehicleModel
            val plate = proposedPlate ?: profile?.vehiclePlate
            val hasVehicle = !model.isNullOrBlank() && !plate.isNullOrBlank()
            if (!hasVehicle) {
                return false to "Vehicle registration required: Please provide your vehicle model and license plate to activate Driver mode."
            }
        }
        return true to ""
    }

    fun logout() {
        _currentUser.value = null
    }

    fun switchRoleSafely(
        targetRole: UserRole,
        vehicleModel: String? = null,
        vehiclePlate: String? = null
    ): Pair<Boolean, String> {
        val (canSwitch, message) = canSwitchRole(targetRole, vehicleModel, vehiclePlate)
        if (!canSwitch) return false to message

        val current = _currentUser.value ?: return false to "User not signed in"
        _currentUser.value = current.copy(
            role = targetRole,
            vehicleModel = vehicleModel ?: current.vehicleModel,
            vehiclePlate = vehiclePlate ?: current.vehiclePlate,
            isVerifiedDriver = true
        )
        return true to "Switched role to ${targetRole.name}"
    }

    fun switchRole(targetRole: UserRole): Boolean {
        val (canSwitch, _) = canSwitchRole(targetRole)
        if (!canSwitch) return false

        val current = _currentUser.value ?: return false
        _currentUser.value = current.copy(role = targetRole)
        return true
    }
}
