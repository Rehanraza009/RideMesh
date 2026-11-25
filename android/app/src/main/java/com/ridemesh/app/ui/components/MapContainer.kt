package com.ridemesh.app.ui.components

import android.graphics.Color as AndroidColor
import android.os.Bundle
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.ridemesh.app.data.model.RideLocation
import com.ridemesh.app.domain.geo.OsmRoutingService
import com.ridemesh.app.domain.geo.OsmTileConfig
import com.ridemesh.app.ui.theme.*
import kotlinx.coroutines.launch
import org.maplibre.android.annotations.MarkerOptions
import org.maplibre.android.annotations.PolylineOptions
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style

/**
 * Data model for rendering corridor pickup hubs on the OpenStreetMap
 */
data class PickupPointMarker(
    val id: String,
    val title: String,
    val lat: Double,
    val lng: Double,
    val isRecommended: Boolean = false
)

@Composable
fun MapContainer(
    modifier: Modifier = Modifier,
    currentLat: Double? = null,
    currentLng: Double? = null,
    originLat: Double = 28.4744,
    originLng: Double = 77.5040,
    destLat: Double = 28.6280,
    destLng: Double = 77.3649,
    originName: String = "Origin",
    destName: String = "Destination",
    pickupPoints: List<PickupPointMarker> = emptyList(),
    showDeviation: Boolean = false,
    recenterTrigger: Int = 0,
    showCorridorBadge: Boolean = false,
    onMapClick: ((Double, Double) -> Unit)? = null
) {
    MapContainer(
        modifier = modifier,
        origin = RideLocation(originName, "", originLat, originLng),
        destination = RideLocation(destName, "", destLat, destLng),
        driverLocation = if (currentLat != null && currentLng != null && currentLat != 0.0) LatLng(currentLat, currentLng) else null,
        pickupPoints = pickupPoints,
        showDeviation = showDeviation,
        recenterTrigger = recenterTrigger,
        showCorridorBadge = showCorridorBadge,
        onMapClick = onMapClick
    )
}

