// ==============================================================================
// STAGE D2.2: NATIVE ANDROID FCM LIFECYCLE, DEVICE REGISTRATION & TAP ROUTER
// Feature-gated behind VITE_ENABLE_PUSH_NOTIFICATIONS === 'true' until D2.3
// rules and server endpoints are deployed. Never writes mock/fake tokens or logs secrets.
// ==============================================================================
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { notificationApiClient } from './notificationApiClient.js';
import {
  PENDING_PUSH_REVOKES_KEY,
  PUSH_PERMISSION_STATES,
  buildDeviceRegistrationPayload,
  buildRegistrationSignature,
  createDuplicateNotificationTracker,
  getOrCreateInstallDeviceId,
  getUserNotificationPreference,
  hashTokenFingerprint,
  isPushNotificationsEnabled,
  isValidFcmTokenFormat,
  maskSecretForLogs,
  normalizePermissionState,
  setUserNotificationPreference,
  shouldPromptForNotificationPermission,
  validateNotificationPayload
} from './pushNotificationRules.js';

const NativePushPermissionHelper = registerPlugin('PushPermissionHelper');

function readPendingRevokes(storage) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = storage.getItem(PENDING_PUSH_REVOKES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePendingRevokes(storage, items) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    const safeList = Array.isArray(items) ? items.slice(-20) : [];
    if (safeList.length === 0 && typeof storage.removeItem === 'function') {
      storage.removeItem(PENDING_PUSH_REVOKES_KEY);
    } else {
      storage.setItem(PENDING_PUSH_REVOKES_KEY, JSON.stringify(safeList));
    }
  } catch {
    // Ignore storage quota errors
  }
}

const REGISTER_SEQ_KEY = 'ridemesh_push_reg_seq_v1';

