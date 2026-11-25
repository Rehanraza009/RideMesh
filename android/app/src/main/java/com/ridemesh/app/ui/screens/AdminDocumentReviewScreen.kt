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
import com.ridemesh.app.data.model.CaptainVerificationApplication
import com.ridemesh.app.data.model.VerificationStatus
import com.ridemesh.app.ui.theme.*
import com.ridemesh.app.ui.viewmodel.AdminViewModel

/**
 * A2. Admin Document Review Screen
 * Approved Figma Visual Baseline:
 * - Driver Profile: Aman Verma, DL UP16 20180012345
 * - Document cards: Driving Licence, RC, Insurance, PUC
 * - Dual action: "Reject" (with mandatory reason dialog) and "Approve" (activates driver)
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminDocumentReviewScreen(
    applicationId: String,
    viewModel: AdminViewModel,
    onNavigateBack: () -> Unit
) {
    val applications by viewModel.applications.collectAsState()
    val app = applications.find { it.id == applicationId } ?: applications.firstOrNull()

    var showRejectDialog by remember { mutableStateOf(false) }
    var rejectionReason by remember { mutableStateOf("Insurance policy number does not match vehicle registration.") }
    var showSuccessToast by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Review Driver Application", fontWeight = FontWeight.Bold, color = NavyDark, fontSize = 17.sp) },
                navigationIcon = {
                    IconButton(onClick = onNavigateBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = NavyDark)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = SurfaceCard)
            )
        }
    ) { paddingValues ->
        if (app == null) {
            Box(modifier = Modifier.fillMaxSize().padding(paddingValues), contentAlignment = Alignment.Center) {
                Text("Application Not Found")
            }
        } else {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .background(BackgroundLight)
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                // Driver Overview Card (Figma A2)
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = SurfaceCard),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(18.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Surface(shape = CircleShape, color = BlueTint, modifier = Modifier.size(54.dp)) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Default.Person, contentDescription = null, tint = PrimaryBlue, modifier = Modifier.size(32.dp))
                            }
                        }
                        Spacer(modifier = Modifier.width(14.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(app.captainName, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                                Spacer(modifier = Modifier.width(8.dp))
                                Surface(
                                    shape = RoundedCornerShape(4.dp),
                                    color = if (app.overallStatus == VerificationStatus.VERIFIED) TealTint else AmberTint
                                ) {
                                    Text(
                                        text = app.overallStatus.label,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = if (app.overallStatus == VerificationStatus.VERIFIED) TealGreen else AmberWarning,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                    )
                                }
                            }
                            Text("DL: ${app.dlNumber}", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = PrimaryBlue)
                            Text("${app.vehicleManufacturer} ${app.vehicleModel} • ${app.vehiclePlate} (${app.vehicleColour})", fontSize = 12.sp, color = TextSecondary)
                            Text("City: ${app.operatingCity} • Phone: ${app.phone}", fontSize = 11.sp, color = TextMuted)
                        }
                    }
                }

                // Documents Inspection Section
                Text("Verification Documents", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = TextPrimary)

                DocReviewCard(
                    title = "Driving Licence (DL)",
                    identifier = app.dlNumber,
                    validity = "Valid Till: ${app.dlValidTill}",
                    status = app.dlStatus,
                    hasThumbnails = true
                )

                DocReviewCard(
                    title = "Registration Certificate (RC)",
                    identifier = app.vehiclePlate,
                    validity = "${app.vehicleManufacturer} ${app.vehicleModel} (${app.vehicleCategory})",
                    status = app.rcStatus,
                    hasThumbnails = true
                )

                DocReviewCard(
                    title = "Vehicle Insurance",
                    identifier = "Policy #HDFC-ERGO-998822",
                    validity = "Valid Till: 12 Dec 2025",
                    status = app.insuranceStatus,
                    hasThumbnails = false
                )

                DocReviewCard(
                    title = "Pollution Under Control (PUC)",
                    identifier = "PUC #UP16-2024-PUC881",
                    validity = "Valid Till: 18 Mar 2025",
                    status = app.pucStatus,
                    hasThumbnails = false
                )

                Spacer(modifier = Modifier.height(10.dp))

                // Action Buttons: Reject vs Approve
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    OutlinedButton(
                        onClick = { showRejectDialog = true },
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, RedDanger),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = RedDanger)
                    ) {
                        Icon(Icons.Default.Close, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Reject", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    }

                    Button(
                        onClick = {
                            viewModel.selectApplication(app)
                            viewModel.approveSelected()
                            showSuccessToast = true
                        },
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = TealGreen)
                    ) {
                        Icon(Icons.Default.Check, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Approve", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color.White)
                    }
                }
            }
        }
    }

    // Rejection Dialog with Mandatory Reason
    if (showRejectDialog) {
        AlertDialog(
            onDismissRequest = { showRejectDialog = false },
            title = { Text("Reject Verification Application", fontWeight = FontWeight.Bold, color = RedDanger) },
            text = {
                Column {
                    Text("Provide a clear statutory or operational rejection reason to notify the applicant:")
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedTextField(
                        value = rejectionReason,
                        onValueChange = { rejectionReason = it },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Rejection Reason") },
                        shape = RoundedCornerShape(8.dp)
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        app?.let { viewModel.rejectSelected(rejectionReason) }
                        showRejectDialog = false
                        onNavigateBack()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = RedDanger)
                ) {
                    Text("Confirm Rejection")
                }
            },
            dismissButton = {
                TextButton(onClick = { showRejectDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showSuccessToast) {
        AlertDialog(
            onDismissRequest = {
                showSuccessToast = false
                onNavigateBack()
            },
            title = { Text("Application Approved ✓", fontWeight = FontWeight.Bold, color = TealGreen) },
            text = { Text("Captain ${app?.captainName} (${app?.vehiclePlate}) is now verified and authorized to Go Online.") },
            confirmButton = {
                Button(
                    onClick = {
                        showSuccessToast = false
                        onNavigateBack()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                ) {
                    Text("Back to Queue")
                }
            }
        )
    }
}

@Composable
private fun DocReviewCard(title: String, identifier: String, validity: String, status: VerificationStatus, hasThumbnails: Boolean) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = SurfaceCard),
        border = BorderStroke(1.dp, SurfaceBorder)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(title, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                    Text(identifier, fontSize = 12.sp, color = PrimaryBlue, fontWeight = FontWeight.Medium)
                    Text(validity, fontSize = 11.sp, color = TextSecondary)
                }
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = when (status) {
                        VerificationStatus.VERIFIED -> TealTint
                        VerificationStatus.REJECTED -> RedTint
                        else -> AmberTint
                    }
                ) {
                    Text(
                        text = status.label,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = when (status) {
                            VerificationStatus.VERIFIED -> TealGreen
                            VerificationStatus.REJECTED -> RedDanger
                            else -> AmberWarning
                        },
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }

            if (hasThumbnails) {
                Spacer(modifier = Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(shape = RoundedCornerShape(8.dp), color = BackgroundLight, border = BorderStroke(1.dp, SurfaceBorder), modifier = Modifier.size(70.dp, 44.dp)) {
                        Box(contentAlignment = Alignment.Center) {
                            Text("Front Doc", fontSize = 10.sp, color = TextSecondary)
                        }
                    }
                    Surface(shape = RoundedCornerShape(8.dp), color = BackgroundLight, border = BorderStroke(1.dp, SurfaceBorder), modifier = Modifier.size(70.dp, 44.dp)) {
                        Box(contentAlignment = Alignment.Center) {
                            Text("Back Doc", fontSize = 10.sp, color = TextSecondary)
                        }
                    }
                }
            }
        }
    }
}

