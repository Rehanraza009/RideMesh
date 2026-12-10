package com.ridemesh.app.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.app.TimePickerDialog
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.ridemesh.app.R
import com.ridemesh.app.data.model.RideLocation
import com.ridemesh.app.data.model.ServiceType
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.domain.geo.OsmGeocodingService
import com.ridemesh.app.ui.components.MapContainer
import com.ridemesh.app.ui.components.RideMeshBottomBar
import com.ridemesh.app.ui.navigation.Screen
import com.ridemesh.app.ui.viewmodel.PassengerViewModel
import kotlinx.coroutines.launch
import java.util.Calendar
import kotlin.math.round

// Screen-local RideMesh Brand Palette matched to the Canva RideMesh logo
private val BrandNavy = Color(0xFF101B35)
private val BrandBlue = Color(0xFF2864F0)
private val BrandBlueSoft = Color(0xFFEFF4FF)
private val BrandMint = Color(0xFF35D6B0)
private val BrandEmerald = Color(0xFF059669)
private val BrandEmeraldSoft = Color(0xFFECFDF5)
private val BrandSurfaceSoft = Color(0xFFF5F7FB)
private val BrandBorder = Color(0xFFE2E8F0)
private val BrandTextSecondary = Color(0xFF64748B)
private val BrandDropMarker = Color(0xFFEA580C)

