package com.ridemesh.app.ui.navigation

sealed class Screen(val route: String) {
    data object Splash : Screen("splash")
    data object Onboarding : Screen("onboarding")
    data object Auth : Screen("auth")
    
    // Passenger Flow (P-01 to P-12)
    data object PassengerHome : Screen("passenger_home")
    data object AvailableRides : Screen("available_rides")
    data object SmartShare : Screen("smart_share")
    data object PickupComparison : Screen("pickup_comparison")
    data object BookingConfirmation : Screen("booking_confirmation")
    data object ActiveRideTracking : Screen("active_ride_tracking")
    data object RideCompleted : Screen("ride_completed")
    
    // Captain Flow (D-01 to D-10)
    data object CaptainOnboarding : Screen("captain_onboarding")
    data object DriverDashboard : Screen("driver_dashboard") // Captain Home
    data object DriverCreateRide : Screen("driver_create_ride") // Offer a Ride
    data object DriverRequests : Screen("driver_requests")
    data object CaptainEarnings : Screen("captain_earnings")
    
    // Admin Flow (A-01 to A-03)
    data object AdminDashboard : Screen("admin_dashboard")
    data object AdminDocumentReview : Screen("admin_doc_review")
    data object AdminCityConfig : Screen("admin_city_config")
    
    // Shared Mobility & Profiles
    data object ParcelBooking : Screen("parcel_booking")
    data object Profile : Screen("profile")
    data object RideHistory : Screen("ride_history")
    data object RatingsReviews : Screen("ratings_reviews")
    data object HelpSupport : Screen("help_support")
    data object Payments : Screen("payments")
    data object ReferEarn : Screen("refer_earn")
    data object Notifications : Screen("notifications")
    data object Settings : Screen("settings")
    data object ResearchEvaluation : Screen("research_evaluation")
}
