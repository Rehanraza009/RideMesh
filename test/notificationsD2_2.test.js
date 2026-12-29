import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PUSH_CHANNELS,
  PUSH_EVENT_TYPES,
  PUSH_PERMISSION_STATES,
  buildDeviceRegistrationPayload,
  createDuplicateNotificationTracker,
  getOrCreateInstallDeviceId,
  getUserNotificationPreference,
  hashTokenFingerprint,
  isPushNotificationsEnabled,
  isValidFcmTokenFormat,
  maskSecretForLogs,
  resolveProtectedNotificationNavigation,
  setUserNotificationPreference,
  shouldPromptForNotificationPermission,
  validateNotificationPayload
} from '../src/services/pushNotificationRules.js';
import { createPushNotificationManager } from '../src/services/pushNotificationService.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    dumpKeys() {
      return Array.from(store.keys());
    }
  };
}

function createMockNativeEnv({
  initialPerm = PUSH_PERMISSION_STATES.GRANTED,
  systemEnabled = true,
  online = true,
  featureEnabled = true
} = {}) {
  const listeners = new Map();
  const addCalls = [];
  const removeCalls = [];
  let currentPerm = initialPerm;
  let sysEnabled = systemEnabled;
  let onlineState = online;
  let registerCalls = 0;
  let requestCalls = 0;
  let openSettingsCalls = 0;
  const backendRegistrations = [];
  const backendRevocations = [];
  let registerErrorToThrow = null;
  let revokeErrorToThrow = null;
  let registerDelayMs = 0;

  const makeMockPlugin = (prefix) => ({
    async addListener(eventName, cb) {
      addCalls.push(`${prefix}:${eventName}`);
      if (!listeners.has(eventName)) listeners.set(eventName, new Set());
      listeners.get(eventName).add(cb);
      return {
        async remove() {
          removeCalls.push(`${prefix}:${eventName}`);
          listeners.get(eventName)?.delete(cb);
        }
      };
    }
  });

  const pushPlugin = {
    ...makeMockPlugin('push'),
    async register() {
      registerCalls += 1;
    }
  };

  const permissionPlugin = {
    async checkStatus() {
      return {
        permissionState: currentPerm,
        systemNotificationsEnabled: sysEnabled,
        canRequestPrompt: currentPerm === PUSH_PERMISSION_STATES.PROMPT,
        shouldOpenSettings:
          currentPerm === PUSH_PERMISSION_STATES.DENIED ||
          currentPerm === PUSH_PERMISSION_STATES.PERMANENTLY_DENIED,
        platform: 'android'
      };
    },
    async requestPermission() {
      requestCalls += 1;
      return this.checkStatus();
    },
    async openNotificationSettings() {
      openSettingsCalls += 1;
      return { opened: true };
    }
  };

  const appPlugin = makeMockPlugin('app');

  const apiClient = {
    async registerDevice(payload, ctx) {
      if (registerDelayMs > 0) {
        await new Promise((r) => setTimeout(r, registerDelayMs));
      }
      if (registerErrorToThrow) throw registerErrorToThrow;
      backendRegistrations.push({ ...payload, uid: ctx?.uid || '' });
      return { ok: true };
    },
    async revokeDevice(payload) {
      if (revokeErrorToThrow) throw revokeErrorToThrow;
      backendRevocations.push(payload);
      return { ok: true };
    }
  };

  const storage = createMemoryStorage();
  const manager = createPushNotificationManager({
    pushPlugin,
    permissionPlugin,
    appPlugin,
    apiClient,
    storage,
    envObj: { VITE_ENABLE_PUSH_NOTIFICATIONS: featureEnabled ? 'true' : 'false' },
    isNativeFn: () => true,
    isOnlineFn: () => onlineState
  });

  return {
    manager,
    storage,
    listeners,
    addCalls,
    removeCalls,
    backendRegistrations,
    backendRevocations,
    emit(eventName, data) {
      const set = listeners.get(eventName);
      if (!set) return;
      for (const cb of set) cb(data);
    },
    setPerm(nextPerm, nextSys = true) {
      currentPerm = nextPerm;
      sysEnabled = nextSys;
    },
    setOnline(nextOnline) {
      onlineState = nextOnline;
    },
    setRegisterError(err) {
      registerErrorToThrow = err;
    },
    setRevokeError(err) {
      revokeErrorToThrow = err;
    },
    setRegisterDelay(ms) {
      registerDelayMs = ms;
    },
    getCounts() {
      return { registerCalls, requestCalls, openSettingsCalls };
    }
  };
}

