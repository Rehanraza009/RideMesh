// ==============================================================================
// STAGE D1: REAL-TIME FIRESTORE GPS TRACKING SERVICE & QUOTA PROTECTION
// Connects pure trackingCoordinator to Cloud Firestore rideTracking/{rideId}.
// ==============================================================================
import { doc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase/config';
import { OSM_TILE_CONFIG } from '../config/maps';
import {
  COLLECTIONS,
  firestoreListenDoc,
  firestoreDeleteDoc
} from '../firebase/firestore';
import {
  DEFAULT_TRACKING_POLICY,
  TRACKING_FRESHNESS,
  computeTrackingProgressMetrics,
  deriveTrackingFreshnessState
} from './trackingRules.js';
import { createTrackingCoordinator } from './trackingCoordinator.js';

async function writeTrackingDocument(rideId, payload) {
  if (isFirebaseConfigured && db) {
    const docRef = doc(db, COLLECTIONS.RIDE_TRACKING, rideId);
    await setDoc(
      docRef,
      {
        ...payload,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    return;
  }

  const key = `rm_${COLLECTIONS.RIDE_TRACKING}_${rideId}`;
  const stored = {
    id: rideId,
    ...payload,
    updatedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem(key, JSON.stringify(stored));
  } catch {
    // ignore storage quota errors in dev fallback
  }
}

export async function deleteTrackingDocument(rideId) {
  if (!rideId) return false;
  return firestoreDeleteDoc(COLLECTIONS.RIDE_TRACKING, rideId);
}

const defaultCoordinator = createTrackingCoordinator({
  writeDoc: writeTrackingDocument,
  deleteDoc: deleteTrackingDocument,
  osrmRouteApiBase: OSM_TILE_CONFIG.osrmRouteApiBase
});

export const {
  processAndPublishCaptainSample,
  triggerStationaryHeartbeat,
  flushPendingCaptainLocation,
  stopAndCleanupRideTracking,
  resolveThrottledTrackingEta,
  clearAllTrackingCaches,
  getTrackingInternalSnapshot
} = defaultCoordinator;

export function subscribeRideTracking(rideId, onUpdate, onError = null) {
  if (!rideId) {
    onUpdate?.(null);
    return () => {};
  }

  if (isFirebaseConfigured && db) {
    try {
      const docRef = doc(db, COLLECTIONS.RIDE_TRACKING, rideId);
      return onSnapshot(
        docRef,
        { includeMetadataChanges: true },
        (snap) => {
          if (!snap.exists()) {
            onUpdate?.(null);
            return;
          }
          onUpdate?.({
            id: snap.id,
            ...snap.data(),
            __fromCache: Boolean(snap.metadata?.fromCache),
            __hasPendingWrites: Boolean(snap.metadata?.hasPendingWrites)
          });
        },
        (err) => {
          onError?.(err);
        }
      );
    } catch (err) {
      onError?.(err);
      return () => {};
    }
  }

  return firestoreListenDoc(
    COLLECTIONS.RIDE_TRACKING,
    rideId,
    (docData) => {
      onUpdate?.(docData || null);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export {
  DEFAULT_TRACKING_POLICY,
  TRACKING_FRESHNESS,
  deriveTrackingFreshnessState,
  computeTrackingProgressMetrics
};
