package com.ridemesh.app

import com.ridemesh.app.data.model.CaptainVerificationApplication
import com.ridemesh.app.data.model.CityServiceConfig
import com.ridemesh.app.data.model.ServiceType
import com.ridemesh.app.data.model.UserRole
import com.ridemesh.app.data.model.VerificationStatus
import com.ridemesh.app.data.repository.AdminRepository
import com.ridemesh.app.data.repository.AuthRepository
import com.ridemesh.app.ui.viewmodel.AdminViewModel
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test

/**
 * Unit Test Suite for Indian Captain Verification, Admin Operations, and City Configurations (Phases 7 & 10)
 */
class AdminVerificationTest {

    private lateinit var adminViewModel: AdminViewModel

    @Before
    fun setUp() {
        AdminRepository.resetForTesting()
        adminViewModel = AdminViewModel()
    }

    @Test
    fun testInitialVerificationQueue_containsFigmaCaptainApplications() {
        val apps = adminViewModel.applications.value
        assertTrue("Verification queue must not be empty", apps.isNotEmpty())

        val amanApp = apps.find { it.captainName == "Aman Verma" }
        assertNotNull("Figma reference applicant Aman Verma must exist in verification queue", amanApp)
        assertEquals("Vehicle plate must match Figma spec", "UP16AB1234", amanApp?.vehiclePlate)
        assertEquals("DL Number must match Figma spec", "UP16 20180012345", amanApp?.dlNumber)
        assertEquals("Initial status must be UNDER_REVIEW", VerificationStatus.UNDER_REVIEW, amanApp?.overallStatus)
    }

    @Test
    fun testApproveCaptainApplication_setsVerifiedStatus() {
        val apps = adminViewModel.applications.value
        val app = apps.first { it.id == "app_101" }

        adminViewModel.selectApplication(app)
        adminViewModel.approveSelected()

        val updatedApp = adminViewModel.applications.value.first { it.id == "app_101" }
        assertEquals("Overall status must be VERIFIED upon admin approval", VerificationStatus.VERIFIED, updatedApp.overallStatus)
        assertEquals("DL status must be VERIFIED", VerificationStatus.VERIFIED, updatedApp.dlStatus)
        assertEquals("Progress must be 100%", 100, updatedApp.progressPercent)
    }

    @Test
    fun testRejectCaptainApplication_requiresMandatoryReason() {
        val testApp = CaptainVerificationApplication(
            id = "test_reject_101",
            captainId = "drv_test",
            captainName = "Test Driver",
            dlNumber = "DL9999",
            overallStatus = VerificationStatus.UNDER_REVIEW
        )
        AdminRepository.submitNewApplication(testApp)

        val reason = "Vehicle insurance document has expired on 10 Oct 2024."
        adminViewModel.selectApplication(testApp)
        adminViewModel.rejectSelected(reason)

        val updated = adminViewModel.applications.value.first { it.id == "test_reject_101" }
        assertEquals("Status must be REJECTED", VerificationStatus.REJECTED, updated.overallStatus)
        assertEquals("Rejection reason must be recorded", reason, updated.rejectionReason)
    }

    @Test
    fun testCityServiceConfiguration_togglesServiceAvailability() {
        val city = "Mumbai"
        adminViewModel.selectCity(city)

        // Bike in Mumbai
        val initialBikeStatus = adminViewModel.cityConfigs.value[city]?.bikeEnabled ?: false
        adminViewModel.toggleServiceForCity(ServiceType.BIKE, !initialBikeStatus)

        val updatedConfig = adminViewModel.cityConfigs.value[city]
        assertNotNull("Mumbai config must exist", updatedConfig)
        assertEquals("Bike status must toggle cleanly", !initialBikeStatus, updatedConfig?.bikeEnabled)
    }

    @Test
    fun testRoleBasedAccess_adminUserHasAdminRole() {
        val adminUser = AuthRepository.login("admin@ridemesh.in", UserRole.ADMIN)
        assertEquals("User role must be ADMIN", UserRole.ADMIN, adminUser.role)
        assertEquals("Admin title must display Admin", "Admin", adminUser.role.displayTitle)
    }
}

