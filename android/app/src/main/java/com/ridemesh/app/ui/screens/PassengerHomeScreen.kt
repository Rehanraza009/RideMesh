package com.ridemesh.app.ui.screens

import android.app.TimePickerDialog
import androidx.compose.animation.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.RideLocation
import com.ridemesh.app.data.model.SavedPlace
import com.ridemesh.app.data.model.ServiceType
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.domain.geo.OsmGeocodingService
import com.ridemesh.app.ui.components.MapContainer
import com.ridemesh.app.ui.components.RideMeshBottomBar
import com.ridemesh.app.ui.components.RideMeshLogo
import com.ridemesh.app.ui.navigation.Screen
import com.ridemesh.app.ui.theme.*
import com.ridemesh.app.ui.viewmodel.PassengerViewModel
import java.util.Calendar

/**
 * Passenger Home Screen - Complete Map-First Mobility Experience
 * Follows usability reference of Rapido & Uber while maintaining original RideMesh identity.
 * Supports:
 * 1. Idle Map View with floating search bar & saved places
 * 2. Dedicated Search & Autocomplete Overlay (Screenshot 3)
 * 3. Route Selected & Vehicle Options Bottom Sheet (Screenshot 5)
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PassengerHomeScreen(
    viewModel: PassengerViewModel,
    onNavigateToRides: () -> Unit,
    onNavigateToBottomBar: (String) -> Unit,
    onNavigateToProfile: () -> Unit
) {
    val origin by viewModel.origin.collectAsState()
    val destination by viewModel.destination.collectAsState()
    val selectedServiceType by viewModel.selectedServiceType.collectAsState()
    val isRideNow by viewModel.isRideNow.collectAsState()
    val departureDate by viewModel.departureDate.collectAsState()
    val departureTime by viewModel.departureTime.collectAsState()
    val isSearching by viewModel.isSearching.collectAsState()
    val searchMessage by viewModel.searchMessage.collectAsState()
    val timeValidationError by viewModel.timeValidationError.collectAsState()

    var showSearchOverlay by remember { mutableStateOf(false) }
    var activeSearchFieldIsPickup by remember { mutableStateOf(false) }
    var recenterTrigger by remember { mutableIntStateOf(0) }
    var selectedPaymentMethod by remember { mutableStateOf("Cash") }

    val context = LocalContext.current
    val isRouteValid = viewModel.isRouteConfigured()
    val routeDistanceKm = viewModel.getEstimatedDistanceKm()
    val routeDurationMin = viewModel.getEstimatedDurationMinutes()

    val savedPlaces = listOf(
        SavedPlace("1", "Home", "Pari Chowk, Greater Noida", 28.4744, 77.5040, "home"),
        SavedPlace("2", "Work", "Sector 62 Institutional Area, Noida", 28.6280, 77.3649, "work"),
        SavedPlace("3", "Metro", "KP II Metro Station", 28.4610, 77.4985, "favorite")
    )

    Scaffold(
        bottomBar = {
            // Only show bottom navigation when not in full-screen search mode
            if (!showSearchOverlay) {
                RideMeshBottomBar(
                    currentRoute = Screen.PassengerHome.route,
                    userRole = UserRole.PASSENGER,
                    onNavigate = onNavigateToBottomBar
                )
            }
        }
    ) { paddingValues ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
        ) {
            // 1. Google Map (Centerpiece & Always Visible)
            MapContainer(
                modifier = Modifier.fillMaxSize(),
                currentLat = origin.lat,
                currentLng = origin.lng,
                originLat = origin.lat,
                originLng = origin.lng,
                destLat = destination.lat,
                destLng = destination.lng,
                recenterTrigger = recenterTrigger
            )

            // 2. Map Overlays (State-Dependent)
            if (!showSearchOverlay) {
                if (!isRouteValid) {
                    // ==========================================
                    // STATE A: IDLE / DESTINATION SEARCH STATE (Screenshot 4)
                    // ==========================================

                    // Top Floating Header: Logo, Tagline, Profile Circle
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        shape = RoundedCornerShape(16.dp),
                        color = Color.White.copy(alpha = 0.96f),
                        shadowElevation = 3.dp
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                RideMeshLogo(size = 32.dp)
                                Spacer(modifier = Modifier.width(10.dp))
                                Column {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            text = "RideMesh",
                                            fontSize = 16.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = NavyDark
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = "• Greater Noida",
                                            fontSize = 11.sp,
                                            color = Color(0xFF64748B)
                                        )
                                    }
                                    Text(
                                        text = "Move Smarter.",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = ElectricBlue
                                    )
                                }
                            }

                            // Profile Circle Icon Button
                            Surface(
                                shape = CircleShape,
                                color = Color(0xFFF1F5F9),
                                modifier = Modifier
                                    .size(36.dp)
                                    .clickable { onNavigateToProfile() }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(Icons.Default.Person, contentDescription = "Profile", tint = NavyDark, modifier = Modifier.size(20.dp))
                                }
                            }
                        }
                    }

                    // Recenter Button & Floating Idle Bottom Card
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.BottomCenter)
                            .navigationBarsPadding(),
                        horizontalAlignment = Alignment.End
                    ) {
                        FloatingActionButton(
                            onClick = {
                                recenterTrigger++
                                viewModel.setOrigin(
                                    RideLocation("Current Location", "Pari Chowk Corridor, Greater Noida", 28.4744, 77.5040)
                                )
                            },
                            modifier = Modifier
                                .padding(end = 16.dp, bottom = 12.dp)
                                .size(44.dp),
                            containerColor = Color.White,
                            contentColor = ElectricBlue,
                            elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 4.dp)
                        ) {
                            Icon(Icons.Default.MyLocation, contentDescription = "Current Location", modifier = Modifier.size(20.dp))
                        }

                        // Compact Bottom Sheet for Location Search
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 10.dp, vertical = 4.dp),
                            shape = RoundedCornerShape(22.dp),
                            color = Color.White,
                            shadowElevation = 8.dp
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(16.dp)
                            ) {
                                // Centered Drag Handle
                                Box(
                                    modifier = Modifier
                                        .width(36.dp)
                                        .height(4.dp)
                                        .background(Color(0xFFCBD5E1), RoundedCornerShape(2.dp))
                                        .align(Alignment.CenterHorizontally)
                                )

                                Spacer(modifier = Modifier.height(12.dp))

                                // Prominent Rapido-Style "Where do you want to go?" Search Bar (Screenshot 4)
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            activeSearchFieldIsPickup = false
                                            showSearchOverlay = true
                                        },
                                    shape = RoundedCornerShape(30.dp),
                                    color = Color.White,
                                    border = BorderStroke(1.5.dp, Color(0xFFE2E8F0)),
                                    shadowElevation = 2.dp
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 13.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(Icons.Default.Search, contentDescription = null, tint = NavyDark, modifier = Modifier.size(20.dp))
                                        Spacer(modifier = Modifier.width(12.dp))
                                        Text(
                                            text = "Where do you want to go?",
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = NavyDark
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(14.dp))

                                // Quick Saved Places Chips (Rapido Style)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(20.dp),
                                        color = Color(0xFFEFF6FF),
                                        modifier = Modifier.clickable {
                                            viewModel.setOrigin(
                                                RideLocation("Current Location", "Pari Chowk Metro, Gr Noida", 28.4744, 77.5040)
                                            )
                                        }
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Icon(Icons.Default.MyLocation, contentDescription = null, tint = ElectricBlue, modifier = Modifier.size(14.dp))
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text("Current Location", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ElectricBlue)
                                        }
                                    }

                                    savedPlaces.forEach { place ->
                                        Surface(
                                            shape = RoundedCornerShape(20.dp),
                                            color = Color(0xFFF1F5F9),
                                            modifier = Modifier.clickable {
                                                viewModel.setDestination(place.location)
                                            }
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Icon(
                                                    if (place.iconType == "home") Icons.Default.Home else Icons.Default.Work,
                                                    contentDescription = null,
                                                    tint = Color(0xFF64748B),
                                                    modifier = Modifier.size(14.dp)
                                                )
                                                Spacer(modifier = Modifier.width(6.dp))
                                                Text(place.title, fontSize = 12.sp, fontWeight = FontWeight.Medium, color = NavyDark)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    // ==========================================
                    // STATE B: ROUTE SELECTED & SERVICE OPTIONS (Screenshot 5)
                    // ==========================================

                    // Top Floating Route Pills (Pickup & Drop with Edit pencil)
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(horizontal = 14.dp, vertical = 6.dp),
                        shape = RoundedCornerShape(16.dp),
                        color = Color.White.copy(alpha = 0.96f),
                        shadowElevation = 3.dp
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 8.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            IconButton(onClick = {
                                viewModel.setDestination(RideLocation("", "", 0.0, 0.0))
                            }) {
                                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = NavyDark)
                            }

                            Column(modifier = Modifier.weight(1f)) {
                                // Pickup pill
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            activeSearchFieldIsPickup = true
                                            showSearchOverlay = true
                                        },
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(8.dp)
                                            .clip(CircleShape)
                                            .background(TealGreen)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = origin.name,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = NavyDark,
                                        maxLines = 1,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Icon(Icons.Default.Edit, contentDescription = "Edit Pickup", tint = Color(0xFF94A3B8), modifier = Modifier.size(14.dp))
                                }

                                Spacer(modifier = Modifier.height(4.dp))

                                // Drop pill
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            activeSearchFieldIsPickup = false
                                            showSearchOverlay = true
                                        },
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(8.dp)
                                            .clip(CircleShape)
                                            .background(Color(0xFFEA580C))
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = destination.name,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = NavyDark,
                                        maxLines = 1,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Icon(Icons.Default.Edit, contentDescription = "Edit Drop", tint = Color(0xFF94A3B8), modifier = Modifier.size(14.dp))
                                }
                            }
                        }
                    }

                    // Recenter FAB & Complete Ride Options Bottom Sheet
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.BottomCenter)
                            .navigationBarsPadding(),
                        horizontalAlignment = Alignment.End
                    ) {
                        FloatingActionButton(
                            onClick = {
                                recenterTrigger++
                            },
                            modifier = Modifier
                                .padding(end = 16.dp, bottom = 8.dp)
                                .size(44.dp),
                            containerColor = Color.White,
                            contentColor = ElectricBlue,
                            elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 4.dp)
                        ) {
                            Icon(Icons.Default.MyLocation, contentDescription = "Recenter", modifier = Modifier.size(20.dp))
                        }

                        // Bottom Sheet Container
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
                            color = Color.White,
                            shadowElevation = 10.dp
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 480.dp)
                                    .verticalScroll(rememberScrollState())
                                    .padding(14.dp)
                            ) {
                                // Drag Handle
                                Box(
                                    modifier = Modifier
                                        .width(36.dp)
                                        .height(4.dp)
                                        .background(Color(0xFFCBD5E1), RoundedCornerShape(2.dp))
                                        .align(Alignment.CenterHorizontally)
                                )

                                Spacer(modifier = Modifier.height(10.dp))

                                // Green Savings Strip (Screenshot 5)
                                Surface(
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(8.dp),
                                    color = Color(0xFFECFDF5)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(Icons.Default.Savings, contentDescription = null, tint = TealGreen, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = "You save up to 60% with RideMesh corridor carpool! (${kotlin.math.round(routeDistanceKm * 10.0) / 10.0} km • ~${routeDurationMin}m)",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFF065F46)
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(10.dp))

                                // Ride Now vs Schedule Toggle (Enforced before services)
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    // Ride Now
                                    Surface(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clickable { viewModel.setIsRideNow(true) },
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (isRideNow) Color(0xFFEFF6FF) else Color(0xFFF8FAFC),
                                        border = BorderStroke(if (isRideNow) 1.5.dp else 1.dp, if (isRideNow) ElectricBlue else Color(0xFFE2E8F0))
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            RadioButton(
                                                selected = isRideNow,
                                                onClick = { viewModel.setIsRideNow(true) },
                                                colors = RadioButtonDefaults.colors(selectedColor = ElectricBlue),
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text("Ride Now", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                                        }
                                    }

                                    // Schedule
                                    Surface(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clickable { viewModel.setIsRideNow(false) },
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (!isRideNow) Color(0xFFEFF6FF) else Color(0xFFF8FAFC),
                                        border = BorderStroke(if (!isRideNow) 1.5.dp else 1.dp, if (!isRideNow) ElectricBlue else Color(0xFFE2E8F0))
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            RadioButton(
                                                selected = !isRideNow,
                                                onClick = { viewModel.setIsRideNow(false) },
                                                colors = RadioButtonDefaults.colors(selectedColor = ElectricBlue),
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text("Schedule", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                                        }
                                    }
                                }

                                // Date & Time Pickers when Scheduled
                                if (!isRideNow) {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Surface(
                                            modifier = Modifier
                                                .weight(1f)
                                                .clickable {
                                                    val newDate = if (departureDate == "Today") "Tomorrow" else "Today"
                                                    viewModel.setDepartureDate(newDate)
                                                },
                                            shape = RoundedCornerShape(8.dp),
                                            color = Color(0xFFF8FAFC),
                                            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Icon(Icons.Default.CalendarToday, contentDescription = null, tint = ElectricBlue, modifier = Modifier.size(14.dp))
                                                Spacer(modifier = Modifier.width(6.dp))
                                                Text(departureDate, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                                            }
                                        }

                                        Surface(
                                            modifier = Modifier
                                                .weight(1f)
                                                .clickable {
                                                    val cal = Calendar.getInstance()
                                                    TimePickerDialog(
                                                        context,
                                                        { _, hourOfDay, minute ->
                                                            val ampm = if (hourOfDay >= 12) "PM" else "AM"
                                                            val formattedHour = when {
                                                                hourOfDay == 0 -> 12
                                                                hourOfDay > 12 -> hourOfDay - 12
                                                                else -> hourOfDay
                                                            }
                                                            val formattedTime = String.format("%02d:%02d %s", formattedHour, minute, ampm)
                                                            viewModel.setDepartureTime(formattedTime)
                                                        },
                                                        cal.get(Calendar.HOUR_OF_DAY),
                                                        cal.get(Calendar.MINUTE),
                                                        false
                                                    ).show()
                                                },
                                            shape = RoundedCornerShape(8.dp),
                                            color = Color(0xFFF8FAFC),
                                            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Icon(Icons.Default.Schedule, contentDescription = null, tint = ElectricBlue, modifier = Modifier.size(14.dp))
                                                Spacer(modifier = Modifier.width(6.dp))
                                                Text(departureTime, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                                            }
                                        }
                                    }

                                    timeValidationError?.let { err ->
                                        Spacer(modifier = Modifier.height(4.dp))
                                        Text(err, fontSize = 11.sp, color = MaterialTheme.colorScheme.error)
                                    }
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                // SmartShare Banner Card (Figma Screen 06)
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            viewModel.searchRides(onSuccess = onNavigateToRides)
                                        },
                                    shape = RoundedCornerShape(12.dp),
                                    color = TealTint,
                                    border = BorderStroke(1.dp, TealGreen.copy(alpha = 0.4f))
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Icon(Icons.Default.ShareLocation, contentDescription = null, tint = TealGreen, modifier = Modifier.size(20.dp))
                                            Spacer(modifier = Modifier.width(10.dp))
                                            Column {
                                                Text("RideMesh SmartShare", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = TealGreen)
                                                Text("Shared ride with nearby riders • Save up to 50%", fontSize = 11.sp, color = Color(0xFF065F46))
                                            }
                                        }
                                        Icon(Icons.Default.ChevronRight, contentDescription = null, tint = TealGreen)
                                    }
                                }

                                Spacer(modifier = Modifier.height(10.dp))

                                // Service Selection Options List (Matching Screenshot 5 List Pattern)
                                Text(
                                    text = "SELECT VEHICLE OPTION",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF64748B),
                                    letterSpacing = 1.sp
                                )

                                Spacer(modifier = Modifier.height(8.dp))

                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    RapidoStyleServiceCard(
                                        service = ServiceType.BIKE,
                                        icon = Icons.Default.TwoWheeler,
                                        title = "Bike",
                                        subtitle = "Quick Bike rides • 2 mins away • 1 seat",
                                        fare = viewModel.getEstimatedFareForService(ServiceType.BIKE),
                                        regularFare = (viewModel.getEstimatedFareForService(ServiceType.BIKE) * 1.3).toInt(),
                                        isSelected = selectedServiceType == ServiceType.BIKE,
                                        availableCount = viewModel.getAvailableDriverCountForService(ServiceType.BIKE),
                                        onClick = { viewModel.setServiceType(ServiceType.BIKE) }
                                    )

                                    RapidoStyleServiceCard(
                                        service = ServiceType.AUTO,
                                        icon = Icons.Default.ElectricRickshaw,
                                        title = "Auto",
                                        subtitle = "Eco-friendly Auto • 3 mins away • 2 seats",
                                        fare = viewModel.getEstimatedFareForService(ServiceType.AUTO),
                                        regularFare = (viewModel.getEstimatedFareForService(ServiceType.AUTO) * 1.3).toInt(),
                                        isSelected = selectedServiceType == ServiceType.AUTO,
                                        availableCount = viewModel.getAvailableDriverCountForService(ServiceType.AUTO),
                                        onClick = { viewModel.setServiceType(ServiceType.AUTO) }
                                    )

                                    RapidoStyleServiceCard(
                                        service = ServiceType.CAB,
                                        icon = Icons.Default.DirectionsCar,
                                        title = "Cab Go",
                                        subtitle = "Comfortable 4-seater car • 4 mins away • 3 seats",
                                        fare = viewModel.getEstimatedFareForService(ServiceType.CAB),
                                        regularFare = (viewModel.getEstimatedFareForService(ServiceType.CAB) * 1.4).toInt(),
                                        isSelected = selectedServiceType == ServiceType.CAB,
                                        availableCount = viewModel.getAvailableDriverCountForService(ServiceType.CAB),
                                        onClick = { viewModel.setServiceType(ServiceType.CAB) }
                                    )

                                    RapidoStyleServiceCard(
                                        service = ServiceType.CAB_XL,
                                        icon = Icons.Default.AirportShuttle,
                                        title = "Cab XL",
                                        subtitle = "Spacious 6-seater SUV • 5 mins away • 5 seats",
                                        fare = viewModel.getEstimatedFareForService(ServiceType.CAB_XL),
                                        regularFare = (viewModel.getEstimatedFareForService(ServiceType.CAB_XL) * 1.35).toInt(),
                                        isSelected = selectedServiceType == ServiceType.CAB_XL,
                                        availableCount = viewModel.getAvailableDriverCountForService(ServiceType.CAB_XL),
                                        onClick = { viewModel.setServiceType(ServiceType.CAB_XL) }
                                    )
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                // Payment Method Bar (Screenshot 5)
                                Surface(
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(10.dp),
                                    color = Color(0xFFF8FAFC),
                                    border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(Icons.Default.Payments, contentDescription = null, tint = TealGreen, modifier = Modifier.size(18.dp))
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = "Payment: $selectedPaymentMethod",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = NavyDark
                                        )
                                        Spacer(modifier = Modifier.weight(1f))
                                        Text(
                                            text = "Change >",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = ElectricBlue,
                                            modifier = Modifier.clickable {
                                                selectedPaymentMethod = if (selectedPaymentMethod == "Cash") "UPI / Wallet" else "Cash"
                                            }
                                        )
                                    }
                                }

                                searchMessage?.let { msg ->
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(
                                        text = msg,
                                        fontSize = 11.sp,
                                        color = if (msg.contains("Found", ignoreCase = true)) TealGreen else MaterialTheme.colorScheme.error
                                    )
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                // Primary CTA Button: Book Now / Find Matching Rides
                                Button(
                                    onClick = {
                                        viewModel.searchRides(onSuccess = onNavigateToRides)
                                    },
                                    enabled = !isSearching,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(50.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    if (isSearching) {
                                        CircularProgressIndicator(color = Color.White, modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text("Finding ${selectedServiceType.displayName} Rides...", fontSize = 14.sp)
                                    } else {
                                        Text(
                                            text = "Find ${selectedServiceType.displayName} Rides (₹${viewModel.getEstimatedFareForService(selectedServiceType)})",
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // ==========================================
            // STATE C: DEDICATED SEARCH OVERLAY (OpenStreetMap Photon Search)
            // ==========================================
            if (showSearchOverlay) {
                SearchAutocompleteOverlay(
                    initialPickup = origin,
                    initialDrop = destination,
                    isPickupFocused = activeSearchFieldIsPickup,
                    viewModel = viewModel,
                    onSelectLocation = { selectedLoc, isPickup ->
                        if (isPickup) {
                            viewModel.setOrigin(selectedLoc)
                        } else {
                            viewModel.setDestination(selectedLoc)
                            showSearchOverlay = false
                        }
                    },
                    onDismiss = { showSearchOverlay = false }
                )
            }
        }
    }
}

/**
 * Rapido-Style Horizontal Vehicle Card matching Screenshot 5
 */
