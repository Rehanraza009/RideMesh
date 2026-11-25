package com.ridemesh.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.ui.components.RideMeshLogo
import com.ridemesh.app.ui.theme.*
import com.ridemesh.app.ui.viewmodel.AuthViewModel

/**
 * 02. Login / Signup Screen
 * Approved Figma Visual Baseline:
 * - Brand logo + "Move Smarter." tagline
 * - Dual Segmented Role Switch: Passenger | Captain (with Admin access option)
 * - Indian phone number field with +91 country prefix
 * - Primary Action "Continue" button (#2563EB)
 * - Social login buttons: Google & Email
 * - Indian statutory terms & privacy notice
 */
@Composable
fun AuthScreen(
    authViewModel: AuthViewModel,
    onLoginSuccess: (UserRole) -> Unit
) {
    val selectedRole by authViewModel.selectedRole.collectAsState()
    val isLoading by authViewModel.isLoading.collectAsState()
    val statusMessage by authViewModel.statusMessage.collectAsState()

    var activeRoleTab by remember { mutableStateOf(selectedRole) }
    var phoneNumber by remember { mutableStateOf("98765 43210") }
    var showEmailAuth by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    LaunchedEffect(selectedRole) {
        activeRoleTab = selectedRole
    }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = BackgroundLight
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Spacer(modifier = Modifier.height(28.dp))

                // Brand Emblem & Tagline
                RideMeshLogo(size = 72.dp)
                Spacer(modifier = Modifier.height(14.dp))
                Text(
                    text = "RideMesh",
                    fontSize = 28.sp,
                    fontWeight = FontWeight.Bold,
                    color = NavyPrimary
                )
                Text(
                    text = "Move Smarter.",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = TealGreen,
                    letterSpacing = 1.sp
                )

                Spacer(modifier = Modifier.height(24.dp))

                // Segmented Tabs: Passenger | Captain (Figma Component)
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
                        // Passenger Tab
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .clickable {
                                    activeRoleTab = UserRole.PASSENGER
                                    authViewModel.selectRole(UserRole.PASSENGER)
                                },
                            shape = RoundedCornerShape(9.dp),
                            color = if (activeRoleTab == UserRole.PASSENGER) SurfaceCard else Color.Transparent,
                            shadowElevation = if (activeRoleTab == UserRole.PASSENGER) 2.dp else 0.dp
                        ) {
                            Box(
                                modifier = Modifier.padding(vertical = 10.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = "Passenger",
                                    fontSize = 14.sp,
                                    fontWeight = if (activeRoleTab == UserRole.PASSENGER) FontWeight.Bold else FontWeight.Medium,
                                    color = if (activeRoleTab == UserRole.PASSENGER) NavyPrimary else TextSecondary
                                )
                            }
                        }

                        // Captain Tab
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .clickable {
                                    activeRoleTab = UserRole.DRIVER
                                    authViewModel.selectRole(UserRole.DRIVER)
                                },
                            shape = RoundedCornerShape(9.dp),
                            color = if (activeRoleTab == UserRole.DRIVER) SurfaceCard else Color.Transparent,
                            shadowElevation = if (activeRoleTab == UserRole.DRIVER) 2.dp else 0.dp
                        ) {
                            Box(
                                modifier = Modifier.padding(vertical = 10.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        text = "Captain",
                                        fontSize = 14.sp,
                                        fontWeight = if (activeRoleTab == UserRole.DRIVER) FontWeight.Bold else FontWeight.Medium,
                                        color = if (activeRoleTab == UserRole.DRIVER) PrimaryBlue else TextSecondary
                                    )
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Surface(
                                        color = TealTint,
                                        shape = RoundedCornerShape(4.dp)
                                    ) {
                                        Text(
                                            text = "Earn",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = TealGreen,
                                            modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(24.dp))

                // +91 Mobile Number Input (Figma Spec)
                Column(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = "Enter Mobile Number",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = TextPrimary
                    )
                    Spacer(modifier = Modifier.height(8.dp))

                    OutlinedTextField(
                        value = phoneNumber,
                        onValueChange = { phoneNumber = it },
                        modifier = Modifier.fillMaxWidth(),
                        leadingIcon = {
                            Row(
                                modifier = Modifier.padding(start = 12.dp, end = 8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "🇮🇳 +91",
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = TextPrimary
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Box(
                                    modifier = Modifier
                                        .width(1.dp)
                                        .height(20.dp)
                                        .background(SurfaceBorder)
                                )
                            }
                        },
                        placeholder = { Text("98765 43210", color = TextMuted) },
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = SurfaceCard,
                            unfocusedContainerColor = SurfaceCard,
                            focusedBorderColor = PrimaryBlue,
                            unfocusedBorderColor = SurfaceBorder
                        ),
                        singleLine = true
                    )
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Primary Action Button
                Button(
                    onClick = {
                        val loginEmail = if (activeRoleTab == UserRole.DRIVER) "captain@ridemesh.in" else "passenger@ridemesh.in"
                        authViewModel.login(loginEmail, activeRoleTab) { role ->
                            onLoginSuccess(role)
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue),
                    enabled = !isLoading
                ) {
                    if (isLoading) {
                        CircularProgressIndicator(color = Color.White, modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                    } else {
                        Text(
                            text = "Continue",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // OR Divider
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    HorizontalDivider(modifier = Modifier.weight(1f), color = SurfaceBorder)
                    Text(
                        text = "OR",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = TextSecondary,
                        modifier = Modifier.padding(horizontal = 12.dp)
                    )
                    HorizontalDivider(modifier = Modifier.weight(1f), color = SurfaceBorder)
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Continue with Google Button
                OutlinedButton(
                    onClick = {
                        val loginEmail = if (activeRoleTab == UserRole.DRIVER) "google_captain@ridemesh.in" else "google_passenger@ridemesh.in"
                        authViewModel.login(loginEmail, activeRoleTab) { role ->
                            onLoginSuccess(role)
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, SurfaceBorder),
                    colors = ButtonDefaults.outlinedButtonColors(containerColor = SurfaceCard)
                ) {
                    Icon(
                        imageVector = Icons.Default.AccountCircle,
                        contentDescription = "Google",
                        tint = PrimaryBlue,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Text(
                        text = "Continue with Google",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = TextPrimary
                    )
                }

                Spacer(modifier = Modifier.height(10.dp))

                // Continue with Email Toggle
                OutlinedButton(
                    onClick = { showEmailAuth = !showEmailAuth },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, SurfaceBorder),
                    colors = ButtonDefaults.outlinedButtonColors(containerColor = SurfaceCard)
                ) {
                    Icon(
                        imageVector = Icons.Default.Email,
                        contentDescription = "Email",
                        tint = TextSecondary,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Text(
                        text = "Continue with Email",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = TextPrimary
                    )
                }

                // Expandable Email / Password Form
                if (showEmailAuth) {
                    Spacer(modifier = Modifier.height(12.dp))
                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        label = { Text("Email Address") },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp)
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("Password") },
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp)
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Button(
                        onClick = {
                            val targetEmail = if (email.isNotBlank()) email else "user@ridemesh.in"
                            authViewModel.login(targetEmail, activeRoleTab) { role ->
                                onLoginSuccess(role)
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = NavyPrimary)
                    ) {
                        Text("Sign In with Email")
                    }
                }

                // Operations Admin Link
                Spacer(modifier = Modifier.height(14.dp))
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .clickable {
                            authViewModel.selectRole(UserRole.ADMIN)
                            authViewModel.login("admin@ridemesh.in", UserRole.ADMIN) { role ->
                                onLoginSuccess(role)
                            }
                        }
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Default.AdminPanelSettings, contentDescription = null, tint = TextMuted, modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(
                        text = "Restricted Operations Admin Access",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = TextSecondary
                    )
                }

                statusMessage?.let { msg ->
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(text = msg, fontSize = 12.sp, color = RedDanger)
                }
            }

            // Legal & Terms Footer
            Text(
                text = "By continuing, you agree to our Terms & Privacy Policy\nRideMesh India • Asia/Kolkata",
                fontSize = 11.sp,
                color = TextMuted,
                lineHeight = 15.sp,
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                modifier = Modifier.padding(bottom = 12.dp)
            )
        }
    }
}
