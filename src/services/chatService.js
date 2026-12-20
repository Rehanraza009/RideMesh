// ==============================================================================
// REAL-TIME CHAT SERVICE (FIRESTORE CHATS & MESSAGES)
// ==============================================================================
import {
  firestoreAddDoc,
  firestoreSetDoc,
  firestoreQueryDocs,
  firestoreListenDoc,
  COLLECTIONS
} from '../firebase/firestore';

const QUICK_REPLIES = [
  "I'm here",
  "5 min away",
  "Please wait",
  "Where are you?"
];

const DEFAULT_CHAT_MESSAGES = [
  { id: '1', senderRole: 'driver', text: "Hi! I'm near the pickup point", timestamp: '09:01 AM' },
  { id: '2', senderRole: 'passenger', text: 'Okay, coming', timestamp: '09:02 AM' },
  { id: '3', senderRole: 'driver', text: '👍 See you in 2 mins', timestamp: '09:03 AM' }
];

export const chatService = {
  getQuickReplies() {
    return QUICK_REPLIES;
  },

  // Send a new message
  async sendMessage(chatId, senderId, senderRole, text) {
    if (!text || !text.trim()) return null;

    const newMsg = {
      chatId: chatId || 'chat_default',
      senderId: senderId || 'passenger',
      senderRole: senderRole || 'passenger',
      text: text.trim(),
      read: false,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString()
    };

    try {
      const saved = await firestoreAddDoc(`chats_${chatId || 'default'}_messages`, newMsg);
      return saved || { id: `local_${Date.now()}`, ...newMsg };
    } catch {
      return { id: `local_${Date.now()}`, ...newMsg };
    }
  },

  // Real-time messages listener
  subscribeMessages(chatId, callback) {
    const colName = `chats_${chatId || 'default'}_messages`;
    let stopped = false;
    let interval = null;

    const fetch = async () => {
      if (stopped) return;
      try {
        const msgs = await firestoreQueryDocs(colName, [], { field: 'createdAt', dir: 'asc' }, 50);
        if (stopped) return;
        if (msgs && msgs.length > 0) {
          callback(msgs);
        } else {
          callback(DEFAULT_CHAT_MESSAGES);
        }
      } catch (err) {
        if (stopped) return;
        const msg = String(err?.code || err?.message || '').toLowerCase();
        if (msg.includes('permission')) {
          stopped = true;
          if (interval) {
            clearInterval(interval);
            interval = null;
          }
        }
        callback(DEFAULT_CHAT_MESSAGES);
      }
    };

    fetch();
    interval = setInterval(fetch, 2500);
    return () => {
      stopped = true;
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };
  }
};
