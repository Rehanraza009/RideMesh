package com.ridemesh.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.ridemesh.app.data.model.CaptainVerificationApplication
import com.ridemesh.app.data.model.CityServiceConfig
import com.ridemesh.app.data.model.ServiceType
import com.ridemesh.app.data.repository.AdminRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class AdminViewModel : ViewModel() {

    val applications: StateFlow<List<CaptainVerificationApplication>> = AdminRepository.applications
    val cityConfigs: StateFlow<Map<String, CityServiceConfig>> = AdminRepository.cityConfigs

    val totalDriversCount: StateFlow<Int> = AdminRepository.totalDriversCount.asStateFlow()
    val activeTodayCount: StateFlow<Int> = AdminRepository.activeTodayCount.asStateFlow()
    val activeBookingsCount: StateFlow<Int> = AdminRepository.activeBookingsCount.asStateFlow()
    val expiringDocsCount: StateFlow<Int> = AdminRepository.expiringDocsCount.asStateFlow()

    private val _selectedApplication = MutableStateFlow<CaptainVerificationApplication?>(null)
    val selectedApplication: StateFlow<CaptainVerificationApplication?> = _selectedApplication.asStateFlow()

    private val _selectedCity = MutableStateFlow("Greater Noida")
    val selectedCity: StateFlow<String> = _selectedCity.asStateFlow()

    private val _statusMessage = MutableStateFlow<String?>(null)
    val statusMessage: StateFlow<String?> = _statusMessage.asStateFlow()

    fun selectApplication(app: CaptainVerificationApplication) {
        _selectedApplication.value = app
    }

    fun selectApplicationById(id: String) {
        _selectedApplication.value = applications.value.find { it.id == id }
    }

    fun selectCity(city: String) {
        _selectedCity.value = city
    }

    fun approveSelected() {
        val app = _selectedApplication.value ?: return
        AdminRepository.approveApplication(app.id)
        _statusMessage.value = "Approved application for ${app.captainName} (${app.vehiclePlate})"
        _selectedApplication.value = applications.value.find { it.id == app.id }
    }

    fun rejectSelected(reason: String) {
        val app = _selectedApplication.value ?: return
        AdminRepository.rejectApplication(app.id, reason)
        _statusMessage.value = "Rejected application for ${app.captainName}: $reason"
        _selectedApplication.value = applications.value.find { it.id == app.id }
    }

    fun toggleServiceForCity(serviceType: ServiceType, isEnabled: Boolean) {
        val city = _selectedCity.value
        val currentConfig = cityConfigs.value[city] ?: CityServiceConfig(city)
        val updated = when (serviceType) {
            ServiceType.BIKE -> currentConfig.copy(bikeEnabled = isEnabled)
            ServiceType.AUTO -> currentConfig.copy(autoEnabled = isEnabled)
            ServiceType.CAB -> currentConfig.copy(cabGoEnabled = isEnabled)
            ServiceType.CAB_XL -> currentConfig.copy(cabXlEnabled = isEnabled)
        }
        AdminRepository.updateCityConfig(updated)
        _statusMessage.value = "Updated $city ${serviceType.displayName} status: ${if (isEnabled) "Active" else "Disabled"}"
    }

    fun clearStatus() {
        _statusMessage.value = null
    }
}

