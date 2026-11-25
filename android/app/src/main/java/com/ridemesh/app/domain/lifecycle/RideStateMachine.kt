package com.ridemesh.app.domain.lifecycle

import com.ridemesh.app.data.model.RideState
import com.ridemesh.app.data.model.UserRole

/**
 * Ride State Machine
 * Validates legal state transitions and role-based authorization.
 */
object RideStateMachine {

    data class TransitionRule(
        val from: RideState,
        val to: RideState,
        val allowedRoles: Set<UserRole>,
        val triggerDescription: String
    )

    val RULES = listOf(
        // Draft to Requested (Passenger submits search)
        TransitionRule(RideState.DRAFT, RideState.REQUESTED, setOf(UserRole.PASSENGER), "Passenger initiates search"),

        // Requested to Match Available (Algorithm returns candidates)
        TransitionRule(RideState.REQUESTED, RideState.MATCH_AVAILABLE, setOf(UserRole.PASSENGER), "System computes feasible matches"),
        TransitionRule(RideState.REQUESTED, RideState.NO_MATCH, setOf(UserRole.PASSENGER), "No candidates met hard constraints"),
        TransitionRule(RideState.REQUESTED, RideState.CANCELLED, setOf(UserRole.PASSENGER), "Passenger cancelled request"),

        // Match Available to Confirmed (Passenger explicitly reviews and confirms booking)
        TransitionRule(RideState.MATCH_AVAILABLE, RideState.CONFIRMED, setOf(UserRole.PASSENGER), "Passenger explicitly confirms ride and fare"),
        TransitionRule(RideState.MATCH_AVAILABLE, RideState.CANCELLED, setOf(UserRole.PASSENGER), "Passenger dismissed matches"),
        TransitionRule(RideState.MATCH_AVAILABLE, RideState.DRAFT, setOf(UserRole.PASSENGER), "Passenger modified search parameters"),

        // Confirmed to Driver En Route (Driver starts journey towards pickup point)
        TransitionRule(RideState.CONFIRMED, RideState.DRIVER_EN_ROUTE, setOf(UserRole.DRIVER), "Driver started navigation to pickup"),
        TransitionRule(RideState.CONFIRMED, RideState.CANCELLED, setOf(UserRole.PASSENGER, UserRole.DRIVER), "Pre-departure cancellation"),
        TransitionRule(RideState.CONFIRMED, RideState.REJECTED, setOf(UserRole.DRIVER), "Driver declined passenger request"),

        // Driver En Route to Picked Up (Passenger boards at meeting point)
        TransitionRule(RideState.DRIVER_EN_ROUTE, RideState.PICKED_UP, setOf(UserRole.DRIVER), "Passenger onboarded at pickup location"),
        TransitionRule(RideState.DRIVER_EN_ROUTE, RideState.CANCELLED, setOf(UserRole.PASSENGER, UserRole.DRIVER), "Emergency cancellation"),

        // Picked Up to In Progress (Vehicle traveling on primary corridor)
        TransitionRule(RideState.PICKED_UP, RideState.IN_PROGRESS, setOf(UserRole.DRIVER), "Trip in progress along corridor"),

        // In Progress to Completed (Driver reaches destination and ends trip)
        TransitionRule(RideState.IN_PROGRESS, RideState.COMPLETED, setOf(UserRole.DRIVER), "Driver explicitly completed ride"),
        TransitionRule(RideState.IN_PROGRESS, RideState.CANCELLED, setOf(UserRole.DRIVER), "Emergency roadside termination"),

        // Retry transitions from No Match / Cancelled back to Draft
        TransitionRule(RideState.NO_MATCH, RideState.DRAFT, setOf(UserRole.PASSENGER), "Passenger adjusts search criteria"),
        TransitionRule(RideState.CANCELLED, RideState.DRAFT, setOf(UserRole.PASSENGER), "Passenger restarts search")
    )

    /**
     * Validate whether actor role can advance ride state
     */
    fun canTransition(
        fromState: RideState,
        toState: RideState,
        actorRole: UserRole
    ): Pair<Boolean, String> {
        if (fromState == toState) {
            return true to "State unchanged"
        }

        val rule = RULES.find { it.from == fromState && it.to == toState }
            ?: return false to "Illegal transition: Cannot move from $fromState to $toState"

        if (!rule.allowedRoles.contains(actorRole)) {
            return false to "Unauthorized: Role $actorRole cannot trigger transition to $toState"
        }

        return true to rule.triggerDescription
    }

    data class TransitionResult(
        val isSuccess: Boolean,
        val triggerDescription: String = "",
        val rejectionReason: String = ""
    )

    fun transition(
        currentState: RideState,
        targetState: RideState,
        actor: UserRole,
        notes: String = ""
    ): TransitionResult {
        val (allowed, reason) = canTransition(currentState, targetState, actor)
        return if (allowed) {
            TransitionResult(isSuccess = true, triggerDescription = reason)
        } else {
            TransitionResult(isSuccess = false, rejectionReason = reason)
        }
    }
}
