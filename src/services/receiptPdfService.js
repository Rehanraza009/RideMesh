// ==============================================================================
// STAGE C4: LOCAL DIGITAL RIDE RECEIPT PDF GENERATOR & NATIVE ANDROID EXPORT
// Uses jsPDF + Android ReceiptExport (SAF ACTION_CREATE_DOCUMENT + FileProvider)
// with Capacitor Share / Browser Blob download support.
// Zero Firebase Storage uploads; zero broad storage permissions.
// ==============================================================================

import { jsPDF } from 'jspdf';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { buildReceiptFilename } from './transactionRules.js';

const ReceiptExport =
  typeof registerPlugin === 'function' ? registerPlugin('ReceiptExport') : null;

const LOGO_CACHE = { dataUrl: null, attempted: false };

async function loadBrandLogoDataUrl() {
  if (LOGO_CACHE.attempted) return LOGO_CACHE.dataUrl;
  LOGO_CACHE.attempted = true;

  if (typeof window === 'undefined' || typeof Image === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  try {
    const dataUrl = await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(null), 1500);
      img.onload = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          const size = 96;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, size, size);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = '/ridemesh-logo.png';
    });
    LOGO_CACHE.dataUrl = dataUrl;
    return dataUrl;
  } catch {
    return null;
  }
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

/**
 * Pure ASCII wrapper helper for jsPDF WinAnsi text rendering.
 */
