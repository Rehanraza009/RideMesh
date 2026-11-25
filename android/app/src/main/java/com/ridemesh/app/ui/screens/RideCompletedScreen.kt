package com.ridemesh.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import com.ridemesh.app.ui.theme.*
import com.ridemesh.app.ui.viewmodel.PassengerViewModel

/**
 * 12. Ride Completed Screen
 * Approved Figma Visual Baseline:
 * - "Thank you for your ride" header
 * - Detailed fare receipt (Total Paid ₹82 via UPI)
 * - 5-star rating component for Captain
 * - Feedback tags & Report a Problem support action
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RideCompletedScreen(
    viewModel: PassengerViewModel,
    onNavigateHome: () -> Unit
) {
    val activeBooking by viewModel.activeBooking.collectAsState()
    var selectedRating by remember { mutableIntStateOf(5) }
    var selectedChips by remember { mutableStateOf(setOf("Safe Driving", "On Time")) }
    var showReportDialog by remember { mutableStateOf(false) }

    val feedbackTags = listOf("Safe Driving", "Clean Vehicle", "On Time", "Polite", "Smooth Route", "Great Music")

    val booking = activeBooking

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Trip Summary", fontWeight = FontWeight.Bold, color = NavyDark, fontSize = 17.sp) },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = SurfaceCard)
            )
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(BackgroundLight)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Success Checkmark & Thank You Header
            Surface(
                shape = CircleShape,
                color = TealTint,
                border = BorderStroke(2.dp, TealGreen),
                modifier = Modifier.size(64.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.Check, contentDescription = null, tint = TealGreen, modifier = Modifier.size(36.dp))
                }
            }

            Text(
                text = "Thank you for riding with RideMesh!",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = TextPrimary
            )
            Text(
                text = "You helped prevent ~0.8kg CO₂ on this shared corridor trip",
                fontSize = 12.sp,
                color = TealGreen,
                fontWeight = FontWeight.SemiBold
            )

            // Fare Receipt Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = SurfaceCard),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Total Amount Paid", fontSize = 14.sp, color = TextSecondary)
                        Text(
                            text = "₹${booking?.totalFare ?: 82}",
                            fontSize = 24.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = NavyPrimary
                        )
                    }
                    Spacer(modifier = Modifier.height(4.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.CheckCircle, contentDescription = null, tint = TealGreen, modifier = Modifier.size(14.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Paid via UPI (Auto-settled)", fontSize = 12.sp, color = TealGreen, fontWeight = FontWeight.SemiBold)
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp), color = SurfaceBorder)

                    // Route Summary
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Place, contentDescription = null, tint = TealGreen, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(booking?.pickupPoint?.name ?: "Jamia Millia Islamia", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = TextPrimary)
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.LocationOn, contentDescription = null, tint = RedDanger, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(booking?.destination?.name ?: "Botanical Garden (Blue Line)", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = TextPrimary)
                    }
                }
            }

            // Rating Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = SurfaceCard),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = "How was your ride with ${booking?.driverName ?: "Rohit"}?",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary
                    )
                    Spacer(modifier = Modifier.height(12.dp))

                    // Star Bar
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (i in 1..5) {
                            Icon(
                                imageVector = if (i <= selectedRating) Icons.Default.Star else Icons.Default.StarBorder,
                                contentDescription = "$i Star",
                                tint = if (i <= selectedRating) AmberWarning else TextMuted,
                                modifier = Modifier
                                    .size(36.dp)
                                    .clickable { selectedRating = i }
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(16.dp))

                    // Feedback Tag Chips
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        val chunked = feedbackTags.chunked(3)
                        chunked.forEach { rowChips ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)
                            ) {
                                rowChips.forEach { chip ->
                                    val isSelected = selectedChips.contains(chip)
                                    Surface(
                                        shape = RoundedCornerShape(20.dp),
                                        color = if (isSelected) BlueTint else SurfaceCard,
                                        border = BorderStroke(1.dp, if (isSelected) PrimaryBlue else SurfaceBorder),
                                        modifier = Modifier.clickable {
                                            selectedChips = if (isSelected) selectedChips - chip else selectedChips + chip
                                        }
                                    ) {
                                        Text(
                                            text = chip,
                                            fontSize = 12.sp,
                                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                                            color = if (isSelected) PrimaryBlue else TextSecondary,
                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Action Buttons
            Button(
                onClick = onNavigateHome,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
            ) {
                Text("Submit & Back to Home", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
            }

            TextButton(
                onClick = { showReportDialog = true }
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.HelpOutline, contentDescription = null, tint = RedDanger, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Report a Problem with this ride", color = RedDanger, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }

    if (showReportDialog) {
        AlertDialog(
            onDismissRequest = { showReportDialog = false },
            title = { Text("Report a Problem", fontWeight = FontWeight.Bold) },
            text = {
                Text("Our 24x7 RideMesh Safety and Support Team will review your report and contact you within 15 minutes.")
            },
            confirmButton = {
                Button(
                    onClick = { showReportDialog = false },
                    colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                ) {
                    Text("Submit Ticket")
                }
            },
            dismissButton = {
                TextButton(onClick = { showReportDialog = false }) { Text("Cancel") }
            }
        )
    }
}

