package com.ridemesh.app.ui.screens

import androidx.compose.animation.*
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
import com.ridemesh.app.data.model.IndianVehicleCatalogue
import com.ridemesh.app.data.repository.AuthRepository
import com.ridemesh.app.ui.components.RideMeshLogo
import com.ridemesh.app.ui.theme.*

/**
 * Captain (Driver) Multi-Step Onboarding Journey (Figma Reference D1 to D6)
 * Steps:
 * 1. Become a Captain (D1)
 * 2. Personal Info (D2)
 * 3. Driving Licence Verification (D3)
 * 4. Vehicle Details (D4)
 * 5. Vehicle Documents (RC, Insurance, PUC) (D5)
 * 6. Verification Status Checklist (D6)
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CaptainOnboardingScreen(
    onNavigateBack: () -> Unit,
    onCompleteOnboarding: () -> Unit
) {
    var currentStep by remember { mutableIntStateOf(1) }

    // Step 2: Personal Details
    var fullName by remember { mutableStateOf("Aman Verma") }
    var dob by remember { mutableStateOf("12 Feb 1998") }
    var operatingCity by remember { mutableStateOf("Greater Noida") }
    var emergencyContact by remember { mutableStateOf("+91 98765 09876") }

    // Step 3: Driving Licence
    var dlNumber by remember { mutableStateOf("UP16 20180012345") }
    var dlValidTill by remember { mutableStateOf("24 Apr 2033") }
    var dlFrontUploaded by remember { mutableStateOf(true) }
    var dlBackUploaded by remember { mutableStateOf(true) }

    // Step 4: Vehicle Details
    var vehicleCategory by remember { mutableStateOf("Car") } // "Car", "Bike", "Auto"
    var manufacturer by remember { mutableStateOf("Maruti Suzuki") }
    var model by remember { mutableStateOf("Swift") }
    var registrationNumber by remember { mutableStateOf("UP16AB1234") }
    var colour by remember { mutableStateOf("White") }
    var seatingCapacity by remember { mutableIntStateOf(4) }

    // Step 5: Vehicle Documents
    var rcUploaded by remember { mutableStateOf(true) }
    var insuranceExpiry by remember { mutableStateOf("12 Dec 2025") }
    var pucExpiry by remember { mutableStateOf("18 Mar 2025") }
    var fitnessExpiry by remember { mutableStateOf("Optional / Commercial") }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = when (currentStep) {
                            1 -> "Become a Captain"
                            2 -> "Personal Details"
                            3 -> "Driving Licence"
                            4 -> "Vehicle Details"
                            5 -> "Vehicle Documents"
                            else -> "Verification Status"
                        },
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = NavyDark
                    )
                },
                navigationIcon = {
                    IconButton(onClick = {
                        if (currentStep > 1) currentStep-- else onNavigateBack()
                    }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = NavyDark)
                    }
                },
                actions = {
                    if (currentStep in 2..5) {
                        Text(
                            text = "Step $currentStep/5",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = PrimaryBlue,
                            modifier = Modifier.padding(end = 16.dp)
                        )
                    }
                },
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
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            when (currentStep) {
                // ==========================================
                // D1: BECOME A CAPTAIN HERO SCREEN
                // ==========================================
                1 -> {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = SurfaceCard),
                        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Surface(
                                shape = CircleShape,
                                color = BlueTint,
                                modifier = Modifier.size(80.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(Icons.Default.DirectionsCar, contentDescription = null, tint = PrimaryBlue, modifier = Modifier.size(44.dp))
                                }
                            }
                            Spacer(modifier = Modifier.height(16.dp))
                            Text(
                                text = "Become a RideMesh Captain",
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold,
                                color = NavyPrimary
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = "Turn your daily commute corridors into earnings while reducing city congestion.",
                                fontSize = 13.sp,
                                color = TextSecondary,
                                textAlign = androidx.compose.ui.text.style.TextAlign.Center
                            )

                            Spacer(modifier = Modifier.height(20.dp))

                            // Benefits list
                            BenefitItem(Icons.Default.CurrencyRupee, "Earn by giving rides", "Offset your fuel and vehicle running costs daily.")
                            Spacer(modifier = Modifier.height(12.dp))
                            BenefitItem(Icons.Default.Schedule, "Flexible working hours", "Only share rides along routes and times you already travel.")
                            Spacer(modifier = Modifier.height(12.dp))
                            BenefitItem(Icons.Default.VerifiedUser, "Be a verified partner", "Build a trusted rating on India's smart carpool network.")
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    Button(
                        onClick = { currentStep = 2 },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                    ) {
                        Text("Get Started", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }

                // ==========================================
                // D2: PERSONAL DETAILS SCREEN
                // ==========================================
                2 -> {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = SurfaceCard)
                    ) {
                        Column(modifier = Modifier.padding(18.dp)) {
                            // Avatar Placeholder
                            Box(
                                modifier = Modifier.fillMaxWidth(),
                                contentAlignment = Alignment.Center
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = BlueTint,
                                    border = BorderStroke(2.dp, PrimaryBlue),
                                    modifier = Modifier.size(76.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(Icons.Default.AddAPhoto, contentDescription = "Add Photo", tint = PrimaryBlue, modifier = Modifier.size(28.dp))
                                    }
                                }
                            }
                            Spacer(modifier = Modifier.height(18.dp))

                            OutlinedTextField(
                                value = fullName,
                                onValueChange = { fullName = it },
                                label = { Text("Full Legal Name (as per DL)") },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = dob,
                                onValueChange = { dob = it },
                                label = { Text("Date of Birth (DD Mon YYYY)") },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = operatingCity,
                                onValueChange = { operatingCity = it },
                                label = { Text("Primary Operating City") },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = emergencyContact,
                                onValueChange = { emergencyContact = it },
                                label = { Text("Emergency Contact Number") },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                        }
                    }

                    Button(
                        onClick = { currentStep = 3 },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                    ) {
                        Text("Continue", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }

                // ==========================================
                // D3: DRIVING LICENCE SCREEN
                // ==========================================
                3 -> {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = SurfaceCard)
                    ) {
                        Column(modifier = Modifier.padding(18.dp)) {
                            Text("Driving Licence Documents", fontWeight = FontWeight.Bold, color = TextPrimary)
                            Spacer(modifier = Modifier.height(12.dp))

                            // Dual Upload Boxes: DL Front & DL Back
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                UploadBox(title = "DL Front", isUploaded = dlFrontUploaded, onUpload = { dlFrontUploaded = true }, modifier = Modifier.weight(1f))
                                UploadBox(title = "DL Back", isUploaded = dlBackUploaded, onUpload = { dlBackUploaded = true }, modifier = Modifier.weight(1f))
                            }

                            Spacer(modifier = Modifier.height(16.dp))

                            OutlinedTextField(
                                value = dlNumber,
                                onValueChange = { dlNumber = it },
                                label = { Text("DL Number (e.g. UP16 20180012345)") },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = dlValidTill,
                                onValueChange = { dlValidTill = it },
                                label = { Text("Valid Till (Expiry Date)") },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                        }
                    }

                    Button(
                        onClick = { currentStep = 4 },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                    ) {
                        Text("Continue", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }

                // ==========================================
                // D4: VEHICLE DETAILS SCREEN
                // ==========================================
                4 -> {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = SurfaceCard)
                    ) {
                        Column(modifier = Modifier.padding(18.dp)) {
                            Text("Vehicle Information", fontWeight = FontWeight.Bold, color = TextPrimary)
                            Spacer(modifier = Modifier.height(12.dp))

                            // Category Selector (Car / Bike / Auto)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                listOf("Car", "Bike", "Auto").forEach { cat ->
                                    val isSelected = vehicleCategory == cat
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (isSelected) BlueTint else BackgroundLight,
                                        border = BorderStroke(1.dp, if (isSelected) PrimaryBlue else SurfaceBorder),
                                        modifier = Modifier
                                            .weight(1f)
                                            .clickable {
                                                vehicleCategory = cat
                                                when (cat) {
                                                    "Car" -> { manufacturer = "Maruti Suzuki"; model = "Swift"; seatingCapacity = 4 }
                                                    "Bike" -> { manufacturer = "Hero"; model = "Splendor Plus"; seatingCapacity = 1 }
                                                    "Auto" -> { manufacturer = "Bajaj"; model = "Compact 4S"; seatingCapacity = 2 }
                                                }
                                            }
                                    ) {
                                        Box(modifier = Modifier.padding(vertical = 10.dp), contentAlignment = Alignment.Center) {
                                            Text(cat, fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium, color = if (isSelected) PrimaryBlue else TextPrimary)
                                        }
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(14.dp))

                            OutlinedTextField(
                                value = manufacturer,
                                onValueChange = { manufacturer = it },
                                label = { Text("Manufacturer (e.g. Maruti Suzuki, Hero, Bajaj)") },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = model,
                                onValueChange = { model = it },
                                label = { Text("Model (e.g. Swift, Splendor, Pulsar, Activa)") },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = registrationNumber,
                                onValueChange = { registrationNumber = it.uppercase() },
                                label = { Text("Registration Number (e.g. UP16AB1234)") },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp)
                            )
                            Spacer(modifier = Modifier.height(12.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                OutlinedTextField(
                                    value = colour,
                                    onValueChange = { colour = it },
                                    label = { Text("Colour") },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp)
                                )
                                OutlinedTextField(
                                    value = seatingCapacity.toString(),
                                    onValueChange = { seatingCapacity = it.toIntOrNull() ?: 1 },
                                    label = { Text("Seats") },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp)
                                )
                            }
                        }
                    }

                    Button(
                        onClick = { currentStep = 5 },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                    ) {
                        Text("Continue", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }

                // ==========================================
                // D5: VEHICLE DOCUMENTS SCREEN
                // ==========================================
                5 -> {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = SurfaceCard)
                    ) {
                        Column(modifier = Modifier.padding(18.dp)) {
                            Text("Statutory Vehicle Documents", fontWeight = FontWeight.Bold, color = TextPrimary)
                            Spacer(modifier = Modifier.height(14.dp))

                            DocCheckItem("Registration Certificate (RC)", "Document uploaded", rcUploaded) { rcUploaded = true }
                            Spacer(modifier = Modifier.height(10.dp))
                            DocCheckItem("Vehicle Insurance", "Valid till $insuranceExpiry", true) {}
                            Spacer(modifier = Modifier.height(10.dp))
                            DocCheckItem("Pollution Under Control (PUC)", "Valid till $pucExpiry", true) {}
                            Spacer(modifier = Modifier.height(10.dp))
                            DocCheckItem("Fitness / Commercial Permit", fitnessExpiry, false) {}
                        }
                    }

                    Button(
                        onClick = {
                            // Submit onboarding to AuthRepository and AdminRepository
                            AuthRepository.submitCaptainOnboarding(
                                name = fullName,
                                phone = "+91 98765 09876",
                                city = operatingCity,
                                dob = dob,
                                dlNumber = dlNumber,
                                vehicleCategory = vehicleCategory,
                                manufacturer = manufacturer,
                                model = model,
                                plate = registrationNumber,
                                colour = colour,
                                seatingCapacity = seatingCapacity
                            )
                            currentStep = 6
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                    ) {
                        Text("Submit for Verification", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }

                // ==========================================
                // D6: VERIFICATION STATUS SCREEN
                // ==========================================
                6 -> {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = SurfaceCard)
                    ) {
                        Column(modifier = Modifier.padding(18.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Verification Status", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = NavyPrimary)
                                Surface(shape = RoundedCornerShape(6.dp), color = AmberTint) {
                                    Text("Under Review", color = AmberWarning, fontWeight = FontWeight.Bold, fontSize = 11.sp, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                                }
                            }
                            Spacer(modifier = Modifier.height(16.dp))

                            // Checklist
                            StatusCheckRow("Phone Verification", true)
                            Spacer(modifier = Modifier.height(10.dp))
                            StatusCheckRow("Personal Details", true)
                            Spacer(modifier = Modifier.height(10.dp))
                            StatusCheckRow("Driving Licence (DL)", true)
                            Spacer(modifier = Modifier.height(10.dp))
                            StatusCheckRow("Vehicle Details ($registrationNumber)", true)
                            Spacer(modifier = Modifier.height(10.dp))
                            StatusCheckRow("Vehicle Documents Review", false, progressText = "Verifying (80%)")

                            Spacer(modifier = Modifier.height(16.dp))

                            // Review Banner
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = AmberTint.copy(alpha = 0.5f),
                                border = BorderStroke(1.dp, AmberWarning.copy(alpha = 0.4f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(Icons.Default.HourglassTop, contentDescription = null, tint = AmberWarning, modifier = Modifier.size(20.dp))
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Text(
                                        text = "Your documents are currently under review by our operations verification team. It usually takes 4-24 hours.",
                                        fontSize = 12.sp,
                                        color = Color(0xFF78350F),
                                        lineHeight = 16.sp
                                    )
                                }
                            }
                        }
                    }

                    // Button to proceed directly into Captain Home (with verified flag active)
                    Button(
                        onClick = {
                            AuthRepository.setCaptainVerified(true)
                            onCompleteOnboarding()
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                    ) {
                        Text("Go to Captain Dashboard", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }
            }
        }
    }
}

@Composable
private fun BenefitItem(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, subtitle: String) {
    Row(verticalAlignment = Alignment.Top) {
        Surface(shape = CircleShape, color = BlueTint, modifier = Modifier.size(36.dp)) {
            Box(contentAlignment = Alignment.Center) {
                Icon(icon, contentDescription = null, tint = PrimaryBlue, modifier = Modifier.size(18.dp))
            }
        }
        Spacer(modifier = Modifier.width(12.dp))
        Column {
            Text(title, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = TextPrimary)
            Text(subtitle, fontSize = 12.sp, color = TextSecondary, lineHeight = 16.sp)
        }
    }
}

@Composable
private fun UploadBox(title: String, isUploaded: Boolean, onUpload: () -> Unit, modifier: Modifier = Modifier) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = if (isUploaded) TealTint else BackgroundLight,
        border = BorderStroke(1.dp, if (isUploaded) TealGreen else SurfaceBorder),
        modifier = modifier
            .height(100.dp)
            .clickable { onUpload() }
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = if (isUploaded) Icons.Default.CheckCircle else Icons.Default.CloudUpload,
                contentDescription = null,
                tint = if (isUploaded) TealGreen else PrimaryBlue,
                modifier = Modifier.size(28.dp)
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(title, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
            Text(if (isUploaded) "Uploaded ✓" else "Tap to upload", fontSize = 10.sp, color = if (isUploaded) TealGreen else TextSecondary)
        }
    }
}

@Composable
private fun DocCheckItem(name: String, statusText: String, isVerified: Boolean, onAction: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = BackgroundLight,
        border = BorderStroke(1.dp, SurfaceBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(name, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                Text(statusText, fontSize = 11.sp, color = if (isVerified) TealGreen else TextSecondary)
            }
            Icon(
                imageVector = if (isVerified) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked,
                contentDescription = null,
                tint = if (isVerified) TealGreen else TextMuted,
                modifier = Modifier.size(20.dp)
            )
        }
    }
}

@Composable
private fun StatusCheckRow(title: String, isDone: Boolean, progressText: String? = null) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(
                imageVector = if (isDone) Icons.Default.CheckCircle else Icons.Default.Schedule,
                contentDescription = null,
                tint = if (isDone) TealGreen else AmberWarning,
                modifier = Modifier.size(18.dp)
            )
            Spacer(modifier = Modifier.width(10.dp))
            Text(title, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = TextPrimary)
        }
        if (progressText != null) {
            Text(progressText, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = AmberWarning)
        } else {
            Text(if (isDone) "Verified" else "Pending", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = if (isDone) TealGreen else TextMuted)
        }
    }
}

