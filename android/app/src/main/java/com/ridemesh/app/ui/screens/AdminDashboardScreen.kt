package com.ridemesh.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import com.ridemesh.app.data.model.CaptainVerificationApplication
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.data.model.VerificationStatus
import com.ridemesh.app.ui.components.RideMeshBottomBar
import com.ridemesh.app.ui.components.RideMeshLogo
import com.ridemesh.app.ui.navigation.Screen
import com.ridemesh.app.ui.theme.*
import com.ridemesh.app.ui.viewmodel.AdminViewModel

/**
 * A1. Admin Operations Dashboard
 * Approved Figma Visual Baseline:
 * - Verification Queue: 24 pending
 * - Operational KPI Metrics: 1,240 Total Drivers, 386 Active Today, 186 Active Bookings, 12 Expiring Docs
 * - Quick Cards: Driver Verification, Vehicle & Documents, Service Configuration, Reports & Analytics
 * - Pending Captain Applications list
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminDashboardScreen(
    viewModel: AdminViewModel,
    onNavigateToReview: (String) -> Unit,
    onNavigateToCityConfig: () -> Unit,
    onNavigateToBottomBar: (String) -> Unit
) {
    val applications by viewModel.applications.collectAsState()
    val totalDrivers by viewModel.totalDriversCount.collectAsState()
    val activeToday by viewModel.activeTodayCount.collectAsState()
    val activeBookings by viewModel.activeBookingsCount.collectAsState()
    val expiringDocs by viewModel.expiringDocsCount.collectAsState()
    val statusMessage by viewModel.statusMessage.collectAsState()

    val pendingCount = applications.count { it.overallStatus == VerificationStatus.UNDER_REVIEW }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        RideMeshLogo(size = 32.dp)
                        Spacer(modifier = Modifier.width(10.dp))
                        Column {
                            Text("RideMesh Admin", fontWeight = FontWeight.Bold, color = NavyPrimary, fontSize = 17.sp)
                            Text("Operations & Compliance Control", fontSize = 11.sp, color = TextSecondary)
                        }
                    }
                },
                actions = {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = RedTint,
                        modifier = Modifier.padding(end = 12.dp)
                    ) {
                        Text(
                            text = "Admin Access",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = RedDanger,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = SurfaceCard)
            )
        },
        bottomBar = {
            RideMeshBottomBar(
                currentRoute = Screen.AdminDashboard.route,
                userRole = UserRole.ADMIN,
                onNavigate = onNavigateToBottomBar
            )
        }
    ) { paddingValues ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(BackgroundLight)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Hero Queue Banner (Figma A1)
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = NavyPrimary)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(20.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Text("VERIFICATION QUEUE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.White.copy(0.7f), letterSpacing = 1.sp)
                            Spacer(modifier = Modifier.height(4.dp))
                            Text("$pendingCount Pending", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = Color.White)
                            Text("Captain onboarding documents requiring review", fontSize = 12.sp, color = TealGreen)
                        }
                        Surface(shape = CircleShape, color = Color.White.copy(0.12f), modifier = Modifier.size(52.dp)) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Default.FactCheck, contentDescription = null, tint = Color.White, modifier = Modifier.size(28.dp))
                            }
                        }
                    }
                }
            }

            // 4 Key KPI Metrics Cards (Figma A1)
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    KpiCard("Drivers", "$totalDrivers", Icons.Default.People, PrimaryBlue, Modifier.weight(1f))
                    KpiCard("Active Today", "$activeToday", Icons.Default.DirectionsCar, TealGreen, Modifier.weight(1f))
                }
            }
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    KpiCard("Active Bookings", "$activeBookings", Icons.Default.Route, AmberWarning, Modifier.weight(1f))
                    KpiCard("Expiring Docs", "$expiringDocs", Icons.Default.Warning, RedDanger, Modifier.weight(1f))
                }
            }

            // Operational Action Cards (Figma A1)
            item {
                Text("Operational Modules", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = TextPrimary)
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    AdminNavCard("City & Service Config", "Enable/disable vehicles", Icons.Default.Tune, PrimaryBlue, Modifier.weight(1f)) {
                        onNavigateToCityConfig()
                    }
                    AdminNavCard("Driver Verification", "$pendingCount in queue", Icons.Default.VerifiedUser, TealGreen, Modifier.weight(1f)) {
                        applications.firstOrNull()?.let { onNavigateToReview(it.id) }
                    }
                }
            }

            // Pending Verification Applications List
            item {
                Spacer(modifier = Modifier.height(4.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Driver Applications", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = TextPrimary)
                    Text("${applications.size} Total", fontSize = 12.sp, color = TextSecondary)
                }
            }

            items(applications) { app ->
                ApplicationItem(
                    app = app,
                    onClick = {
                        viewModel.selectApplication(app)
                        onNavigateToReview(app.id)
                    }
                )
            }
        }
    }
}

@Composable
private fun KpiCard(label: String, value: String, icon: androidx.compose.ui.graphics.vector.ImageVector, color: Color, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = SurfaceCard),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text(label, fontSize = 11.sp, color = TextSecondary, fontWeight = FontWeight.Medium)
            }
            Spacer(modifier = Modifier.height(6.dp))
            Text(value, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
        }
    }
}

@Composable
private fun AdminNavCard(title: String, subtitle: String, icon: androidx.compose.ui.graphics.vector.ImageVector, color: Color, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Card(
        modifier = modifier.clickable { onClick() },
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = SurfaceCard),
        border = BorderStroke(1.dp, SurfaceBorder)
    ) {
        Row(modifier = Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Surface(shape = CircleShape, color = color.copy(alpha = 0.12f), modifier = Modifier.size(36.dp)) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(18.dp))
                }
            }
            Spacer(modifier = Modifier.width(10.dp))
            Column {
                Text(title, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                Text(subtitle, fontSize = 11.sp, color = TextSecondary)
            }
        }
    }
}

@Composable
private fun ApplicationItem(app: CaptainVerificationApplication, onClick: () -> Unit) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() },
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = SurfaceCard),
        border = BorderStroke(1.dp, SurfaceBorder)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(shape = CircleShape, color = BlueTint, modifier = Modifier.size(42.dp)) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.Person, contentDescription = null, tint = PrimaryBlue, modifier = Modifier.size(24.dp))
                    }
                }
                Spacer(modifier = Modifier.width(12.dp))
                Column {
                    Text(app.captainName, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                    Text("${app.vehicleManufacturer} ${app.vehicleModel} • ${app.vehiclePlate}", fontSize = 12.sp, color = TextSecondary)
                    Text("DL: ${app.dlNumber} • ${app.operatingCity}", fontSize = 11.sp, color = TextMuted)
                }
            }

            Surface(
                shape = RoundedCornerShape(6.dp),
                color = when (app.overallStatus) {
                    VerificationStatus.VERIFIED -> TealTint
                    VerificationStatus.REJECTED -> RedTint
                    else -> AmberTint
                }
            ) {
                Text(
                    text = app.overallStatus.label,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = when (app.overallStatus) {
                        VerificationStatus.VERIFIED -> TealGreen
                        VerificationStatus.REJECTED -> RedDanger
                        else -> AmberWarning
                    },
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                )
            }
        }
    }
}

