package com.ridemesh.app.ui.screens

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.ui.components.RideMeshBottomBar
import com.ridemesh.app.ui.navigation.Screen
import com.ridemesh.app.ui.theme.ElectricBlue
import com.ridemesh.app.ui.theme.NavyDark
import com.ridemesh.app.ui.theme.TealGreen
import com.ridemesh.app.ui.viewmodel.AuthViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen(
    authViewModel: AuthViewModel,
    onNavigateBack: () -> Unit,
    onNavigateToBottomBar: (String) -> Unit,
    onNavigateToMyRides: () -> Unit,
    onNavigateToEvaluation: () -> Unit,
    onRoleChanged: (UserRole) -> Unit,
    onLogout: () -> Unit
) {
    val currentUser by authViewModel.currentUser.collectAsState()
    val user = currentUser ?: return
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current

    // Dialog & Modal State
    var showEditProfileDialog by remember { mutableStateOf(false) }
    var showDriverSetupDialog by remember { mutableStateOf(false) }
    var showRatingsDialog by remember { mutableStateOf(false) }
    var showHelpDialog by remember { mutableStateOf(false) }
    var showPaymentsDialog by remember { mutableStateOf(false) }
    var showSafetyDialog by remember { mutableStateOf(false) }
    var showReferDialog by remember { mutableStateOf(false) }
    var showRewardsDialog by remember { mutableStateOf(false) }
    var showPassDialog by remember { mutableStateOf(false) }
    var showSavedPlacesDialog by remember { mutableStateOf(false) }
    var showNotificationsDialog by remember { mutableStateOf(false) }
    var showSettingsDialog by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "Profile",
                        fontSize = 20.sp,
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
                currentRoute = Screen.Profile.route,
                userRole = user.role,
                onNavigate = onNavigateToBottomBar
            )
        }
    ) { paddingValues ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(Color(0xFFF8FAFC))
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // 1. Profile Header Card (Matching Reference Screenshot 2)
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                ) {
                    Column(modifier = Modifier.fillMaxWidth()) {
                        // User Info Row
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { showEditProfileDialog = true }
                                .padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Surface(
                                shape = CircleShape,
                                color = Color(0xFFF1F5F9),
                                modifier = Modifier.size(52.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Default.Person,
                                        contentDescription = null,
                                        tint = NavyDark,
                                        modifier = Modifier.size(30.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.width(14.dp))

                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = user.name,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = NavyDark
                                )
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    text = user.phone,
                                    fontSize = 13.sp,
                                    color = Color(0xFF64748B)
                                )
                            }

                            Icon(
                                imageVector = Icons.Default.ChevronRight,
                                contentDescription = "Edit Profile",
                                tint = Color(0xFF94A3B8),
                                modifier = Modifier.size(20.dp)
                            )
                        }

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // Rating Row (Matching Reference Screenshot 2)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { showRatingsDialog = true }
                                .padding(horizontal = 16.dp, vertical = 14.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Default.Star,
                                contentDescription = null,
                                tint = Color(0xFFEAB308),
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Text(
                                text = "${String.format("%.2f", user.rating)} My Rating",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = NavyDark,
                                modifier = Modifier.weight(1f)
                            )
                            Icon(
                                imageVector = Icons.Default.ChevronRight,
                                contentDescription = "View Rating",
                                tint = Color(0xFF94A3B8),
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }
            }

            // 2. Profile Menu Options (Matching Reference Screenshot 1 & 2)
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(modifier = Modifier.padding(vertical = 4.dp)) {
                        // Help
                        ProfileMenuItem(
                            icon = Icons.AutoMirrored.Filled.HelpOutline,
                            iconColor = ElectricBlue,
                            title = "Help & Support",
                            subtitle = "Safety assistance, FAQs and customer care",
                            onClick = { showHelpDialog = true }
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // Parcel - Send Items
                        ProfileMenuItem(
                            icon = Icons.Default.LocalShipping,
                            iconColor = Color(0xFF2563EB),
                            title = "Parcel - Send Items",
                            subtitle = "Doorstep package dispatch and tracking",
                            onClick = { onNavigateToBottomBar(Screen.ParcelBooking.route) }
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // Payment
                        ProfileMenuItem(
                            icon = Icons.Default.AccountBalanceWallet,
                            iconColor = TealGreen,
                            title = "Payment",
                            subtitle = "RideMesh Wallet (₹${user.walletBalance}), UPI and Cards",
                            onClick = { showPaymentsDialog = true }
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // My Rides
                        ProfileMenuItem(
                            icon = Icons.Default.History,
                            iconColor = NavyDark,
                            title = "My Rides",
                            subtitle = "Active bookings, completed trips and receipts",
                            onClick = onNavigateToMyRides
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // Safety
                        ProfileMenuItem(
                            icon = Icons.Default.Security,
                            iconColor = Color(0xFF059669),
                            title = "Safety",
                            subtitle = "Emergency contacts and corridor trip monitoring",
                            onClick = { showSafetyDialog = true }
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // Refer and Earn
                        ProfileMenuItem(
                            icon = Icons.Default.CardGiftcard,
                            iconColor = Color(0xFF9333EA),
                            title = "Refer and Earn",
                            subtitle = "Get ₹50 ride credit with code ${user.referralCode}",
                            onClick = { showReferDialog = true }
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // My Rewards
                        ProfileMenuItem(
                            icon = Icons.Default.EmojiEvents,
                            iconColor = Color(0xFFD97706),
                            title = "My Rewards",
                            subtitle = "Commuter streak badges and earned discounts",
                            onClick = { showRewardsDialog = true }
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // Power Pass
                        ProfileMenuItem(
                            icon = Icons.Default.ConfirmationNumber,
                            iconColor = Color(0xFF4F46E5),
                            title = "RideMesh Pass",
                            subtitle = "Save 15% on frequent Greater Noida - Noida routes",
                            onClick = { showPassDialog = true }
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // Saved Locations
                        ProfileMenuItem(
                            icon = Icons.Default.Place,
                            iconColor = Color(0xFF0284C7),
                            title = "Saved Locations",
                            subtitle = "Manage Home, Work and pickup hotspots",
                            onClick = { showSavedPlacesDialog = true }
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // Notifications
                        ProfileMenuItem(
                            icon = Icons.Default.Notifications,
                            iconColor = Color(0xFFEA580C),
                            title = "Notifications",
                            subtitle = "Ride match confirmations and corridor alerts",
                            onClick = { showNotificationsDialog = true }
                        )

                        HorizontalDivider(color = Color(0xFFF1F5F9))

                        // Settings
                        ProfileMenuItem(
                            icon = Icons.Default.Settings,
                            iconColor = Color(0xFF475569),
                            title = "Settings",
                            subtitle = "Account workspace, app theme and privacy",
                            onClick = { showSettingsDialog = true }
                        )
                    }
                }
            }

            // 3. Driver Recruitment Banner (Matching Reference Screenshot 1)
            item {
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable {
                            if (user.isVerifiedDriver && !user.vehiclePlate.isNullOrBlank()) {
                                authViewModel.switchRoleSafely(
                                    targetRole = UserRole.DRIVER,
                                    onSuccess = {
                                        Toast.makeText(context, "Switched to Driver Workspace", Toast.LENGTH_SHORT).show()
                                        onRoleChanged(UserRole.DRIVER)
                                    },
                                    onError = { err -> errorMessage = err }
                                )
                            } else {
                                showDriverSetupDialog = true
                            }
                        },
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.Transparent),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                Brush.horizontalGradient(
                                    colors = listOf(Color(0xFFFEF9C3), Color(0xFFFEF08A))
                                )
                            )
                            .padding(16.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Earn money with RideMesh",
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = NavyDark
                                )
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    text = "Become a Driver Partner & share rides!",
                                    fontSize = 12.sp,
                                    color = Color(0xFF475569)
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = NavyDark
                                ) {
                                    Text(
                                        text = if (user.isVerifiedDriver) "Switch to Driver" else "Register Vehicle",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.width(12.dp))

                            Surface(
                                shape = CircleShape,
                                color = Color.White.copy(alpha = 0.85f),
                                modifier = Modifier.size(54.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Default.DirectionsCar,
                                        contentDescription = null,
                                        tint = NavyDark,
                                        modifier = Modifier.size(30.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 4. Logout Action
            item {
                OutlinedButton(
                    onClick = {
                        authViewModel.logout()
                        onLogout()
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFDC2626))
                ) {
                    Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Sign Out of RideMesh", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }

    // 1. Edit Profile Modal
    if (showEditProfileDialog) {
        var editName by remember { mutableStateOf(user.name) }
        var editPhone by remember { mutableStateOf(user.phone) }

        AlertDialog(
            onDismissRequest = { showEditProfileDialog = false },
            title = { Text("Edit Profile & Contact Details", fontWeight = FontWeight.Bold, fontSize = 16.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = editName,
                        onValueChange = { editName = it },
                        label = { Text("Full Name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = editPhone,
                        onValueChange = { editPhone = it },
                        label = { Text("Mobile Number") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    authViewModel.updateProfile(editName, editPhone)
                    showEditProfileDialog = false
                    Toast.makeText(context, "Profile updated successfully", Toast.LENGTH_SHORT).show()
                }) {
                    Text("Save Changes")
                }
            },
            dismissButton = {
                TextButton(onClick = { showEditProfileDialog = false }) { Text("Cancel") }
            }
        )
    }

    // 2. Ratings & Reviews Modal
    if (showRatingsDialog) {
        AlertDialog(
            onDismissRequest = { showRatingsDialog = false },
            title = { Text("My Rating & Feedback", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("${String.format("%.2f", user.rating)}", fontSize = 32.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                        Spacer(modifier = Modifier.width(8.dp))
                        Column {
                            Row {
                                repeat(5) {
                                    Icon(Icons.Default.Star, contentDescription = null, tint = Color(0xFFEAB308), modifier = Modifier.size(16.dp))
                                }
                            }
                            Text("Based on ${user.totalRides} verified completed rides", fontSize = 11.sp, color = Color(0xFF64748B))
                        }
                    }
                    HorizontalDivider(color = Color(0xFFF1F5F9))
                    Text("Recent Passenger Reviews:", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Text("• 'Very punctual and communicated clearly at pickup hub.' — Rahul S.", fontSize = 12.sp, color = Color(0xFF475569))
                    Text("• 'Smooth ride experience and exact digital payment.' — Priya M.", fontSize = 12.sp, color = Color(0xFF475569))
                }
            },
            confirmButton = {
                Button(onClick = { showRatingsDialog = false }) { Text("Close") }
            }
        )
    }

    // 3. Help & Support Modal
    if (showHelpDialog) {
        AlertDialog(
            onDismissRequest = { showHelpDialog = false },
            title = { Text("Help & Support", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Need immediate assistance or customer support?", fontSize = 13.sp, color = Color(0xFF475569))

                    Button(
                        onClick = {
                            val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:112"))
                            context.startActivity(intent)
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.Call, contentDescription = null)
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("National Emergency Helpline (112)")
                    }

                    OutlinedButton(
                        onClick = {
                            Toast.makeText(context, "Support ticket logged. Our support team will follow up within 2 hours.", Toast.LENGTH_LONG).show()
                            showHelpDialog = false
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Submit Support Ticket")
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showHelpDialog = false }) { Text("Close") }
            }
        )
    }

    // 4. Payments Modal
    if (showPaymentsDialog) {
        AlertDialog(
            onDismissRequest = { showPaymentsDialog = false },
            title = { Text("Payment & RideMesh Wallet", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = NavyDark)
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Text("WALLET BALANCE", fontSize = 10.sp, color = Color.White.copy(alpha = 0.7f), fontWeight = FontWeight.Bold)
                            Spacer(modifier = Modifier.height(4.dp))
                            Text("₹${user.walletBalance}", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = Color.White)
                        }
                    }

                    Text("Linked Payment Modes:", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Text("• UPI: rehan@okhdfcbank (Default)", fontSize = 12.sp, color = Color(0xFF475569))
                    Text("• Cash on Drop: Active", fontSize = 12.sp, color = Color(0xFF475569))
                }
            },
            confirmButton = {
                Button(onClick = {
                    Toast.makeText(context, "Wallet top-up gateway active in live mode", Toast.LENGTH_SHORT).show()
                    showPaymentsDialog = false
                }) {
                    Text("Add Money")
                }
            },
            dismissButton = {
                TextButton(onClick = { showPaymentsDialog = false }) { Text("Close") }
            }
        )
    }

    // 5. Safety Modal
    if (showSafetyDialog) {
        AlertDialog(
            onDismissRequest = { showSafetyDialog = false },
            title = { Text("RideMesh Safety Toolkit", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("RideMesh rides are monitored for route integrity and corridor safety.", fontSize = 13.sp, color = Color(0xFF475569))
                    Text("• Route Deviation Detection: Active (500m threshold)", fontSize = 12.sp, color = TealGreen, fontWeight = FontWeight.SemiBold)
                    Text("• Verified Drivers: All partners have validated vehicle documentation", fontSize = 12.sp, color = Color(0xFF475569))
                    Text("• Share Live Trip: Allows sharing real-time tracking with trusted contacts", fontSize = 12.sp, color = Color(0xFF475569))
                }
            },
            confirmButton = {
                Button(onClick = { showSafetyDialog = false }) { Text("Got It") }
            }
        )
    }

    // 6. Refer & Earn Modal
    if (showReferDialog) {
        AlertDialog(
            onDismissRequest = { showReferDialog = false },
            title = { Text("Refer & Earn", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Share your exclusive invite code with friends:", fontSize = 13.sp, color = Color(0xFF475569))

                    Surface(
                        color = Color(0xFFF1F5F9),
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                clipboard.setText(AnnotatedString(user.referralCode))
                                Toast.makeText(context, "Code copied to clipboard!", Toast.LENGTH_SHORT).show()
                            }
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(user.referralCode, fontSize = 18.sp, fontWeight = FontWeight.Bold, color = ElectricBlue)
                            Icon(Icons.Default.ContentCopy, contentDescription = "Copy", tint = ElectricBlue)
                        }
                    }

                    Text("Both you and your friend receive ₹50 ride credits on their first confirmed trip.", fontSize = 11.sp, color = Color(0xFF64748B))
                }
            },
            confirmButton = {
                Button(onClick = {
                    val sendIntent = Intent().apply {
                        action = Intent.ACTION_SEND
                        putExtra(Intent.EXTRA_TEXT, "Join me on RideMesh using code ${user.referralCode} and get ₹50 off your daily ride!")
                        type = "text/plain"
                    }
                    context.startActivity(Intent.createChooser(sendIntent, "Share Referral Code"))
                    showReferDialog = false
                }) {
                    Text("Share Code")
                }
            },
            dismissButton = {
                TextButton(onClick = { showReferDialog = false }) { Text("Close") }
            }
        )
    }

    // 7. My Rewards Modal
    if (showRewardsDialog) {
        AlertDialog(
            onDismissRequest = { showRewardsDialog = false },
            title = { Text("My Rewards & Badges", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("• Eco Commuter Badge: Active (Saved 18 kg CO₂)", fontSize = 12.sp, color = Color(0xFF059669), fontWeight = FontWeight.Bold)
                    Text("• Frequent Rider Discount: 10% off on weekend routes", fontSize = 12.sp, color = Color(0xFF475569))
                    Text("• Total Reward Points: 420 pts", fontSize = 12.sp, color = NavyDark, fontWeight = FontWeight.SemiBold)
                }
            },
            confirmButton = {
                Button(onClick = { showRewardsDialog = false }) { Text("Done") }
            }
        )
    }

    // 8. Power Pass Modal
    if (showPassDialog) {
        AlertDialog(
            onDismissRequest = { showPassDialog = false },
            title = { Text("RideMesh Daily Pass", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("RideMesh Corridor Pass offers flat savings across Greater Noida, Noida and Delhi corridors.", fontSize = 13.sp, color = Color(0xFF475569))
                    Text("• 15% discount on all Bike & Auto rides", fontSize = 12.sp, color = NavyDark)
                    Text("• Priority driver match during peak commute hours", fontSize = 12.sp, color = NavyDark)
                    Text("• Price: ₹99 for 30 days", fontSize = 12.sp, color = ElectricBlue, fontWeight = FontWeight.Bold)
                }
            },
            confirmButton = {
                Button(onClick = {
                    Toast.makeText(context, "Pass purchase will be activated with payment gateway", Toast.LENGTH_SHORT).show()
                    showPassDialog = false
                }) {
                    Text("Activate Pass")
                }
            },
            dismissButton = {
                TextButton(onClick = { showPassDialog = false }) { Text("Close") }
            }
        )
    }

    // 9. Saved Locations Management Modal
    if (showSavedPlacesDialog) {
        var showAddPlaceDialog by remember { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { showSavedPlacesDialog = false },
            title = { Text("Manage Saved Locations", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Quickly select saved locations during booking:", fontSize = 12.sp, color = Color(0xFF64748B))

                    user.savedPlaces.forEach { place ->
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = Color(0xFFF1F5F9),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = if (place.iconType == "home") Icons.Default.Home else if (place.iconType == "work") Icons.Default.Work else Icons.Default.Place,
                                    contentDescription = null,
                                    tint = ElectricBlue,
                                    modifier = Modifier.size(20.dp)
                                )
                                Spacer(modifier = Modifier.width(10.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(place.title, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = NavyDark)
                                    Text(place.address, fontSize = 11.sp, color = Color(0xFF64748B), maxLines = 1)
                                }
                                IconButton(
                                    onClick = { authViewModel.removeSavedPlace(place.id) },
                                    modifier = Modifier.size(24.dp)
                                ) {
                                    Icon(Icons.Default.Delete, contentDescription = "Delete", tint = Color(0xFFDC2626), modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }

                    OutlinedButton(
                        onClick = { showAddPlaceDialog = true },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Add New Location", fontSize = 12.sp)
                    }
                }
            },
            confirmButton = {
                Button(onClick = { showSavedPlacesDialog = false }) { Text("Done") }
            }
        )

        if (showAddPlaceDialog) {
            var newLabel by remember { mutableStateOf("") }
            var newAddress by remember { mutableStateOf("") }

            AlertDialog(
                onDismissRequest = { showAddPlaceDialog = false },
                title = { Text("Add Saved Place", fontWeight = FontWeight.Bold) },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = newLabel,
                            onValueChange = { newLabel = it },
                            label = { Text("Label (e.g., Gym, University)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = newAddress,
                            onValueChange = { newAddress = it },
                            label = { Text("Address / Landmark") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                },
                confirmButton = {
                    Button(onClick = {
                        if (newLabel.isNotBlank() && newAddress.isNotBlank()) {
                            authViewModel.addSavedPlace(
                                label = newLabel,
                                address = newAddress,
                                lat = 28.4744 + (Math.random() - 0.5) * 0.05,
                                lng = 77.5040 + (Math.random() - 0.5) * 0.05,
                                type = "custom"
                            )
                            showAddPlaceDialog = false
                        }
                    }) {
                        Text("Save")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showAddPlaceDialog = false }) { Text("Cancel") }
                }
            )
        }
    }

    // 10. Notifications Modal
    if (showNotificationsDialog) {
        AlertDialog(
            onDismissRequest = { showNotificationsDialog = false },
            title = { Text("Notifications", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("• Today, 08:35 AM: Rahul Sharma accepted your ride on Sector 62 corridor.", fontSize = 12.sp, color = Color(0xFF334155))
                    Text("• Yesterday: You saved ₹315 compared to solo cab options.", fontSize = 12.sp, color = Color(0xFF334155))
                    Text("• Safety Alert: Corridor deviation monitoring active (500m threshold).", fontSize = 12.sp, color = TealGreen)
                }
            },
            confirmButton = {
                Button(onClick = { showNotificationsDialog = false }) { Text("Dismiss") }
            }
        )
    }

    // 11. Settings Modal
    if (showSettingsDialog) {
        AlertDialog(
            onDismissRequest = { showSettingsDialog = false },
            title = { Text("Settings & Account Role", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("ACCOUNT ROLE", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFF64748B))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = {
                                authViewModel.switchRoleSafely(
                                    targetRole = UserRole.PASSENGER,
                                    onSuccess = {
                                        Toast.makeText(context, "Switched to Passenger Workspace", Toast.LENGTH_SHORT).show()
                                        showSettingsDialog = false
                                        onRoleChanged(UserRole.PASSENGER)
                                    },
                                    onError = { err -> errorMessage = err }
                                )
                            },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (user.role == UserRole.PASSENGER) ElectricBlue else Color(0xFFF1F5F9),
                                contentColor = if (user.role == UserRole.PASSENGER) Color.White else NavyDark
                            )
                        ) {
                            Text("Passenger", fontSize = 12.sp)
                        }

                        Button(
                            onClick = {
                                if (user.vehicleModel.isNullOrBlank() || user.vehiclePlate.isNullOrBlank()) {
                                    showSettingsDialog = false
                                    showDriverSetupDialog = true
                                } else {
                                    authViewModel.switchRoleSafely(
                                        targetRole = UserRole.DRIVER,
                                        onSuccess = {
                                            Toast.makeText(context, "Switched to Driver Workspace", Toast.LENGTH_SHORT).show()
                                            showSettingsDialog = false
                                            onRoleChanged(UserRole.DRIVER)
                                        },
                                        onError = { err -> errorMessage = err }
                                    )
                                }
                            },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (user.role == UserRole.DRIVER) ElectricBlue else Color(0xFFF1F5F9),
                                contentColor = if (user.role == UserRole.DRIVER) Color.White else NavyDark
                            )
                        ) {
                            Text("Driver", fontSize = 12.sp)
                        }
                    }

                    errorMessage?.let { err ->
                        Text(err, fontSize = 11.sp, color = MaterialTheme.colorScheme.error)
                    }

                    HorizontalDivider(color = Color(0xFFF1F5F9))
                    Text("• Appearance: Light Theme (System Standard)", fontSize = 12.sp, color = Color(0xFF475569))
                    Text("• App Version: RideMesh v2.6 Native Kotlin", fontSize = 12.sp, color = Color(0xFF475569))
                }
            },
            confirmButton = {
                Button(onClick = { showSettingsDialog = false }) { Text("Done") }
            }
        )
    }

    // 12. Driver Vehicle Setup Modal (If switching to driver)
    if (showDriverSetupDialog) {
        var vehicleModel by remember { mutableStateOf(user.vehicleModel ?: "Hyundai Creta") }
        var vehiclePlate by remember { mutableStateOf(user.vehiclePlate ?: "UP16AB1234") }

        AlertDialog(
            onDismissRequest = { showDriverSetupDialog = false },
            title = { Text("Driver Vehicle Registration", fontWeight = FontWeight.Bold, fontSize = 16.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Please verify your vehicle details before activating Driver mode:", fontSize = 12.sp, color = Color(0xFF64748B))
                    OutlinedTextField(
                        value = vehicleModel,
                        onValueChange = { vehicleModel = it },
                        label = { Text("Vehicle Make & Model") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = vehiclePlate,
                        onValueChange = { vehiclePlate = it },
                        label = { Text("License Plate Number") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    authViewModel.switchRoleSafely(
                        targetRole = UserRole.DRIVER,
                        vehicleModel = vehicleModel,
                        vehiclePlate = vehiclePlate,
                        onSuccess = {
                            showDriverSetupDialog = false
                            Toast.makeText(context, "Activated Driver Workspace", Toast.LENGTH_SHORT).show()
                            onRoleChanged(UserRole.DRIVER)
                        },
                        onError = { err ->
                            errorMessage = err
                            showDriverSetupDialog = false
                        }
                    )
                }) {
                    Text("Verify & Activate")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDriverSetupDialog = false }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun ProfileMenuItem(
    icon: ImageVector,
    iconColor: Color,
    title: String,
    subtitle: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Surface(
            shape = CircleShape,
            color = iconColor.copy(alpha = 0.12f),
            modifier = Modifier.size(36.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(icon, contentDescription = null, tint = iconColor, modifier = Modifier.size(20.dp))
            }
        }

        Spacer(modifier = Modifier.width(14.dp))

        Column(modifier = Modifier.weight(1f)) {
            Text(title, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = NavyDark)
            Text(subtitle, fontSize = 11.sp, color = Color(0xFF64748B), maxLines = 1)
        }

        Icon(Icons.Default.ChevronRight, contentDescription = null, tint = Color(0xFF94A3B8), modifier = Modifier.size(18.dp))
    }
}