test('Stage D2.2 Feature Gate & Mock Rejection: stays disabled by default and rejects fake FCM tokens', async () => {
  assert.equal(isPushNotificationsEnabled({}), false);
  assert.equal(isPushNotificationsEnabled({ VITE_ENABLE_PUSH_NOTIFICATIONS: 'false' }), false);
  assert.equal(isPushNotificationsEnabled({ VITE_ENABLE_PUSH_NOTIFICATIONS: 'true' }), true);

  assert.equal(isValidFcmTokenFormat('mock_fcm_token_12345678901234567890'), false);
  assert.equal(isValidFcmTokenFormat('short'), false);
  assert.equal(isValidFcmTokenFormat('has whitespace in fcm token string value'), false);
  assert.equal(isValidFcmTokenFormat('fcm_real_sample_token_0123456789abcdef_XYZ'), true);

  const env = createMockNativeEnv({ featureEnabled: false });
  await env.manager.syncAuthenticatedSession({ uid: 'user_1', requestContextualPermission: true });
  env.emit('registration', { value: 'fcm_real_sample_token_0123456789abcdef_XYZ' });
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(env.getCounts().registerCalls, 0);
  assert.equal(env.getCounts().requestCalls, 0);
  assert.equal(env.backendRegistrations.length, 0);
  assert.equal(env.manager.getDiagnostics().featureEnabled, false);
});

test('Stage D2.2 Permissions: handles granted, denied, permanently_denied, contextual prompt & app resume recheck', async () => {
  assert.equal(
    shouldPromptForNotificationPermission({
      isAuthenticated: false,
      featureEnabled: true,
      permissionState: PUSH_PERMISSION_STATES.PROMPT
    }),
    false
  );
  assert.equal(
    shouldPromptForNotificationPermission({
      isAuthenticated: true,
      featureEnabled: true,
      permissionState: PUSH_PERMISSION_STATES.PERMANENTLY_DENIED
    }),
    false
  );

  const env = createMockNativeEnv({ initialPerm: PUSH_PERMISSION_STATES.PROMPT, featureEnabled: true });
  await env.manager.syncAuthenticatedSession({ uid: 'pass_1', requestContextualPermission: true });
  assert.equal(env.getCounts().requestCalls, 1);

  // Simulate permanent denial — subsequent requestPermission calls must NOT re-prompt OS dialog
  env.setPerm(PUSH_PERMISSION_STATES.PERMANENTLY_DENIED, false);
  const resDenied = await env.manager.requestPermission({ contextual: true });
  assert.equal(resDenied.granted, false);
  assert.equal(resDenied.permissionState, PUSH_PERMISSION_STATES.PERMANENTLY_DENIED);
  assert.equal(resDenied.shouldOpenSettings, true);
  assert.equal(env.getCounts().requestCalls, 1);

  const settingsRes = await env.manager.openNotificationSettings();
  assert.equal(settingsRes.opened, true);
  assert.equal(env.getCounts().openSettingsCalls, 1);

  // User re-enables notifications in Android Settings and resumes the app
  env.setPerm(PUSH_PERMISSION_STATES.GRANTED, true);
  const statuses = [];
  env.manager.onPermissionStatus((st) => statuses.push(st.permissionState));
  env.emit('appStateChange', { isActive: true });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(statuses[statuses.length - 1], PUSH_PERMISSION_STATES.GRANTED);
});

