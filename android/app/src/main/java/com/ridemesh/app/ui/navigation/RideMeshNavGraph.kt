package com.ridemesh.app.ui.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.navArgument
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.data.model.VerificationStatus
import com.ridemesh.app.ui.screens.*
import com.ridemesh.app.ui.viewmodel.AdminViewModel
import com.ridemesh.app.ui.viewmodel.AuthViewModel
import com.ridemesh.app.ui.viewmodel.DriverViewModel
import com.ridemesh.app.ui.viewmodel.EvaluationViewModel
import com.ridemesh.app.ui.viewmodel.PassengerViewModel

/**
 * RideMesh Master Navigation Graph
 * Connects Passenger Flow (P-01 to P-12), Captain Flow (D-01 to D-10), and Operations Admin Flow (A-01 to A-03)
 */
@Composable
fun RideMeshNavGraph(
    navController: NavHostController,
    authViewModel: AuthViewModel = viewModel(),
    passengerViewModel: PassengerViewModel = viewModel(),
    driverViewModel: DriverViewModel = viewModel(),
    adminViewModel: AdminViewModel = viewModel()
) {
    val currentUser by authViewModel.currentUser.collectAsState()
    val userRole = currentUser?.role ?: UserRole.PASSENGER

    NavHost(
        navController = navController,
        startDestination = Screen.Splash.route
    ) {
        // P-01: Splash Screen
        composable(Screen.Splash.route) {
            SplashScreen(
                onNavigateNext = {
                    navController.navigate(Screen.Auth.route) {
                        popUpTo(Screen.Splash.route) { inclusive = true }
                    }
                }
            )
        }

        composable(Screen.Onboarding.route) {
            OnboardingScreen(
                onRoleSelected = { role ->
                    authViewModel.selectRole(role)
                    navController.navigate(Screen.Auth.route)
                }
            )
        }

        // P-02: Login / Signup with Role Dispatching
        composable(Screen.Auth.route) {
            AuthScreen(
                authViewModel = authViewModel,
                onLoginSuccess = { role ->
                    val destination = when (role) {
                        UserRole.ADMIN -> Screen.AdminDashboard.route
                        UserRole.DRIVER -> {
                            val isVerified = currentUser?.isVerifiedDriver == true && currentUser?.verificationStatus == VerificationStatus.VERIFIED
                            if (isVerified) Screen.DriverDashboard.route else Screen.CaptainOnboarding.route
                        }
                        UserRole.PASSENGER -> Screen.PassengerHome.route
                    }
                    navController.navigate(destination) {
                        popUpTo(Screen.Auth.route) { inclusive = true }
                    }
                }
            )
        }

        // P-03: Passenger Home Screen (OSM Map)
        composable(Screen.PassengerHome.route) {
            PassengerHomeScreen(
                viewModel = passengerViewModel,
                onNavigateToRides = {
                    navController.navigate(Screen.SmartShare.route)
                },
                onNavigateToBottomBar = { route ->
                    navController.navigate(route) {
                        launchSingleTop = true
                    }
                },
                onNavigateToProfile = {
                    navController.navigate(Screen.Profile.route)
                }
            )
        }

        // P-07 / P-08: RideMesh SmartShare (Carpool Recommendation)
        composable(Screen.SmartShare.route) {
            SmartShareScreen(
                viewModel = passengerViewModel,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToPickup = {
                    navController.navigate(Screen.PickupComparison.route)
                },
                onNavigateToAllMatches = {
                    navController.navigate(Screen.AvailableRides.route)
                }
            )
        }

        // P-07 Alternative: All Available Matches
        composable(Screen.AvailableRides.route) {
            AvailableRidesScreen(
                viewModel = passengerViewModel,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToPickupComparison = {
                    navController.navigate(Screen.PickupComparison.route)
                }
            )
        }

        // P-09: Pickup Point Optimization
        composable(Screen.PickupComparison.route) {
            PickupComparisonScreen(
                viewModel = passengerViewModel,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToConfirmation = {
                    navController.navigate(Screen.BookingConfirmation.route)
                }
            )
        }

        // P-10: Fare Breakdown & Booking Confirmation
        composable(Screen.BookingConfirmation.route) {
            BookingConfirmationScreen(
                viewModel = passengerViewModel,
                onNavigateBack = { navController.popBackStack() },
                onChangePickup = { navController.popBackStack() },
                onConfirmed = {
                    navController.navigate(Screen.ActiveRideTracking.route) {
                        popUpTo(Screen.PassengerHome.route)
                    }
                }
            )
        }

        // P-11: Live Tracking
        composable(Screen.ActiveRideTracking.route) {
            ActiveRideTrackingScreen(
                viewModel = passengerViewModel,
                onNavigateBack = {
                    navController.navigate(Screen.RideCompleted.route) {
                        popUpTo(Screen.PassengerHome.route) { inclusive = true }
                    }
                }
            )
        }

        // P-12: Ride Completed & Rating Receipt
        composable(Screen.RideCompleted.route) {
            RideCompletedScreen(
                viewModel = passengerViewModel,
                onNavigateHome = {
                    navController.navigate(Screen.PassengerHome.route) {
                        popUpTo(Screen.PassengerHome.route) { inclusive = true }
                    }
                }
            )
        }

        // ==========================================
        // CAPTAIN (DRIVER) FLOW
        // ==========================================

        // D-01 to D-06: Captain Onboarding & Verification Wizard
        composable(Screen.CaptainOnboarding.route) {
            CaptainOnboardingScreen(
                onNavigateBack = {
                    navController.popBackStack()
                },
                onCompleteOnboarding = {
                    navController.navigate(Screen.DriverDashboard.route) {
                        popUpTo(Screen.CaptainOnboarding.route) { inclusive = true }
                    }
                }
            )
        }

        // D-07: Captain Home (Driver Dashboard)
        composable(Screen.DriverDashboard.route) {
            DriverDashboardScreen(
                viewModel = driverViewModel,
                onCreateRide = {
                    navController.navigate(Screen.DriverCreateRide.route)
                },
                onViewRequests = {
                    navController.navigate(Screen.DriverRequests.route)
                },
                onNavigateToBottomBar = { route ->
                    navController.navigate(route) {
                        launchSingleTop = true
                    }
                },
                onNavigateToProfile = {
                    navController.navigate(Screen.Profile.route)
                }
            )
        }

        // D-08: Offer a Ride
        composable(Screen.DriverCreateRide.route) {
            DriverCreateRideScreen(
                viewModel = driverViewModel,
                onNavigateBack = { navController.popBackStack() },
                onPublished = {
                    navController.popBackStack()
                }
            )
        }

        // D-07 Sub: Incoming Requests
        composable(Screen.DriverRequests.route) {
            DriverRequestsScreen(
                viewModel = driverViewModel,
                onNavigateBack = { navController.popBackStack() }
            )
        }

        // D-09: Captain Earnings & Payouts
        composable(Screen.CaptainEarnings.route) {
            CaptainEarningsScreen(
                viewModel = driverViewModel,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToBottomBar = { route ->
                    navController.navigate(route) {
                        launchSingleTop = true
                    }
                }
            )
        }

        // ==========================================
        // OPERATIONS ADMIN FLOW
        // ==========================================

        // A-01: Admin Operations Dashboard
        composable(Screen.AdminDashboard.route) {
            AdminDashboardScreen(
                viewModel = adminViewModel,
                onNavigateToReview = { appId ->
                    navController.navigate("${Screen.AdminDocumentReview.route}/$appId")
                },
                onNavigateToCityConfig = {
                    navController.navigate(Screen.AdminCityConfig.route)
                },
                onNavigateToBottomBar = { route ->
                    navController.navigate(route) {
                        launchSingleTop = true
                    }
                }
            )
        }

        // A-02: Document Review by Application ID
        composable(
            route = "${Screen.AdminDocumentReview.route}/{appId}",
            arguments = listOf(navArgument("appId") { type = NavType.StringType })
        ) { backStackEntry ->
            val appId = backStackEntry.arguments?.getString("appId") ?: ""
            AdminDocumentReviewScreen(
                applicationId = appId,
                viewModel = adminViewModel,
                onNavigateBack = { navController.popBackStack() }
            )
        }

        // A-03: City & Service Configuration
        composable(Screen.AdminCityConfig.route) {
            AdminCityConfigScreen(
                viewModel = adminViewModel,
                onNavigateBack = { navController.popBackStack() }
            )
        }

        // ==========================================
        // SHARED PROFILE & MODULES
        // ==========================================

        composable(Screen.ParcelBooking.route) {
            ParcelBookingScreen(
                viewModel = passengerViewModel,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToBottomBar = { route ->
                    navController.navigate(route) {
                        launchSingleTop = true
                    }
                }
            )
        }

        // 12. Passenger & Captain Profile Screen
        composable(Screen.Profile.route) {
            ProfileScreen(
                authViewModel = authViewModel,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToBottomBar = { route ->
                    navController.navigate(route) {
                        launchSingleTop = true
                    }
                },
                onNavigateToMyRides = {
                    navController.navigate(Screen.RideHistory.route)
                },
                onNavigateToEvaluation = {
                    navController.navigate(Screen.ResearchEvaluation.route)
                },
                onRoleChanged = { newRole ->
                    val destination = when (newRole) {
                        UserRole.ADMIN -> Screen.AdminDashboard.route
                        UserRole.DRIVER -> Screen.DriverDashboard.route
                        UserRole.PASSENGER -> Screen.PassengerHome.route
                    }
                    navController.navigate(destination) {
                        popUpTo(0) { inclusive = true }
                    }
                },
                onLogout = {
                    navController.navigate(Screen.Auth.route) {
                        popUpTo(0) { inclusive = true }
                    }
                }
            )
        }

        composable(Screen.RideHistory.route) {
            RideHistoryScreen(
                userRole = userRole,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToBottomBar = { route ->
                    navController.navigate(route) {
                        launchSingleTop = true
                    }
                }
            )
        }

        composable(Screen.ResearchEvaluation.route) {
            val evaluationViewModel: EvaluationViewModel = viewModel()
            ResearchEvaluationScreen(
                viewModel = evaluationViewModel,
                onNavigateBack = { navController.popBackStack() }
            )
        }
    }
}
