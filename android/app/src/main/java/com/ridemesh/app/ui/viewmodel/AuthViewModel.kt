package com.ridemesh.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.ridemesh.app.data.model.UserProfile
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.data.repository.AuthRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * Authentication & Profile ViewModel
 * Supports login, signup role selection, profile editing, and safe role transitions.
 */
class AuthViewModel : ViewModel() {

    val currentUser: StateFlow<UserProfile?> = AuthRepository.currentUser

    private val _selectedRole = MutableStateFlow(UserRole.PASSENGER)
    val selectedRole: StateFlow<UserRole> = _selectedRole.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _statusMessage = MutableStateFlow<String?>(null)
    val statusMessage: StateFlow<String?> = _statusMessage.asStateFlow()

    fun selectRole(role: UserRole) {
        _selectedRole.value = role
    }

    fun login(email: String, role: UserRole, onSuccess: (UserRole) -> Unit) {
        if (email.isBlank() || !email.contains("@")) {
            _statusMessage.value = "Please enter a valid email address."
            return
        }

        viewModelScope.launch {
            _isLoading.value = true
            _statusMessage.value = null
            try {
                val user = AuthRepository.login(email.trim(), role)
                _statusMessage.value = "Signed in as ${user.name} (${role.name.lowercase().replaceFirstChar { it.uppercase() }})."
                onSuccess(role)
            } catch (e: Exception) {
                _statusMessage.value = "Sign in error: ${e.localizedMessage}"
            } finally {
                _isLoading.value = false
            }
        }
    }

    fun updateProfile(name: String, phone: String, vehicleModel: String? = null, vehiclePlate: String? = null) {
        AuthRepository.updateProfile(name, phone, vehicleModel, vehiclePlate)
        _statusMessage.value = "Profile updated successfully."
    }

    fun addSavedPlace(label: String, address: String, lat: Double, lng: Double, type: String = "favorite") {
        val place = com.ridemesh.app.data.model.SavedPlace(
            id = "sp_${System.currentTimeMillis()}",
            title = label.trim(),
            address = address.trim(),
            lat = lat,
            lng = lng,
            iconType = type
        )
        AuthRepository.addSavedPlace(place)
        _statusMessage.value = "Saved place added."
    }

    fun removeSavedPlace(placeId: String) {
        AuthRepository.removeSavedPlace(placeId)
        _statusMessage.value = "Saved place removed."
    }

    fun switchRoleSafely(
        targetRole: UserRole,
        vehicleModel: String? = null,
        vehiclePlate: String? = null,
        onSuccess: () -> Unit,
        onError: (String) -> Unit
    ) {
        val (allowed, message) = AuthRepository.switchRoleSafely(targetRole, vehicleModel, vehiclePlate)
        if (allowed) {
            _selectedRole.value = targetRole
            _statusMessage.value = message
            onSuccess()
        } else {
            _statusMessage.value = message
            onError(message)
        }
    }

    fun logout() {
        AuthRepository.logout()
    }
}
