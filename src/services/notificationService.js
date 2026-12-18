// ==============================================================================
// NOTIFICATION SERVICE (IN-APP NOTIFICATION CENTER)
// ==============================================================================
import {
  firestoreAddDoc,
  firestoreSetDoc,
  firestoreQueryDocs,
  firestoreListenQuery,
  COLLECTIONS
} from '../firebase/firestore';

export const notificationService = {
  // Create an in-app notification (server/admin in production; catches client rule restriction cleanly)
  async createNotification({ recipientId, title, message, type = 'ride', relatedId = null }) {
    if (!recipientId) return null;
    const payload = {
      recipientId,
      title,
      message,
      type, // 'ride' | 'chat' | 'safety' | 'ai' | 'system'
      read: false,
      relatedId,
      time: 'Just now'
    };

    return firestoreAddDoc(COLLECTIONS.NOTIFICATIONS, payload).catch(() => null);
  },

  // Mark a notification as read
  async markAsRead(notificationId) {
    if (!notificationId || String(notificationId).startsWith('derived_')) return null;
    return firestoreSetDoc(COLLECTIONS.NOTIFICATIONS, notificationId, { read: true }).catch(() => null);
  },

  // Mark all notifications as read
  async markAllAsRead(recipientId) {
    if (!recipientId) return;
    const notifs = await this.getNotifications(recipientId);
    for (const n of notifs) {
      if (!n.read && !String(n.id).startsWith('derived_')) {
        await this.markAsRead(n.id);
      }
    }
  },

  // Get notifications for recipient (returns empty array if none; no fake Rahul Sharma seed)
  async getNotifications(recipientId) {
    if (!recipientId) return [];
    const list = await firestoreQueryDocs(COLLECTIONS.NOTIFICATIONS, [
      { field: 'recipientId', op: '==', value: recipientId }
    ]).catch(() => []);
    return Array.isArray(list) ? list : [];
  },

  // Real-time Firestore listener for notification center
  subscribeNotifications(recipientId, callback) {
    if (!recipientId) {
      callback([]);
      return () => {};
    }
    return firestoreListenQuery(
      COLLECTIONS.NOTIFICATIONS,
      [{ field: 'recipientId', op: '==', value: recipientId }],
      (list) => callback(Array.isArray(list) ? list : []),
      () => callback([]),
      null,
      30
    );
  }
};
