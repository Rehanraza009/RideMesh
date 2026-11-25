package com.ridemesh.app.data.model

/**
 * Account Role strictly distinguishing Passenger, Captain (Driver), and Admin.
 */
enum class UserRole {
    PASSENGER,
    DRIVER, // Captain
    ADMIN;

    val displayTitle: String
        get() = when (this) {
            PASSENGER -> "Passenger"
            DRIVER -> "Captain"
            ADMIN -> "Admin"
        }
}

/**
 * Verification States for Indian Driver Compliance (Phase 7 & Figma Flow)
 */
enum class VerificationStatus(val label: String) {
    NOT_SUBMITTED("Not Submitted"),
    SUBMITTED("Submitted"),
    UNDER_REVIEW("Under Review"),
    VERIFIED("Verified"),
    REJECTED("Rejected"),
    RESUBMISSION_REQUIRED("Resubmission Required"),
    EXPIRED("Expired"),
    SUSPENDED("Suspended")
}

/**
 * Required Document Types for Captain Onboarding in India
 */
enum class DocumentType(val title: String) {
    DRIVING_LICENCE("Driving Licence (DL)"),
    REGISTRATION_CERTIFICATE("Registration Certificate (RC)"),
    INSURANCE("Vehicle Insurance"),
    PUC("Pollution Under Control (PUC)"),
    FITNESS_PERMIT("Fitness / Commercial Permit"),
    PROFILE_PHOTO("Profile Photograph")
}

/**
 * Indian Captain Submitted Document Entry
 */
data class CaptainDocument(
    val id: String = "",
    val type: DocumentType = DocumentType.DRIVING_LICENCE,
    val documentNumber: String = "",
    val expiryDate: String = "",
    val frontUrl: String = "",
    val backUrl: String = "",
    val status: VerificationStatus = VerificationStatus.NOT_SUBMITTED,
    val isUploaded: Boolean = false,
    val rejectionReason: String? = null,
    val verifiedAt: String? = null
)

/**
 * Indian Vehicle Catalogue for Onboarding
 */
data class VehicleCatalogueEntry(
    val category: String, // "Car", "Bike", "Auto"
    val manufacturer: String,
    val models: List<String>
)

object IndianVehicleCatalogue {
    val entries = listOf(
        // Cars
        VehicleCatalogueEntry("Car", "Maruti Suzuki", listOf("Swift", "Dzire", "WagonR", "Baleno", "Ertiga", "Brezza", "Ciaz")),
        VehicleCatalogueEntry("Car", "Hyundai", listOf("i20", "Grand i10", "Creta", "Venue", "Verna")),
        VehicleCatalogueEntry("Car", "Tata", listOf("Nexon", "Tiago", "Punch", "Altroz", "Harrier")),
        VehicleCatalogueEntry("Car", "Mahindra", listOf("XUV300", "Scorpio", "Bolero", "Thar")),
        VehicleCatalogueEntry("Car", "Toyota", listOf("Innova Crysta", "Glanza", "Urban Cruiser", "Fortuner")),
        VehicleCatalogueEntry("Car", "Honda", listOf("City", "Amaze")),
        // Bikes
        VehicleCatalogueEntry("Bike", "Hero", listOf("Splendor Plus", "HF Deluxe", "Glamour", "Xpulse 200")),
        VehicleCatalogueEntry("Bike", "Honda", listOf("Activa 6G", "Shine 125", "Dio", "Unicorn")),
        VehicleCatalogueEntry("Bike", "Bajaj", listOf("Pulsar 150", "Platina 100", "Pulsar NS200", "Avenger")),
        VehicleCatalogueEntry("Bike", "TVS", listOf("Jupiter", "Apache RTR 160", "Raider 125", "Sport")),
        VehicleCatalogueEntry("Bike", "Royal Enfield", listOf("Classic 350", "Hunter 350", "Bullet 350", "Meteor 350")),
        // Auto Rickshaws
        VehicleCatalogueEntry("Auto", "Bajaj", listOf("Compact 4S", "Maxima Z", "RE Auto")),
        VehicleCatalogueEntry("Auto", "Piaggio", listOf("Ape City", "Ape DX")),
        VehicleCatalogueEntry("Auto", "Mahindra", listOf("Treo Electric", "Alfa"))
    )

    val indianCities = listOf(
        "Greater Noida",
        "Noida",
        "Delhi NCR",
        "Gurugram",
        "Bengaluru",
        "Mumbai",
        "Pune",
        "Hyderabad",
        "Chennai",
        "Kolkata"
    )
}

/**
 * Full Driver Verification Application for Admin Review Queue
 */