/**
 * Passenger Home Screen — Step 1 Polished Map-First RideMesh Experience.
 *
 * Preserves MapLibre OpenStreetMap rendering, runtime GPS permissions,
 * OsmGeocodingService search, SmartShare & MatchingEngine routing, and bottom bar.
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
    var mapPickTargetIsPickup by remember { mutableStateOf<Boolean?>(null) }
    var isResolvingLocation by remember { mutableStateOf(false) }
    var gpsStatusHint by remember { mutableStateOf<String?>(null) }
    var recenterTrigger by remember { mutableIntStateOf(0) }
    var selectedPaymentMethod by remember { mutableStateOf("Cash") }

    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    val isRouteValid = viewModel.isRouteConfigured()
    val routeDistanceKm = viewModel.getEstimatedDistanceKm()
    val routeDurationMin = viewModel.getEstimatedDurationMinutes()
    val roundedDistanceKm = (round(routeDistanceKm * 10.0) / 10.0)

    // Helper: Read device last known GPS coordinates and reverse geocode via OSM
    @SuppressLint("MissingPermission")
    fun fetchDeviceGpsPickup() {
        isResolvingLocation = true
        gpsStatusHint = null
        val fusedClient = LocationServices.getFusedLocationProviderClient(context)
        fusedClient.lastLocation
            .addOnSuccessListener { location ->
                if (location != null) {
                    coroutineScope.launch {
                        val resolved = OsmGeocodingService.reverseGeocode(
                            location.latitude,
                            location.longitude
                        )
                        viewModel.setOrigin(resolved)
                        recenterTrigger++
                        isResolvingLocation = false
                    }
                } else {
                    isResolvingLocation = false
                    recenterTrigger++
                    gpsStatusHint = "GPS fix unavailable yet. Showing current pickup area."
                }
            }
            .addOnFailureListener {
                isResolvingLocation = false
                recenterTrigger++
                gpsStatusHint = "Unable to read GPS signal. You can edit pickup manually."
            }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        val granted = permissions[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            permissions[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            fetchDeviceGpsPickup()
        } else {
            gpsStatusHint = "Location permission denied. Tap Pickup to choose an address."
        }
    }

    fun requestOrFetchCurrentLocation() {
        val hasFine = hasLocationPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
        val hasCoarse = hasLocationPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION)
        if (hasFine || hasCoarse) {
            fetchDeviceGpsPickup()
        } else {
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        }
    }

    Scaffold(
        containerColor = BrandSurfaceSoft,
        bottomBar = {
            if (!showSearchOverlay && mapPickTargetIsPickup == null) {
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
            // 1. OpenStreetMap MapLibre Centerpiece (Unmodified integration + map tap support)
            MapContainer(
                modifier = Modifier.fillMaxSize(),
                currentLat = origin.lat,
                currentLng = origin.lng,
                originLat = origin.lat,
                originLng = origin.lng,
                destLat = destination.lat,
                destLng = destination.lng,
                originName = origin.name,
                destName = destination.name,
                recenterTrigger = recenterTrigger,
                onMapClick = if (mapPickTargetIsPickup != null) { lat, lng ->
                    val pickingOrigin = mapPickTargetIsPickup == true
                    mapPickTargetIsPickup = null
                    isResolvingLocation = true
                    coroutineScope.launch {
                        val picked = OsmGeocodingService.reverseGeocode(lat, lng)
                        if (pickingOrigin) {
                            if (!picked.name.equals(destination.name, ignoreCase = true)) {
                                viewModel.setOrigin(picked)
                                gpsStatusHint = null
                            } else {
                                gpsStatusHint = "Pickup and destination cannot be the same location."
                            }
                        } else {
                            if (!picked.name.equals(origin.name, ignoreCase = true)) {
                                viewModel.setDestination(picked)
                                gpsStatusHint = null
                            } else {
                                gpsStatusHint = "Pickup and destination cannot be the same location."
                            }
                        }
                        recenterTrigger++
                        isResolvingLocation = false
                    }
                } else null
            )

            // 2. Map-Pick Prompt Banner when user selects "Set on Map"
            AnimatedVisibility(
                visible = mapPickTargetIsPickup != null && !showSearchOverlay,
                enter = fadeIn() + slideInVertically { -it },
                exit = fadeOut() + slideOutVertically { -it },
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .statusBarsPadding()
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = BrandNavy,
                    shadowElevation = 6.dp
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Default.AddLocationAlt,
                            contentDescription = null,
                            tint = BrandMint,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (mapPickTargetIsPickup == true) "Tap map to set Pickup" else "Tap map to set Destination",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text(
                                text = "Select any point on OpenStreetMap",
                                fontSize = 11.sp,
                                color = Color(0xFFCBD5E1)
                            )
                        }
                        TextButton(onClick = { mapPickTargetIsPickup = null }) {
                            Text("Cancel", color = BrandMint, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            // 3. Main Map Overlays
            if (!showSearchOverlay && mapPickTargetIsPickup == null) {
                if (!isRouteValid) {
                    // ==============================================================
                    // STATE A: IDLE MAP VIEW — CLEAN BRAND HEADER + "WHERE TO?" CARD
                    // ==============================================================

                    // Top Floating Header: New Canva Logo + Active Pickup Indicator + Profile
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.TopCenter)
                            .statusBarsPadding()
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        shape = RoundedCornerShape(18.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, BrandBorder),
                        shadowElevation = 4.dp
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            // Genuine Canva RideMesh Logo Asset (preserves aspect ratio & crisp white backdrop)
                            Image(
                                painter = painterResource(id = R.drawable.ridemesh_logo),
                                contentDescription = "RideMesh — Connecting Mobility",
                                contentScale = ContentScale.Fit,
                                modifier = Modifier
                                    .size(46.dp)
                                    .clip(RoundedCornerShape(10.dp))
                            )

                            Spacer(modifier = Modifier.width(10.dp))

                            Box(
                                modifier = Modifier
                                    .width(1.dp)
                                    .height(30.dp)
                                    .background(BrandBorder)
                            )

                            Spacer(modifier = Modifier.width(10.dp))

                            // Prominent Pickup Location Selector Pill
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable {
                                        activeSearchFieldIsPickup = true
                                        showSearchOverlay = true
                                    }
                                    .padding(vertical = 2.dp)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(7.dp)
                                            .clip(CircleShape)
                                            .background(BrandMint)
                                    )
                                    Spacer(modifier = Modifier.width(5.dp))
                                    Text(
                                        text = if (isResolvingLocation) "LOCATING PICKUP..." else "PICKUP LOCATION",
                                        fontSize = 9.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = BrandEmerald,
                                        letterSpacing = 0.6.sp
                                    )
                                }
                                Spacer(modifier = Modifier.height(1.dp))
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        text = origin.name.ifBlank { "Set pickup location" },
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = BrandNavy,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f, fill = false)
                                    )
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Icon(
                                        imageVector = Icons.Default.KeyboardArrowDown,
                                        contentDescription = "Edit pickup",
                                        tint = BrandBlue,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.width(8.dp))

                            // Profile Button
                            Surface(
                                shape = CircleShape,
                                color = BrandSurfaceSoft,
                                border = BorderStroke(1.dp, BrandBorder),
                                modifier = Modifier
                                    .size(38.dp)
                                    .clickable { onNavigateToProfile() }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Default.Person,
                                        contentDescription = "Profile",
                                        tint = BrandNavy,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                            }
                        }
                    }

                    // Bottom Action Area: Floating GPS Pill + Compact Destination Sheet
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.BottomCenter)
                    ) {
                        // Left-aligned GPS Detection Pill so it never collides with MapContainer's right controls
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.Start
                        ) {
                            Surface(
                                shape = CircleShape,
                                color = Color.White,
                                border = BorderStroke(1.dp, BrandBorder),
                                shadowElevation = 4.dp,
                                modifier = Modifier.clickable(enabled = !isResolvingLocation) {
                                    requestOrFetchCurrentLocation()
                                }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    if (isResolvingLocation) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(14.dp),
                                            strokeWidth = 2.dp,
                                            color = BrandBlue
                                        )
                                    } else {
                                        Icon(
                                            imageVector = Icons.Default.MyLocation,
                                            contentDescription = "Detect Current Location",
                                            tint = BrandBlue,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = if (isResolvingLocation) "Updating GPS..." else "Use GPS",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = BrandNavy
                                    )
                                }
                            }
                        }

                        // Compact Idle Bottom Card (keeps map dominant above)
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
                            color = Color.White,
                            shadowElevation = 10.dp
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp, vertical = 14.dp)
                            ) {
                                // Drag Handle
                                Box(
                                    modifier = Modifier
                                        .width(38.dp)
                                        .height(4.dp)
                                        .clip(RoundedCornerShape(2.dp))
                                        .background(Color(0xFFCBD5E1))
                                        .align(Alignment.CenterHorizontally)
                                )

                                Spacer(modifier = Modifier.height(12.dp))

                                // Clear Pickup Summary Row
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            activeSearchFieldIsPickup = true
                                            showSearchOverlay = true
                                        },
                                    shape = RoundedCornerShape(12.dp),
                                    color = BrandSurfaceSoft,
                                    border = BorderStroke(1.dp, BrandBorder)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(9.dp)
                                                .clip(CircleShape)
                                                .background(BrandMint)
                                        )
                                        Spacer(modifier = Modifier.width(10.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = "Pickup point",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Medium,
                                                color = BrandTextSecondary
                                            )
                                            Text(
                                                text = origin.name.ifBlank { "Tap to set pickup" },
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = BrandNavy,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                        Text(
                                            text = "Edit",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = BrandBlue
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(10.dp))

                                // Prominent Uber/Rapido-Style "Where to?" Destination Trigger
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            activeSearchFieldIsPickup = false
                                            showSearchOverlay = true
                                        },
                                    shape = RoundedCornerShape(16.dp),
                                    color = Color.White,
                                    border = BorderStroke(1.5.dp, BrandBlue.copy(alpha = 0.25f)),
                                    shadowElevation = 2.dp
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 12.dp, vertical = 12.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(36.dp)
                                                .clip(CircleShape)
                                                .background(BrandBlue),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = Icons.Default.Search,
                                                contentDescription = null,
                                                tint = Color.White,
                                                modifier = Modifier.size(19.dp)
                                            )
                                        }

                                        Spacer(modifier = Modifier.width(12.dp))

                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = "Where to?",
                                                fontSize = 16.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = BrandNavy
                                            )
                                            Text(
                                                text = "Search destination or pick on map",
                                                fontSize = 11.sp,
                                                color = BrandTextSecondary
                                            )
                                        }

                                        Surface(
                                            shape = RoundedCornerShape(20.dp),
                                            color = BrandSurfaceSoft,
                                            border = BorderStroke(1.dp, BrandBorder)
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Default.Schedule,
                                                    contentDescription = null,
                                                    tint = BrandNavy,
                                                    modifier = Modifier.size(13.dp)
                                                )
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Text(
                                                    text = if (isRideNow) "Now" else departureTime,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = BrandNavy
                                                )
                                            }
                                        }
                                    }
                                }

                                gpsStatusHint?.let { hint ->
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(
                                        text = hint,
                                        fontSize = 11.sp,
                                        color = BrandDropMarker,
                                        fontWeight = FontWeight.Medium
                                    )
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                // Quick Actions & Verified Corridor Landmarks
                                Text(
                                    text = "QUICK ACTIONS & CORRIDOR HUBS",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = BrandTextSecondary,
                                    letterSpacing = 0.8.sp
                                )

                                Spacer(modifier = Modifier.height(8.dp))

                                val corridorHubs = remember(origin.name) {
                                    OsmGeocodingService.VERIFIED_NCR_HUBS
                                        .filterNot { it.name.equals(origin.name, ignoreCase = true) }
                                        .take(4)
                                }

                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    // Set on Map shortcut
                                    QuickShortcutChip(
                                        icon = Icons.Default.AddLocationAlt,
                                        label = "Set on Map",
                                        accentColor = BrandBlue,
                                        containerColor = BrandBlueSoft,
                                        onClick = { mapPickTargetIsPickup = false }
                                    )

                                    corridorHubs.forEach { hub ->
                                        QuickShortcutChip(
                                            icon = Icons.Default.LocationOn,
                                            label = hub.name,
                                            accentColor = BrandNavy,
                                            containerColor = BrandSurfaceSoft,
                                            onClick = {
                                                gpsStatusHint = null
                                                viewModel.setDestination(hub)
                                            }
                                        )
                                    }
                                }
                            }
                        }
                    }
                } else {
                    // ==============================================================
                    // STATE B: ROUTE SELECTED — VEHICLE CATEGORIES & SMARTSHARE
                    // ==============================================================

                    // Top Floating Route Pill Card with Edit & Swap
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.TopCenter)
                            .statusBarsPadding()
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        shape = RoundedCornerShape(18.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, BrandBorder),
                        shadowElevation = 4.dp
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 8.dp, vertical = 8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                IconButton(
                                    onClick = {
                                        viewModel.setDestination(RideLocation("", "", 0.0, 0.0))
                                    },
                                    modifier = Modifier.size(36.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                        contentDescription = "Clear destination",
                                        tint = BrandNavy,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }

                                Column(modifier = Modifier.weight(1f)) {
                                    // Pickup Pill
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .clickable {
                                                activeSearchFieldIsPickup = true
                                                showSearchOverlay = true
                                            }
                                            .padding(horizontal = 4.dp, vertical = 4.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(8.dp)
                                                .clip(CircleShape)
                                                .background(BrandMint)
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = origin.name,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = BrandNavy,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Icon(
                                            imageVector = Icons.Default.Edit,
                                            contentDescription = "Edit Pickup",
                                            tint = Color(0xFF94A3B8),
                                            modifier = Modifier.size(14.dp)
                                        )
                                    }

                                    HorizontalDivider(
                                        color = BrandBorder.copy(alpha = 0.6f),
                                        modifier = Modifier.padding(start = 16.dp, end = 4.dp)
                                    )

                                    // Destination Pill
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .clickable {
                                                activeSearchFieldIsPickup = false
                                                showSearchOverlay = true
                                            }
                                            .padding(horizontal = 4.dp, vertical = 4.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(8.dp)
                                                .clip(RoundedCornerShape(2.dp))
                                                .background(BrandDropMarker)
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = destination.name,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = BrandNavy,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Icon(
                                            imageVector = Icons.Default.Edit,
                                            contentDescription = "Edit Destination",
                                            tint = Color(0xFF94A3B8),
                                            modifier = Modifier.size(14.dp)
                                        )
                                    }
                                }

                                // Swap Pickup & Destination button
                                IconButton(
                                    onClick = {
                                        val prevOrigin = origin
                                        val prevDest = destination
                                        viewModel.setOrigin(prevDest)
                                        viewModel.setDestination(prevOrigin)
                                        recenterTrigger++
                                    },
                                    modifier = Modifier.size(36.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.SwapVert,
                                        contentDescription = "Swap Pickup and Destination",
                                        tint = BrandBlue,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                            }
                        }
                    }

                    // Bottom Sheet with Route Info + SmartShare + Vehicle Categories
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.BottomCenter)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.Start
                        ) {
                            Surface(
                                shape = CircleShape,
                                color = Color.White,
                                border = BorderStroke(1.dp, BrandBorder),
                                shadowElevation = 4.dp,
                                modifier = Modifier.clickable { recenterTrigger++ }
                            ) {
                                Box(
                                    modifier = Modifier.padding(8.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.MyLocation,
                                        contentDescription = "Fit route on map",
                                        tint = BrandBlue,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        }

                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
                            color = Color.White,
                            shadowElevation = 12.dp
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 470.dp)
                                    .verticalScroll(rememberScrollState())
                                    .padding(horizontal = 16.dp, vertical = 12.dp)
                            ) {
                                // Drag Handle
                                Box(
                                    modifier = Modifier
                                        .width(38.dp)
                                        .height(4.dp)
                                        .clip(RoundedCornerShape(2.dp))
                                        .background(Color(0xFFCBD5E1))
                                        .align(Alignment.CenterHorizontally)
                                )

                                Spacer(modifier = Modifier.height(10.dp))

                                // Route Distance & Duration Info Bar
                                Surface(
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(10.dp),
                                    color = BrandEmeraldSoft
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.Route,
                                            contentDescription = null,
                                            tint = BrandEmerald,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = if (routeDistanceKm > 0.0) {
                                                "Route: $roundedDistanceKm km • ~$routeDurationMin min estimated travel"
                                            } else {
                                                "Calculating route distance and travel time..."
                                            },
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFF065F46)
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(10.dp))

                                // Ride Now vs Schedule Selector
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    TimingOptionPill(
                                        selected = isRideNow,
                                        label = "Ride Now",
                                        modifier = Modifier.weight(1f),
                                        onClick = { viewModel.setIsRideNow(true) }
                                    )
                                    TimingOptionPill(
                                        selected = !isRideNow,
                                        label = "Schedule",
                                        modifier = Modifier.weight(1f),
                                        onClick = { viewModel.setIsRideNow(false) }
                                    )
                                }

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
                                            shape = RoundedCornerShape(10.dp),
                                            color = BrandSurfaceSoft,
                                            border = BorderStroke(1.dp, BrandBorder)
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Icon(Icons.Default.CalendarToday, contentDescription = null, tint = BrandBlue, modifier = Modifier.size(14.dp))
                                                Spacer(modifier = Modifier.width(6.dp))
                                                Text(departureDate, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = BrandNavy)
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
                                            shape = RoundedCornerShape(10.dp),
                                            color = BrandSurfaceSoft,
                                            border = BorderStroke(1.dp, BrandBorder)
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Icon(Icons.Default.Schedule, contentDescription = null, tint = BrandBlue, modifier = Modifier.size(14.dp))
                                                Spacer(modifier = Modifier.width(6.dp))
                                                Text(departureTime, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = BrandNavy)
                                            }
                                        }
                                    }

                                    timeValidationError?.let { err ->
                                        Spacer(modifier = Modifier.height(4.dp))
                                        Text(err, fontSize = 11.sp, color = MaterialTheme.colorScheme.error)
                                    }
                                }

                                Spacer(modifier = Modifier.height(10.dp))

                                // RideMesh SmartShare Highlight Card
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            viewModel.searchRides(onSuccess = onNavigateToRides)
                                        },
                                    shape = RoundedCornerShape(12.dp),
                                    color = BrandEmeraldSoft,
                                    border = BorderStroke(1.dp, BrandMint.copy(alpha = 0.55f))
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                            Box(
                                                modifier = Modifier
                                                    .size(32.dp)
                                                    .clip(RoundedCornerShape(8.dp))
                                                    .background(Color.White),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Default.ShareLocation,
                                                    contentDescription = null,
                                                    tint = BrandEmerald,
                                                    modifier = Modifier.size(18.dp)
                                                )
                                            }
                                            Spacer(modifier = Modifier.width(10.dp))
                                            Column {
                                                Text(
                                                    text = "RideMesh SmartShare",
                                                    fontSize = 13.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = BrandNavy
                                                )
                                                Text(
                                                    text = "Carpool along this corridor • Split fare with co-riders",
                                                    fontSize = 11.sp,
                                                    color = Color(0xFF065F46)
                                                )
                                            }
                                        }
                                        Icon(
                                            imageVector = Icons.Default.ChevronRight,
                                            contentDescription = null,
                                            tint = BrandEmerald
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                // Vehicle Selection List (Bike, Auto, Cab Go, Cab XL)
                                Text(
                                    text = "CHOOSE VEHICLE CATEGORY",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = BrandTextSecondary,
                                    letterSpacing = 0.9.sp
                                )

                                Spacer(modifier = Modifier.height(8.dp))

                                val vehicleConfigs = listOf(
                                    Triple(ServiceType.BIKE, Icons.Default.TwoWheeler, "Quick 2-wheeler • ~${routeDurationMin} min trip"),
                                    Triple(ServiceType.AUTO, Icons.Default.ElectricRickshaw, "Open 3-wheeler • ~${routeDurationMin} min trip"),
                                    Triple(ServiceType.CAB, Icons.Default.DirectionsCar, "Comfortable 4-seater • ~${routeDurationMin} min trip"),
                                    Triple(ServiceType.CAB_XL, Icons.Default.AirportShuttle, "Spacious 6-seater • ~${routeDurationMin} min trip")
                                )

                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    vehicleConfigs.forEach { (serviceType, icon, metaText) ->
                                        val estimatedFare = viewModel.getEstimatedFareForService(serviceType)
                                        val availableCount = viewModel.getAvailableDriverCountForService(serviceType)
                                        VehicleCategoryCard(
                                            service = serviceType,
                                            icon = icon,
                                            subtitle = metaText,
                                            fare = estimatedFare,
                                            availableCount = availableCount,
                                            isSelected = selectedServiceType == serviceType,
                                            onClick = { viewModel.setServiceType(serviceType) }
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                // Payment Mode Toggle
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            selectedPaymentMethod = if (selectedPaymentMethod == "Cash") "UPI / Wallet" else "Cash"
                                        },
                                    shape = RoundedCornerShape(10.dp),
                                    color = BrandSurfaceSoft,
                                    border = BorderStroke(1.dp, BrandBorder)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.Payments,
                                            contentDescription = null,
                                            tint = BrandEmerald,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = "Payment: $selectedPaymentMethod",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = BrandNavy,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Text(
                                            text = "Switch",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = BrandBlue
                                        )
                                    }
                                }

                                searchMessage?.let { msg ->
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(
                                        text = msg,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = if (msg.contains("Found", ignoreCase = true)) BrandEmerald else MaterialTheme.colorScheme.error
                                    )
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                val selectedFare = viewModel.getEstimatedFareForService(selectedServiceType)

                                // Primary Search / Book Action
                                Button(
                                    onClick = {
                                        viewModel.searchRides(onSuccess = onNavigateToRides)
                                    },
                                    enabled = !isSearching && selectedFare > 0,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(50.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = BrandBlue),
                                    shape = RoundedCornerShape(14.dp)
                                ) {
                                    if (isSearching) {
                                        CircularProgressIndicator(
                                            color = Color.White,
                                            modifier = Modifier.size(18.dp),
                                            strokeWidth = 2.dp
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = "Finding ${selectedServiceType.displayName} Rides...",
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                    } else {
                                        Text(
                                            text = if (selectedFare > 0) {
                                                "Find ${selectedServiceType.displayName} Rides • ₹$selectedFare"
                                            } else {
                                                "Find ${selectedServiceType.displayName} Rides"
                                            },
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

            // ==================================================================
            // STATE C: DEDICATED LOCATION SEARCH OVERLAY (OSM Photon Autocomplete)
            // ==================================================================
            AnimatedVisibility(
                visible = showSearchOverlay,
                enter = fadeIn() + slideInVertically { it / 6 },
                exit = fadeOut() + slideOutVertically { it / 6 }
            ) {
                SearchAutocompleteOverlay(
                    initialPickup = origin,
                    initialDrop = destination,
                    isPickupFocused = activeSearchFieldIsPickup,
                    viewModel = viewModel,
                    onRequestCurrentGps = {
                        requestOrFetchCurrentLocation()
                    },
                    onRequestMapPick = { isPickupTarget ->
                        showSearchOverlay = false
                        mapPickTargetIsPickup = isPickupTarget
                    },
                    onSwapLocations = {
                        val prevOrigin = origin
                        val prevDest = destination
                        if (prevDest.name.isNotBlank()) {
                            viewModel.setOrigin(prevDest)
                            viewModel.setDestination(prevOrigin)
                        }
                    },
                    onSelectLocation = { selectedLoc, isPickup ->
                        if (isPickup) {
                            viewModel.setOrigin(selectedLoc)
                            // If a distinct destination is already selected, navigate immediately to Route + Vehicle Selection
                            if (destination.name.isNotBlank() &&
                                !selectedLoc.name.equals(destination.name, ignoreCase = true)
                            ) {
                                showSearchOverlay = false
                            } else {
                                activeSearchFieldIsPickup = false
                            }
                        } else {
                            viewModel.setDestination(selectedLoc)
                            if (origin.name.isNotBlank() &&
                                !selectedLoc.name.equals(origin.name, ignoreCase = true)
                            ) {
                                showSearchOverlay = false
                            } else {
                                activeSearchFieldIsPickup = true
                            }
                        }
                    },
                    onDismiss = { showSearchOverlay = false }
                )
            }
        }
    }
}

private fun hasLocationPermission(context: Context, permission: String): Boolean {
    return ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED
}

@Composable
private fun QuickShortcutChip(
    icon: ImageVector,
    label: String,
    accentColor: Color,
    containerColor: Color,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = containerColor,
        border = BorderStroke(1.dp, BrandBorder.copy(alpha = 0.7f)),
        modifier = Modifier.clickable { onClick() }
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = accentColor,
                modifier = Modifier.size(14.dp)
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = label,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = BrandNavy,
                maxLines = 1
            )
        }
    }
}

@Composable
private fun TimingOptionPill(
    selected: Boolean,
    label: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Surface(
        modifier = modifier.clickable { onClick() },
        shape = RoundedCornerShape(10.dp),
        color = if (selected) BrandBlueSoft else BrandSurfaceSoft,
        border = BorderStroke(
            width = if (selected) 1.5.dp else 1.dp,
            color = if (selected) BrandBlue else BrandBorder
        )
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            Box(
                modifier = Modifier
                    .size(8.dp)
                    .clip(CircleShape)
                    .background(if (selected) BrandBlue else Color(0xFFCBD5E1))
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = label,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = if (selected) BrandBlue else BrandNavy
            )
        }
    }
}

@Composable
private fun VehicleCategoryCard(
    service: ServiceType,
    icon: ImageVector,
    subtitle: String,
    fare: Int,
    availableCount: Int,
    isSelected: Boolean,
    onClick: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) BrandBlueSoft else Color.White
        ),
        border = BorderStroke(
            width = if (isSelected) 1.5.dp else 1.dp,
            color = if (isSelected) BrandBlue else BrandBorder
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
                color = if (isSelected) BrandBlue.copy(alpha = 0.14f) else BrandSurfaceSoft,
                modifier = Modifier.size(46.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = icon,
                        contentDescription = service.displayName,
                        tint = if (isSelected) BrandBlue else BrandNavy,
                        modifier = Modifier.size(25.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.width(12.dp))

            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = service.displayName,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = BrandNavy
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "• ${service.defaultSeats} ${if (service.defaultSeats == 1) "seat" else "seats"}",
                        fontSize = 11.sp,
                        color = BrandTextSecondary,
                        fontWeight = FontWeight.Medium
                    )
                    if (availableCount > 0) {
                        Spacer(modifier = Modifier.width(6.dp))
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = BrandEmeraldSoft
                        ) {
                            Text(
                                text = "$availableCount available",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = BrandEmerald,
                                modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = subtitle,
                    fontSize = 11.sp,
                    color = BrandTextSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Spacer(modifier = Modifier.width(8.dp))

            Text(
                text = if (fare > 0) "₹$fare" else "Est...",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = if (isSelected) BrandBlue else BrandNavy
            )
        }
    }
}

/**
 * Dedicated Search & Autocomplete Overlay powered by OpenStreetMap Photon Geocoder.
 */