test('Stage D2.2 Device Registration: idempotent sync, token rotation, multi-device & secret redaction', async () => {
  const realToken1 = 'eK9xQ2mR7pT_0123456789abcdef_tokenA1:APA91bExampleValue1234567890';
  const realToken2 = 'eK9xQ2mR7pT_0123456789abcdef_tokenA2:APA91bRotatedValue1234567890';

  const envDevice1 = createMockNativeEnv({ initialPerm: PUSH_PERMISSION_STATES.GRANTED, featureEnabled: true });
  await envDevice1.manager.syncAuthenticatedSession({ uid: 'uid_multi' });

  envDevice1.emit('registration', { value: realToken1 });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(envDevice1.backendRegistrations.length, 1);
  const dev1Id = envDevice1.backendRegistrations[0].deviceId;
  assert.match(dev1Id, /^rm_[a-zA-Z0-9_-]{16,80}$/);
  assert.equal(envDevice1.backendRegistrations[0].tokenHash, hashTokenFingerprint(realToken1));

  // Idempotent duplicate emission with unchanged token must skip backend register
  envDevice1.emit('registration', { value: realToken1 });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(envDevice1.backendRegistrations.length, 1);

  // Rotated token updates cleanly
  envDevice1.emit('registration', { value: realToken2 });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(envDevice1.backendRegistrations.length, 2);
  assert.equal(envDevice1.backendRegistrations[1].deviceId, dev1Id);
  assert.equal(envDevice1.backendRegistrations[1].tokenHash, hashTokenFingerprint(realToken2));

  // Second physical device for same user gets distinct deviceId
  const envDevice2 = createMockNativeEnv({ initialPerm: PUSH_PERMISSION_STATES.GRANTED, featureEnabled: true });
  await envDevice2.manager.syncAuthenticatedSession({ uid: 'uid_multi' });
  envDevice2.emit('registration', { value: 'otherDevice_0123456789abcdef_B1:APA91bDeviceTwo9876543210' });
  await new Promise((r) => setTimeout(r, 15));
  assert.notEqual(envDevice2.backendRegistrations[0].deviceId, dev1Id);

  const redacted = maskSecretForLogs(`Bearer eyJhbGciOiJSUzI1NiJ9.payload12345.sig67890 ${realToken1}`);
  assert.equal(redacted.includes('eyJhbGci'), false);
  assert.equal(redacted.includes('APA91bExampleValue'), false);
});

test('Stage D2.2 Logout, Account Switch & Per-User Preference Isolation: guards stale session races & offline revokes', async () => {
  const storage = createMemoryStorage();
  setUserNotificationPreference('pass_uid', false, storage);
  setUserNotificationPreference('cap_uid', true, storage);
  assert.equal(getUserNotificationPreference('pass_uid', storage), false);
  assert.equal(getUserNotificationPreference('cap_uid', storage), true);

  // Session generation race guard: slow register started as userA must NOT complete after switching to userB
  const env = createMockNativeEnv({ initialPerm: PUSH_PERMISSION_STATES.GRANTED, featureEnabled: true });
  env.setRegisterDelay(40);
  await env.manager.syncAuthenticatedSession({ uid: 'user_A' });
  const slowPromise = env.manager.syncDeviceRegistration({
    uid: 'user_A',
    sessionGen: env.manager.getDiagnostics().sessionGen,
    token: 'userA_slow_token_0123456789abcdef_123456'
  });

  // Immediately logout user_A while offline and switch to user_B
  env.setOnline(false);
  await env.manager.cleanupOnLogout('user_A');
  const slowRes = await slowPromise;
  assert.equal(slowRes.registered, false);
  assert.equal(env.manager.getDiagnostics().pendingRevokesCount, 1);

  env.setOnline(true);
  env.setRegisterDelay(0);
  await env.manager.syncAuthenticatedSession({ uid: 'user_B' });
  await new Promise((r) => setTimeout(r, 15));

  // D2.3 Security: user_B's session must NEVER submit user_A's queued revocation under user_B's ID token
  assert.equal(env.backendRevocations.length, 0);
  assert.equal(env.manager.getDiagnostics().pendingRevokesCount, 1);

  // When user_A signs back in online, user_A's own pending revoke flushes cleanly
  await env.manager.syncAuthenticatedSession({ uid: 'user_A' });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(env.backendRevocations.length, 1);
  assert.equal(env.backendRevocations[0].uid, 'user_A');
  assert.equal(env.manager.getDiagnostics().pendingRevokesCount, 0);
});

