package com.ridemesh.app.ui.components

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.ui.navigation.Screen
import com.ridemesh.app.ui.theme.*

data class NavItem(
    val route: String,
    val title: String,
    val icon: ImageVector
)

@Composable
fun RideMeshBottomBar(
    currentRoute: String?,
    userRole: UserRole,
    onNavigate: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val items = when (userRole) {
        UserRole.DRIVER -> listOf(
            NavItem(Screen.DriverDashboard.route, "Home", Icons.Default.Home),
            NavItem(Screen.DriverRequests.route, "Rides", Icons.AutoMirrored.Filled.List),
            NavItem(Screen.CaptainEarnings.route, "Earnings", Icons.Default.AccountBalanceWallet),
            NavItem(Screen.Profile.route, "Profile", Icons.Default.Person)
        )
        UserRole.ADMIN -> listOf(
            NavItem(Screen.AdminDashboard.route, "Queue", Icons.Default.FactCheck),
            NavItem(Screen.AdminCityConfig.route, "City Config", Icons.Default.Tune),
            NavItem(Screen.Profile.route, "Admin", Icons.Default.AdminPanelSettings)
        )
        UserRole.PASSENGER -> listOf(
            NavItem(Screen.PassengerHome.route, "Home", Icons.Default.Home),
            NavItem(Screen.AvailableRides.route, "Rides", Icons.Default.DirectionsCar),
            NavItem(Screen.RideHistory.route, "Activity", Icons.AutoMirrored.Filled.List),
            NavItem(Screen.Profile.route, "Profile", Icons.Default.Person)
        )
    }

    NavigationBar(
        modifier = modifier,
        containerColor = SurfaceCard,
        tonalElevation = 6.dp
    ) {
        items.forEach { item ->
            val isSelected = currentRoute == item.route
            NavigationBarItem(
                selected = isSelected,
                onClick = { onNavigate(item.route) },
                icon = {
                    Icon(
                        imageVector = item.icon,
                        contentDescription = item.title,
                        tint = if (isSelected) ElectricBlue else TextMuted
                    )
                },
                label = {
                    Text(
                        text = item.title,
                        color = if (isSelected) ElectricBlue else TextMuted,
                        style = MaterialTheme.typography.labelSmall
                    )
                },
                colors = NavigationBarItemDefaults.colors(
                    indicatorColor = BlueTint
                )
            )
        }
    }
}
