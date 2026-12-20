// ==============================================================================
// FIRESTORE COLLECTIONS & REUSABLE HELPERS
// Connects directly to Cloud Firestore with server timestamps; disables silent local
// fallback in production builds or when Firebase is configured.
// ==============================================================================
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './config';

export const getCol = (name) => {
  if (isFirebaseConfigured && db) {
    return collection(db, name);
  }
  return null;
};

export const COLLECTIONS = {
  USERS: 'users',
  VEHICLES: 'vehicles',
  RIDES: 'rides',
  RIDE_REQUESTS: 'rideRequests',
  PAYMENTS: 'payments',
  CHATS: 'chats',
  NOTIFICATIONS: 'notifications',
  RATINGS: 'ratings',
  TRANSACTIONS: 'transactions',
  EARNINGS: 'earnings'
};

const ensureLiveFirestoreOrDevFallback = () => {
  if (isFirebaseConfigured && db) return true;
  if (import.meta.env.DEV) return false;
  throw new Error('Cloud Firestore is not initialized for this production build.');
};

export const firestoreGetDoc = async (colName, docId) => {
  if (ensureLiveFirestoreOrDevFallback()) {
    const docRef = doc(db, colName, docId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() };
    }
    return null;
  }

  const key = `rm_${colName}_${docId}`;
  const local = localStorage.getItem(key);
  return local ? JSON.parse(local) : null;
};

export const firestoreSetDoc = async (colName, docId, data, merge = true) => {
  const nowIso = new Date().toISOString();
  const payload = {
    ...data,
    updatedAt: nowIso
  };

  if (ensureLiveFirestoreOrDevFallback()) {
    const docRef = doc(db, colName, docId);
    const writePayload = { ...payload, serverUpdatedAt: serverTimestamp() };
    if (!merge) {
      writePayload.createdAt = data.createdAt || nowIso;
      writePayload.serverCreatedAt = serverTimestamp();
    }
    await setDoc(docRef, writePayload, { merge });
    return { id: docId, ...payload };
  }

  const key = `rm_${colName}_${docId}`;
  const existing = localStorage.getItem(key);
  const updated = existing && merge ? { ...JSON.parse(existing), ...payload } : { createdAt: nowIso, ...payload };
  localStorage.setItem(key, JSON.stringify(updated));
  return { id: docId, ...updated };
};