test('Stage D2.2 Offline Registration Recovery: queues offline register and syncs upon reconnect', async () => {
  const env = createMockNativeEnv({ initialPerm: PUSH_PERMISSION_STATES.GRANTED, online: false, featureEnabled: true });
  await env.manager.syncAuthenticatedSession({ uid: 'uid_offline' });
  env.emit('registration', { value: 'offline_recovery_fcm_token_0123456789abcdef' });
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(env.backendRegistrations.length, 0);
  assert.equal(env.manager.getDiagnostics().hasPendingSync, true);

  env.setOnline(true);
  env.emit('appStateChange', { isActive: true });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(env.backendRegistrations.length, 1);
  assert.equal(env.backendRegistrations[0].uid, 'uid_offline');
  assert.equal(env.manager.getDiagnostics().hasPendingSync, false);
});

test('Stage D2.2 Listener Deduplication & Teardown: ensures single listener attachment per lifecycle', async () => {
  const env = createMockNativeEnv({ featureEnabled: true });
  await env.manager.ensureInitialized();
  await env.manager.ensureInitialized();
  await env.manager.syncAuthenticatedSession({ uid: 'uid_listeners' });

  // Exactly 1 set of native listeners registered despite multiple ensureInitialized/sync calls
  assert.equal(env.addCalls.length, 5);
  assert.equal(env.manager.getDiagnostics().listenerCount, 5);

  await env.manager.teardownListeners();
  assert.equal(env.removeCalls.length, 5);
  assert.equal(env.manager.getDiagnostics().listenerCount, 0);
});

test('Stage D2.2 Payload Validation, Duplicate Suppression & Protected Tap Routing', () => {
  // Reject malformed / injected payloads
  assert.equal(validateNotificationPayload(null).valid, false);
  assert.equal(validateNotificationPayload({ data: { eventType: 'ARBITRARY_HACK', bookingId: 'b1' } }).valid, false);
  assert.equal(
    validateNotificationPayload({
      data: { eventType: PUSH_EVENT_TYPES.BOOKING_ACCEPTED, bookingId: 'b_1', url: 'https://evil.example' }
    }).reason,
    'FORBIDDEN_PAYLOAD_CONTENT'
  );
  assert.equal(
    validateNotificationPayload({
      data: { eventType: PUSH_EVENT_TYPES.BOOKING_ACCEPTED, bookingId: '../etc/passwd' }
    }).reason,
    'FORBIDDEN_PAYLOAD_CONTENT'
  );
  assert.equal(
    validateNotificationPayload({
      data: { eventType: PUSH_EVENT_TYPES.BOOKING_ACCEPTED, bookingId: 'missing spaces!' }
    }).reason,
    'INVALID_BOOKING_ID'
  );

  // Valid payload strips arbitrary targetScreen injection attempts
  const valid = validateNotificationPayload({
    id: 'msg_100',
    title: 'Booking Confirmed',
    body: 'Captain confirmed your seat.',
    data: {
      eventType: PUSH_EVENT_TYPES.BOOKING_ACCEPTED,
      bookingId: 'ride1_pass1',
      targetScreen: '999',
      recipientId: 'pass_1'
    }
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.channelId, PUSH_CHANNELS.URGENT);

  // Duplicate tracker blocks repeated notification alerts within TTL
  const dedupe = createDuplicateNotificationTracker({ maxSize: 3, ttlMs: 60000 });
  assert.equal(dedupe.markSeen('evt_1', 1000), true);
  assert.equal(dedupe.markSeen('evt_1', 2000), false);
  assert.equal(dedupe.markSeen('evt_2', 3000), true);

  // Protected navigation guards
  assert.equal(
    resolveProtectedNotificationNavigation({
      intent: valid,
      authInitialized: false,
      userUid: ''
    }).status,
    'DEFER_AUTH_WAIT'
  );
  assert.equal(
    resolveProtectedNotificationNavigation({
      intent: valid,
      authInitialized: true,
      userUid: ''
    }).status,
    'BLOCKED_UNAUTHENTICATED'
  );
  assert.equal(
    resolveProtectedNotificationNavigation({
      intent: valid,
      authInitialized: true,
      userUid: 'other_user',
      activeRole: 'passenger',
      passengerRequests: [{ id: 'ride1_pass1', passengerId: 'other_user' }]
    }).status,
    'REJECTED_USER_MISMATCH'
  );
  assert.equal(
    resolveProtectedNotificationNavigation({
      intent: valid,
      authInitialized: true,
      userUid: 'pass_1',
      activeRole: 'driver',
      driverRequests: [{ id: 'ride1_pass1', driverId: 'pass_1' }]
    }).status,
    'BLOCKED_ROLE_MISMATCH'
  );
  assert.equal(
    resolveProtectedNotificationNavigation({
      intent: valid,
      authInitialized: true,
      userUid: 'pass_1',
      activeRole: 'passenger',
      passengerRequests: []
    }).status,
    'BLOCKED_UNOWNED_BOOKING'
  );

  const allowed = resolveProtectedNotificationNavigation({
    intent: valid,
    authInitialized: true,
    userUid: 'pass_1',
    activeRole: 'passenger',
    passengerRequests: [{ id: 'ride1_pass1', passengerId: 'pass_1', rideId: 'ride1' }]
  });
  assert.equal(allowed.status, 'ALLOW');
  assert.equal(allowed.targetScreen, 15);
  assert.equal(allowed.bookingId, 'ride1_pass1');

  // Verify registration payload builder rejects client forged fields cleanly
  const regPayload = buildDeviceRegistrationPayload({
    deviceId: getOrCreateInstallDeviceId(createMemoryStorage()),
    token: 'real_token_abcdef_0123456789_xyz_9876543210'
  });
  assert.equal('uid' in regPayload, false);
});

test('Stage D2.2 Native & Hygiene Assertions: zero fake tokens, proper Android channels, and preserved plugins', () => {
  const root = process.cwd();
  const messagingShim = fs.readFileSync(path.join(root, 'src/firebase/messaging.js'), 'utf8');
  assert.equal(messagingShim.includes('mock_fcm_token_'), false);

  const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.equal(manifest.includes('android.permission.POST_NOTIFICATIONS'), true);
  assert.equal(manifest.includes('android.permission.VIBRATE'), true);
  assert.equal(manifest.includes('android:launchMode="singleTask"'), true);
  assert.equal(manifest.includes('ic_stat_ridemesh'), true);
  assert.equal(manifest.includes('ACCESS_BACKGROUND_LOCATION'), false);
  assert.equal(manifest.includes('SCHEDULE_EXACT_ALARM'), false);
  assert.equal(manifest.includes('REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'), false);

  const mainActivity = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/ridemesh/app/MainActivity.kt'),
    'utf8'
  );
  assert.equal(mainActivity.includes('UpiLauncherPlugin'), true);
  assert.equal(mainActivity.includes('ReceiptExportPlugin'), true);
  assert.equal(mainActivity.includes('DeviceLocationPlugin'), true);
  assert.equal(mainActivity.includes('PushPermissionHelperPlugin'), true);
  assert.equal(mainActivity.includes('"ridemesh_rides_urgent"'), true);
  assert.equal(mainActivity.includes('"ridemesh_payments"'), true);
  assert.equal(mainActivity.includes('"ridemesh_reminders"'), true);
});

