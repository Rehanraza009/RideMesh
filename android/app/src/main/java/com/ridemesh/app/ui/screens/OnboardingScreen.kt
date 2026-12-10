package com.ridemesh.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DirectionsCar
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.ui.components.RideMeshLogo
import com.ridemesh.app.ui.theme.*

@Composable
fun OnboardingScreen(
    onRoleSelected: (UserRole) -> Unit
) {
    var selectedRole by remember { mutableStateOf<UserRole?>(null) }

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
            Spacer(modifier = Modifier.height(20.dp))

            // Branding Section
            Column(
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                RideMeshLogo(size = 80.dp)
                Spacer(modifier = Modifier.height(18.dp))
                Text(
                    text = "RideMesh",
                    fontSize = 32.sp,
                    fontWeight = FontWeight.Bold,
                    color = ForestDeep
                )
                Text(
                    text = "Smart Rides. Better Connections.",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = JadeAction,
                    letterSpacing = 0.6.sp
                )
                Spacer(modifier = Modifier.height(14.dp))
                Text(
                    text = "Seamless corridor carpooling connecting commuters with verified Captains along your daily route.",
                    fontSize = 14.sp,
                    color = TextMuted,
                    textAlign = TextAlign.Center,
                    lineHeight = 20.sp,
                    modifier = Modifier.padding(horizontal = 16.dp)
                )
            }

            // Role Selection Cards
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Text(
                    text = "Choose your account role",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = ForestDeep
                )

                RoleSelectionCard(
                    title = "Passenger",
                    subtitle = "Find and book convenient rides on your daily commute",
                    icon = Icons.Default.Person,
                    isSelected = selectedRole == UserRole.PASSENGER,
                    onClick = { selectedRole = UserRole.PASSENGER }
                )

                RoleSelectionCard(
                    title = "Captain",
                    subtitle = "Offer empty seats on your daily drive and offset travel costs",
                    icon = Icons.Default.DirectionsCar,
                    isSelected = selectedRole == UserRole.DRIVER,
                    onClick = { selectedRole = UserRole.DRIVER }
                )
            }

            // Continue Action
            Button(
                onClick = {
                    val role = selectedRole ?: UserRole.PASSENGER
                    onRoleSelected(role)
                },
                enabled = selectedRole != null,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
                colors = ButtonDefaults.buttonColors(containerColor = JadeAction),
                shape = RoundedCornerShape(14.dp)
            ) {
                Text(
                    text = "Continue to Sign In",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
            }
        }
    }
}

@Composable
private fun RoleSelectionCard(
    title: String,
    subtitle: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    isSelected: Boolean,
    onClick: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
            .then(
                if (isSelected) Modifier.border(2.dp, JadeAction, RoundedCornerShape(14.dp))
                else Modifier.border(1.dp, SurfaceBorder, RoundedCornerShape(14.dp))
            ),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) SoftMint else SurfaceCard
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = if (isSelected) 3.dp else 1.dp)
    ) {
        Row(
            modifier = Modifier.padding(18.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = if (isSelected) JadeAction else SoftMint,
                modifier = Modifier.size(44.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        icon,
                        contentDescription = null,
                        tint = if (isSelected) Color.White else ForestDeep,
                        modifier = Modifier.size(24.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.width(14.dp))

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                    color = ForestDeep
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = subtitle,
                    fontSize = 12.sp,
                    color = TextMuted,
                    lineHeight = 16.sp
                )
            }

            RadioButton(
                selected = isSelected,
                onClick = onClick,
                colors = RadioButtonDefaults.colors(selectedColor = JadeAction)
            )
        }
    }
}
