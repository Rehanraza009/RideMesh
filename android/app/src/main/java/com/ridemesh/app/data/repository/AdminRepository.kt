package com.ridemesh.app.data.repository

import com.ridemesh.app.data.model.CaptainVerificationApplication
import com.ridemesh.app.data.model.CityServiceConfig
import com.ridemesh.app.data.model.VerificationStatus
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Admin Repository
 * Manages Driver Verification Queue, Document Reviews, City Service Configurations, and Operational Metrics.
 * Exclusively restricted to authorized operations personnel.
 */
object AdminRepository {

    // 1. Initial Verification Queue (matching Figma A1 & A2 reference)
    private val initialApplications = mutableListOf(
        CaptainVerificationApplication(
            id = "app_101",
            captainId = "drv_aman",
            captainName = "Aman Verma",
            phone = "+91 98765 09876",
            operatingCity = "Greater Noida",
            dob = "12 Feb 1998",
            dlNumber = "UP16 20180012345",
            dlValidTill = "24 Apr 2033",
            vehicleCategory = "Car",
            vehicleManufacturer = "Maruti Suzuki",
            vehicleModel = "Swift",
            vehiclePlate = "UP16AB1234",
            vehicleColour = "White",
            seatingCapacity = 4,
            dlStatus = VerificationStatus.VERIFIED,
            rcStatus = VerificationStatus.VERIFIED,
            insuranceStatus = VerificationStatus.UNDER_REVIEW,
            pucStatus = VerificationStatus.UNDER_REVIEW,
            overallStatus = VerificationStatus.UNDER_REVIEW,
            progressPercent = 80,
            submissionDate = "Today"
        ),
        CaptainVerificationApplication(
            id = "app_102",
            captainId = "drv_rohit",
            captainName = "Rohit Kumar",
            phone = "+91 98112 34567",
            operatingCity = "Delhi NCR",
            dob = "05 Jul 1995",
            dlNumber = "DL04 20160087654",
            dlValidTill = "18 Sep 2031",
            vehicleCategory = "Bike",
            vehicleManufacturer = "Hero",
            vehicleModel = "Splendor Plus",
            vehiclePlate = "DL3SXY8901",
            vehicleColour = "Black",
            seatingCapacity = 1,
            dlStatus = VerificationStatus.VERIFIED,
            rcStatus = VerificationStatus.VERIFIED,
            insuranceStatus = VerificationStatus.VERIFIED,
            pucStatus = VerificationStatus.VERIFIED,
            overallStatus = VerificationStatus.VERIFIED,
            progressPercent = 100,
            submissionDate = "Yesterday"
        ),
        CaptainVerificationApplication(
            id = "app_103",
            captainId = "drv_vikram",
            captainName = "Vikram Malhotra",
            phone = "+91 98223 45678",
            operatingCity = "Noida",
            dob = "22 Nov 1992",
            dlNumber = "UP14 20150034567",
            dlValidTill = "10 Jan 2030",
            vehicleCategory = "Car",
            vehicleManufacturer = "Hyundai",
            vehicleModel = "Creta",
            vehiclePlate = "UP16GH2233",
            vehicleColour = "Silver",
            seatingCapacity = 4,
            dlStatus = VerificationStatus.UNDER_REVIEW,
            rcStatus = VerificationStatus.UNDER_REVIEW,
            insuranceStatus = VerificationStatus.UNDER_REVIEW,
            pucStatus = VerificationStatus.UNDER_REVIEW,
            overallStatus = VerificationStatus.UNDER_REVIEW,
            progressPercent = 40,
            submissionDate = "2 days ago"
        ),
        CaptainVerificationApplication(
            id = "app_104",
            captainId = "drv_mohan",
            captainName = "Mohan Lal",
            phone = "+91 98334 56789",
            operatingCity = "Greater Noida",
            dob = "14 Aug 1988",
            dlNumber = "UP16 20120098765",
            dlValidTill = "12 Aug 2028",
            vehicleCategory = "Auto",
            vehicleManufacturer = "Bajaj",
            vehicleModel = "Compact 4S",
            vehiclePlate = "UP14EF9900",
            vehicleColour = "Yellow-Green",
            seatingCapacity = 2,
            dlStatus = VerificationStatus.VERIFIED,
            rcStatus = VerificationStatus.VERIFIED,
            insuranceStatus = VerificationStatus.VERIFIED,
            pucStatus = VerificationStatus.VERIFIED,
            overallStatus = VerificationStatus.VERIFIED,
            progressPercent = 100,
            submissionDate = "3 days ago"
        )
    )

