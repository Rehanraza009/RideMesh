// ==============================================================================
// RIDE LIFECYCLE FINITE STATE MACHINE (FSM)
// Layer 2 (Application Layer) - Strict Concurrency & Role-Guarded Transitions
// ==============================================================================

/**
 * Ride State Enumeration
 * Defined according to Section 7 of the RideMesh System Specifications.
 */
export const RIDE_STATES = {
  DRAFT: 'DRAFT',                                   // User editing inputs on search panel
  REQUESTED: 'REQUESTED',                           // Search/Request submitted
  RECOMMENDATIONS_AVAILABLE: 'RECOMMENDATIONS_AVAILABLE', // Algorithm matches generated
  CONFIRMED: 'CONFIRMED',                           // Explicit passenger booking + payment confirmation
  DRIVER_EN_ROUTE: 'DRIVER_EN_ROUTE',               // Driver en-route to pickup point
  PICKED_UP: 'PICKED_UP',                           // Passenger onboarded at meeting spot
  IN_PROGRESS: 'IN_PROGRESS',                       // Trip actively traveling along corridor
  COMPLETED: 'COMPLETED',                           // Ride ended, fare settled, impact recorded
  CANCELLED: 'CANCELLED',                           // Passenger or driver cancelled prior to completion
  REJECTED: 'REJECTED',                             // Driver declined request
  NO_MATCH: 'NO_MATCH',                             // No feasible candidate met hard constraints
  EXPIRED: 'EXPIRED'                                // Window passed without booking
};

/**
 * Legal Transitions Table
 * Maps each state to its permissible target states and required actor roles.
 */
export const ALLOWED_TRANSITIONS = {
  [RIDE_STATES.DRAFT]: [
    { target: RIDE_STATES.REQUESTED, roles: ['passenger', 'system'], trigger: 'EXPLICIT_SEARCH' }
  ],
  [RIDE_STATES.REQUESTED]: [
    { target: RIDE_STATES.RECOMMENDATIONS_AVAILABLE, roles: ['system', 'passenger'], trigger: 'ALGORITHM_MATCHED' },
    { target: RIDE_STATES.NO_MATCH, roles: ['system'], trigger: 'NO_CANDIDATE_FOUND' },
    { target: RIDE_STATES.CANCELLED, roles: ['passenger'], trigger: 'PASSENGER_CANCEL' }
  ],
  [RIDE_STATES.RECOMMENDATIONS_AVAILABLE]: [
    { target: RIDE_STATES.CONFIRMED, roles: ['passenger'], trigger: 'USER_CONFIRM_AND_PAY' },
    { target: RIDE_STATES.DRAFT, roles: ['passenger'], trigger: 'EDIT_SEARCH_PARAMETERS' },
    { target: RIDE_STATES.CANCELLED, roles: ['passenger'], trigger: 'PASSENGER_CANCEL' },
    { target: RIDE_STATES.EXPIRED, roles: ['system'], trigger: 'TIME_WINDOW_EXPIRED' }
  ],
  [RIDE_STATES.CONFIRMED]: [
    { target: RIDE_STATES.DRIVER_EN_ROUTE, roles: ['driver'], trigger: 'DRIVER_START_NAVIGATION' },
    { target: RIDE_STATES.CANCELLED, roles: ['passenger', 'driver'], trigger: 'CANCEL_WITH_REASON' }
  ],
  [RIDE_STATES.DRIVER_EN_ROUTE]: [
    { target: RIDE_STATES.PICKED_UP, roles: ['driver'], trigger: 'DRIVER_ARRIVED_AND_BOARDED' },
    { target: RIDE_STATES.CANCELLED, roles: ['driver', 'passenger'], trigger: 'EMERGENCY_CANCEL' }
  ],
  [RIDE_STATES.PICKED_UP]: [
    { target: RIDE_STATES.IN_PROGRESS, roles: ['driver'], trigger: 'START_RIDE_TELEMETRY' }
  ],
  [RIDE_STATES.IN_PROGRESS]: [
    { target: RIDE_STATES.COMPLETED, roles: ['driver'], trigger: 'EXPLICIT_END_RIDE' },
    { target: RIDE_STATES.CANCELLED, roles: ['driver', 'system'], trigger: 'FORCE_STOP_SAFETY' }
  ],
  [RIDE_STATES.COMPLETED]: [], // Terminal state
  [RIDE_STATES.CANCELLED]: [], // Terminal state
  [RIDE_STATES.REJECTED]: [],  // Terminal state
  [RIDE_STATES.NO_MATCH]: [
    { target: RIDE_STATES.DRAFT, roles: ['passenger'], trigger: 'RETRY_WITH_RELAXED_CONSTRAINTS' }
  ],
  [RIDE_STATES.EXPIRED]: [
    { target: RIDE_STATES.DRAFT, roles: ['passenger'], trigger: 'RETRY_SEARCH' }
  ]
};

/**
 * Validates whether a state transition is permitted.
 * Enforces:
 * 1. Legal state transition pathway
 * 2. Proper authorization by actor role ('passenger', 'driver', 'system')
 * 3. Prevention of automatic side effects without explicit user triggers.
 *
 * @param {string} currentState
 * @param {string} targetState
 * @param {string} [actorRole='passenger']
 * @returns {{ allowed: boolean, reason?: string, trigger?: string }}
 */
export function validateStateTransition(currentState, targetState, actorRole = 'passenger') {
  if (!currentState || !targetState) {
    return { allowed: false, valid: false, reason: 'Current state and target state must both be defined.' };
  }

  if (currentState === targetState) {
    return { allowed: true, valid: true, reason: 'No-op transition (state remains unchanged).' };
  }

  const validOptions = ALLOWED_TRANSITIONS[currentState];
  if (!validOptions || validOptions.length === 0) {
    return {
      allowed: false,
      valid: false,
      reason: `State '${currentState}' is a terminal state and cannot transition further.`
    };
  }

  const matchingTransition = validOptions.find(opt => opt.target === targetState);
  if (!matchingTransition) {
    return {
      allowed: false,
      valid: false,
      reason: `Illegal transition from '${currentState}' to '${targetState}'. Valid targets: ${validOptions.map(o => o.target).join(', ')}.`
    };
  }

  // Role validation
  const normalizedRole = actorRole.toLowerCase();
  const hasPermission =
    matchingTransition.roles.includes(normalizedRole) ||
    matchingTransition.roles.includes('system') ||
    normalizedRole === 'admin';

  if (!hasPermission) {
    return {
      allowed: false,
      valid: false,
      reason: `Actor role '${actorRole}' is not authorized to trigger transition to '${targetState}'. Required: [${matchingTransition.roles.join(', ')}].`
    };
  }

  return {
    allowed: true,
    valid: true,
    trigger: matchingTransition.trigger
  };
}

/**
 * Checks if a specific role is allowed to perform a transition.
 */
export function canRolePerformAction(currentState, targetState, actorRole) {
  return validateStateTransition(currentState, targetState, actorRole).allowed;
}

/**
 * State helper: check if ride is currently active on road.
 */
export function isRideActive(state) {
  return [
    RIDE_STATES.DRIVER_EN_ROUTE,
    RIDE_STATES.PICKED_UP,
    RIDE_STATES.IN_PROGRESS
  ].includes(state);
}

/**
 * State helper: check if ride has completed cleanly.
 */
export function isRideTerminal(state) {
  return [
    RIDE_STATES.COMPLETED,
    RIDE_STATES.CANCELLED,
    RIDE_STATES.REJECTED
  ].includes(state);
}
