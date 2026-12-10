// ==============================================================================
// PROFILE PHOTO SERVICE
// - Capacitor Camera gallery picker (@capacitor/camera) + Web file input fallback
// - Canvas aspect-ratio preserving image compression before upload
// - Firebase Storage upload + Firestore/Auth profile photo persistence
// - Honest configuration reporting when Firebase Storage is not configured
// ==============================================================================
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { updateProfile } from 'firebase/auth';
import { auth, storage, isFirebaseConfigured } from '../firebase/config';
import { userService } from './userService';

export function getFirebaseStorageStatus() {
  const missingKeys = [];
  if (!import.meta.env.VITE_FIREBASE_API_KEY || import.meta.env.VITE_FIREBASE_API_KEY === 'your_api_key_here') {
    missingKeys.push('VITE_FIREBASE_API_KEY');
  }
  if (!import.meta.env.VITE_FIREBASE_PROJECT_ID || import.meta.env.VITE_FIREBASE_PROJECT_ID === 'your_project_id') {
    missingKeys.push('VITE_FIREBASE_PROJECT_ID');
  }
  if (!import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET.includes('your_project_id')) {
    missingKeys.push('VITE_FIREBASE_STORAGE_BUCKET');
  }

  const configured = Boolean(isFirebaseConfigured && storage && missingKeys.length === 0);
  return {
    configured,
    missingKeys,
    message: configured
      ? 'Firebase Storage ready'
      : `Firebase Storage is not configured. Missing ${missingKeys.join(', ')} in .env.`
  };
}

/**
 * Pick an image from device gallery via Capacitor Camera on native Android,
 * falling back to HTML file input when needed.
 */
export async function pickImageFromGallery(webFileInputRef = null) {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await Camera.checkPermissions();
      if (perm.photos === 'denied') {
        const requested = await Camera.requestPermissions({ permissions: ['photos'] });
        if (requested.photos === 'denied') {
          return {
            cancelled: false,
            error: 'Gallery permission was denied. Please enable Photos access in Android app settings.'
          };
        }
      }

      const photo = await Camera.getPhoto({
        source: CameraSource.Photos,
        resultType: CameraResultType.DataUrl,
        quality: 90,
        allowEditing: false
      });

      if (!photo?.dataUrl) {
        return { cancelled: true };
      }

      return { cancelled: false, dataUrl: photo.dataUrl };
    } catch (err) {
      const msg = String(err?.message || err || '').toLowerCase();
      if (msg.includes('cancel') || msg.includes('no image picked')) {
        return { cancelled: true };
      }
      if (msg.includes('permission') || msg.includes('denied')) {
        return {
          cancelled: false,
          error: 'Photo library permission denied. Please grant permission in device settings.'
        };
      }
      return {
        cancelled: false,
        error: err?.message || 'Unable to open device gallery.'
      };
    }
  }

  // Web/desktop browser fallback via hidden <input type="file" accept="image/*" />
  if (webFileInputRef?.current) {
    webFileInputRef.current.value = '';
    webFileInputRef.current.click();
    return { deferredToFileInput: true };
  }

  return { cancelled: false, error: 'Gallery picker is unavailable in this environment.' };
}

export function readImageFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No image selected.'));
      return;
    }
    if (!file.type?.startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, or WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Resize and compress image cleanly while preserving original aspect ratio.
 */
export function compressImageDataUrl(dataUrl, { maxDimension = 512, quality = 0.8 } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) {
        reject(new Error('Invalid image dimensions.'));
        return;
      }

      const scale = Math.min(maxDimension / srcW, maxDimension / srcH, 1);
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, targetW, targetH);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Image compression failed.'));
            return;
          }
          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve({
            blob,
            dataUrl: compressedDataUrl,
            width: targetW,
            height: targetH,
            sizeKb: Math.max(1, Math.round(blob.size / 1024))
          });
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => reject(new Error('Could not decode selected image.'));
    img.src = dataUrl;
  });
}

function assertPhotoOwnership(uid) {
  if (!uid) {
    throw new Error('You must be logged in to update your profile photo.');
  }
  if (isFirebaseConfigured && auth?.currentUser && auth.currentUser.uid !== uid) {
    throw new Error('Unauthorized: you can modify only your own profile photo.');
  }
}

/**
 * Uploads compressed image to Firebase Storage when configured and saves photoURL in profile.
 * Never simulates a fake upload when Firebase Storage is not configured.
 */
export async function uploadProfilePhoto(uid, compressedBlob) {
  try {
    assertPhotoOwnership(uid);
  } catch (err) {
    return { success: false, error: err.message };
  }

  if (!compressedBlob) {
    return { success: false, error: 'Please select an image first.' };
  }

  const storageStatus = getFirebaseStorageStatus();
  if (!storageStatus.configured) {
    return {
      success: false,
      code: 'STORAGE_NOT_CONFIGURED',
      error: storageStatus.message
    };
  }

  try {
    const objectRef = ref(storage, `profile_photos/${uid}/avatar.jpg`);
    await uploadBytes(objectRef, compressedBlob, { contentType: 'image/jpeg' });
    const downloadURL = await getDownloadURL(objectRef);

    if (auth?.currentUser && auth.currentUser.uid === uid) {
      await updateProfile(auth.currentUser, { photoURL: downloadURL });
    }
    await userService.createOrUpdateProfile(uid, { photoURL: downloadURL });

    return { success: true, photoURL: downloadURL };
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Failed to upload profile photo. Please check your connection and try again.'
    };
  }
}

/**
 * Removes existing profile photo from Firebase Storage (if configured) and resets profile photoURL.
 */
export async function removeProfilePhoto(uid) {
  try {
    assertPhotoOwnership(uid);
  } catch (err) {
    return { success: false, error: err.message };
  }

  const storageStatus = getFirebaseStorageStatus();
  if (storageStatus.configured) {
    try {
      const objectRef = ref(storage, `profile_photos/${uid}/avatar.jpg`);
      await deleteObject(objectRef);
    } catch (err) {
      // Ignore missing storage object; fail only on real permission/network error
      if (!String(err?.code || '').includes('object-not-found')) {
        return {
          success: false,
          error: err?.message || 'Could not remove photo from storage.'
        };
      }
    }
  }

  try {
    if (isFirebaseConfigured && auth?.currentUser && auth.currentUser.uid === uid) {
      await updateProfile(auth.currentUser, { photoURL: '' });
    }
    await userService.createOrUpdateProfile(uid, { photoURL: '' });
    return { success: true, photoURL: '' };
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Failed to update profile photo preference.'
    };
  }
}
