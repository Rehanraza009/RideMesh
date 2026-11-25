package com.ridemesh.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.ui.theme.ElectricBlue
import com.ridemesh.app.ui.theme.NavyDark
import com.ridemesh.app.ui.theme.TealGreen
import com.ridemesh.app.ui.viewmodel.PassengerViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BookingConfirmationScreen(
    viewModel: PassengerViewModel,
    onNavigateBack: () -> Unit,
    onChangePickup: () -> Unit,
    onConfirmed: () -> Unit
) {
    val selectedMatch by viewModel.selectedMatch.collectAsState()
    val selectedPickup by viewModel.selectedPickup.collectAsState()
    val departureDate by viewModel.departureDate.collectAsState()
    val departureTime by viewModel.departureTime.collectAsState()
    val seatsRequested by viewModel.seatsRequested.collectAsState()
    val match = selectedMatch ?: return
    val pickup = selectedPickup ?: return

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "Review & Confirm Ride",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = NavyDark
                    )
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
                .padding(16.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                // Driver Information Card
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = Color(0xFFE2E8F0),
                            modifier = Modifier.size(46.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Default.Person, contentDescription = null, tint = NavyDark)
                            }
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = match.offer.driverName,
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = NavyDark
                            )
                            Text(
                                text = "${match.offer.vehicle} (${match.offer.plate})",
                                fontSize = 12.sp,
                                color = Color(0xFF64748B)
                            )
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Star, contentDescription = null, tint = Color(0xFFD97706), modifier = Modifier.size(12.dp))
                                Spacer(modifier = Modifier.width(2.dp))
                                Text("${match.offer.driverRating} Rating", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF92400E))
                            }
                        }
                    }
                }

                // Corridor Itinerary Card
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = "RIDE ITINERARY",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF64748B),
                            letterSpacing = 1.sp
                        )
                        Spacer(modifier = Modifier.height(10.dp))

                        // Pickup
                        Row(verticalAlignment = Alignment.Top) {
                            Icon(Icons.Default.Place, contentDescription = null, tint = ElectricBlue, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Pickup: ${pickup.name}",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = NavyDark
                                )
                                Text(
                                    text = if (pickup.walkMeters > 0) "${pickup.walkMeters}m walk (~${pickup.walkMinutes} min)" else "Doorstep meeting point",
                                    fontSize = 12.sp,
                                    color = Color(0xFF64748B)
                                )
                            }
                            TextButton(onClick = onChangePickup, contentPadding = PaddingValues(0.dp)) {
                                Text("Change", fontSize = 12.sp, color = ElectricBlue)
                            }
                        }

                        Spacer(modifier = Modifier.height(8.dp))

                        // Destination
                        Row(verticalAlignment = Alignment.Top) {
                            Icon(Icons.Default.LocationOn, contentDescription = null, tint = TealGreen, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(10.dp))
                            Column {
                                Text(
                                    text = "Destination: ${match.offer.destination.name}",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = NavyDark
                                )
                                Text(
                                    text = match.offer.destination.address,
                                    fontSize = 12.sp,
                                    color = Color(0xFF64748B)
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(12.dp))
                        HorizontalDivider(color = Color(0xFFF1F5F9))
                        Spacer(modifier = Modifier.height(10.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Service Category", fontSize = 12.sp, color = Color(0xFF64748B))
                            Text(match.offer.serviceType.displayName, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ElectricBlue)
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Compatibility Score", fontSize = 12.sp, color = Color(0xFF64748B))
                            Text("${match.compatibilityScore}/100 Match", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = TealGreen)
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Scheduled Departure", fontSize = 12.sp, color = Color(0xFF64748B))
                            Text("$departureDate, $departureTime", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Seats Reserved", fontSize = 12.sp, color = Color(0xFF64748B))
                            Text("$seatsRequested Seat(s)", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                        }
                    }
                }

                // Transparent Fare Breakdown Card
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = "COST-SHARING BREAKDOWN",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF64748B),
                            letterSpacing = 1.sp
                        )
                        Spacer(modifier = Modifier.height(8.dp))

                        FareRow("Distance Contribution (${match.costBreakdown.distanceKm.toInt()} km)", "₹${match.costBreakdown.energyOperatingCost}")
                        FareRow("Toll Bridge Share", "₹${match.costBreakdown.tollShare}")
                        FareRow("Platform & Safety Fee", "₹${match.costBreakdown.platformFee}")

                        Spacer(modifier = Modifier.height(6.dp))
                        HorizontalDivider(color = Color(0xFFF1F5F9))
                        Spacer(modifier = Modifier.height(8.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Total Shared Fare", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                            Text("₹${match.costBreakdown.totalFare}", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = ElectricBlue)
                        }

                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "You save ${match.costBreakdown.savingsPercent}% compared to ₹${match.costBreakdown.soloCabComparison} solo ride hail.",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = TealGreen
                        )
                    }
                }

                // Payment Method Selector (Figma Screen 09)
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Surface(shape = CircleShape, color = Color(0xFFEFF6FF), modifier = Modifier.size(36.dp)) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(Icons.Default.AccountBalanceWallet, contentDescription = null, tint = ElectricBlue, modifier = Modifier.size(18.dp))
                                }
                            }
                            Spacer(modifier = Modifier.width(10.dp))
                            Column {
                                Text("Payment Method", fontSize = 11.sp, color = Color(0xFF64748B))
                                Text("Pay with UPI (GPay, PhonePe, Paytm)", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                            }
                        }
                        Text("Change", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ElectricBlue)
                    }
                }
            }

            // Confirm Action
            Button(
                onClick = {
                    viewModel.confirmBooking(onSuccess = onConfirmed)
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
                colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(
                    text = "Confirm Ride (₹${match.costBreakdown.totalFare})",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

@Composable
private fun FareRow(label: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 3.dp),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(text = label, fontSize = 12.sp, color = Color(0xFF64748B))
        Text(text = value, fontSize = 12.sp, fontWeight = FontWeight.Medium, color = NavyDark)
    }
}