function safePdfText(value) {
  return String(value || '')
    .replace(/₹/g, 'INR ')
    .replace(/→/g, '->')
    .replace(/[—–]/g, '-')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Build an A4 RideMesh Ride Payment Receipt jsPDF document deterministically.
 */
export function buildReceiptPdfDocument(receipt, { logoDataUrl = null } = {}) {
  if (!receipt || receipt.paymentStatus !== 'PAID') {
    throw new Error('Digital PDF receipts can only be generated for PAID transactions.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageW = 210;
  const margin = 16;
  const contentW = pageW - margin * 2;

  // 1. Forest Green Brand Header (#0B2B26 + #235347)
  doc.setFillColor(11, 43, 38);
  doc.rect(0, 0, pageW, 38, 'F');
  doc.setFillColor(35, 83, 71);
  doc.rect(0, 35, pageW, 3, 'F');

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', margin, 7, 22, 22);
    } catch {
      // Fallback safely to crisp vector emblem
      doc.setFillColor(218, 241, 222);
      doc.roundedRect(margin, 8, 20, 20, 4, 4, 'F');
      doc.setTextColor(11, 43, 38);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('RM', margin + 5.5, 20.5);
    }
  } else {
    doc.setFillColor(218, 241, 222);
    doc.roundedRect(margin, 8, 20, 20, 4, 4, 'F');
    doc.setTextColor(11, 43, 38);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('RM', margin + 5.5, 20.5);
  }

  const titleX = margin + 26;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('RideMesh', titleX, 16);

  doc.setTextColor(218, 241, 222);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Ride Payment Receipt', titleX, 24);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(142, 182, 155);
  doc.text('Smart Rides. Better Connections.', titleX, 30);

  // Right-aligned Receipt Number
  doc.setTextColor(218, 241, 222);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(safePdfText(`Receipt: ${receipt.receiptNumber}`), pageW - margin, 17, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(safePdfText(`Confirmed: ${receipt.confirmedAtIst}`), pageW - margin, 24, { align: 'right' });

  let y = 48;

  // Test Watermark Banner (if simulated)
  if (receipt.isSimulated) {
    doc.setFillColor(254, 226, 226);
    doc.setDrawColor(220, 38, 38);
    doc.roundedRect(margin, y, contentW, 12, 2, 2, 'FD');
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(safePdfText(receipt.watermarkText || 'TEST - NOT A REAL PAYMENT'), pageW / 2, y + 7.5, {
      align: 'center'
    });
    y += 18;
  }

  // 2. Authoritative Fare Summary Card
  doc.setFillColor(243, 250, 244);
  doc.setDrawColor(142, 182, 155);
  doc.roundedRect(margin, y, contentW, 28, 3, 3, 'FD');

  doc.setTextColor(82, 115, 102);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('CONFIRMED RIDE FARE (AUTHORITATIVE)', margin + 6, y + 8);

  doc.setTextColor(11, 43, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(safePdfText(receipt.pdfAmount), margin + 6, y + 20);

  doc.setFillColor(220, 252, 231);
  doc.setDrawColor(134, 239, 172);
  doc.roundedRect(pageW - margin - 42, y + 7, 36, 13, 3, 3, 'FD');
  doc.setTextColor(21, 128, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('STATUS: PAID', pageW - margin - 24, y + 15.3, { align: 'center' });

  y += 36;

  // 3. References & Payment Metadata
  const drawKeyValue = (label, value, currentY) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(82, 115, 102);
    doc.text(safePdfText(label), margin + 4, currentY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(5, 31, 32);
    const wrapped = doc.splitTextToSize(safePdfText(value), contentW - 58);
    doc.text(wrapped, margin + 54, currentY);
    return currentY + Math.max(6.5, wrapped.length * 4.8 + 1.8);
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(11, 43, 38);
  doc.text('Transaction & Booking Details', margin, y);
  y += 3;
  doc.setDrawColor(200, 226, 207);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  y = drawKeyValue('Receipt Reference', receipt.receiptNumber, y);
  y = drawKeyValue('Booking Reference', `#${receipt.bookingShortRef} (${receipt.bookingId})`, y);
  y = drawKeyValue('Payment Reference', receipt.paymentId, y);
  if (receipt.rideId) {
    y = drawKeyValue('Ride Reference', receipt.rideId, y);
  }
  y = drawKeyValue('Payment Method', receipt.paymentMethodLabel, y);
  y = drawKeyValue('Verification Type', receipt.verificationLabel, y);
  y = drawKeyValue('Confirmed At (IST)', receipt.confirmedAtIst, y);
  if (receipt.completedAtIst && receipt.completedAtIst !== '—') {
    y = drawKeyValue('Ride Completed (IST)', receipt.completedAtIst, y);
  }

  y += 4;

  // 4. Journey & Participants (Wraps long pickup/destination cleanly)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(11, 43, 38);
  doc.text('Journey & Ride Participants', margin, y);
  y += 3;
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  y = drawKeyValue('Pickup Location', receipt.pickup, y);
  y = drawKeyValue('Destination', receipt.destination, y);
  y = drawKeyValue('Passenger', receipt.passengerName, y);
  y = drawKeyValue('Captain', receipt.captainName, y);
  y = drawKeyValue('Vehicle Details', receipt.vehicleLabel, y);

  y += 6;

  // 5. Explicit Settlement Verification Disclosure
  const disclosureLines = doc.splitTextToSize(safePdfText(receipt.disclosure), contentW - 12);
  const boxH = Math.max(18, disclosureLines.length * 5 + 11);

  if (y + boxH + 10 > 268) {
    doc.addPage();
    y = 20;
  }

  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(252, 211, 77);
  doc.roundedRect(margin, y, contentW, boxH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(146, 64, 14);
  doc.text('VERIFICATION DISCLOSURE', margin + 6, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(120, 53, 15);
  doc.text(disclosureLines, margin + 6, y + 12);

  y += boxH + 10;

  // 6. Footer
  doc.setDrawColor(220, 238, 224);
  doc.line(margin, 276, pageW - margin, 276);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 115, 102);
  doc.text(
    'Generated locally by RideMesh. Informational ride payment receipt (not a GST tax invoice).',
    margin,
    282
  );

  return doc;
}

export async function generateReceiptPdfBytes(receipt) {
  const logoDataUrl = await loadBrandLogoDataUrl();
  const doc = buildReceiptPdfDocument(receipt, { logoDataUrl });
  const arrayBuffer = doc.output('arraybuffer');
  const bytes = new Uint8Array(arrayBuffer || new ArrayBuffer(0));
  if (bytes.byteLength < 100) {
    throw new Error('Generated PDF receipt was empty.');
  }
  const pdfMagic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
  if (pdfMagic !== '%PDF-') {
    throw new Error('Generated PDF receipt output was invalid.');
  }
  const base64 = arrayBufferToBase64(arrayBuffer);
  if (!base64) {
    throw new Error('Unable to encode generated PDF receipt.');
  }
  const filename = buildReceiptFilename(receipt);
  const blob =
    typeof Blob !== 'undefined' ? new Blob([arrayBuffer], { type: 'application/pdf' }) : null;

  return { filename, arrayBuffer, base64, blob, byteCount: bytes.byteLength };
}

async function cleanupOldCacheReceipts(keepFilename = '') {
  try {
    const listRes = await Filesystem.readdir({ path: 'receipts', directory: Directory.Cache });
    for (const file of listRes?.files || []) {
      const name = typeof file === 'string' ? file : file?.name;
      if (name && name.startsWith('RideMesh-Receipt-') && name.endsWith('.pdf') && name !== keepFilename) {
        await Filesystem.deleteFile({ path: `receipts/${name}`, directory: Directory.Cache }).catch(() => {});
      }
    }
  } catch {
    // ignore cleanup failures
  }
}

async function writeTempAndroidReceipt(filename, base64) {
  await cleanupOldCacheReceipts(filename);
  const relPath = `receipts/${filename}`;
  await Filesystem.writeFile({
    path: relPath,
    data: base64,
    directory: Directory.Cache,
    recursive: true
  });
  const uriRes = await Filesystem.getUri({
    path: relPath,
    directory: Directory.Cache
  });
  return { relPath, uri: uriRes?.uri };
}

/**
 * Download receipt locally on browser, or save via Android Storage Access Framework
 * (Intent.ACTION_CREATE_DOCUMENT) so the user can choose where to store the PDF.
 */
export async function downloadReceiptPdf(receipt, options = {}) {
  const { filename, base64, blob, byteCount } = await generateReceiptPdfBytes(receipt);
  const isNative =
    typeof options.isNative === 'boolean'
      ? options.isNative
      : Boolean(Capacitor?.isNativePlatform?.());
  const exportPlugin = options.nativeExportPlugin || ReceiptExport;

  if (isNative) {
    if (!exportPlugin || typeof exportPlugin.savePdfWithPicker !== 'function') {
      throw new Error('Android PDF save service is unavailable on this build.');
    }

    let result;
    try {
      result = await exportPlugin.savePdfWithPicker({ filename, base64 });
    } catch (err) {
      const msg = String(err?.message || '').trim();
      throw new Error(msg || 'Unable to open Android file save dialog.');
    }

    if (result?.cancelled) {
      return {
        success: true,
        saved: false,
        cancelled: true,
        filename,
        message: 'Receipt download cancelled.'
      };
    }

    if (result?.saved !== true || (result?.byteCount !== undefined && Number(result.byteCount) <= 0)) {
      throw new Error('Receipt PDF was not saved. Please select a valid folder and try again.');
    }

    const savedName = result?.filename || filename;
    return {
      success: true,
      saved: true,
      cancelled: false,
      filename: savedName,
      uri: result?.uri || '',
      byteCount: Number(result?.byteCount || byteCount),
      message: `Saved ${savedName}`
    };
  }

  if (typeof document === 'undefined' || !blob) {
    return { success: true, saved: true, filename, base64, byteCount };
  }

  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return { success: true, saved: true, filename, message: `Downloaded ${filename}` };
}

/**
 * Share receipt PDF natively (Android FileProvider content:// URI + ACTION_SEND chooser,
 * or Web Share API / browser download fallback).
 */
export async function shareReceiptPdf(receipt, options = {}) {
  const { filename, base64, blob } = await generateReceiptPdfBytes(receipt);
  const isNative =
    typeof options.isNative === 'boolean'
      ? options.isNative
      : Boolean(Capacitor?.isNativePlatform?.());
  const exportPlugin = options.nativeExportPlugin || ReceiptExport;
  const shareTitle = `RideMesh Receipt ${receipt.receiptNumber}`;
  const shareText = `RideMesh Receipt #${receipt.bookingShortRef} • ${receipt.routeLabel} • ${receipt.formattedAmount}`;

  if (isNative) {
    if (exportPlugin && typeof exportPlugin.sharePdfFile === 'function') {
      try {
        const res = await exportPlugin.sharePdfFile({
          filename,
          base64,
          title: shareTitle,
          text: shareText,
          dialogTitle: 'Share RideMesh Receipt'
        });

        if (res?.noApp) {
          return {
            success: false,
            shared: false,
            cancelled: false,
            filename,
            message: 'No compatible sharing app found on this device.'
          };
        }
        if (res?.cancelled) {
          return {
            success: true,
            shared: false,
            cancelled: true,
            filename,
            message: 'Share cancelled.'
          };
        }
        if (res?.shared) {
          return {
            success: true,
            shared: true,
            cancelled: false,
            filename: res?.filename || filename,
            message: 'Receipt shared successfully.'
          };
        }
        throw new Error('Receipt share did not complete.');
      } catch (err) {
        if (err?.code !== 'UNIMPLEMENTED') {
          throw new Error(err?.message || 'Unable to share receipt PDF.');
        }
      }
    }

    // Fallback to Capacitor Share + FileProvider cache URI only if ReceiptExport plugin is unimplemented
    let relPath = '';
    let fileUri = '';
    try {
      const prepared = await writeTempAndroidReceipt(filename, base64);
      relPath = prepared.relPath;
      fileUri = prepared.uri;
    } catch (err) {
      throw new Error(`Unable to prepare receipt file for sharing: ${err?.message || 'filesystem error'}`);
    }

    try {
      await Share.share({
        title: shareTitle,
        text: shareText,
        url: fileUri,
        dialogTitle: 'Share RideMesh Receipt'
      });
      return { success: true, shared: true, cancelled: false, filename, message: 'Receipt shared successfully.' };
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('cancel') || msg.includes('abort')) {
        return { success: true, shared: false, cancelled: true, filename, message: 'Share cancelled.' };
      }
      if (msg.includes('no activity') || msg.includes('not available') || msg.includes('cannot share')) {
        return {
          success: false,
          shared: false,
          cancelled: false,
          filename,
          message: 'No compatible sharing app found on this device.'
        };
      }
      throw new Error(err?.message || 'Unable to share receipt PDF.');
    } finally {
      if (relPath) {
        setTimeout(() => {
          Filesystem.deleteFile({ path: relPath, directory: Directory.Cache }).catch(() => {});
        }, 120000);
      }
    }
  }

  // Browser Web Share API fallback
  if (typeof navigator !== 'undefined' && typeof File !== 'undefined' && blob && navigator.share) {
    try {
      const pdfFile = new File([blob], filename, { type: 'application/pdf' });
      if (!navigator.canShare || navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          title: shareTitle,
          text: `RideMesh Receipt #${receipt.bookingShortRef} (${receipt.formattedAmount})`,
          files: [pdfFile]
        });
        return { success: true, shared: true, cancelled: false, filename, message: 'Receipt shared.' };
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { success: true, shared: false, cancelled: true, filename, message: 'Share cancelled.' };
      }
    }
  }

  await downloadReceiptPdf(receipt, options);
  return {
    success: true,
    shared: false,
    downloaded: true,
    filename,
    message: `Receipt downloaded as ${filename}`
  };
}
