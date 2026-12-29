// ==============================================================================
// STAGE D2.3: SERVER DEVICE REGISTRY & ATOMIC TOKEN OWNERSHIP SERVICE
// Manages /users/{uid}/pushDevices/{deviceId} and /pushTokenOwnership/{tokenHash}.
// Enforces server-side token hashing, cross-account ownership reassignment,
// bounded device counts, registration generation guards & safe stale-revoke protection.
// ==============================================================================
import {
  computeServerTokenHash,
  isValidEntityId,
  isValidInstallDeviceId,
  isValidServerFcmToken
} from './notificationRules.js';

export const USERS_COLLECTION = 'users';
export const PUSH_DEVICES_SUBCOLLECTION = 'pushDevices';
export const PUSH_TOKEN_OWNERSHIP_COLLECTION = 'pushTokenOwnership';

export class NotificationHttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function createNotificationDeviceService({
  db,
  config = {},
  fieldValue = null,
  nowFn = () => Date.now()
}) {
  const maxDevicesPerUser = Math.max(1, Math.min(10, Number(config.maxActiveDevicesPerUser || 5)));

  function serverTs(nowMs) {
    return fieldValue && typeof fieldValue.serverTimestamp === 'function'
      ? fieldValue.serverTimestamp()
      : new Date(nowMs);
  }

  function ensureDb() {
    if (!db) {
      throw new NotificationHttpError(
        503,
        'NOTIFICATION_DB_UNAVAILABLE',
        'Notification Firestore datastore is not configured.'
      );
    }
  }

  async function registerDevice({
    actorUid,
    deviceId,
    token,
    platform = 'android',
    appId = 'com.ridemesh.app',
    notificationsEnabled = true,
    appVersion = '1.0.0',
    registrationVersion = 1
  }) {
    ensureDb();
    if (!isValidEntityId(actorUid)) {
      throw new NotificationHttpError(401, 'INVALID_AUTH_UID', 'Authenticated user identity required.');
    }
    if (!isValidInstallDeviceId(deviceId)) {
      throw new NotificationHttpError(400, 'INVALID_DEVICE_ID', 'Valid install deviceId is required.');
    }
    if (!isValidServerFcmToken(token)) {
      throw new NotificationHttpError(400, 'INVALID_FCM_TOKEN', 'Valid FCM registration token is required.');
    }

    const cleanUid = String(actorUid).trim();
    const cleanDeviceId = String(deviceId).trim();
    const cleanToken = String(token).trim();
    const tokenHash = computeServerTokenHash(cleanToken);
    const cleanPlatform = platform === 'web' ? 'web' : 'android';
    const cleanAppId = String(appId || 'com.ridemesh.app').trim().slice(0, 80);
    const cleanVersion = String(appVersion || '1.0.0').trim().slice(0, 32);
    const regVersion = Math.max(1, Math.floor(Number(registrationVersion || 1)));
    const enabledBool = Boolean(notificationsEnabled);
    const nowMs = nowFn();
    const ts = serverTs(nowMs);

    const userDevicesCol = db.collection(USERS_COLLECTION).doc(cleanUid).collection(PUSH_DEVICES_SUBCOLLECTION);
    const targetDeviceRef = userDevicesCol.doc(cleanDeviceId);
    const ownershipRef = db.collection(PUSH_TOKEN_OWNERSHIP_COLLECTION).doc(tokenHash);
    const userRef = db.collection(USERS_COLLECTION).doc(cleanUid);

    return db.runTransaction(async (tx) => {
      const [userSnap, targetDeviceSnap, ownershipSnap, userDevicesSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(targetDeviceRef),
        tx.get(ownershipRef),
        tx.get(userDevicesCol)
      ]);

      const existingDevice = targetDeviceSnap.exists ? targetDeviceSnap.data() : null;
      if (existingDevice && Number(existingDevice.registrationVersion || 0) > regVersion) {
        throw new NotificationHttpError(
          409,
          'STALE_REGISTRATION_VERSION',
          'A newer registration version already exists for this device.'
        );
      }

      const prevOwnership = ownershipSnap.exists ? ownershipSnap.data() : null;
      let reassignedFromPreviousAccount = false;

      // Atomic cross-account ownership reassignment: remove prior account's device binding for this token
      if (
        prevOwnership &&
        prevOwnership.uid &&
        (prevOwnership.uid !== cleanUid || prevOwnership.deviceId !== cleanDeviceId)
      ) {
        if (prevOwnership.uid !== cleanUid) {
          reassignedFromPreviousAccount = true;
        }
        const prevDeviceRef = db
          .collection(USERS_COLLECTION)
          .doc(prevOwnership.uid)
          .collection(PUSH_DEVICES_SUBCOLLECTION)
          .doc(prevOwnership.deviceId);
        tx.delete(prevDeviceRef);
      }

      // If this device rotated its FCM token, clean up the old token ownership doc if still owned by this device
      if (existingDevice && existingDevice.tokenHash && existingDevice.tokenHash !== tokenHash) {
        const oldOwnershipRef = db.collection(PUSH_TOKEN_OWNERSHIP_COLLECTION).doc(existingDevice.tokenHash);
        const oldOwnershipSnap = await tx.get(oldOwnershipRef);
        const oldOwner = oldOwnershipSnap.exists ? oldOwnershipSnap.data() : null;
        if (oldOwner && oldOwner.uid === cleanUid && oldOwner.deviceId === cleanDeviceId) {
          tx.delete(oldOwnershipRef);
        }
      }

      // Bounded device count per user (evict oldest excess devices cleanly)
      const otherDocs = (userDevicesSnap.docs || [])
        .filter((d) => d.id !== cleanDeviceId)
        .map((d) => ({ id: d.id, ref: d.ref, data: d.data() || {} }))
        .sort((a, b) => Number(a.data.updatedAtMs || 0) - Number(b.data.updatedAtMs || 0));

      let evictedCount = 0;
      const excess = otherDocs.length + 1 - maxDevicesPerUser;
      if (excess > 0) {
        const toEvict = otherDocs.slice(0, excess);
        for (const item of toEvict) {
          tx.delete(item.ref);
          if (item.data.tokenHash && item.data.tokenHash !== tokenHash) {
            const evictOwnerRef = db.collection(PUSH_TOKEN_OWNERSHIP_COLLECTION).doc(item.data.tokenHash);
            tx.delete(evictOwnerRef);
          }
          evictedCount += 1;
        }
      }

      const nextOwnershipVersion = Number(prevOwnership?.ownershipVersion || 0) + 1;
      const isIdempotentNoop =
        Boolean(existingDevice) &&
        existingDevice.tokenHash === tokenHash &&
        existingDevice.notificationsEnabled === enabledBool &&
        !reassignedFromPreviousAccount;

      tx.set(
        ownershipRef,
        {
          tokenHash,
          uid: cleanUid,
          deviceId: cleanDeviceId,
          ownershipVersion: isIdempotentNoop
            ? Number(prevOwnership?.ownershipVersion || 1)
            : nextOwnershipVersion,
          active: true,
          updatedAt: ts,
          updatedAtMs: nowMs
        },
        { merge: true }
      );

      tx.set(
        targetDeviceRef,
        {
          deviceId: cleanDeviceId,
          token: cleanToken,
          tokenHash,
          platform: cleanPlatform,
          appId: cleanAppId,
          appVersion: cleanVersion,
          notificationsEnabled: enabledBool,
          registrationVersion: regVersion,
          ownershipVersion: isIdempotentNoop
            ? Number(existingDevice?.ownershipVersion || 1)
            : nextOwnershipVersion,
          active: true,
          createdAt: existingDevice?.createdAt || ts,
          createdAtMs: Number(existingDevice?.createdAtMs || nowMs),
          updatedAt: ts,
          updatedAtMs: nowMs
        },
        { merge: true }
      );

      if (userSnap.exists) {
        tx.set(
          userRef,
          {
            notificationsEnabled: enabledBool,
            notificationsPrefUpdatedAtMs: nowMs
          },
          { merge: true }
        );
      }

      return {
        registered: true,
        idempotent: isIdempotentNoop,
        deviceId: cleanDeviceId,
        tokenHash,
        notificationsEnabled: enabledBool,
        reassignedFromPreviousAccount,
        evictedOldDevices: evictedCount
      };
    });
  }

  async function revokeDevice({ actorUid, deviceId, expectedToken = '', expectedTokenHash = '', reason = 'logout' }) {
    ensureDb();
    if (!isValidEntityId(actorUid)) {
      throw new NotificationHttpError(401, 'INVALID_AUTH_UID', 'Authenticated user identity required.');
    }
    if (!isValidInstallDeviceId(deviceId)) {
      throw new NotificationHttpError(400, 'INVALID_DEVICE_ID', 'Valid install deviceId is required.');
    }

    const cleanUid = String(actorUid).trim();
    const cleanDeviceId = String(deviceId).trim();
    const expectedHash = expectedToken
      ? computeServerTokenHash(expectedToken)
      : String(expectedTokenHash || '').trim();

    const deviceRef = db
      .collection(USERS_COLLECTION)
      .doc(cleanUid)
      .collection(PUSH_DEVICES_SUBCOLLECTION)
      .doc(cleanDeviceId);

    return db.runTransaction(async (tx) => {
      const deviceSnap = await tx.get(deviceRef);
      if (!deviceSnap.exists) {
        return { revoked: false, reason: 'DEVICE_NOT_FOUND' };
      }

      const data = deviceSnap.data() || {};
      // Guard against stale logout revocation accidentally removing a freshly rotated token registration
      if (expectedHash && data.tokenHash && /^[a-f0-9]{64}$/i.test(expectedHash) && data.tokenHash !== expectedHash) {
        return { revoked: false, reason: 'STALE_TOKEN_HASH_MISMATCH' };
      }

      if (data.tokenHash) {
        const ownerRef = db.collection(PUSH_TOKEN_OWNERSHIP_COLLECTION).doc(data.tokenHash);
        const ownerSnap = await tx.get(ownerRef);
        const owner = ownerSnap.exists ? ownerSnap.data() : null;
        if (owner && owner.uid === cleanUid && owner.deviceId === cleanDeviceId) {
          tx.delete(ownerRef);
        }
      }

      tx.delete(deviceRef);
      return {
        revoked: true,
        deviceId: cleanDeviceId,
        reason: String(reason || 'logout').slice(0, 40)
      };
    });
  }

  async function updatePreferences({ actorUid, notificationsEnabled, deviceId = '' }) {
    ensureDb();
    if (!isValidEntityId(actorUid)) {
      throw new NotificationHttpError(401, 'INVALID_AUTH_UID', 'Authenticated user identity required.');
    }
    if (typeof notificationsEnabled !== 'boolean') {
      throw new NotificationHttpError(400, 'INVALID_PREFERENCE_VALUE', 'notificationsEnabled must be a boolean.');
    }

    const cleanUid = String(actorUid).trim();
    const nowMs = nowFn();
    const ts = serverTs(nowMs);
    const userRef = db.collection(USERS_COLLECTION).doc(cleanUid);
    const devicesCol = userRef.collection(PUSH_DEVICES_SUBCOLLECTION);

    return db.runTransaction(async (tx) => {
      const [userSnap, devicesSnap] = await Promise.all([tx.get(userRef), tx.get(devicesCol)]);
      if (!userSnap.exists) {
        throw new NotificationHttpError(404, 'USER_NOT_FOUND', 'User profile not found.');
      }

      tx.set(
        userRef,
        {
          notificationsEnabled,
          notificationsPrefUpdatedAtMs: nowMs,
          updatedAt: new Date(nowMs).toISOString()
        },
        { merge: true }
      );

      let updatedDevices = 0;
      for (const docSnap of devicesSnap.docs || []) {
        if (!deviceId || docSnap.id === deviceId) {
          tx.set(
            docSnap.ref,
            {
              notificationsEnabled,
              updatedAt: ts,
              updatedAtMs: nowMs
            },
            { merge: true }
          );
          updatedDevices += 1;
        }
      }

      return {
        updated: true,
        notificationsEnabled,
        updatedDevices
      };
    });
  }

  // Safely prune permanently unregistered FCM tokens ONLY when tokenHash & ownershipVersion match
  async function pruneUnregisteredTokens(candidates = []) {
    ensureDb();
    if (!Array.isArray(candidates) || candidates.length === 0) return { pruned: 0 };

    let pruned = 0;
    for (const item of candidates) {
      if (!item?.uid || !item?.deviceId || !item?.tokenHash) continue;
      const didPrune = await db.runTransaction(async (tx) => {
        const devRef = db
          .collection(USERS_COLLECTION)
          .doc(item.uid)
          .collection(PUSH_DEVICES_SUBCOLLECTION)
          .doc(item.deviceId);
        const ownerRef = db.collection(PUSH_TOKEN_OWNERSHIP_COLLECTION).doc(item.tokenHash);
        const [devSnap, ownerSnap] = await Promise.all([tx.get(devRef), tx.get(ownerRef)]);
        if (!devSnap.exists) return false;

        const dev = devSnap.data() || {};
        if (
          dev.tokenHash !== item.tokenHash ||
          (item.ownershipVersion && Number(dev.ownershipVersion || 0) !== Number(item.ownershipVersion))
        ) {
          return false;
        }

        tx.delete(devRef);
        const owner = ownerSnap.exists ? ownerSnap.data() : null;
        if (owner && owner.uid === item.uid && owner.deviceId === item.deviceId) {
          tx.delete(ownerRef);
        }
        return true;
      });
      if (didPrune) pruned += 1;
    }

    return { pruned };
  }

  return {
    registerDevice,
    revokeDevice,
    updatePreferences,
    pruneUnregisteredTokens
  };
}
