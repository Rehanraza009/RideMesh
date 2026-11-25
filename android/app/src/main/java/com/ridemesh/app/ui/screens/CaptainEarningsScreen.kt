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
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.ui.components.RideMeshBottomBar
import com.ridemesh.app.ui.navigation.Screen
import com.ridemesh.app.ui.theme.*
import com.ridemesh.app.ui.viewmodel.DriverViewModel

/**
 * D9. Captain Earnings & Payout Screen
 * Approved Figma Visual Baseline:
 * - Time filters: Today | This Week | This Month
 * - Hero stats card: Total Earnings ₹1,280, 5 Rides, 42.6 km
 * - Recent Payouts list (₹2,850 via UPI, ₹1,950 via UPI)
 * - Withdraw / Payout Request action with UPI ID
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CaptainEarningsScreen(
    viewModel: DriverViewModel,
    onNavigateBack: () -> Unit,
    onNavigateToBottomBar: (String) -> Unit
) {
    var selectedFilter by remember { mutableStateOf("Today") }
    var showWithdrawDialog by remember { mutableStateOf(false) }
    var showSuccessToast by remember { mutableStateOf(false) }

    val earningsAmount = when (selectedFilter) {
        "Today" -> 1280
        "This Week" -> 7450
        else -> 28900
    }
    val ridesCount = when (selectedFilter) {
        "Today" -> 5
        "This Week" -> 28
        else -> 114
    }
    val kmDriven = when (selectedFilter) {
        "Today" -> 42.6
        "This Week" -> 246.0
        else -> 980.5
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Earnings & Payouts", fontWeight = FontWeight.Bold, color = NavyDark, fontSize = 17.sp) },
                navigationIcon = {
                    IconButton(onClick = onNavigateBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = NavyDark)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = SurfaceCard)
            )
        },
        bottomBar = {
            RideMeshBottomBar(
                currentRoute = Screen.CaptainEarnings.route,
                userRole = UserRole.DRIVER,
                onNavigate = onNavigateToBottomBar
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
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Segmented Filter Tabs (Today | This Week | This Month)
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = Color(0xFFE2E8F0),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    listOf("Today", "This Week", "This Month").forEach { filter ->
                        val isSelected = selectedFilter == filter
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = if (isSelected) SurfaceCard else Color.Transparent,
                            shadowElevation = if (isSelected) 2.dp else 0.dp,
                            modifier = Modifier
                                .weight(1f)
                                .clickable { selectedFilter = filter }
                        ) {
                            Box(modifier = Modifier.padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                                Text(
                                    text = filter,
                                    fontSize = 13.sp,
                                    fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                    color = if (isSelected) NavyPrimary else TextSecondary
                                )
                            }
                        }
                    }
                }
            }

            // Total Earnings Hero Card (Figma D9)
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = SurfaceCard),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("Total Net Earnings", fontSize = 13.sp, color = TextSecondary)
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "₹$earningsAmount",
                        fontSize = 36.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = NavyPrimary
                    )

                    Spacer(modifier = Modifier.height(16.dp))

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(BackgroundLight, RoundedCornerShape(12.dp))
                            .padding(vertical = 12.dp, horizontal = 16.dp),
                        horizontalArrangement = Arrangement.SpaceAround
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("Rides Completed", fontSize = 11.sp, color = TextSecondary)
                            Text("$ridesCount Rides", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = PrimaryBlue)
                        }
                        Box(modifier = Modifier.width(1.dp).height(30.dp).background(SurfaceBorder))
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("Distance Driven", fontSize = 11.sp, color = TextSecondary)
                            Text("$kmDriven km", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = TealGreen)
                        }
                    }
                }
            }

            // Recent Payouts Section
            Text("Recent Payouts", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = TextPrimary)

            PayoutItem(amount = 2850, date = "20 Jan", method = "Paid via UPI (aman@okhdfcbank)")
            PayoutItem(amount = 1950, date = "13 Jan", method = "Paid via UPI (aman@okhdfcbank)")
            PayoutItem(amount = 3200, date = "06 Jan", method = "Paid via UPI (aman@okhdfcbank)")

            Spacer(modifier = Modifier.height(10.dp))

            // Action Button
            Button(
                onClick = { showWithdrawDialog = true },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
            ) {
                Icon(Icons.Default.AccountBalanceWallet, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(8.dp))
                Text("Request Payout to UPI", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
            }
        }
    }

    if (showWithdrawDialog) {
        AlertDialog(
            onDismissRequest = { showWithdrawDialog = false },
            title = { Text("Instant UPI Payout", fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    Text("Transfer available balance ₹$earningsAmount directly to your verified UPI ID:")
                    Spacer(modifier = Modifier.height(8.dp))
                    Surface(shape = RoundedCornerShape(8.dp), color = BackgroundLight, border = BorderStroke(1.dp, SurfaceBorder), modifier = Modifier.fillMaxWidth()) {
                        Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Verified, contentDescription = null, tint = TealGreen, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("aman@okhdfcbank", fontWeight = FontWeight.Bold, color = TextPrimary)
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showWithdrawDialog = false
                        showSuccessToast = true
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                ) {
                    Text("Confirm Transfer")
                }
            },
            dismissButton = {
                TextButton(onClick = { showWithdrawDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showSuccessToast) {
        AlertDialog(
            onDismissRequest = { showSuccessToast = false },
            title = { Text("Payout Initiated ✓", color = TealGreen, fontWeight = FontWeight.Bold) },
            text = { Text("Transfer request for ₹$earningsAmount processed successfully. Settlement will credit within 10 minutes.") },
            confirmButton = {
                Button(onClick = { showSuccessToast = false }) { Text("OK") }
            }
        )
    }
}

@Composable
private fun PayoutItem(amount: Int, date: String, method: String) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = SurfaceCard),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(shape = CircleShape, color = TealTint, modifier = Modifier.size(38.dp)) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.ArrowDownward, contentDescription = null, tint = TealGreen, modifier = Modifier.size(20.dp))
                    }
                }
                Spacer(modifier = Modifier.width(12.dp))
                Column {
                    Text("₹$amount", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                    Text(method, fontSize = 11.sp, color = TextSecondary)
                }
            }
            Text(date, fontSize = 12.sp, fontWeight = FontWeight.Medium, color = TextSecondary)
        }
    }
}