@Composable
private fun RapidoStyleServiceCard(
    service: ServiceType,
    icon: ImageVector,
    title: String,
    subtitle: String,
    fare: Int,
    regularFare: Int,
    isSelected: Boolean,
    availableCount: Int,
    onClick: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) Color(0xFFEFF6FF) else Color.White
        ),
        border = BorderStroke(
            if (isSelected) 1.5.dp else 1.dp,
            if (isSelected) ElectricBlue else Color(0xFFE2E8F0)
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = if (isSelected) 2.dp else 0.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = if (isSelected) ElectricBlue.copy(alpha = 0.12f) else Color(0xFFF1F5F9),
                modifier = Modifier.size(46.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = icon,
                        contentDescription = title,
                        tint = if (isSelected) ElectricBlue else NavyDark,
                        modifier = Modifier.size(26.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.width(12.dp))

            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = title,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = NavyDark
                    )
                    if (availableCount > 0) {
                        Spacer(modifier = Modifier.width(6.dp))
                        Surface(
                            shape = RoundedCornerShape(4.dp),
                            color = Color(0xFFECFDF5)
                        ) {
                            Text(
                                text = "$availableCount near",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = TealGreen,
                                modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp)
                            )
                        }
                    }
                }
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = subtitle,
                    fontSize = 11.sp,
                    color = Color(0xFF64748B),
                    maxLines = 1
                )
            }

            Column(horizontalAlignment = Alignment.End) {
                Text(
                    text = "₹$fare",
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (isSelected) ElectricBlue else NavyDark
                )
                Text(
                    text = "₹$regularFare",
                    fontSize = 11.sp,
                    color = Color(0xFF94A3B8),
                    style = androidx.compose.ui.text.TextStyle(
                        textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough
                    )
                )
            }
        }
    }
}

