package com.ridemesh.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.RideState
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.ui.components.RideMeshBottomBar
import com.ridemesh.app.ui.components.RideMeshLogo
import com.ridemesh.app.ui.navigation.Screen
import com.ridemesh.app.ui.theme.ElectricBlue
import com.ridemesh.app.ui.theme.NavyDark
import com.ridemesh.app.ui.theme.TealGreen
import com.ridemesh.app.ui.viewmodel.DriverViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DriverDashboardScreen(
    viewModel: DriverViewModel,
    onCreateRide: () -> Unit,
    onViewRequests: () -> Unit,
    onNavigateToBottomBar: (String) -> Unit,
    onNavigateToProfile: () -> Unit
) {
    val isOnline by viewModel.isOnline.collectAsState()
    val todayEarnings by viewModel.todayEarnings.collectAsState()
    val completedCount by viewModel.completedRidesCount.collectAsState()
    val activeBooking by viewModel.activeBooking.collectAsState()
    val incomingRequests by viewModel.incomingRequests.collectAsState()
    val statusMessage by viewModel.statusMessage.collectAsState()

    Scaffold(
        bottomBar = {
            RideMeshBottomBar(
                currentRoute = Screen.DriverDashboard.route,
                userRole = UserRole.DRIVER,
                onNavigate = onNavigateToBottomBar
            )
        }
    ) { paddingValues ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(Color(0xFFF8FAFC))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Header Bar (NO passenger/driver switch; direct profile access)
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        RideMeshLogo(size = 36.dp)
                        Spacer(modifier = Modifier.width(10.dp))
                        Column {
                            Text(
                                text = "RideMesh Captain",
                                fontSize = 17.sp,
                                fontWeight = FontWeight.Bold,
                                color = NavyDark
                            )
                            Text(
                                text = if (isOnline) "ONLINE & AVAILABLE" else "OFFLINE",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (isOnline) TealGreen else Color(0xFF64748B)
                            )
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Switch(
                            checked = isOnline,
                            onCheckedChange = { viewModel.toggleOnline(it) },
                            colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = TealGreen)
                        )
                        Spacer(modifier = Modifier.width(12.dp))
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
            }

            // Today's Earnings Card
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = NavyDark),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                ) {
                    Column(modifier = Modifier.padding(18.dp)) {
                        Text(
                            text = "TODAY'S OPERATING EARNINGS",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White.copy(alpha = 0.7f),
                            letterSpacing = 1.sp
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "₹$todayEarnings",
                                fontSize = 32.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text(
                                text = "$completedCount Carpool(s) Completed",
                                fontSize = 13.sp,
                                color = TealGreen,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }
            }

            // Quick Actions Row
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Button(
                        onClick = onCreateRide,
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Offer a Ride", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }

                    OutlinedButton(
                        onClick = onViewRequests,
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = NavyDark)
                    ) {
                        Icon(Icons.Default.Notifications, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Requests (${incomingRequests.size})", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            statusMessage?.let { msg ->
                item {
                    Text(
                        text = msg,
                        fontSize = 12.sp,
                        color = if (msg.contains("accepted", ignoreCase = true) || msg.contains("completed", ignoreCase = true)) TealGreen else ElectricBlue
                    )
                }
            }

            // Active Ride Lifecycle Controller (If active booking exists)
            activeBooking?.let { active ->
                item {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        border = androidx.compose.foundation.BorderStroke(1.dp, ElectricBlue),
                        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(10.dp)
                                            .background(TealGreen, CircleShape)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = "ACTIVE CARPOOL",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = ElectricBlue
                                    )
                                }
                                Text(
                                    text = active.state.name,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = NavyDark
                                )
                            }

                            Spacer(modifier = Modifier.height(10.dp))
                            Text(
                                text = "Passenger: ${active.passengerName} (${active.seats} seat)",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = NavyDark
                            )
                            Text(
                                text = "Pickup: ${active.pickupPoint?.name ?: "Doorstep"}",
                                fontSize = 12.sp,
                                color = Color(0xFF64748B)
                            )

                            Spacer(modifier = Modifier.height(14.dp))

                            // State Transition Action Buttons
                            when (active.state) {
                                RideState.CONFIRMED -> {
                                    Button(
                                        onClick = { viewModel.transitionActiveRide(RideState.DRIVER_EN_ROUTE) },
                                        modifier = Modifier.fillMaxWidth(),
                                        colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("Start Route (Driver En Route)")
                                    }
                                }
                                RideState.DRIVER_EN_ROUTE -> {
                                    Button(
                                        onClick = { viewModel.transitionActiveRide(RideState.PICKED_UP) },
                                        modifier = Modifier.fillMaxWidth(),
                                        colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("Confirm Passenger Picked Up")
                                    }
                                }
                                RideState.PICKED_UP -> {
                                    Button(
                                        onClick = { viewModel.transitionActiveRide(RideState.IN_PROGRESS) },
                                        modifier = Modifier.fillMaxWidth(),
                                        colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("Begin Trip (In Progress)")
                                    }
                                }
                                RideState.IN_PROGRESS -> {
                                    Button(
                                        onClick = { viewModel.transitionActiveRide(RideState.COMPLETED) },
                                        modifier = Modifier.fillMaxWidth(),
                                        colors = ButtonDefaults.buttonColors(containerColor = TealGreen),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("Complete Carpool Trip")
                                    }
                                }
                                else -> {}
                            }
                        }
                    }
                }
            }

            // Pending Passenger Requests Preview
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Incoming Commuter Requests",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = NavyDark
                    )
                    Text(
                        text = "${incomingRequests.size} Pending",
                        fontSize = 12.sp,
                        color = Color(0xFF64748B)
                    )
                }
            }

            items(incomingRequests) { req ->
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text(req.passengerName, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                                Text("Wants ${req.seatsRequested} seat • Dep: ${req.departureTime}", fontSize = 12.sp, color = Color(0xFF64748B))
                            }
                            Text("₹65", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TealGreen)
                        }

                        Spacer(modifier = Modifier.height(6.dp))
                        Text("Pickup: ${req.origin.name}", fontSize = 12.sp, color = NavyDark)

                        Spacer(modifier = Modifier.height(10.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Button(
                                onClick = { viewModel.acceptRequest(req) },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(containerColor = TealGreen),
                                shape = RoundedCornerShape(8.dp)
                            ) {
                                Text("Accept", fontSize = 13.sp)
                            }
                            OutlinedButton(
                                onClick = { viewModel.rejectRequest(req) },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(8.dp)
                            ) {
                                Text("Decline", fontSize = 13.sp, color = Color(0xFFDC2626))
                            }
                        }
                    }
                }
            }
        }
    }
}