export const firestoreAddDoc = async (colName, data) => {
  const generatedId = `${colName.slice(0, 3)}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const nowIso = new Date().toISOString();
  const payload = {
    ...data,
    createdAt: data.createdAt || nowIso,
    updatedAt: nowIso
  };

  if (ensureLiveFirestoreOrDevFallback()) {
    const colRef = collection(db, colName);
    const docRef = await addDoc(colRef, {
      ...payload,
      serverCreatedAt: serverTimestamp(),
      serverUpdatedAt: serverTimestamp()
    });
    return { id: docRef.id, ...payload };
  }

  const key = `rm_${colName}_${generatedId}`;
  localStorage.setItem(key, JSON.stringify({ id: generatedId, ...payload }));
  return { id: generatedId, ...payload };
};

function normalizeCondition(cond) {
  if (Array.isArray(cond) && cond.length >= 3) {
    return { field: String(cond[0]), op: String(cond[1]), value: cond[2] };
  }
  if (cond && typeof cond === 'object' && typeof cond.field === 'string' && cond.op) {
    return cond;
  }
  return null;
}

function normalizeSortField(sortField) {
  if (!sortField) return null;
  if (typeof sortField === 'string') {
    return { field: sortField, dir: 'desc' };
  }
  if (typeof sortField === 'object' && typeof sortField.field === 'string') {
    return { field: sortField.field, dir: sortField.dir || 'desc' };
  }
  return null;
}

export const firestoreQueryDocs = async (colName, conditions = [], sortField = null, limitCount = 50) => {
  const normalizedConditions = (conditions || []).map(normalizeCondition).filter(Boolean);
  const normalizedSort = normalizeSortField(sortField);

  if (ensureLiveFirestoreOrDevFallback()) {
    const colRef = collection(db, colName);
    let q = query(colRef);
    normalizedConditions.forEach((cond) => {
      q = query(q, where(cond.field, cond.op, cond.value));
    });
    if (normalizedSort) {
      q = query(q, orderBy(normalizedSort.field, normalizedSort.dir));
    }
    if (limitCount) {
      q = query(q, limit(limitCount));
    }
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  const results = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(`rm_${colName}_`)) {
      try {
        const item = JSON.parse(localStorage.getItem(k));
        let match = true;
        for (const cond of normalizedConditions) {
          if (cond.op === '==' && item[cond.field] !== cond.value) match = false;
        }
        if (match) results.push(item);
      } catch {
        // ignore invalid JSON cache entry
      }
    }
  }
  return results.slice(0, limitCount);
};

export const firestoreListenDoc = (colName, docId, callback, onError = null) => {
  if (isFirebaseConfigured && db) {
    try {
      const docRef = doc(db, colName, docId);
      return onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            callback({ id: snap.id, ...snap.data() });
          } else {
            callback(null);
          }
        },
        (err) => {
          console.warn('[RideMesh Firestore Listener]:', err.message);
          if (typeof onError === 'function') onError(err);
        }
      );
    } catch (err) {
      console.warn('[RideMesh Firestore Listener]:', err.message);
      if (typeof onError === 'function') onError(err);
      return () => {};
    }
  }

  if (!import.meta.env.DEV) {
    return () => {};
  }

  const poll = () => {
    const key = `rm_${colName}_${docId}`;
    const local = localStorage.getItem(key);
    callback(local ? JSON.parse(local) : null);
  };
  poll();
  const interval = setInterval(poll, 3000);
  return () => clearInterval(interval);
};

export const firestoreListenQuery = (
  colName,
  conditions = [],
  callback,
  onError = null,
  sortField = null,
  limitCount = 50
) => {
  const normalizedConditions = (conditions || []).map(normalizeCondition).filter(Boolean);
  const normalizedSort = normalizeSortField(sortField);

  if (isFirebaseConfigured && db) {
    try {
      const colRef = collection(db, colName);
      let q = query(colRef);
      normalizedConditions.forEach((cond) => {
        q = query(q, where(cond.field, cond.op, cond.value));
      });
      if (normalizedSort) {
        q = query(q, orderBy(normalizedSort.field, normalizedSort.dir));
      }
      if (limitCount) {
        q = query(q, limit(limitCount));
      }
      return onSnapshot(
        q,
        (snapshot) => {
          const docs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
          callback(docs);
        },
        (err) => {
          console.warn('[RideMesh Firestore Query Listener]:', err.message);
          if (typeof onError === 'function') onError(err);
        }
      );
    } catch (err) {
      console.warn('[RideMesh Firestore Query Setup]:', err.message);
      if (typeof onError === 'function') onError(err);
      return () => {};
    }
  }

  if (!import.meta.env.DEV) {
    return () => {};
  }

  const poll = async () => {
    try {
      const list = await firestoreQueryDocs(colName, conditions, sortField, limitCount);
      callback(list);
    } catch (err) {
      if (typeof onError === 'function') onError(err);
    }
  };
  poll();
  const interval = setInterval(poll, 3000);
  return () => clearInterval(interval);
};

export const firestoreDocRef = (colName, docId) => {
  if (!isFirebaseConfigured || !db) return null;
  return doc(db, colName, docId);
};

export const firestoreServerTimestamp = () => serverTimestamp();

export const firestoreRunTransaction = async (updateFn) => {
  if (ensureLiveFirestoreOrDevFallback()) {
    return runTransaction(db, updateFn);
  }
  throw new Error('Atomic Firestore transactions require a configured Cloud Firestore connection.');
};
