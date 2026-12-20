import { Capacitor } from '@capacitor/core';

export const UPI_APPS = [
  { id: 'any', label: 'Any UPI App', packageName: '' },
  { id: 'gpay', label: 'GPay', packageName: 'com.google.android.apps.nbu.paisa.user' },
  { id: 'phonepe', label: 'PhonePe', packageName: 'com.phonepe.app' },
  { id: 'paytm', label: 'Paytm', packageName: 'net.one97.paytm' },
  { id: 'bhim', label: 'BHIM', packageName: 'in.org.npci.upiapp' }
];

export async function getInstalledUpiApps() {
  try {
    if (Capacitor?.isNativePlatform?.()) {
      const plugin = Capacitor?.Plugins?.UpiLauncher;
      if (plugin?.getInstalledUpiApps) {
        const res = await plugin.getInstalledUpiApps();
        return {
          supported: true,
          availableCount: Number(res?.availableCount || 0),
          packages: Array.isArray(res?.packages) ? res.packages : []
        };
      }
    }
  } catch {
    // ignore detection errors and fall back to launch-time check
  }
  return { supported: false, availableCount: 0, packages: [] };
}

/**
 * Safely launches an installed UPI application via Capacitor native plugin on Android,
 * with graceful fallback messaging when no UPI app is installed or running in desktop browser.
 */
export async function launchUpiPaymentIntent({ uri, preferredPackage = '' }) {
  if (!uri || !String(uri).startsWith('upi://pay')) {
    return { launched: false, reason: 'INVALID_URI', message: 'Invalid UPI payment URI.' };
  }

  try {
    if (Capacitor?.isNativePlatform?.()) {
      const plugin = Capacitor?.Plugins?.UpiLauncher;
      if (plugin?.launchUpiIntent) {
        const res = await plugin.launchUpiIntent({
          uri,
          ...(preferredPackage ? { preferredPackage } : {})
        });
        if (!res?.launched) {
          return {
            launched: false,
            reason: res?.reason || 'NO_UPI_APP',
            appCount: Number(res?.appCount || 0),
            message: 'No compatible UPI app found on this device. Install Google Pay, PhonePe, Paytm, or BHIM, or switch to Cash.'
          };
        }
        return {
          launched: true,
          appCount: Number(res?.appCount || 0),
          fallbackUsed: Boolean(res?.fallbackUsed),
          resolvedPackage: res?.resolvedPackage || '',
          unavailablePreferredPackage: res?.unavailablePreferredPackage || ''
        };
      }
    }

    if (typeof window !== 'undefined') {
      // Browser / WebView fallback: attempt scheme navigation cleanly
      const anchor = document.createElement('a');
      anchor.href = uri;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return {
        launched: true,
        browserFallback: !Capacitor?.isNativePlatform?.()
      };
    }

    return {
      launched: false,
      reason: 'UNSUPPORTED_ENV',
      message: 'UPI app launching is only supported on Android devices with a compatible UPI app.'
    };
  } catch (err) {
    return {
      launched: false,
      reason: 'LAUNCH_FAILED',
      message: err?.message || 'Unable to launch UPI app. Please check installed apps or pay via Cash.'
    };
  }
}
