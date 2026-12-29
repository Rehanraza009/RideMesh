// ==============================================================================
// NOTIFICATION SERVICE (IN-APP NOTIFICATION CENTER + HARDENED READ UPDATES)
// Client creation is permanently disabled in firestore.rules; server Admin SDK
// writes /notifications/{id} and recipients only mark unread -> read with readAt.
// ==============================================================================
import {
  firestoreAddDoc,
  firestoreSetDoc,
  firestoreQueryDocs,
  firestoreListenQuery,
  firestoreServerTimestamp,
  COLLECTIONS
} from '../firebase/firestore';

export const notificationService = {
  // Legacy shim preserved safely: Firestore rules block client create; server Admin SDK creates notifications.
  async createNotification({ recipientId, title, message, type = 'ride', relatedId = null }) {
    if (!recipientId) return null;
    const payload = {
      recipientId,
      title,
      message,
      type,
      read: false,
      relatedId,
      time: 'Just now'
    };

    return firestoreAddDoc(COLLECTIONS.NOTIFICATIONS, payload).catch(() => null);
  },

  // Mark a notification as read with serverTimestamp readAt matching hardened rules
  async markAsRead(notificationId) {
    if (!notificationId || String(notificationId).startsWith('derived_')) return null;
    return firestoreSetDoc(COLLECTIONS.NOTIFICATIONS, notificationId, {
      read: true,
      readAt: firestoreServerTimestamp()
    }).catch(() => null);
  },

  // Mark all unread notifications as read
  async markAllAsRead(recipientId) {
    if (!recipientId) return;
    const notifs = await this.getNotifications(recipientId);
    for (const n of notifs) {
      if (!n.read && !String(n.id).startsWith('derived_')) {
        await this.markAsRead(n.id);
      }
    }
  },

  // Fetch sorted notifications for recipient
  async getNotifications(recipientId, limitCount = 30) {
    if (!recipientId) return [];
    const list = await firestoreQueryDocs(
      COLLECTIONS.NOTIFICATIONS,
      [{ field: 'recipientId', op: '==', value: recipientId }],
      { field: 'createdAtMs', dir: 'desc' },
      limitCount
    ).catch(() => []);
    return Array.isArray(list) ? list : [];
  },

  // Real-time Firestore listener for notification center
  subscribeNotifications(recipientId, callback, onError = null, limitCount = 30) {
    if (!recipientId) {
      callback([]);
      return () => {};
    }
    return firestoreListenQuery(
      COLLECTIONS.NOTIFICATIONS,
      [{ field: 'recipientId', op: '==', value: recipientId }],
      (list) => callback(Array.isArray(list) ? list : []),
      (err) => {
        if (typeof onError === 'function') onError(err);
        callback([]);
      },
      { field: 'createdAtMs', dir: 'desc' },
      limitCount
    );
  }
};
