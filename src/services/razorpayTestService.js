// ==============================================================================
// STAGE C5: CLIENT RAZORPAY TEST MODE SERVICE (FIRESTORE LISTENERS + API CLIENT)
// ==============================================================================
import { auth, isFirebaseConfigured } from '../firebase/config.js';
import {
  COLLECTIONS,
  firestoreListenDoc,
  firestoreListenQuery
} from '../firebase/firestore.js';
import {
  callRazorpayBackend,
  createRazorpayTestClient,
  getPaymentBackendBaseUrl,
  loadRazorpayCheckoutScript,
  openRazorpayTestCheckout
} from './razorpayApiClient.js';

export {
  callRazorpayBackend,
  getPaymentBackendBaseUrl,
  loadRazorpayCheckoutScript,
  openRazorpayTestCheckout
};

const apiClient = createRazorpayTestClient(() => auth?.currentUser || null);

export const razorpayTestService = {
  ...apiClient,

  subscribeBookingTestPayment(bookingId, onUpdate, onError) {
    if (!bookingId || !isFirebaseConfigured) return () => {};
    return firestoreListenDoc(
      COLLECTIONS.TEST_PAYMENTS,
      bookingId,
      (doc) => onUpdate?.(doc || null),
      onError
    );
  },

  subscribePassengerTestPayments(passengerId, onUpdate, onError) {
    if (!passengerId || !isFirebaseConfigured) return () => {};
    return firestoreListenQuery(
      COLLECTIONS.TEST_PAYMENTS,
      [{ field: 'passengerId', op: '==', value: passengerId }],
      onUpdate,
      onError,
      { field: 'createdAt', dir: 'desc' },
      25
    );
  },

  subscribeCaptainTestPayments(captainId, onUpdate, onError) {
    if (!captainId || !isFirebaseConfigured) return () => {};
    return firestoreListenQuery(
      COLLECTIONS.TEST_PAYMENTS,
      [{ field: 'captainId', op: '==', value: captainId }],
      onUpdate,
      onError,
      { field: 'createdAt', dir: 'desc' },
      25
    );
  }
};

export default razorpayTestService;
