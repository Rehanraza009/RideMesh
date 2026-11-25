package com.ridemesh.app.ui.screens

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.ParcelCategory
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.ui.components.RideMeshBottomBar
import com.ridemesh.app.ui.navigation.Screen
import com.ridemesh.app.ui.theme.ElectricBlue
import com.ridemesh.app.ui.theme.NavyDark
import com.ridemesh.app.ui.theme.TealGreen
import com.ridemesh.app.ui.viewmodel.PassengerViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ParcelBookingScreen(
    viewModel: PassengerViewModel,
    onNavigateBack: () -> Unit,
    onNavigateToBottomBar: (String) -> Unit
) {
    val origin by viewModel.origin.collectAsState()
    val destination by viewModel.destination.collectAsState()
    val parcelBookings by viewModel.parcelBookings.collectAsState()
    val context = LocalContext.current

    var recipientName by remember { mutableStateOf("Karan Sharma") }
    var recipientPhone by remember { mutableStateOf("+91 91234 56789") }
    var selectedCategory by remember { mutableStateOf(ParcelCategory.DOCUMENTS) }
    var weightKg by remember { mutableDoubleStateOf(1.0) }
    var instructions by remember { mutableStateOf("Leave with reception") }
    var showSuccessDialog by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "RideMesh Express Parcel",
                            fontSize = 17.sp,
                            fontWeight = FontWeight.Bold,
                            color = NavyDark
                        )
                        Text(
                            text = "Same-day courier delivery along daily transit corridors",
                            fontSize = 11.sp,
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
        },
        bottomBar = {
            RideMeshBottomBar(
                currentRoute = Screen.ParcelBooking.route,
                userRole = UserRole.PASSENGER,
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
            // New Parcel Booking Request Card
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = "SEND A PACKAGE",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF64748B),
                            letterSpacing = 1.sp
                        )

                        Spacer(modifier = Modifier.height(12.dp))

                        // Route Addresses Summary
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.TripOrigin, contentDescription = null, tint = ElectricBlue, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Pickup: ${origin.name}", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = NavyDark)
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.LocationOn, contentDescription = null, tint = TealGreen, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Deliver: ${destination.name}", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = NavyDark)
                        }

                        Spacer(modifier = Modifier.height(14.dp))
                        HorizontalDivider(color = Color(0xFFF1F5F9))
                        Spacer(modifier = Modifier.height(12.dp))

                        // Recipient Information
                        OutlinedTextField(
                            value = recipientName,
                            onValueChange = { recipientName = it },
                            label = { Text("Recipient Name") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp)
                        )

                        Spacer(modifier = Modifier.height(10.dp))

                        OutlinedTextField(
                            value = recipientPhone,
                            onValueChange = { recipientPhone = it },
                            label = { Text("Recipient Mobile Number") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp)
                        )

                        Spacer(modifier = Modifier.height(14.dp))

                        // Category Chips
                        Text(
                            text = "PARCEL CATEGORY",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF64748B),
                            letterSpacing = 1.sp
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            ParcelCategory.entries.forEach { cat ->
                                val isSel = cat == selectedCategory
                                Surface(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clickable { selectedCategory = cat },
                                    shape = RoundedCornerShape(8.dp),
                                    color = if (isSel) NavyDark else Color(0xFFF1F5F9)
                                ) {
                                    Text(
                                        text = cat.name.replace("_", " ").lowercase().replaceFirstChar { it.uppercase() },
                                        fontSize = 10.sp,
                                        fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium,
                                        color = if (isSel) Color.White else NavyDark,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 8.dp),
                                        textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                                        maxLines = 1
                                    )
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(14.dp))

                        // Instructions
                        OutlinedTextField(
                            value = instructions,
                            onValueChange = { instructions = it },
                            label = { Text("Delivery Instructions (Optional)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp)
                        )

                        Spacer(modifier = Modifier.height(16.dp))

                        // Estimated Delivery Fare & Action
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text("ESTIMATED FARE", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = Color(0xFF64748B))
                                Text("₹45", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                            }

                            Button(
                                onClick = {
                                    viewModel.submitParcelBooking(
                                        recipientName = recipientName,
                                        recipientPhone = recipientPhone,
                                        category = selectedCategory,
                                        weightKg = weightKg,
                                        instructions = instructions,
                                        onSuccess = {
                                            showSuccessDialog = true
                                        }
                                    )
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = ElectricBlue),
                                shape = RoundedCornerShape(10.dp),
                                contentPadding = PaddingValues(horizontal = 22.dp, vertical = 12.dp)
                            ) {
                                Text("Request Delivery", fontSize = 14.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            // Recent / Active Deliveries List
            item {
                Text(
                    text = "Active & Recent Parcel Deliveries",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = NavyDark
                )
            }

            items(parcelBookings) { pcl ->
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
                                Text("Package #${pcl.id.takeLast(6)}", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                                Text("Recipient: ${pcl.recipientName} (${pcl.recipientPhone})", fontSize = 11.sp, color = Color(0xFF64748B))
                            }
                            Surface(
                                shape = RoundedCornerShape(6.dp),
                                color = if (pcl.status == "IN_TRANSIT") Color(0xFFEFF6FF) else Color(0xFFECFDF5)
                            ) {
                                Text(
                                    text = pcl.status.replace("_", " "),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (pcl.status == "IN_TRANSIT") ElectricBlue else TealGreen,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(8.dp))
                        Text("${pcl.pickupLocation.name} → ${pcl.deliveryLocation.name}", fontSize = 12.sp, color = NavyDark)

                        Spacer(modifier = Modifier.height(6.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Category: ${pcl.category.label}", fontSize = 11.sp, color = Color(0xFF64748B))
                            Text("₹${pcl.estimatedCost}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                        }
                    }
                }
            }
        }
    }

    if (showSuccessDialog) {
        AlertDialog(
            onDismissRequest = { showSuccessDialog = false },
            title = { Text("Parcel Request Registered", fontWeight = FontWeight.Bold) },
            text = {
                Text(
                    "Your parcel delivery request has been broadcasted along the corridor. Drivers traveling this route will be notified to accept pickup.",
                    fontSize = 13.sp,
                    color = Color(0xFF475569)
                )
            },
            confirmButton = {
                Button(onClick = { showSuccessDialog = false }) {
                    Text("OK")
                }
            }
        )
    }
}