@Composable
private fun SearchAutocompleteOverlay(
    initialPickup: RideLocation,
    initialDrop: RideLocation,
    isPickupFocused: Boolean,
    viewModel: PassengerViewModel,
    onRequestCurrentGps: () -> Unit,
    onRequestMapPick: (isPickup: Boolean) -> Unit,
    onSwapLocations: () -> Unit,
    onSelectLocation: (RideLocation, Boolean) -> Unit,
    onDismiss: () -> Unit
) {
    var isPickupActive by remember { mutableStateOf(isPickupFocused) }
    var pickupText by remember(initialPickup.name) { mutableStateOf(initialPickup.name) }
    var dropText by remember(initialDrop.name) { mutableStateOf(initialDrop.name) }
    var validationMessage by remember { mutableStateOf<String?>(null) }
    var placesList by remember { mutableStateOf(OsmGeocodingService.VERIFIED_NCR_HUBS) }
    var isSearchingGeocode by remember { mutableStateOf(false) }

    val currentQuery = if (isPickupActive) pickupText else dropText

    // Debounced OpenStreetMap Photon Search-as-you-type
    LaunchedEffect(currentQuery, isPickupActive) {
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

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = Color.White
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            // Top Bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onDismiss) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                        contentDescription = "Back",
                        tint = BrandNavy
                    )
                }
                Spacer(modifier = Modifier.width(4.dp))
                Text(
                    text = "Plan your route",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = BrandNavy,
                    modifier = Modifier.weight(1f)
                )
            }

            // Dual Inputs Card (Pickup + Destination + Swap)
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                shape = RoundedCornerShape(16.dp),
                color = BrandSurfaceSoft,
                border = BorderStroke(1.dp, BrandBorder)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.padding(end = 10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(10.dp)
                                .clip(CircleShape)
                                .background(BrandMint)
                        )
                        Box(
                            modifier = Modifier
                                .width(2.dp)
                                .height(38.dp)
                                .background(Color(0xFFCBD5E1))
                        )
                        Box(
                            modifier = Modifier
                                .size(10.dp)
                                .clip(RoundedCornerShape(2.dp))
                                .background(BrandDropMarker)
                        )
                    }

                    Column(modifier = Modifier.weight(1f)) {
                        OutlinedTextField(
                            value = pickupText,
                            onValueChange = {
                                pickupText = it
                                isPickupActive = true
                                validationMessage = null
                            },
                            placeholder = { Text("Enter pickup location", fontSize = 13.sp) },
                            singleLine = true,
                            trailingIcon = {
                                if (pickupText.isNotEmpty()) {
                                    IconButton(onClick = {
                                        pickupText = ""
                                        isPickupActive = true
                                    }) {
                                        Icon(Icons.Default.Close, contentDescription = "Clear pickup", modifier = Modifier.size(16.dp))
                                    }
                                }
                            },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth(),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = Color.White,
                                unfocusedContainerColor = Color.White,
                                focusedBorderColor = if (isPickupActive) BrandBlue else BrandBorder,
                                unfocusedBorderColor = BrandBorder
                            )
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        OutlinedTextField(
                            value = dropText,
                            onValueChange = {
                                dropText = it
                                isPickupActive = false
                                validationMessage = null
                            },
                            placeholder = { Text("Where to?", fontSize = 13.sp) },
                            singleLine = true,
                            trailingIcon = {
                                if (dropText.isNotEmpty()) {
                                    IconButton(onClick = {
                                        dropText = ""
                                        isPickupActive = false
                                    }) {
                                        Icon(Icons.Default.Close, contentDescription = "Clear destination", modifier = Modifier.size(16.dp))
                                    }
                                }
                            },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth(),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedContainerColor = Color.White,
                                unfocusedContainerColor = Color.White,
                                focusedBorderColor = if (!isPickupActive) BrandBlue else BrandBorder,
                                unfocusedBorderColor = BrandBorder
                            )
                        )
                    }

                    Spacer(modifier = Modifier.width(6.dp))

                    IconButton(
                        onClick = {
                            val tmp = pickupText
                            pickupText = dropText
                            dropText = tmp
                            onSwapLocations()
                        }
                    ) {
                        Icon(
                            imageVector = Icons.Default.SwapVert,
                            contentDescription = "Swap locations",
                            tint = BrandBlue
                        )
                    }
                }
            }

            validationMessage?.let { err ->
                Spacer(modifier = Modifier.height(8.dp))
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    shape = RoundedCornerShape(10.dp),
                    color = Color(0xFFFEF2F2),
                    border = BorderStroke(1.dp, Color(0xFFFECACA))
                ) {
                    Text(
                        text = err,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFFDC2626),
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Quick Actions: Use GPS + Set on Map
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = BrandBlueSoft,
                    modifier = Modifier.clickable {
                        isPickupActive = true
                        onRequestCurrentGps()
                    }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.MyLocation, contentDescription = null, tint = BrandBlue, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Use Current GPS", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = BrandBlue)
                    }
                }

                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = BrandSurfaceSoft,
                    border = BorderStroke(1.dp, BrandBorder),
                    modifier = Modifier.clickable {
                        onRequestMapPick(isPickupActive)
                    }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.AddLocationAlt, contentDescription = null, tint = BrandNavy, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Choose on Map", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = BrandNavy)
                    }
                }
            }

            HorizontalDivider(
                color = BrandBorder.copy(alpha = 0.7f),
                modifier = Modifier.padding(vertical = 12.dp)
            )

            // Search State Indicator / Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = if (isPickupActive) "SELECT PICKUP LOCATION" else "SELECT DESTINATION",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = BrandTextSecondary,
                    letterSpacing = 0.8.sp
                )
                if (isSearchingGeocode) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(12.dp),
                            strokeWidth = 2.dp,
                            color = BrandBlue
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Searching...", fontSize = 11.sp, color = BrandBlue, fontWeight = FontWeight.Medium)
                    }
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Suggestions List
            if (placesList.isEmpty() && !isSearchingGeocode) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(24.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "No matching locations found. Try another landmark or choose directly on the map.",
                        fontSize = 13.sp,
                        color = BrandTextSecondary
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .padding(horizontal = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    items(placesList) { place ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .clickable {
                                    val otherName = if (isPickupActive) dropText.trim() else pickupText.trim()
                                    if (otherName.isNotEmpty() && place.name.equals(otherName, ignoreCase = true)) {
                                        validationMessage = "Pickup and destination cannot be the same location."
                                        return@clickable
                                    }
                                    validationMessage = null
                                    if (isPickupActive) {
                                        pickupText = place.name
                                        onSelectLocation(place, true)
                                    } else {
                                        dropText = place.name
                                        onSelectLocation(place, false)
                                    }
                                }
                                .padding(horizontal = 6.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Surface(
                                shape = CircleShape,
                                color = BrandBlueSoft,
                                modifier = Modifier.size(36.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Default.LocationOn,
                                        contentDescription = null,
                                        tint = BrandBlue,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.width(12.dp))

                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = place.name,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = BrandNavy,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = place.address,
                                    fontSize = 11.sp,
                                    color = BrandTextSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                        HorizontalDivider(color = Color(0xFFF1F5F9))
                    }
                }
            }
        }
    }
}