data class CaptainVerificationApplication(
    val id: String = "app_101",
    val captainId: String = "drv_aman",
    val captainName: String = "Aman Verma",
    val phone: String = "+91 98765 09876",
    val operatingCity: String = "Greater Noida",
    val dob: String = "12 Feb 1998",
    val dlNumber: String = "UP16 20180012345",
    val dlValidTill: String = "24 Apr 2033",
    val vehicleCategory: String = "Car",
    val vehicleManufacturer: String = "Maruti Suzuki",
    val vehicleModel: String = "Swift",
    val vehiclePlate: String = "UP16AB1234",
    val vehicleColour: String = "White",
    val seatingCapacity: Int = 4,
    val dlStatus: VerificationStatus = VerificationStatus.VERIFIED,
    val rcStatus: VerificationStatus = VerificationStatus.VERIFIED,
    val insuranceStatus: VerificationStatus = VerificationStatus.UNDER_REVIEW,
    val pucStatus: VerificationStatus = VerificationStatus.UNDER_REVIEW,
    val overallStatus: VerificationStatus = VerificationStatus.UNDER_REVIEW,
    val progressPercent: Int = 80,
    val submissionDate: String = "Today",
    val rejectionReason: String? = null
)

/**
 * City Service Configuration for Admin
 */
data class CityServiceConfig(
    val city: String = "Greater Noida",
    val bikeEnabled: Boolean = true,
    val autoEnabled: Boolean = true,
    val cabGoEnabled: Boolean = true,
    val cabXlEnabled: Boolean = true,
    val baseFareBike: Int = 20,
    val baseFareAuto: Int = 30,
    val baseFareCabGo: Int = 50,
    val baseFareCabXl: Int = 80
)

/**
 * Payout Record for Captain Earnings
 */
data class PayoutRecord(
    val id: String = "",
    val amount: Int = 0,
    val date: String = "",
    val status: String = "Paid via UPI",
    val upiId: String = "aman@okhdfcbank",
    val tripCount: Int = 5
)

/**
 * Transport Service Category as requested in Figma:
 * - Bike: Quick individual travel (₹42 baseline)
 * - Auto: Economical auto-rickshaw (₹68 baseline)
 * - Cab Go: Standard comfortable 4-seater car (₹110 baseline)
 * - Cab XL: Spacious 6-seater vehicle with extra luggage capacity (₹165 baseline)
 */
enum class ServiceType(val displayName: String, val subtitle: String, val defaultSeats: Int) {
    BIKE("Bike", "Quick & budget-friendly solo ride", 1),
    AUTO("Auto", "Economical 3-wheeler auto", 2),
    CAB("Cab Go", "Standard comfortable 4-seater car", 3),
    CAB_XL("Cab XL", "Spacious 6-seater SUV for extra space", 5)
}

/**
 * Ride State Machine
 */
enum class RideState {
    DRAFT,
    REQUESTED,
    MATCH_AVAILABLE,
    CONFIRMED,
    DRIVER_EN_ROUTE,
    PICKED_UP,
    IN_PROGRESS,
    COMPLETED,
    CANCELLED,
    REJECTED,
    NO_MATCH
}

/**
 * Parcel Category for instant corridor courier deliveries
 */
enum class ParcelCategory(val label: String) {
    DOCUMENTS("Documents / Files"),
    FOOD_GROCERY("Food & Groceries"),
    SMALL_BOX("Small Box / Package (<5kg)"),
    LARGE_PACKAGE("Large Package (5-15kg)")
}

/**
 * Saved Place model (e.g., Home, Work, Favorites)
 */
data class SavedPlace(
    val id: String = "",
    val title: String = "",
    val address: String = "",
    val lat: Double = 28.4744,
    val lng: Double = 77.5040,
    val iconType: String = "home" // "home", "work", "favorite"
) {
    val location: RideLocation get() = RideLocation(title, address, lat, lng)
}

/**
 * User Review / Rating record
 */
data class ReviewItem(
    val id: String = "",
    val reviewerName: String = "",
    val rating: Double = 5.0,
    val comment: String = "",
    val date: String = ""
)

/**
 * Authenticated User Profile (Unified for Passenger, Captain & Admin)
 */
data class UserProfile(
    val uid: String = "",
    val name: String = "",
    val email: String = "",
    val phone: String = "+91 98765 43210",
    val role: UserRole = UserRole.PASSENGER,
    val avatarUrl: String = "",
    val rating: Double = 4.85,
    val totalRides: Int = 24,
    val walletBalance: Int = 250,
    val referralCode: String = "RMESH890",
    val vehicleCategory: String = "Car",
    val vehicleManufacturer: String = "Maruti Suzuki",
    val vehicleModel: String? = null,
    val vehiclePlate: String? = null,
    val vehicleColour: String = "White",
    val seatingCapacity: Int = 4,
    val isVerifiedDriver: Boolean = false,
    val verificationStatus: VerificationStatus = VerificationStatus.NOT_SUBMITTED,
    val dlNumber: String = "",
    val operatingCity: String = "Greater Noida",
    val emergencyContact: String = "+91 98765 09876",
    val todayEarnings: Int = 1280,
    val todayRidesCount: Int = 5,
    val totalKmDriven: Double = 42.6,
    val savedPlaces: List<SavedPlace> = listOf(
        SavedPlace("sp_home", "Home", "Pari Chowk, Greater Noida", 28.4744, 77.5040, "home"),
        SavedPlace("sp_work", "Work", "Sector 62 Institutional Area, Noida", 28.6280, 77.3649, "work"),
        SavedPlace("sp_recent1", "Jamia Millia Islamia", "Jamia Nagar, Okhla, New Delhi", 28.5616, 77.2802, "favorite"),
        SavedPlace("sp_recent2", "Botanical Garden", "Captain Shashi Kant Marg, Sector 38, Noida", 28.5644, 77.3344, "favorite")
    )
)

