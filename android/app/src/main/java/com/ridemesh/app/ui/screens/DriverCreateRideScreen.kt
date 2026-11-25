package com.ridemesh.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.ServiceType
import com.ridemesh.app.ui.theme.ElectricBlue
import com.ridemesh.app.ui.theme.NavyDark
import com.ridemesh.app.ui.theme.TealGreen
import com.ridemesh.app.ui.viewmodel.DriverViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DriverCreateRideScreen(
    viewModel: DriverViewModel,
    onNavigateBack: () -> Unit,
    onPublished: () -> Unit
) {
    var origin by remember { mutableStateOf("Pari Chowk, Greater Noida") }
    var destination by remember { mutableStateOf("Sector 62, Noida") }
    var departureDate by remember { mutableStateOf("Today") }
    var departureTime by remember { mutableStateOf("08:35 AM") }
    var selectedServiceType by remember { mutableStateOf(ServiceType.CAB) }
    var availableSeats by remember { mutableIntStateOf(3) }
    var pricePerSeat by remember { mutableIntStateOf(65) }
    var maxDetourKm by remember { mutableDoubleStateOf(3.5) }

    val maxSeatsAllowed = when (selectedServiceType) {
        ServiceType.BIKE -> 1
        ServiceType.AUTO -> 3
        ServiceType.CAB -> 4
        ServiceType.CAB_XL -> 6
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "Offer Corridor Carpool",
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
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Vehicle Category Selector
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "YOUR VEHICLE TYPE",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF64748B),
                        letterSpacing = 1.sp
                    )
                    Text(
                        text = "Select vehicle category you are offering for carpool",
                        fontSize = 12.sp,
                        color = Color(0xFF64748B)
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        DriverVehicleCard(
                            service = ServiceType.BIKE,
                            icon = Icons.Default.TwoWheeler,
                            isSelected = selectedServiceType == ServiceType.BIKE,
                            onClick = {
                                selectedServiceType = ServiceType.BIKE
                                availableSeats = 1
                                pricePerSeat = 25
                            },
                            modifier = Modifier.weight(1f)
                        )
                        DriverVehicleCard(
                            service = ServiceType.AUTO,
                            icon = Icons.Default.ElectricRickshaw,
                            isSelected = selectedServiceType == ServiceType.AUTO,
                            onClick = {
                                selectedServiceType = ServiceType.AUTO
                                availableSeats = 2
                                pricePerSeat = 40
                            },
                            modifier = Modifier.weight(1f)
                        )
                        DriverVehicleCard(
                            service = ServiceType.CAB,
                            icon = Icons.Default.DirectionsCar,
                            isSelected = selectedServiceType == ServiceType.CAB,
                            onClick = {
                                selectedServiceType = ServiceType.CAB
                                availableSeats = 3
                                pricePerSeat = 65
                            },
                            modifier = Modifier.weight(1f)
                        )
                        DriverVehicleCard(
                            service = ServiceType.CAB_XL,
                            icon = Icons.Default.AirportShuttle,
                            isSelected = selectedServiceType == ServiceType.CAB_XL,
                            onClick = {
                                selectedServiceType = ServiceType.CAB_XL
                                availableSeats = 5
                                pricePerSeat = 95
                            },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            // Route & Schedule
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "ROUTE & SCHEDULE",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF64748B),
                        letterSpacing = 1.sp
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    OutlinedTextField(
                        value = origin,
                        onValueChange = { origin = it },
                        label = { Text("Corridor Starting Point") },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                        leadingIcon = { Icon(Icons.Default.TripOrigin, contentDescription = null, tint = ElectricBlue) }
                    )

                    Spacer(modifier = Modifier.height(10.dp))

                    OutlinedTextField(
                        value = destination,
                        onValueChange = { destination = it },
                        label = { Text("Corridor Destination") },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                        leadingIcon = { Icon(Icons.Default.LocationOn, contentDescription = null, tint = TealGreen) }
                    )

                    Spacer(modifier = Modifier.height(10.dp))

                    // Date & Time Row
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = departureDate,
                            onValueChange = { departureDate = it },
                            label = { Text("Date") },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp),
                            leadingIcon = { Icon(Icons.Default.CalendarToday, contentDescription = null, tint = NavyDark) }
                        )

                        OutlinedTextField(
                            value = departureTime,
                            onValueChange = { departureTime = it },
                            label = { Text("Departure Time") },
                            modifier = Modifier.weight(1.2f),
                            shape = RoundedCornerShape(10.dp),
                            leadingIcon = { Icon(Icons.Default.Schedule, contentDescription = null, tint = NavyDark) }
                        )
                    }
                }
            }

            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "CAPACITY & ECONOMIC PARAMETERS",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF64748B),
                        letterSpacing = 1.sp
                    )

                    Spacer(modifier = Modifier.height(14.dp))

                    // Seats stepper
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Text("Available Passenger Seats", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = NavyDark)
                            Text("Max $maxSeatsAllowed for ${selectedServiceType.displayName}", fontSize = 11.sp, color = Color(0xFF64748B))
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(onClick = { availableSeats = (availableSeats - 1).coerceAtLeast(1) }) {
                                Text("-", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                            }
                            Text("$availableSeats", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                            IconButton(onClick = { availableSeats = (availableSeats + 1).coerceAtMost(maxSeatsAllowed) }) {
                                Text("+", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // Price per seat
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Contribution Per Seat", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = NavyDark)
                        Text("₹$pricePerSeat", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TealGreen)
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // Max Detour
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Max Accepted Detour", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = NavyDark)
                        Text("${maxDetourKm} km", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = ElectricBlue)
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            Button(
                onClick = {
                    viewModel.publishOffer(
                        originName = origin,
                        destinationName = destination,
                        date = departureDate,
                        time = departureTime,
                        serviceType = selectedServiceType,
                        seats = availableSeats,
                        pricePerSeat = pricePerSeat,
                        maxDetourKm = maxDetourKm,
                        onSuccess = onPublished
                    )
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
                colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                shape = RoundedCornerShape(12.dp)
            ) {
                Icon(Icons.Default.Check, contentDescription = null)
                Spacer(modifier = Modifier.width(8.dp))
                Text("Publish Corridor Carpool", fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun DriverVehicleCard(
    service: ServiceType,
    icon: ImageVector,
    isSelected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier.clickable { onClick() },
        shape = RoundedCornerShape(10.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) ElectricBlue.copy(alpha = 0.08f) else Color(0xFFF8FAFC)
        ),
        border = if (isSelected) BorderStroke(1.5.dp, ElectricBlue) else BorderStroke(1.dp, Color(0xFFE2E8F0)),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 10.dp, horizontal = 4.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                imageVector = icon,
                contentDescription = service.displayName,
                tint = if (isSelected) ElectricBlue else Color(0xFF64748B),
                modifier = Modifier.size(24.dp)
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = service.displayName,
                fontSize = 11.sp,
                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                color = if (isSelected) ElectricBlue else NavyDark
            )
        }
    }
}
