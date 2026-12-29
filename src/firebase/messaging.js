// ==============================================================================
// STAGE D2.2: NATIVE ANDROID FCM ADAPTER SHIM (NO WEB PUSH OR FAKE MOCK TOKENS)
// Preserves module import safety while routing push capabilities through
// src/services/pushNotificationService.js.
// ==============================================================================
import { pushNotificationService } from '../services/pushNotificationService';

export const requestPushNotificationPermission = async () => {
  return pushNotificationService.requestPermission();
};

export const subscribeForegroundMessages = (onPayload) => {
  return pushNotificationService.onForegroundMessage(onPayload);
};
