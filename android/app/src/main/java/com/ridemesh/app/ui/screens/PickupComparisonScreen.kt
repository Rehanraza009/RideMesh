package com.ridemesh.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.DirectionsWalk
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.PickupOption
import com.ridemesh.app.ui.components.MapContainer
import com.ridemesh.app.ui.theme.ElectricBlue
import com.ridemesh.app.ui.theme.NavyDark
import com.ridemesh.app.ui.theme.TealGreen
import com.ridemesh.app.ui.viewmodel.PassengerViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PickupComparisonScreen(
    viewModel: PassengerViewModel,
    onNavigateBack: () -> Unit,
    onNavigateToConfirmation: () -> Unit
) {
    val selectedMatch by viewModel.selectedMatch.collectAsState()
    val pickupOptions by viewModel.pickupOptions.collectAsState()
    val selectedPickup by viewModel.selectedPickup.collectAsState()
    val match = selectedMatch ?: return

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "Choose Pickup Point",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = NavyDark
                        )
                        Text(
                            text = "Walk a short distance to reduce driver detour & fare",
                            fontSize = 12.sp,
                            color = Color(0xFF64748B)
                        )
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onNavigateBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = NavyDark)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.White)
            )
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(Color(0xFFF8FAFC))
        ) {
            // Interactive Map Header showing pickup hubs
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(200.dp)
            ) {
                MapContainer(
                    modifier = Modifier.fillMaxSize(),
                    currentLat = selectedPickup?.location?.lat ?: match.offer.origin.lat,
                    currentLng = selectedPickup?.location?.lng ?: match.offer.origin.lng,
                    originLat = match.offer.origin.lat,
                    originLng = match.offer.origin.lng,
                    destLat = match.offer.destination.lat,
                    destLng = match.offer.destination.lng,
                    pickupPoints = pickupOptions.map { opt ->
                        com.ridemesh.app.ui.components.PickupPointMarker(
                            id = opt.id,
                            title = "${opt.name} (${opt.walkMeters}m walk)",
                            lat = opt.location.lat,
                            lng = opt.location.lng,
                            isRecommended = opt.isRecommended
                        )
                    }
                )
                // Overlay Badge
                Surface(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(12.dp),
                    shape = RoundedCornerShape(8.dp),
                    color = Color.White.copy(alpha = 0.95f),
                    shadowElevation = 2.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.AutoMirrored.Filled.DirectionsWalk, contentDescription = null, tint = ElectricBlue, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = "Corridor Meeting Points",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = NavyDark
                        )
                    }
                }
            }

            // Alternatives List
            LazyColumn(
                modifier = Modifier
                    .weight(1f)
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(pickupOptions) { option ->
                    val isSelected = option.id == selectedPickup?.id
                    PickupOptionCard(
                        option = option,
                        isSelected = isSelected,
                        onSelect = { viewModel.selectPickup(option) }
                    )
                }
            }

            // Bottom Confirmation Bar
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = Color.White,
                shadowElevation = 8.dp
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text(
                            text = "Selected Meeting Point",
                            fontSize = 11.sp,
                            color = Color(0xFF64748B),
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = selectedPickup?.name ?: "Doorstep",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            color = NavyDark,
                            maxLines = 1
                        )
                    }

                    Button(
                        onClick = onNavigateToConfirmation,
                        colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp)
                    ) {
                        Text("Continue", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}

@Composable
private fun PickupOptionCard(
    option: PickupOption,
    isSelected: Boolean,
    onSelect: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onSelect() },
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) Color(0xFFEFF6FF) else Color.White
        ),
        border = if (isSelected) androidx.compose.foundation.BorderStroke(1.5.dp, ElectricBlue) else null,
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(
                        selected = isSelected,
                        onClick = onSelect,
                        colors = RadioButtonDefaults.colors(selectedColor = ElectricBlue)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = option.name,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = NavyDark
                            )
                            if (option.isRecommended) {
                                Spacer(modifier = Modifier.width(6.dp))
                                Surface(
                                    color = Color(0xFFECFDF5),
                                    shape = RoundedCornerShape(4.dp)
                                ) {
                                    Text(
                                        text = "RECOMMENDED",
                                        fontSize = 9.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = TealGreen,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                    )
                                }
                            }
                        }
                        Text(
                            text = option.location.address,
                            fontSize = 11.sp,
                            color = Color(0xFF64748B)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            // Metrics Row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(if (isSelected) Color.White else Color(0xFFF8FAFC), RoundedCornerShape(8.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                MetricPill("Walk", if (option.walkMeters == 0) "0 m" else "${option.walkMeters}m (~${option.walkMinutes} min)")
                MetricPill("Driver Detour", "${option.driverDetourKm} km")
                MetricPill("Time Saved", if (option.timeSavedMinutes > 0) "+${option.timeSavedMinutes} min" else "Baseline")
                MetricPill("Suitability", "${option.utilityScore}%")
            }

            Spacer(modifier = Modifier.height(6.dp))

            Text(
                text = option.rationale,
                fontSize = 11.sp,
                color = Color(0xFF64748B),
                lineHeight = 15.sp
            )
        }
    }
}

@Composable
private fun MetricPill(label: String, value: String) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(text = label, fontSize = 9.sp, color = Color(0xFF64748B), fontWeight = FontWeight.Medium)
        Text(text = value, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = NavyDark)
    }
}
