package com.ridemesh.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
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
import com.ridemesh.app.data.model.CityServiceConfig
import com.ridemesh.app.data.model.IndianVehicleCatalogue
import com.ridemesh.app.data.model.ServiceType
import com.ridemesh.app.ui.theme.*
import com.ridemesh.app.ui.viewmodel.AdminViewModel

/**
 * A3. Admin City & Service Configuration Screen
 * Approved Figma Visual Baseline:
 * - City Selector Dropdown: Greater Noida, Noida, Delhi NCR, Gurugram, Bengaluru, Mumbai, Hyderabad
 * - Enable/Disable Service Category Toggles: Bike, Auto, Cab Go, Cab XL
 * - Fare Rules editor overview
 * - "Save Changes" action
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminCityConfigScreen(
    viewModel: AdminViewModel,
    onNavigateBack: () -> Unit
) {
    val cityConfigs by viewModel.cityConfigs.collectAsState()
    val selectedCity by viewModel.selectedCity.collectAsState()

    var showCityDropdown by remember { mutableStateOf(false) }
    var showSavedToast by remember { mutableStateOf(false) }

    val config = cityConfigs[selectedCity] ?: CityServiceConfig(selectedCity)

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Service Configuration", fontWeight = FontWeight.Bold, color = NavyDark, fontSize = 17.sp) },
                navigationIcon = {
                    IconButton(onClick = onNavigateBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = NavyDark)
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
            // City Selector Dropdown Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = SurfaceCard),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Text("Select Operating City", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = TextSecondary)
                    Spacer(modifier = Modifier.height(8.dp))

                    Box {
                        OutlinedTextField(
                            value = selectedCity,
                            onValueChange = {},
                            readOnly = true,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { showCityDropdown = true },
                            trailingIcon = {
                                IconButton(onClick = { showCityDropdown = true }) {
                                    Icon(Icons.Default.ArrowDropDown, contentDescription = "Select City")
                                }
                            },
                            shape = RoundedCornerShape(10.dp)
                        )

                        DropdownMenu(
                            expanded = showCityDropdown,
                            onDismissRequest = { showCityDropdown = false }
                        ) {
                            IndianVehicleCatalogue.indianCities.forEach { city ->
                                DropdownMenuItem(
                                    text = { Text(city, fontWeight = if (city == selectedCity) FontWeight.Bold else FontWeight.Normal) },
                                    onClick = {
                                        viewModel.selectCity(city)
                                        showCityDropdown = false
                                    }
                                )
                            }
                        }
                    }
                }
            }

            // Enable Services Toggles (Figma A3)
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = SurfaceCard),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Text("Enable Services for $selectedCity", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = TextPrimary)
                    Spacer(modifier = Modifier.height(14.dp))

                    ServiceToggleRow(
                        title = "Bike Mobility",
                        subtitle = "Solo budget travel • Base ₹${config.baseFareBike}",
                        isChecked = config.bikeEnabled,
                        onCheckedChange = { viewModel.toggleServiceForCity(ServiceType.BIKE, it) }
                    )
                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = SurfaceBorder)

                    ServiceToggleRow(
                        title = "Auto-Rickshaw",
                        subtitle = "3-wheeler daily transit • Base ₹${config.baseFareAuto}",
                        isChecked = config.autoEnabled,
                        onCheckedChange = { viewModel.toggleServiceForCity(ServiceType.AUTO, it) }
                    )
                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = SurfaceBorder)

                    ServiceToggleRow(
                        title = "Cab Go (Hatchback/Sedan)",
                        subtitle = "4-seater standard AC ride • Base ₹${config.baseFareCabGo}",
                        isChecked = config.cabGoEnabled,
                        onCheckedChange = { viewModel.toggleServiceForCity(ServiceType.CAB, it) }
                    )
                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = SurfaceBorder)

                    ServiceToggleRow(
                        title = "Cab XL (SUV)",
                        subtitle = "6-seater spacious vehicle • Base ₹${config.baseFareCabXl}",
                        isChecked = config.cabXlEnabled,
                        onCheckedChange = { viewModel.toggleServiceForCity(ServiceType.CAB_XL, it) }
                    )
                }
            }

            // Fare Rules Summary Card (Figma A3)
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
                        Text("Fare Policy & Rates", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = TextPrimary)
                        Text("INR (₹)", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = PrimaryBlue)
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    Text("• Bike: ₹20 base + ₹5.50/km + ₹0.50/min", fontSize = 12.sp, color = TextSecondary)
                    Text("• Auto: ₹30 base + ₹8.50/km + ₹0.75/min", fontSize = 12.sp, color = TextSecondary)
                    Text("• Cab Go: ₹50 base + ₹12.00/km + ₹1.20/min", fontSize = 12.sp, color = TextSecondary)
                    Text("• Cab XL: ₹80 base + ₹16.50/km + ₹1.80/min", fontSize = 12.sp, color = TextSecondary)
                    Text("• Carpool Savings Split: 35-50% allocated to passengers", fontSize = 12.sp, color = TealGreen, fontWeight = FontWeight.SemiBold)
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            Button(
                onClick = { showSavedToast = true },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
            ) {
                Text("Save Changes", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Color.White)
            }
        }
    }

    if (showSavedToast) {
        AlertDialog(
            onDismissRequest = { showSavedToast = false },
            title = { Text("Settings Saved ✓", fontWeight = FontWeight.Bold, color = TealGreen) },
            text = { Text("Service configuration for $selectedCity successfully updated and propagated to routing engines.") },
            confirmButton = {
                Button(onClick = { showSavedToast = false }) { Text("OK") }
            }
        )
    }
}

@Composable
private fun ServiceToggleRow(title: String, subtitle: String, isChecked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
            Text(subtitle, fontSize = 11.sp, color = TextSecondary)
        }
        Switch(
            checked = isChecked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = TealGreen)
        )
    }
}