@Composable
fun MapContainer(
    modifier: Modifier = Modifier,
    origin: RideLocation = RideLocation("Pari Chowk", "", 28.4744, 77.5040),
    destination: RideLocation = RideLocation("Sector 62 Noida", "", 28.6280, 77.3649),
    driverLocation: LatLng? = null,
    pickupPoint: RideLocation? = null,
    pickupPoints: List<PickupPointMarker> = emptyList(),
    showDeviation: Boolean = false,
    recenterTrigger: Int = 0,
    showCorridorBadge: Boolean = false,
    onMapClick: ((Double, Double) -> Unit)? = null
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val coroutineScope = rememberCoroutineScope()

    var maplibreMapInstance by remember { mutableStateOf<MapLibreMap?>(null) }
    var isMapReady by remember { mutableStateOf(false) }
    var mapLoadError by remember { mutableStateOf<String?>(null) }
    var selectedStyle by remember { mutableStateOf(OsmTileConfig.TileStyle.OPENSTREETMAP_STANDARD) }
    var calculatedRoutePoints by remember { mutableStateOf<List<LatLng>>(emptyList()) }

    // Create MapView once per composition
    val mapView = remember {
        MapView(context).apply {
            onCreate(Bundle())
        }
    }

    // Lifecycle Observer for MapView
    DisposableEffect(lifecycleOwner, mapView) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> mapView.onStart()
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                Lifecycle.Event.ON_STOP -> mapView.onStop()
                Lifecycle.Event.ON_DESTROY -> mapView.onDestroy()
                else -> {}
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)

        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            try {
                mapView.onStop()
                mapView.onDestroy()
            } catch (_: Throwable) {}
        }
    }

    // Load actual road route via OsmRoutingService whenever origin or destination changes
    LaunchedEffect(origin.lat, origin.lng, destination.lat, destination.lng) {
        if (origin.lat != 0.0 && destination.lat != 0.0 &&
            (origin.lat != destination.lat || origin.lng != destination.lng)
        ) {
            val route = OsmRoutingService.calculateRoute(origin, destination)
            calculatedRoutePoints = route.geometry
        } else {
            calculatedRoutePoints = emptyList()
        }
    }

    // Redraw markers, route, and fit camera bounds whenever map, route, or locations change
    fun updateMapContent(map: MapLibreMap) {
        try {
            map.clear()

            // 1. Origin Marker
            if (origin.lat != 0.0 && origin.lng != 0.0) {
                map.addMarker(
                    MarkerOptions()
                        .position(LatLng(origin.lat, origin.lng))
                        .title(origin.name.ifBlank { "Pickup Point" })
                        .snippet("Passenger Origin")
                )
            }

            // 2. Destination Marker
            if (destination.lat != 0.0 && destination.lng != 0.0) {
                map.addMarker(
                    MarkerOptions()
                        .position(LatLng(destination.lat, destination.lng))
                        .title(destination.name.ifBlank { "Destination" })
                        .snippet("Dropoff Point")
                )
            }

            // 3. Optional Pickup Alternative Marker & Corridor Hub Markers
            pickupPoint?.let { pt ->
                if (pt.lat != 0.0 && pt.lng != 0.0) {
                    map.addMarker(
                        MarkerOptions()
                            .position(LatLng(pt.lat, pt.lng))
                            .title(pt.name)
                            .snippet("Optimized Pickup Hub")
                    )
                }
            }
            pickupPoints.forEach { hub ->
                if (hub.lat != 0.0 && hub.lng != 0.0) {
                    map.addMarker(
                        MarkerOptions()
                            .position(LatLng(hub.lat, hub.lng))
                            .title(hub.title)
                            .snippet(if (hub.isRecommended) "★ Recommended Pickup Hub" else "Alternative Corridor Hub")
                    )
                }
            }

            // 4. Live Driver Vehicle Marker
            driverLocation?.let { dLoc ->
                if (dLoc.latitude != 0.0 && dLoc.longitude != 0.0) {
                    map.addMarker(
                        MarkerOptions()
                            .position(dLoc)
                            .title("Driver Vehicle")
                            .snippet("Live GPS Telemetry")
                    )
                }
            }

            // 5. Road Polyline
            val pointsToDraw = if (calculatedRoutePoints.isNotEmpty()) {
                calculatedRoutePoints
            } else if (origin.lat != 0.0 && destination.lat != 0.0 && origin.lat != destination.lat) {
                listOf(
                    LatLng(origin.lat, origin.lng),
                    LatLng(destination.lat, destination.lng)
                )
            } else emptyList()

            if (pointsToDraw.isNotEmpty()) {
                map.addPolyline(
                    PolylineOptions()
                        .addAll(pointsToDraw)
                        .color(AndroidColor.parseColor("#0284C7")) // Electric Blue
                        .width(5.5f)
                )
            }

            // 6. Deviation route line if triggered
            if (showDeviation && pointsToDraw.size > 2) {
                val midIdx = pointsToDraw.size / 2
                val midPt = pointsToDraw[midIdx]
                val devPt = LatLng(midPt.latitude + 0.015, midPt.longitude - 0.015)
                map.addPolyline(
                    PolylineOptions()
                        .addAll(listOf(midPt, devPt, destination.lat.let { LatLng(destination.lat, destination.lng) }))
                        .color(AndroidColor.parseColor("#EF4444")) // Red Danger
                        .width(4.5f)
                )
            }

            // 7. Auto-fit camera bounds
            if (origin.lat != 0.0 && destination.lat != 0.0 &&
                (origin.lat != destination.lat || origin.lng != destination.lng)
            ) {
                val bounds = LatLngBounds.Builder()
                    .include(LatLng(origin.lat, origin.lng))
                    .include(LatLng(destination.lat, destination.lng))
                pickupPoint?.let { bounds.include(LatLng(it.lat, it.lng)) }
                pickupPoints.forEach { bounds.include(LatLng(it.lat, it.lng)) }
                driverLocation?.let { bounds.include(it) }

                map.animateCamera(
                    CameraUpdateFactory.newLatLngBounds(bounds.build(), 120),
                    700
                )
            } else if (origin.lat != 0.0) {
                map.animateCamera(
                    CameraUpdateFactory.newLatLngZoom(LatLng(origin.lat, origin.lng), 14.5),
                    600
                )
            }
        } catch (_: Throwable) {}
    }

    // Effect for updating content when points, locations, or map ready change
    LaunchedEffect(isMapReady, calculatedRoutePoints, origin, destination, driverLocation, pickupPoint, pickupPoints, showDeviation) {
        maplibreMapInstance?.let { map ->
            if (isMapReady) {
                updateMapContent(map)
            }
        }
    }

    // Recenter camera trigger
    LaunchedEffect(recenterTrigger) {
        if (recenterTrigger > 0 && maplibreMapInstance != null && origin.lat != 0.0) {
            maplibreMapInstance?.animateCamera(
                CameraUpdateFactory.newLatLngZoom(LatLng(origin.lat, origin.lng), 15.0),
                600
            )
        }
    }

    Box(modifier = modifier.fillMaxSize()) {
        // AndroidView embedding the native MapLibre MapView
        AndroidView(
            factory = {
                mapView.apply {
                    getMapAsync { maplibreMap ->
                        maplibreMapInstance = maplibreMap

                        // Apply OpenStreetMap tile style JSON
                        val styleJson = OsmTileConfig.buildStyleJson(selectedStyle)
                        maplibreMap.setStyle(Style.Builder().fromJson(styleJson)) {
                            isMapReady = true
                            mapLoadError = null
                            updateMapContent(maplibreMap)
                        }

                        // Map Click Listener
                        maplibreMap.addOnMapClickListener { latLng ->
                            onMapClick?.invoke(latLng.latitude, latLng.longitude)
                            true
                        }

                        // Default camera configuration (Delhi-NCR corridor)
                        maplibreMap.cameraPosition = CameraPosition.Builder()
                            .target(LatLng(origin.lat.takeIf { it != 0.0 } ?: 28.5355, origin.lng.takeIf { it != 0.0 } ?: 77.3910))
                            .zoom(11.8)
                            .build()
                    }
                }
            },
            modifier = Modifier.fillMaxSize()
        )

        // Floating Map Controls: Recenter, Zoom In, Zoom Out, Style Switch
        Column(
            modifier = Modifier
                .align(Alignment.CenterEnd)
                .padding(end = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // Recenter / Locate Button
            FloatingActionButton(
                onClick = {
                    maplibreMapInstance?.let { map ->
                        val targetLat = if (origin.lat != 0.0) origin.lat else 28.4744
                        val targetLng = if (origin.lng != 0.0) origin.lng else 77.5040
                        map.animateCamera(CameraUpdateFactory.newLatLngZoom(LatLng(targetLat, targetLng), 15.0), 600)
                    }
                },
                modifier = Modifier.size(42.dp),
                containerColor = Color.White,
                contentColor = NavyDark,
                shape = CircleShape,
                elevation = FloatingActionButtonDefaults.elevation(3.dp)
            ) {
                Icon(imageVector = Icons.Default.MyLocation, contentDescription = "Recenter Map", modifier = Modifier.size(20.dp))
            }

            // Zoom In Button
            FloatingActionButton(
                onClick = {
                    maplibreMapInstance?.let { map ->
                        val currentZoom = map.cameraPosition.zoom
                        map.animateCamera(CameraUpdateFactory.zoomTo(currentZoom + 1.0), 300)
                    }
                },
                modifier = Modifier.size(42.dp),
                containerColor = Color.White,
                contentColor = NavyDark,
                shape = CircleShape,
                elevation = FloatingActionButtonDefaults.elevation(3.dp)
            ) {
                Icon(imageVector = Icons.Default.Add, contentDescription = "Zoom In", modifier = Modifier.size(22.dp))
            }

            // Zoom Out Button
            FloatingActionButton(
                onClick = {
                    maplibreMapInstance?.let { map ->
                        val currentZoom = map.cameraPosition.zoom
                        map.animateCamera(CameraUpdateFactory.zoomTo(currentZoom - 1.0), 300)
                    }
                },
                modifier = Modifier.size(42.dp),
                containerColor = Color.White,
                contentColor = NavyDark,
                shape = CircleShape,
                elevation = FloatingActionButtonDefaults.elevation(3.dp)
            ) {
                Icon(imageVector = Icons.Default.Remove, contentDescription = "Zoom Out", modifier = Modifier.size(22.dp))
            }

            // Tile Style Switcher Button (OSM Standard <-> Carto Positron)
            FloatingActionButton(
                onClick = {
                    val nextStyle = if (selectedStyle == OsmTileConfig.TileStyle.OPENSTREETMAP_STANDARD) {
                        OsmTileConfig.TileStyle.CARTO_POSITRON
                    } else {
                        OsmTileConfig.TileStyle.OPENSTREETMAP_STANDARD
                    }
                    selectedStyle = nextStyle
                    maplibreMapInstance?.setStyle(Style.Builder().fromJson(OsmTileConfig.buildStyleJson(nextStyle))) {
                        updateMapContent(maplibreMapInstance!!)
                    }
                },
                modifier = Modifier.size(42.dp),
                containerColor = Color.White,
                contentColor = TealGreen,
                shape = CircleShape,
                elevation = FloatingActionButtonDefaults.elevation(3.dp)
            ) {
                Icon(imageVector = Icons.Default.Layers, contentDescription = "Switch Map Style", modifier = Modifier.size(20.dp))
            }
        }

        // OpenStreetMap Attribution Watermark Badge (Always visible & compliant)
        Surface(
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 8.dp, bottom = 8.dp),
            shape = RoundedCornerShape(6.dp),
            color = Color.White.copy(alpha = 0.88f),
            shadowElevation = 1.dp
        ) {
            Text(
                text = OsmTileConfig.OSM_ATTRIBUTION,
                fontSize = 10.sp,
                fontWeight = FontWeight.Medium,
                color = Color(0xFF475569),
                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
            )
        }

        // Loading or Map Initialization Indicator
        if (!isMapReady && mapLoadError == null) {
            Surface(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 16.dp),
                shape = RoundedCornerShape(20.dp),
                color = Color.White.copy(alpha = 0.92f),
                shadowElevation = 2.dp
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp, color = ElectricBlue)
                    Text("Loading OpenStreetMap...", fontSize = 11.sp, color = NavyDark, fontWeight = FontWeight.SemiBold)
                }
            }
        }

        // Error State Card (with Retry)
        mapLoadError?.let { err ->
            Surface(
                modifier = Modifier
                    .align(Alignment.Center)
                    .padding(24.dp),
                shape = RoundedCornerShape(16.dp),
                color = Color.White,
                shadowElevation = 6.dp
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(imageVector = Icons.Default.Warning, contentDescription = null, tint = RedDanger, modifier = Modifier.size(32.dp))
                    Text("Map Connection Error", fontWeight = FontWeight.Bold, color = NavyDark)
                    Text(err, fontSize = 12.sp, color = Color.Gray)
                    Button(
                        onClick = {
                            mapLoadError = null
                            maplibreMapInstance?.setStyle(Style.Builder().fromJson(OsmTileConfig.buildStyleJson(selectedStyle))) {
                                isMapReady = true
                                updateMapContent(maplibreMapInstance!!)
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue)
                    ) {
                        Text("Retry", color = Color.White)
                    }
                }
            }
        }
    }
}