test('Stage D2.2 Notification Settings Accessibility: NotificationCenter gear shortcut, shared preference screen & routing', () => {
  const root = process.cwd();
  const notifCenter = fs.readFileSync(
    path.join(root, 'src/components/common/NotificationCenter.jsx'),
    'utf8'
  );
  const markReadIdx = notifCenter.indexOf('handleMarkAllRead');
  const gearIdx = notifCenter.indexOf('aria-label="Notification settings"');
  const closeIdx = notifCenter.indexOf('aria-label="Close notifications"');
  assert.ok(markReadIdx > -1 && gearIdx > markReadIdx && closeIdx > gearIdx, 'Gear button sits between Mark Read and Close');
  assert.equal(notifCenter.includes('goToScreen(39)'), true);
  assert.equal(notifCenter.includes('Mark Read'), true);
  assert.equal(notifCenter.includes('serverNotifications'), true);
  assert.equal(notifCenter.includes("['all', 'ride', 'ai', 'safety', 'chat']"), true);

  const notifSettingsScreen = fs.readFileSync(
    path.join(root, 'src/components/screens/Screen39_NotificationSettings.jsx'),
    'utf8'
  );
  assert.equal(notifSettingsScreen.includes('notificationsPreferenceEnabled'), true);
  assert.equal(notifSettingsScreen.includes('toggleNotificationPreference'), true);
  assert.equal(notifSettingsScreen.includes('Ride Updates'), true);
  assert.equal(notifSettingsScreen.includes('Arrival Alerts'), true);
  assert.equal(notifSettingsScreen.includes('Payment Updates'), true);
  assert.equal(notifSettingsScreen.includes('Ride Reminders'), true);
  assert.equal(notifSettingsScreen.includes('Follows master toggle'), true);
  assert.equal(notifSettingsScreen.includes('Remote push delivery remains inactive'), true);
  assert.equal(notifSettingsScreen.includes('env(safe-area-inset-bottom'), true);
  // Ensure only one master switch exists (no fake independent category toggles)
  assert.equal((notifSettingsScreen.match(/role="switch"/g) || []).length, 1);

  const settingsScreen = fs.readFileSync(
    path.join(root, 'src/components/screens/Screen27_Settings.jsx'),
    'utf8'
  );
  assert.equal(settingsScreen.includes('notificationsPreferenceEnabled'), true);
  assert.equal(settingsScreen.includes('toggleNotificationPreference'), true);

  const appJsx = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  assert.equal(appJsx.includes('39: Screen39_NotificationSettings'), true);
  assert.equal(appJsx.includes("39: '/notification-settings'"), true);
  assert.equal(appJsx.includes("'/notification-settings': 39"), true);
  // Shared between Passenger and Captain; requires authentication
  assert.equal(/PUBLIC_SCREENS\s*=\s*new Set\(\[[^\]]*\b39\b/.test(appJsx), false);
  assert.equal(/CAPTAIN_ONLY_SCREENS\s*=\s*new Set\(\[[^\]]*\b39\b/.test(appJsx), false);
});

test('Stage D2.2 Preference Persistence Across Restart, Logout & Account Switch When Feature Flag Disabled', async () => {
  const sharedStorage = createMemoryStorage();
  const makeEnvWithStorage = () => {
    const base = createMockNativeEnv({
      initialPerm: PUSH_PERMISSION_STATES.PROMPT,
      featureEnabled: false
    });
    const manager = createPushNotificationManager({
      pushPlugin: { async addListener() { return { async remove() {} }; }, async register() { throw new Error('Should not register when disabled'); } },
      permissionPlugin: {
        async checkStatus() {
          return {
            permissionState: PUSH_PERMISSION_STATES.PROMPT,
            systemNotificationsEnabled: true,
            canRequestPrompt: true,
            shouldOpenSettings: false,
            platform: 'android'
          };
        }
      },
      appPlugin: { async addListener() { return { async remove() {} }; } },
      apiClient: {
        async registerDevice() { throw new Error('Should not register device when disabled'); },
        async revokeDevice() { return { ok: true }; }
      },
      storage: sharedStorage,
      envObj: { VITE_ENABLE_PUSH_NOTIFICATIONS: 'false' },
      isNativeFn: () => true,
      isOnlineFn: () => true
    });
    return { base, manager };
  };

  // Passenger session sets preference OFF while feature flag is false
  const run1 = makeEnvWithStorage();
  await run1.manager.syncAuthenticatedSession({ uid: 'passenger_uid_1' });
  const savedOff = await run1.manager.updateUserPreference('passenger_uid_1', false);
  assert.equal(savedOff, false);
  assert.equal(run1.manager.getDiagnostics().preferenceEnabled, false);
  assert.equal(run1.manager.getDiagnostics().featureEnabled, false);
  await run1.manager.cleanupOnLogout('passenger_uid_1');

  // Switch to Captain account — Captain starts with independent default ON preference
  await run1.manager.syncAuthenticatedSession({ uid: 'captain_uid_2' });
  assert.equal(run1.manager.getDiagnostics().preferenceEnabled, true);
  assert.equal(getUserNotificationPreference('passenger_uid_1', sharedStorage), false);
  await run1.manager.cleanupOnLogout('captain_uid_2');

  // Simulated app restart (new manager instance reading same persisted storage) -> Passenger logs back in
  const run2 = makeEnvWithStorage();
  await run2.manager.syncAuthenticatedSession({ uid: 'passenger_uid_1' });
  assert.equal(run2.manager.getDiagnostics().preferenceEnabled, false);

  // Re-enable works independently of disabled remote push flag
  const savedOn = await run2.manager.updateUserPreference('passenger_uid_1', true);
  assert.equal(savedOn, true);
  assert.equal(getUserNotificationPreference('passenger_uid_1', sharedStorage), true);
});
