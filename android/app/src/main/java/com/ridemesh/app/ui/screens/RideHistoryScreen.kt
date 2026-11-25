package com.ridemesh.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.ui.components.RideMeshBottomBar
import com.ridemesh.app.ui.navigation.Screen
import com.ridemesh.app.ui.theme.ElectricBlue
import com.ridemesh.app.ui.theme.NavyDark
import com.ridemesh.app.ui.theme.TealGreen

data class PastRideItem(
    val id: String,
    val date: String,
    val origin: String,
    val destination: String,
    val driverOrPassenger: String,
    val fare: Int,
    val status: String
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RideHistoryScreen(
    userRole: UserRole,
    onNavigateBack: () -> Unit,
    onNavigateToBottomBar: (String) -> Unit
) {
    val samplePastRides = listOf(
        PastRideItem("bk_901", "Yesterday, 08:35 AM", "Pari Chowk Metro", "Sector 62 Noida", "Rahul Sharma", 65, "COMPLETED"),
        PastRideItem("bk_889", "07 Oct 2026, 08:45 AM", "Alpha 1 Belt", "Sector 62 Noida", "Priya Mehta", 60, "COMPLETED"),
        PastRideItem("bk_850", "05 Oct 2026, 06:15 PM", "Sector 62 Noida", "Pari Chowk", "Vikas Verma", 65, "COMPLETED")
    )

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "My Ride History",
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
        },
        bottomBar = {
            RideMeshBottomBar(
                currentRoute = Screen.RideHistory.route,
                userRole = userRole,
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
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            items(samplePastRides.size) { index ->
                val ride = samplePastRides[index]
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(ride.date, fontSize = 12.sp, color = Color(0xFF64748B), fontWeight = FontWeight.Medium)
                            Surface(
                                shape = RoundedCornerShape(4.dp),
                                color = Color(0xFFECFDF5)
                            ) {
                                Text(
                                    text = ride.status,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = TealGreen,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.TripOrigin, contentDescription = null, tint = ElectricBlue, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(ride.origin, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = NavyDark)
                        }

                        Spacer(modifier = Modifier.height(4.dp))

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.LocationOn, contentDescription = null, tint = TealGreen, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(ride.destination, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = NavyDark)
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        HorizontalDivider(color = Color(0xFFF1F5F9))
                        Spacer(modifier = Modifier.height(8.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "With ${ride.driverOrPassenger}",
                                fontSize = 12.sp,
                                color = Color(0xFF64748B)
                            )
                            Text(
                                text = "₹${ride.fare}",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = NavyDark
                            )
                        }
                    }
                }
            }
        }
    }
}