    private val _applications = MutableStateFlow<List<CaptainVerificationApplication>>(initialApplications)
    val applications: StateFlow<List<CaptainVerificationApplication>> = _applications.asStateFlow()

    // 2. City Service Configurations
    private val initialConfigs = mutableMapOf(
        "Greater Noida" to CityServiceConfig("Greater Noida", bikeEnabled = true, autoEnabled = true, cabGoEnabled = true, cabXlEnabled = true),
        "Noida" to CityServiceConfig("Noida", bikeEnabled = true, autoEnabled = true, cabGoEnabled = true, cabXlEnabled = true),
        "Delhi NCR" to CityServiceConfig("Delhi NCR", bikeEnabled = true, autoEnabled = true, cabGoEnabled = true, cabXlEnabled = true),
        "Gurugram" to CityServiceConfig("Gurugram", bikeEnabled = true, autoEnabled = true, cabGoEnabled = true, cabXlEnabled = true),
        "Bengaluru" to CityServiceConfig("Bengaluru", bikeEnabled = true, autoEnabled = true, cabGoEnabled = true, cabXlEnabled = true),
        "Mumbai" to CityServiceConfig("Mumbai", bikeEnabled = false, autoEnabled = true, cabGoEnabled = true, cabXlEnabled = true),
        "Hyderabad" to CityServiceConfig("Hyderabad", bikeEnabled = true, autoEnabled = true, cabGoEnabled = true, cabXlEnabled = true)
    )

    private val _cityConfigs = MutableStateFlow<Map<String, CityServiceConfig>>(initialConfigs)
    val cityConfigs: StateFlow<Map<String, CityServiceConfig>> = _cityConfigs.asStateFlow()

    // Metrics for Figma A1 Dashboard
    val totalDriversCount = MutableStateFlow(1240)
    val activeTodayCount = MutableStateFlow(386)
    val activeBookingsCount = MutableStateFlow(186)
    val expiringDocsCount = MutableStateFlow(12)

    fun approveApplication(appId: String) {
        val currentList = _applications.value.toMutableList()
        val index = currentList.indexOfFirst { it.id == appId }
        if (index != -1) {
            val app = currentList[index]
            currentList[index] = app.copy(
                overallStatus = VerificationStatus.VERIFIED,
                dlStatus = VerificationStatus.VERIFIED,
                rcStatus = VerificationStatus.VERIFIED,
                insuranceStatus = VerificationStatus.VERIFIED,
                pucStatus = VerificationStatus.VERIFIED,
                progressPercent = 100,
                rejectionReason = null
            )
            _applications.value = currentList

            // Also update AuthRepository if current user is this captain
            if (AuthRepository.currentUser.value?.uid == app.captainId) {
                AuthRepository.setCaptainVerified(true)
            }
        }
    }

    fun rejectApplication(appId: String, reason: String) {
        val currentList = _applications.value.toMutableList()
        val index = currentList.indexOfFirst { it.id == appId }
        if (index != -1) {
            val app = currentList[index]
            currentList[index] = app.copy(
                overallStatus = VerificationStatus.REJECTED,
                rejectionReason = reason.ifBlank { "Documents could not be verified against transport records." }
            )
            _applications.value = currentList
        }
    }

    fun submitNewApplication(application: CaptainVerificationApplication) {
        val currentList = _applications.value.toMutableList()
        currentList.removeAll { it.captainId == application.captainId }
        currentList.add(0, application)
        _applications.value = currentList
    }

    fun updateCityConfig(config: CityServiceConfig) {
        val map = _cityConfigs.value.toMutableMap()
        map[config.city] = config
        _cityConfigs.value = map
    }

    fun resetForTesting() {
        _applications.value = initialApplications.map { it.copy() }
    }
}