/**
 * Geographic Location Coordinates & Label
 */
data class RideLocation(
    val name: String = "",
    val address: String = "",
    val lat: Double = 28.4744,
    val lng: Double = 77.5040
)

/**
 * Driver Published Carpool Offer
 */
data class RideOffer(
    val id: String = "",
    val driverId: String = "",
    val driverName: String = "",
    val driverAvatar: String = "",
    val driverRating: Double = 4.8,
    val origin: RideLocation = RideLocation(),
    val destination: RideLocation = RideLocation(),
    val departureDate: String = "Today",
    val departureTime: String = "08:30 AM",
    val serviceType: ServiceType = ServiceType.CAB,
    val availableSeats: Int = 3,
    val vehicle: String = "Hyundai Creta",
    val plate: String = "UP16AB1234",
    val maxDetourKm: Double = 3.5,
    val status: String = "SCHEDULED",
    val pricePerSeat: Int = 65
)

/**
 * Passenger Ride Search / Request
 */
data class RideRequest(
    val id: String = "",
    val passengerId: String = "",
    val passengerName: String = "",
    val origin: RideLocation = RideLocation(),
    val destination: RideLocation = RideLocation(),
    val departureDate: String = "Today",
    val departureTime: String = "08:30 AM",
    val serviceType: ServiceType = ServiceType.CAB,
    val isRideNow: Boolean = true,
    val seatsRequested: Int = 1,
    val maxDetourKm: Double = 2.0,
    val filterPolicy: String = "best", // "best", "cheapest", "fastest", "closest"
    val status: RideState = RideState.REQUESTED
)

/**
 * Detailed Cost Breakdown (Transparent Operating Economic Model)
 */
data class CostBreakdown(
    val distanceKm: Double = 0.0,
    val durationMinutes: Int = 15,
    val baseFare: Int = 35,
    val energyOperatingCost: Int = 0,
    val tollShare: Int = 0,
    val platformFee: Int = 5,
    val totalFare: Int = 0,
    val driverEarnings: Int = 0,
    val soloCabComparison: Int = 0,
    val savingsPercent: Int = 0,
    val formulaExplanation: String = "",
    val isEstimate: Boolean = true
)

/**
 * Explainable Algorithm Match Output
 */
data class RideMatch(
    val offer: RideOffer,
    val compatibilityScore: Int,
    val routeOverlapPercent: Int,
    val timeMatchPercent: Int,
    val pickupFeasibilityPercent: Int,
    val capacityFitPercent: Int,
    val detourKm: Double,
    val estimatedWaitMinutes: Int,
    val costBreakdown: CostBreakdown,
    val explanation: String,
    val isFeasible: Boolean = true
)

/**
 * Dynamic Pickup Point Candidate Alternative
 */
data class PickupOption(
    val id: String,
    val name: String,
    val location: RideLocation,
    val walkMeters: Int,
    val walkMinutes: Int,
    val driverDetourKm: Double,
    val timeSavedMinutes: Int,
    val utilityScore: Int,
    val rationale: String,
    val isRecommended: Boolean = false
)

/**
 * Confirmed Active Ride Booking
 */
data class RideBooking(
    val id: String = "",
    val rideId: String = "",
    val passengerId: String = "",
    val passengerName: String = "",
    val driverId: String = "",
    val driverName: String = "",
    val serviceType: ServiceType = ServiceType.CAB,
    val pickupPoint: PickupOption? = null,
    val destination: RideLocation = RideLocation(),
    val seats: Int = 1,
    val totalFare: Int = 0,
    val state: RideState = RideState.CONFIRMED,
    val driverCurrentLat: Double = 28.4744,
    val driverCurrentLng: Double = 77.5040,
    val driverEtaMinutes: Int = 5
)

/**
 * Parcel Booking Request (Flow from Sketch)
 */
data class ParcelBooking(
    val id: String = "",
    val senderId: String = "",
    val senderName: String = "",
    val senderPhone: String = "",
    val recipientName: String = "",
    val recipientPhone: String = "",
    val pickupLocation: RideLocation = RideLocation(),
    val deliveryLocation: RideLocation = RideLocation(),
    val category: ParcelCategory = ParcelCategory.DOCUMENTS,
    val weightKg: Double = 1.0,
    val instructions: String = "",
    val estimatedCost: Int = 45,
    val status: String = "REQUESTED", // "REQUESTED", "COURIER_ASSIGNED", "IN_TRANSIT", "DELIVERED"
    val createdAt: String = "Just Now"
)

/**
 * Route Deviation Event Telemetry
 */
data class RouteDeviationEvent(
    val timestamp: String,
    val crossTrackMeters: Int,
    val thresholdMeters: Int = 500,
    val isDeviation: Boolean,
    val isRealGPS: Boolean,
    val message: String
)