export function createPushNotificationManager({
  pushPlugin = PushNotifications,
  permissionPlugin = NativePushPermissionHelper,
  appPlugin = CapApp,
  apiClient = null,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  envObj = null,
  isNativeFn = () => Capacitor.isNativePlatform(),
  isOnlineFn = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
  nowFn = () => Date.now(),
  onForegroundNotification = null,
  onNotificationAction = null,
  onPermissionChange = null
} = {}) {
  const client = apiClient || notificationApiClient;
  const foregroundDedupe = createDuplicateNotificationTracker({ maxSize: 100, ttlMs: 300000 });
  const actionDedupe = createDuplicateNotificationTracker({ maxSize: 100, ttlMs: 300000 });

  let initialized = false;
  let listenerHandles = [];
  let windowOnlineHandler = null;
  let lastReconcileAtMs = 0;

  let activeSession = {
    uid: '',
    sessionGen: 0,
    preferenceEnabled: true,
    promptedThisSession: false
  };

  let currentPermissionState = PUSH_PERMISSION_STATES.UNAVAILABLE;
  let currentToken = '';
  let currentDeviceId = '';
  let lastRegisteredSignature = '';
  let pendingSyncState = null;

  let fgSubscribers = new Set();
  let actionSubscribers = new Set();
  let permSubscribers = new Set();

  function getFeatureEnabled() {
    return isPushNotificationsEnabled(envObj);
  }

  function resolveInstallDeviceId() {
    if (currentDeviceId) return currentDeviceId;
    currentDeviceId = getOrCreateInstallDeviceId(storage);
    return currentDeviceId;
  }

  function nextRegistrationVersion() {
    let prev = 0;
    try {
      if (storage && typeof storage.getItem === 'function') {
        prev = Number(storage.getItem(REGISTER_SEQ_KEY) || 0) || 0;
      }
    } catch {
      prev = 0;
    }
    const next = Math.max(prev + 1, Number(nowFn() || 1));
    try {
      if (storage && typeof storage.setItem === 'function') {
        storage.setItem(REGISTER_SEQ_KEY, String(next));
      }
    } catch {
      // Ignore storage quota errors
    }
    return next;
  }

  function triggerReconcileNonBlocking(force = false) {
    if (
      !getFeatureEnabled() ||
      !activeSession.uid ||
      !isOnlineFn() ||
      typeof client.reconcileDispatches !== 'function'
    ) {
      return;
    }
    const nowMs = nowFn();
    if (!force && nowMs - lastReconcileAtMs < 30000) return;
    lastReconcileAtMs = nowMs;
    Promise.resolve(client.reconcileDispatches({ limit: 10 })).catch(() => {});
  }

  function emitPermission(status) {
    currentPermissionState = status.permissionState;
    if (typeof onPermissionChange === 'function') {
      onPermissionChange(status);
    }
    permSubscribers.forEach((cb) => {
      try {
        cb(status);
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  async function checkPermissionStatus() {
    if (!isNativeFn()) {
      const unavailable = {
        permissionState: PUSH_PERMISSION_STATES.UNAVAILABLE,
        systemNotificationsEnabled: false,
        canRequestPrompt: false,
        shouldOpenSettings: false,
        platform: 'web'
      };
      emitPermission(unavailable);
      return unavailable;
    }

    try {
      if (permissionPlugin && typeof permissionPlugin.checkStatus === 'function') {
        const res = await permissionPlugin.checkStatus();
        const normalized = {
          ...res,
          permissionState: normalizePermissionState(
            res?.permissionState,
            res?.systemNotificationsEnabled !== false
          )
        };
        emitPermission(normalized);
        return normalized;
      }
      if (pushPlugin && typeof pushPlugin.checkPermissions === 'function') {
        const res = await pushPlugin.checkPermissions();
        const normalizedState = normalizePermissionState(res?.receive, true);
        const out = {
          permissionState: normalizedState,
          systemNotificationsEnabled: normalizedState === PUSH_PERMISSION_STATES.GRANTED,
          canRequestPrompt: normalizedState === PUSH_PERMISSION_STATES.PROMPT,
          shouldOpenSettings:
            normalizedState === PUSH_PERMISSION_STATES.DENIED ||
            normalizedState === PUSH_PERMISSION_STATES.PERMANENTLY_DENIED,
          platform: 'android'
        };
        emitPermission(out);
        return out;
      }
    } catch {
      // Fall through safely to unavailable state
    }

    const fallback = {
      permissionState: PUSH_PERMISSION_STATES.UNAVAILABLE,
      systemNotificationsEnabled: false,
      canRequestPrompt: false,
      shouldOpenSettings: false,
      platform: 'android'
    };
    emitPermission(fallback);
    return fallback;
  }

  async function flushPendingRevokes() {
    if (!getFeatureEnabled() || !isOnlineFn()) return { flushed: 0 };
    const currentUid = String(activeSession.uid || '').trim();
    if (!currentUid) return { flushed: 0 };
    const queue = readPendingRevokes(storage);
    if (queue.length === 0) return { flushed: 0 };

    const remaining = [];
    let flushed = 0;
    const maxAgeMs = 30 * 24 * 60 * 60 * 1000;
    const nowMs = nowFn();
    for (const item of queue) {
      if (!item || typeof item !== 'object') continue;
      if (item.queuedAtMs && nowMs - Number(item.queuedAtMs) > maxAgeMs) continue;
      // Never submit another user's queued revocation under the active user's Firebase token
      if (String(item.uid || '').trim() !== currentUid) {
        remaining.push(item);
        continue;
      }
      try {
        await client.revokeDevice(item);
        flushed += 1;
      } catch (err) {
        if (err?.status === 400 || err?.status === 404) {
          continue;
        }
        remaining.push(item);
      }
    }
    writePendingRevokes(storage, remaining);
    return { flushed, remaining: remaining.length };
  }

  async function syncDeviceRegistration({ uid, sessionGen, token, force = false } = {}) {
    if (!getFeatureEnabled()) {
      return { registered: false, reason: 'PUSH_FEATURE_DISABLED' };
    }
    if (!uid || sessionGen !== activeSession.sessionGen || uid !== activeSession.uid) {
      return { registered: false, reason: 'STALE_AUTH_SESSION' };
    }
    const cleanToken = String(token || currentToken || '').trim();
    if (!isValidFcmTokenFormat(cleanToken)) {
      return { registered: false, reason: 'MISSING_OR_INVALID_TOKEN' };
    }

    const deviceId = resolveInstallDeviceId();
    const notificationsEnabled = Boolean(activeSession.preferenceEnabled);
    const sig = buildRegistrationSignature({
      uid,
      deviceId,
      token: cleanToken,
      notificationsEnabled
    });

    if (!force && sig && sig === lastRegisteredSignature) {
      return { registered: true, idempotentSkipped: true };
    }

    if (!isOnlineFn()) {
      pendingSyncState = { uid, sessionGen, token: cleanToken, force };
      return { registered: false, queuedOffline: true, reason: 'OFFLINE' };
    }

    const payload = {
      ...buildDeviceRegistrationPayload({
        deviceId,
        token: cleanToken,
        platform: isNativeFn() ? 'android' : 'web',
        notificationsEnabled
      }),
      registrationVersion: nextRegistrationVersion()
    };

    try {
      await flushPendingRevokes();
      const res = await client.registerDevice(payload, { uid });
      // Re-check session generation after async network await to prevent cross-account overwrite
      if (sessionGen !== activeSession.sessionGen || uid !== activeSession.uid) {
        return { registered: false, reason: 'SESSION_CHANGED_DURING_REGISTER' };
      }
      if (res && res.skipped) {
        return { registered: false, reason: res.reason || 'BACKEND_SKIPPED' };
      }
      lastRegisteredSignature = sig;
      pendingSyncState = null;
      return { registered: true, deviceId, tokenHash: payload.tokenHash };
    } catch (err) {
      if (sessionGen === activeSession.sessionGen && uid === activeSession.uid) {
        pendingSyncState = { uid, sessionGen, token: cleanToken, force: true };
      }
      return {
        registered: false,
        queuedOffline: true,
        reason: maskSecretForLogs(err?.message || 'REGISTRATION_FAILED')
      };
    }
  }

  async function requestPermission({ contextual = true } = {}) {
    if (!isNativeFn()) {
      return {
        granted: false,
        permissionState: PUSH_PERMISSION_STATES.UNAVAILABLE,
        reason: 'Notifications require Android native platform'
      };
    }

    const current = await checkPermissionStatus();
    if (current.permissionState === PUSH_PERMISSION_STATES.GRANTED) {
      if (getFeatureEnabled() && pushPlugin && typeof pushPlugin.register === 'function') {
        await pushPlugin.register().catch(() => {});
      }
      return { granted: true, ...current };
    }

    // Never repeatedly prompt if permanently denied
    if (current.permissionState === PUSH_PERMISSION_STATES.PERMANENTLY_DENIED) {
      return { granted: false, ...current };
    }
    if (contextual && current.permissionState === PUSH_PERMISSION_STATES.DENIED && !current.canRequestPrompt) {
      return { granted: false, ...current };
    }

    activeSession.promptedThisSession = true;
    try {
      let nextStatus = current;
      if (permissionPlugin && typeof permissionPlugin.requestPermission === 'function') {
        const res = await permissionPlugin.requestPermission();
        nextStatus = {
          ...res,
          permissionState: normalizePermissionState(
            res?.permissionState,
            res?.systemNotificationsEnabled !== false
          )
        };
      } else if (pushPlugin && typeof pushPlugin.requestPermissions === 'function') {
        const res = await pushPlugin.requestPermissions();
        const st = normalizePermissionState(res?.receive, true);
        nextStatus = {
          permissionState: st,
          systemNotificationsEnabled: st === PUSH_PERMISSION_STATES.GRANTED,
          canRequestPrompt: st === PUSH_PERMISSION_STATES.PROMPT,
          shouldOpenSettings: st !== PUSH_PERMISSION_STATES.GRANTED,
          platform: 'android'
        };
      }

      emitPermission(nextStatus);
      const granted = nextStatus.permissionState === PUSH_PERMISSION_STATES.GRANTED;
      if (granted && getFeatureEnabled() && pushPlugin && typeof pushPlugin.register === 'function') {
        await pushPlugin.register().catch(() => {});
      }
      return { granted, ...nextStatus };
    } catch (err) {
      return {
        granted: false,
        permissionState: current.permissionState,
        reason: maskSecretForLogs(err?.message || 'PERMISSION_REQUEST_FAILED')
      };
    }
  }

  async function openNotificationSettings() {
    if (!isNativeFn() || !permissionPlugin || typeof permissionPlugin.openNotificationSettings !== 'function') {
      return { opened: false };
    }
    try {
      return await permissionPlugin.openNotificationSettings();
    } catch {
      return { opened: false };
    }
  }

  async function attachListenersOnce() {
    if (initialized) return;
    initialized = true;

    const addNativeListener = async (pluginObj, eventName, handler) => {
      if (!pluginObj || typeof pluginObj.addListener !== 'function') return;
      try {
        const handle = await pluginObj.addListener(eventName, handler);
        if (handle && typeof handle.remove === 'function') {
          listenerHandles.push(handle);
        }
      } catch {
        // Ignore unavailable native listener in web browser mode
      }
    };

    if (isNativeFn()) {
      await addNativeListener(pushPlugin, 'registration', (tokenObj) => {
        const tokenValue = String(tokenObj?.value || '').trim();
        if (!isValidFcmTokenFormat(tokenValue)) {
          return;
        }
        currentToken = tokenValue;
        const { uid, sessionGen } = activeSession;
        if (uid && getFeatureEnabled()) {
          syncDeviceRegistration({ uid, sessionGen, token: tokenValue }).catch(() => {});
        }
      });

      await addNativeListener(pushPlugin, 'registrationError', (errObj) => {
        if (activeSession.uid && isValidFcmTokenFormat(currentToken)) {
          pendingSyncState = {
            uid: activeSession.uid,
            sessionGen: activeSession.sessionGen,
            token: currentToken,
            force: true,
            lastError: maskSecretForLogs(errObj?.error || 'FCM_REGISTRATION_ERROR')
          };
        }
      });

      await addNativeListener(pushPlugin, 'pushNotificationReceived', (notification) => {
        const validated = validateNotificationPayload(notification);
        if (!validated.valid) return;
        const nowMs = nowFn();
        if (!foregroundDedupe.markSeen(validated.eventId, nowMs)) return;

        if (typeof onForegroundNotification === 'function') {
          onForegroundNotification(validated);
        }
        fgSubscribers.forEach((cb) => {
          try {
            cb(validated);
          } catch {
            // Ignore UI listener error
          }
        });
      });

      await addNativeListener(pushPlugin, 'pushNotificationActionPerformed', (action) => {
        const rawNotif = action?.notification || action;
        const validated = validateNotificationPayload(rawNotif);
        if (!validated.valid) return;
        const nowMs = nowFn();
        if (!actionDedupe.markSeen(`act_${validated.eventId}`, nowMs)) return;

        if (typeof onNotificationAction === 'function') {
          onNotificationAction(validated);
        }
        actionSubscribers.forEach((cb) => {
          try {
            cb(validated);
          } catch {
            // Ignore UI listener error
          }
        });
      });

      await addNativeListener(appPlugin, 'appStateChange', ({ isActive }) => {
        if (!isActive) return;
        checkPermissionStatus().catch(() => {});
        if (pendingSyncState && pendingSyncState.uid === activeSession.uid) {
          syncDeviceRegistration(pendingSyncState).catch(() => {});
        } else {
          flushPendingRevokes().catch(() => {});
        }
        triggerReconcileNonBlocking(false);
      });
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      windowOnlineHandler = () => {
        flushPendingRevokes().catch(() => {});
        if (pendingSyncState && pendingSyncState.uid === activeSession.uid) {
          syncDeviceRegistration(pendingSyncState).catch(() => {});
        }
        triggerReconcileNonBlocking(false);
      };
      window.addEventListener('online', windowOnlineHandler);
    }
  }

  async function teardownListeners() {
    const handles = listenerHandles.slice();
    listenerHandles = [];
    for (const h of handles) {
      try {
        await h.remove();
      } catch {
        // Ignore removal error
      }
    }
    if (windowOnlineHandler && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('online', windowOnlineHandler);
    }
    windowOnlineHandler = null;
    initialized = false;
    foregroundDedupe.clear();
    actionDedupe.clear();
  }

  async function syncAuthenticatedSession({ uid, requestContextualPermission = false } = {}) {
    await attachListenersOnce();
    const cleanUid = String(uid || '').trim();
    if (!cleanUid) {
      activeSession = {
        uid: '',
        sessionGen: activeSession.sessionGen + 1,
        preferenceEnabled: true,
        promptedThisSession: false
      };
      pendingSyncState = null;
      lastRegisteredSignature = '';
      return { synced: false, reason: 'UNAUTHENTICATED' };
    }

    const isAccountChange = activeSession.uid && activeSession.uid !== cleanUid;
    if (isAccountChange) {
      lastRegisteredSignature = '';
      pendingSyncState = null;
    }

    const nextGen = activeSession.sessionGen + 1;
    const pref = getUserNotificationPreference(cleanUid, storage);
    activeSession = {
      uid: cleanUid,
      sessionGen: nextGen,
      preferenceEnabled: pref,
      promptedThisSession: isAccountChange ? false : activeSession.promptedThisSession
    };

    const perm = await checkPermissionStatus();
    const featureEnabled = getFeatureEnabled();

    if (
      requestContextualPermission &&
      shouldPromptForNotificationPermission({
        isAuthenticated: true,
        featureEnabled,
        permissionState: perm.permissionState,
        preferenceEnabled: pref,
        alreadyPromptedThisSession: activeSession.promptedThisSession
      })
    ) {
      await requestPermission({ contextual: true });
    }

    if (featureEnabled && isNativeFn() && currentPermissionState === PUSH_PERMISSION_STATES.GRANTED) {
      if (pushPlugin && typeof pushPlugin.register === 'function') {
        await pushPlugin.register().catch(() => {});
      }
      if (isValidFcmTokenFormat(currentToken)) {
        const regOut = await syncDeviceRegistration({ uid: cleanUid, sessionGen: nextGen, token: currentToken });
        triggerReconcileNonBlocking(false);
        return regOut;
      }
    }

    await flushPendingRevokes();
    triggerReconcileNonBlocking(false);
    return {
      synced: true,
      featureEnabled,
      permissionState: currentPermissionState,
      preferenceEnabled: pref
    };
  }

  async function updateUserPreference(uid, enabled) {
    const cleanUid = String(uid || '').trim();
    const saved = setUserNotificationPreference(cleanUid, enabled, storage);
    if (cleanUid && cleanUid === activeSession.uid) {
      activeSession.preferenceEnabled = saved;
      if (getFeatureEnabled()) {
        if (isValidFcmTokenFormat(currentToken)) {
          await syncDeviceRegistration({
            uid: cleanUid,
            sessionGen: activeSession.sessionGen,
            token: currentToken,
            force: true
          });
        } else if (isOnlineFn() && typeof client.updatePreferences === 'function') {
          await Promise.resolve(
            client.updatePreferences({
              notificationsEnabled: saved,
              deviceId: resolveInstallDeviceId()
            })
          ).catch(() => {});
        }
      }
    }
    return saved;
  }

  async function cleanupOnLogout(uid = '') {
    const targetUid = String(uid || activeSession.uid || '').trim();
    const deviceId = resolveInstallDeviceId();
    const tokenHash = hashTokenFingerprint(currentToken);
    const featureEnabled = getFeatureEnabled();

    // Advance session generation immediately so any in-flight registration callbacks are discarded
    activeSession = {
      uid: '',
      sessionGen: activeSession.sessionGen + 1,
      preferenceEnabled: true,
      promptedThisSession: false
    };
    pendingSyncState = null;
    lastRegisteredSignature = '';
    lastReconcileAtMs = 0;

    if (featureEnabled && isNativeFn() && pushPlugin && typeof pushPlugin.unregister === 'function') {
      await pushPlugin.unregister().catch(() => {});
    }

    if (targetUid && featureEnabled && (tokenHash || deviceId)) {
      const revokeRecord = {
        uid: targetUid,
        deviceId,
        tokenHash,
        reason: 'logout',
        queuedAtMs: nowFn()
      };

      if (isOnlineFn()) {
        try {
          await client.revokeDevice(revokeRecord);
        } catch {
          const existing = readPendingRevokes(storage).filter(
            (r) => !(r.uid === targetUid && r.deviceId === deviceId)
          );
          writePendingRevokes(storage, [...existing, revokeRecord]);
        }
      } else {
        const existing = readPendingRevokes(storage).filter(
          (r) => !(r.uid === targetUid && r.deviceId === deviceId)
        );
        writePendingRevokes(storage, [...existing, revokeRecord]);
      }
    }

    currentToken = '';
    return { cleaned: true, deviceId };
  }

  function onForegroundMessage(cb) {
    if (typeof cb !== 'function') return () => {};
    fgSubscribers.add(cb);
    return () => fgSubscribers.delete(cb);
  }

  function onNotificationTap(cb) {
    if (typeof cb !== 'function') return () => {};
    actionSubscribers.add(cb);
    return () => actionSubscribers.delete(cb);
  }

  function onPermissionStatus(cb) {
    if (typeof cb !== 'function') return () => {};
    permSubscribers.add(cb);
    return () => permSubscribers.delete(cb);
  }

  return {
    isFeatureEnabled: getFeatureEnabled,
    ensureInitialized: attachListenersOnce,
    teardownListeners,
    checkPermissionStatus,
    requestPermission,
    openNotificationSettings,
    syncAuthenticatedSession,
    syncDeviceRegistration,
    updateUserPreference,
    cleanupOnLogout,
    flushPendingRevokes,
    onForegroundMessage,
    onNotificationTap,
    onPermissionStatus,
    getDiagnostics() {
      return {
        initialized,
        featureEnabled: getFeatureEnabled(),
        listenerCount: listenerHandles.length,
        activeUid: activeSession.uid,
        sessionGen: activeSession.sessionGen,
        permissionState: currentPermissionState,
        preferenceEnabled: activeSession.preferenceEnabled,
        hasToken: isValidFcmTokenFormat(currentToken),
        tokenFingerprint: hashTokenFingerprint(currentToken),
        deviceId: currentDeviceId || null,
        hasPendingSync: Boolean(pendingSyncState),
        pendingRevokesCount: readPendingRevokes(storage).length
      };
    }
  };
}

export const pushNotificationService = createPushNotificationManager();