/**
 * Dedicated Search & Autocomplete Overlay powered by OpenStreetMap Photon Geocoder
 */
@Composable
private fun SearchAutocompleteOverlay(
    initialPickup: RideLocation,
    initialDrop: RideLocation,
    isPickupFocused: Boolean,
    viewModel: PassengerViewModel,
    onSelectLocation: (RideLocation, Boolean) -> Unit,
    onDismiss: () -> Unit
) {
    var isPickupActive by remember { mutableStateOf(isPickupFocused) }
    var pickupText by remember { mutableStateOf(initialPickup.name) }
    var dropText by remember { mutableStateOf(if (initialDrop.name == "Sector 62 Noida") "" else initialDrop.name) }
    var searchQuery by remember { mutableStateOf("") }
    var placesList by remember { mutableStateOf(OsmGeocodingService.VERIFIED_NCR_HUBS) }
    var isSearchingGeocode by remember { mutableStateOf(false) }

    val currentQuery = if (isPickupActive) pickupText else (if (searchQuery.isNotBlank()) searchQuery else dropText)

    // Debounced OpenStreetMap Photon Search-as-you-type
    LaunchedEffect(currentQuery) {
        if (currentQuery.trim().length >= 2) {
            isSearchingGeocode = true
            viewModel.searchOsmPlaces(currentQuery) { results ->
                placesList = results
                isSearchingGeocode = false
            }
        } else {
            placesList = OsmGeocodingService.VERIFIED_NCR_HUBS
            isSearchingGeocode = false
        }
    }

    val filtered = placesList

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = Color.White
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
        ) {
            // Top Bar with Back Arrow and "For me" selector
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onDismiss) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = NavyDark)
                }

                Spacer(modifier = Modifier.weight(1f))

                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = Color(0xFFF1F5F9),
                    modifier = Modifier.clickable { /* switch rider */ }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("For me", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = NavyDark)
                        Spacer(modifier = Modifier.width(4.dp))
                        Icon(Icons.Default.KeyboardArrowDown, contentDescription = null, tint = NavyDark, modifier = Modifier.size(16.dp))
                    }
                }
            }

            // Input Fields Card (Screenshot 3 with green dot & orange dot)
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                color = Color.White
            ) {
                Column {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        // Green Dot for Pickup
                        Box(
                            modifier = Modifier
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(TealGreen)
                        )
                        Spacer(modifier = Modifier.width(12.dp))
                        OutlinedTextField(
                            value = pickupText,
                            onValueChange = {
                                pickupText = it
                                isPickupActive = true
                            },
                            placeholder = { Text("Pickup location") },
                            singleLine = true,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = if (isPickupActive) ElectricBlue else Color(0xFFE2E8F0),
                                unfocusedBorderColor = Color(0xFFE2E8F0)
                            )
                        )
                    }

                    // Vertical connecting line
                    Box(
                        modifier = Modifier
                            .padding(start = 5.dp)
                            .width(2.dp)
                            .height(14.dp)
                            .background(Color(0xFFCBD5E1))
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        // Orange Dot for Drop
                        Box(
                            modifier = Modifier
                                .size(12.dp)
                                .clip(CircleShape)
                                .background(Color(0xFFEA580C))
                        )
                        Spacer(modifier = Modifier.width(12.dp))
                        OutlinedTextField(
                            value = if (isPickupActive) dropText else (if (searchQuery.isNotBlank()) searchQuery else dropText),
                            onValueChange = {
                                searchQuery = it
                                dropText = it
                                isPickupActive = false
                            },
                            placeholder = { Text("Drop location") },
                            singleLine = true,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = if (!isPickupActive) ElectricBlue else Color(0xFFE2E8F0),
                                unfocusedBorderColor = Color(0xFFE2E8F0)
                            )
                        )
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // "Map" button to pick location on map
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Start) {
                        Surface(
                            shape = RoundedCornerShape(20.dp),
                            color = Color(0xFFF1F5F9),
                            modifier = Modifier.clickable {
                                // Default pick on map
                                onSelectLocation(
                                    RideLocation("Pari Chowk", "Pari Chowk Metro, Gr Noida", 28.4744, 77.5040),
                                    isPickupActive
                                )
                            }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.LocationOn, contentDescription = null, tint = NavyDark, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Map", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                            }
                        }
                    }
                }
            }

            HorizontalDivider(
                color = Color(0xFFF1F5F9),
                modifier = Modifier.padding(vertical = 12.dp)
            )

            // Recent Searches List (Screenshot 3)
            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(filtered) { place ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                onSelectLocation(place, isPickupActive)
                            }
                            .padding(vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = Color(0xFFF1F5F9),
                            modifier = Modifier.size(36.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Default.History, contentDescription = null, tint = Color(0xFF64748B), modifier = Modifier.size(18.dp))
                            }
                        }

                        Spacer(modifier = Modifier.width(12.dp))

                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = place.name,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = NavyDark
                            )
                            Text(
                                text = place.address,
                                fontSize = 11.sp,
                                color = Color(0xFF64748B),
                                maxLines = 1
                            )
                        }

                        Icon(Icons.Default.FavoriteBorder, contentDescription = "Favorite", tint = Color(0xFF94A3B8), modifier = Modifier.size(18.dp))
                    }
                    HorizontalDivider(color = Color(0xFFF8FAFC))
                }
            }
        }
    }
}
