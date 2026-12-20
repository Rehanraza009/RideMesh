import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MANUAL_SETTLEMENT_DISCLOSURE,
  TEST_RECEIPT_WATERMARK,
  TRANSACTION_STATUS_FILTERS,
  buildDigitalReceipt,
  buildReceiptFilename,
  buildReceiptNumber,
  buildUnifiedTransactions,
  filterTransactions,
  formatPdfInrFromPaise
} from '../src/services/transactionRules.js';
import {
  buildReceiptPdfDocument,
  downloadReceiptPdf,
  generateReceiptPdfBytes,
  shareReceiptPdf
} from '../src/services/receiptPdfService.js';
import {
  PAYMENT_ENVIRONMENTS,
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  VERIFICATION_TYPES
} from '../src/services/paymentRules.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('Stage C4: isolates Passenger and Captain transactions, includes uninitialized completed bookings, and hides sensitive fields', () => {
  const resPassenger = buildUnifiedTransactions({
    viewerRole: 'passenger',
    viewerUid: 'pass_A',
    paymentDocs: [
      {
        paymentId: 'b_paid',
        bookingId: 'b_paid',
        rideId: 'r_1',
        passengerId: 'pass_A',
        captainId: 'cap_1',
        amountInPaise: 14550,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
        captainUpiId: 'secretcaptain@okaxis',
        confirmedAt: '2026-12-20T09:00:00.000Z',
        createdAt: '2026-12-20T08:40:00.000Z'
      },
      {
        paymentId: 'b_other_pass',
        bookingId: 'b_other_pass',
        rideId: 'r_2',
        passengerId: 'pass_B',
        captainId: 'cap_1',
        amountInPaise: 9900,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
        confirmedAt: '2026-12-20T09:00:00.000Z'
      }
    ],
    bookingDocs: [
      {
        id: 'b_paid',
        rideId: 'r_1',
        passengerId: 'pass_A',
        driverId: 'cap_1',
        driverName: 'Captain Aarav',
        driverPhone: '+919999988888',
        from: 'Jamia Millia Islamia',
        pickupPoint: 'Jamia Millia Islamia',
        destination: 'Noida Sector 62',
        vehicle: 'Honda Splendor • DL01AB1234',
        estimatedCost: 145.5,
        status: 'COMPLETED',
        createdAt: '2026-12-20T08:00:00.000Z'
      },
      {
        id: 'b_uninit',
        rideId: 'r_3',
        passengerId: 'pass_A',
        driverId: 'cap_2',
        driverName: 'Captain Vikram',
        from: 'Botanical Garden',
        destination: 'Pari Chowk',
        estimatedCost: 65,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
        status: 'COMPLETED',
        createdAt: '2026-12-20T10:00:00.000Z'
      },
      {
        id: 'b_cancelled',
        rideId: 'r_4',
        passengerId: 'pass_A',
        driverId: 'cap_2',
        estimatedCost: 120,
        status: 'CANCELLED',
        createdAt: '2026-12-20T07:00:00.000Z'
      }
    ]
  });

  assert.equal(resPassenger.transactions.length, 2);
  assert.equal(resPassenger.summary.totalConfirmedInPaise, 14550);
  assert.equal(resPassenger.summary.pendingPaymentInPaise, 6500);
  assert.equal(resPassenger.summary.uninitializedCompletedCount, 1);

  const paidTx = resPassenger.transactions.find((t) => t.bookingId === 'b_paid');
  assert.equal(paidTx.receiptEligible, true);
  assert.equal(paidTx.pickup, 'Jamia Millia Islamia');
  assert.equal(paidTx.captainUpiId, undefined);
  assert.equal(paidTx.driverPhone, undefined);

  const uninitTx = resPassenger.transactions.find((t) => t.bookingId === 'b_uninit');
  assert.equal(uninitTx.receiptEligible, false);
  assert.equal(uninitTx.hasPaymentDoc, false);

  // Captain isolation excludes another Captain's bookings
  const resCap = buildUnifiedTransactions({
    viewerRole: 'driver',
    viewerUid: 'cap_1',
    paymentDocs: [
      {
        bookingId: 'b_paid',
        passengerId: 'pass_A',
        captainId: 'cap_1',
        amountInPaise: 14550,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
        confirmedAt: '2026-12-20T09:00:00.000Z'
      },
      {
        bookingId: 'b_other_cap',
        passengerId: 'pass_A',
        captainId: 'cap_99',
        amountInPaise: 5000,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
        confirmedAt: '2026-12-20T09:00:00.000Z'
      }
    ]
  });
  assert.equal(resCap.transactions.length, 1);
  assert.equal(resCap.summary.directUpiConfirmedInPaise, 14550);
  assert.equal(resCap.summary.cashConfirmedInPaise, 0);
});

test('Stage C4: enforces receipt eligibility, deterministic IDs, historical fare, manual disclosure & test isolation', () => {
  const paidPayment = {
    paymentId: 'ride_abc_pass_1',
    bookingId: 'ride_abc_pass_1',
    rideId: 'ride_abc',
    passengerId: 'pass_1',
    captainId: 'cap_1',
    amountInPaise: 14550,
    paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
    paymentStatus: PAYMENT_STATES.PAID,
    verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
    environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
    confirmedAt: '2026-12-20T11:36:00.000Z'
  };
  const completedBooking = {
    id: 'ride_abc_pass_1',
    rideId: 'ride_abc',
    passengerId: 'pass_1',
    driverId: 'cap_1',
    passengerName: 'Ayaan Khan',
    driverName: 'Rohit Verma',
    pickupPoint: 'Jamia Millia Islamia Gate 7',
    destination: 'Noida Sector 62 Metro Station',
    vehicle: 'Maruti Swift • UP16CD4321',
    estimatedCost: 145.5,
    status: 'COMPLETED',
    completedAt: '2026-12-20T11:30:00.000Z'
  };

  // Unauthorized third party rejected
  const unauth = buildDigitalReceipt({
    bookingId: 'ride_abc_pass_1',
    viewerUid: 'intruder_1',
    paymentDoc: paidPayment,
    bookingDoc: completedBooking
  });
  assert.equal(unauth.eligible, false);
  assert.match(unauth.reason, /Unauthorized/i);

  // Unpaid, awaiting, failed, cancelled rejected
  for (const badStatus of [
    PAYMENT_STATES.PENDING,
    PAYMENT_STATES.PROCESSING,
    PAYMENT_STATES.AWAITING_CONFIRMATION,
    PAYMENT_STATES.FAILED,
    PAYMENT_STATES.CANCELLED
  ]) {
    const blocked = buildDigitalReceipt({
      bookingId: 'ride_abc_pass_1',
      viewerUid: 'pass_1',
      paymentDoc: { ...paidPayment, paymentStatus: badStatus, confirmedAt: null },
      bookingDoc: completedBooking
    });
    assert.equal(blocked.eligible, false);
  }

  // Missing payment doc rejected
  assert.equal(
    buildDigitalReceipt({
      bookingId: 'ride_abc_pass_1',
      viewerUid: 'pass_1',
      paymentDoc: null,
      bookingDoc: completedBooking
    }).eligible,
    false
  );

  // Valid receipt for both Passenger and Captain with deterministic unique reference
  const passRcp = buildDigitalReceipt({
    bookingId: 'ride_abc_pass_1',
    viewerUid: 'pass_1',
    paymentDoc: paidPayment,
    bookingDoc: completedBooking
  });
  const capRcp = buildDigitalReceipt({
    bookingId: 'ride_abc_pass_1',
    viewerUid: 'cap_1',
    paymentDoc: paidPayment,
    bookingDoc: completedBooking
  });
  assert.equal(passRcp.eligible, true);
  assert.equal(capRcp.eligible, true);
  assert.equal(passRcp.receipt.receiptNumber, capRcp.receipt.receiptNumber);
  assert.equal(passRcp.receipt.receiptNumber, buildReceiptNumber('ride_abc_pass_1'));
  assert.notEqual(buildReceiptNumber('ride_abc_pass_1'), buildReceiptNumber('ride_xyz_pass_1'));
  assert.equal(passRcp.receipt.amountInPaise, 14550); // Historical stored fare preserved
  assert.equal(passRcp.receipt.pdfAmount, 'INR 145.50');
  assert.equal(passRcp.receipt.disclosure, MANUAL_SETTLEMENT_DISCLOSURE);
  assert.equal(passRcp.receipt.isSimulated, false);
  assert.doesNotMatch(passRcp.receipt.heading, /Tax Invoice|GST/i);
  assert.match(buildReceiptFilename(passRcp.receipt), /^RideMesh-Receipt-RM-RCP-[A-Z0-9-]+\.pdf$/);

  // Simulated/Test receipt carries explicit watermark & stays excluded from production totals
  const testRcp = buildDigitalReceipt({
    bookingId: 'ride_test_1',
    viewerUid: 'pass_1',
    paymentDoc: {
      ...paidPayment,
      bookingId: 'ride_test_1',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
      verificationType: VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED,
      environment: PAYMENT_ENVIRONMENTS.TEST
    },
    bookingDoc: { ...completedBooking, id: 'ride_test_1' }
  });
  assert.equal(testRcp.eligible, true);
  assert.equal(testRcp.receipt.isSimulated, true);
  assert.equal(testRcp.receipt.watermarkText, TEST_RECEIPT_WATERMARK);
});

test('Stage C4: filters, searches across >150 records, enforces IST dates & generates A4 PDF bytes cleanly', async () => {
  const now = new Date('2026-12-20T12:00:00.000Z');
  const paymentDocs = [];
  const bookingDocs = [];

  const longPickup =
    'Jamia Millia Islamia University Metro Station Gate Number 7 Near Engineering Faculty Complex Okhla New Delhi 110025';
  const longDrop =
    'Noida Electronic City Sector 62 Corporate Technology Park Tower C Main Express Highway Uttar Pradesh 201309';

  for (let i = 0; i < 180; i++) {
    const id = `tx_scale_${String(i).padStart(3, '0')}`;
    const isOld = i >= 60;
    const confirmedAt = isOld
      ? '2026-11-15T10:00:00.000Z'
      : '2026-12-20T09:00:00.000Z';
    paymentDocs.push({
      paymentId: id,
      bookingId: id,
      rideId: `r_${i}`,
      passengerId: 'pass_scale',
      captainId: 'cap_scale',
      amountInPaise: i === 175 ? 19950 : 4000,
      paymentMethod: i % 2 === 0 ? STAGE_C1_PAYMENT_METHODS.CASH : STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
      paymentStatus: i === 179 ? PAYMENT_STATES.FAILED : PAYMENT_STATES.PAID,
      verificationType:
        i === 179 ? VERIFICATION_TYPES.NONE : VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      confirmedAt: i === 179 ? null : confirmedAt,
      createdAt: confirmedAt
    });
    bookingDocs.push({
      id,
      rideId: `r_${i}`,
      passengerId: 'pass_scale',
      driverId: 'cap_scale',
      driverName: i === 175 ? 'Deepak Special' : 'Regular Captain',
      pickupPoint: i === 175 ? longPickup : 'Pari Chowk',
      destination: i === 175 ? longDrop : 'Botanical Garden',
      status: 'COMPLETED',
      createdAt: confirmedAt
    });
  }

  const unified = buildUnifiedTransactions({
    viewerRole: 'passenger',
    viewerUid: 'pass_scale',
    paymentDocs,
    bookingDocs
  });
  assert.equal(unified.transactions.length, 180);

  // Search must find item #175 beyond initial 15/50/150 bounds!
  const searchDeep = filterTransactions(unified.transactions, {
    searchQuery: 'Deepak Special',
    now
  });
  assert.equal(searchDeep.totalCount, 1);
  assert.equal(searchDeep.items[0].bookingId, 'tx_scale_175');

  // Date filter Today (IST) catches only the 60 today items
  const todayOnly = filterTransactions(unified.transactions, {
    datePeriod: 'today',
    now
  });
  assert.equal(todayOnly.totalCount, 60);

  // Failed status filter catches item #179 beyond page 1
  const failedOnly = filterTransactions(unified.transactions, {
    statusFilter: TRANSACTION_STATUS_FILTERS.FAILED,
    now
  });
  assert.equal(failedOnly.totalCount, 1);
  assert.equal(failedOnly.filteredPendingInPaise, 4000);

  // Generate real A4 PDF receipt for item #175 with long route names & INR formatting
  const rcpRes = buildDigitalReceipt({
    bookingId: 'tx_scale_175',
    viewerUid: 'pass_scale',
    paymentDoc: paymentDocs[175],
    bookingDoc: bookingDocs[175]
  });
  assert.equal(rcpRes.eligible, true);
  assert.equal(formatPdfInrFromPaise(19950), 'INR 199.50');

  const pdfDoc = buildReceiptPdfDocument(rcpRes.receipt);
  const pdfRaw = pdfDoc.output();
  assert.equal(pdfRaw.startsWith('%PDF-1.'), true);

  const bytesRes = await generateReceiptPdfBytes(rcpRes.receipt);
  assert.ok(bytesRes.arrayBuffer.byteLength > 1000);
  assert.match(bytesRes.filename, /^RideMesh-Receipt-RM-RCP-/);

  // Simulated PDF includes TEST watermark
  const simRcp = buildDigitalReceipt({
    bookingId: 'sim_1',
    viewerUid: 'pass_scale',
    paymentDoc: {
      ...paymentDocs[0],
      bookingId: 'sim_1',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
      environment: PAYMENT_ENVIRONMENTS.TEST,
      verificationType: VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED
    },
    bookingDoc: { ...bookingDocs[0], id: 'sim_1' }
  });
  const simPdf = buildReceiptPdfDocument(simRcp.receipt).output();
  assert.equal(simPdf.includes('TEST - NOT A REAL PAYMENT'), true);
});

test('Stage C4 UI & Architecture: themes, no duplicate status bars, and logout cache isolation', () => {
  const ctxSrc = fs.readFileSync(path.join(rootDir, 'src/context/RideMeshContext.jsx'), 'utf8');
  const panelSrc = fs.readFileSync(path.join(rootDir, 'src/components/common/TransactionHistoryPanel.jsx'), 'utf8');
  const detailsSrc = fs.readFileSync(path.join(rootDir, 'src/components/screens/Screen38_TransactionDetails.jsx'), 'utf8');
  const pdfSrc = fs.readFileSync(path.join(rootDir, 'src/services/receiptPdfService.js'), 'utf8');

  assert.equal(ctxSrc.includes('clearPassengerTransactionCache'), true);
  assert.equal(ctxSrc.includes('setSelectedTransactionId(null)'), true);
  assert.equal(panelSrc.includes('var(--rm-text-primary)'), true);
  assert.equal(detailsSrc.includes('var(--rm-bg)'), true);
  assert.equal(detailsSrc.includes('env(safe-area-inset-bottom, 12px)'), true);
  assert.equal(detailsSrc.includes('receipt-action-dock'), true);
  assert.equal(detailsSrc.includes('9:41'), false);
  assert.equal(pdfSrc.includes('Directory.Cache'), true);
  assert.equal(pdfSrc.includes('WRITE_EXTERNAL_STORAGE'), false);
});

test('Stage C4 Android Fix: SAF PDF download, FileProvider share, cancellation & safe-area insets', async () => {
  const sampleReceipt = buildDigitalReceipt({
    bookingId: 'bk_c4_android_fix',
    viewerUid: 'pass_c4',
    paymentDoc: {
      paymentId: 'bk_c4_android_fix',
      bookingId: 'bk_c4_android_fix',
      rideId: 'ride_c4_1',
      passengerId: 'pass_c4',
      captainId: 'cap_c4',
      amountInPaise: 18500,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
      paymentStatus: PAYMENT_STATES.PAID,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      confirmedAt: '2026-12-20T12:10:00.000Z'
    },
    bookingDoc: {
      id: 'bk_c4_android_fix',
      rideId: 'ride_c4_1',
      passengerId: 'pass_c4',
      driverId: 'cap_c4',
      passengerName: 'Rehan Passenger',
      driverName: 'Arjun Captain',
      pickupPoint: 'Jamia Millia Islamia',
      destination: 'Noida Sector 62',
      vehicle: 'Suzuki Access • UP16XY9988',
      estimatedCost: 185,
      status: 'COMPLETED',
      completedAt: '2026-12-20T12:00:00.000Z'
    }
  }).receipt;

  // 1. SAF download saves non-empty %PDF- bytes cleanly
  let savedPayload = null;
  const saveOk = await downloadReceiptPdf(sampleReceipt, {
    isNative: true,
    nativeExportPlugin: {
      savePdfWithPicker: async (payload) => {
        savedPayload = payload;
        const raw = Buffer.from(payload.base64, 'base64');
        assert.equal(raw.subarray(0, 5).toString('ascii'), '%PDF-');
        assert.ok(raw.byteLength > 1000);
        return { saved: true, cancelled: false, filename: payload.filename, uri: 'content://doc/1', byteCount: raw.byteLength };
      }
    }
  });
  assert.equal(saveOk.saved, true);
  assert.equal(saveOk.cancelled, false);
  assert.match(savedPayload.filename, /^RideMesh-Receipt-RM-RCP-.*\.pdf$/);

  // 2. Cancelled SAF picker does NOT report saved
  const saveCancelled = await downloadReceiptPdf(sampleReceipt, {
    isNative: true,
    nativeExportPlugin: {
      savePdfWithPicker: async ({ filename }) => ({ saved: false, cancelled: true, filename })
    }
  });
  assert.equal(saveCancelled.saved, false);
  assert.equal(saveCancelled.cancelled, true);
  assert.match(saveCancelled.message, /cancelled/i);

  // 3. Zero-byte or failed SAF write rejects cleanly
  await assert.rejects(
    () =>
      downloadReceiptPdf(sampleReceipt, {
        isNative: true,
        nativeExportPlugin: {
          savePdfWithPicker: async ({ filename }) => ({ saved: true, cancelled: false, filename, byteCount: 0 })
        }
      }),
    /not saved/i
  );

  // 4. Native PDF share passes base64 PDF + metadata and distinguishes cancel vs noApp vs success
  let sharedPayload = null;
  const shareOk = await shareReceiptPdf(sampleReceipt, {
    isNative: true,
    nativeExportPlugin: {
      sharePdfFile: async (payload) => {
        sharedPayload = payload;
        return { shared: true, cancelled: false, filename: payload.filename };
      }
    }
  });
  assert.equal(shareOk.shared, true);
  assert.equal(shareOk.cancelled, false);
  assert.equal(Buffer.from(sharedPayload.base64, 'base64').subarray(0, 5).toString('ascii'), '%PDF-');

  const shareCancelled = await shareReceiptPdf(sampleReceipt, {
    isNative: true,
    nativeExportPlugin: {
      sharePdfFile: async ({ filename }) => ({ shared: false, cancelled: true, filename })
    }
  });
  assert.equal(shareCancelled.shared, false);
  assert.equal(shareCancelled.cancelled, true);

  const shareNoApp = await shareReceiptPdf(sampleReceipt, {
    isNative: true,
    nativeExportPlugin: {
      sharePdfFile: async ({ filename }) => ({ shared: false, cancelled: false, noApp: true, filename })
    }
  });
  assert.equal(shareNoApp.success, false);
  assert.equal(shareNoApp.shared, false);

  // 5. Verify Android native configuration (FileProvider, SAF, ACTION_SEND, Insets) without broad storage permissions
  const manifestXml = fs.readFileSync(path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  const filePathsXml = fs.readFileSync(path.join(rootDir, 'android/app/src/main/res/xml/file_paths.xml'), 'utf8');
  const mainKt = fs.readFileSync(path.join(rootDir, 'android/app/src/main/java/com/ridemesh/app/MainActivity.kt'), 'utf8');

  assert.equal(manifestXml.includes('androidx.core.content.FileProvider'), true);
  assert.equal(manifestXml.includes('${applicationId}.fileprovider'), true);
  assert.equal(manifestXml.includes('WRITE_EXTERNAL_STORAGE'), false);
  assert.equal(manifestXml.includes('READ_EXTERNAL_STORAGE'), false);
  assert.equal(filePathsXml.includes('path="receipts/"'), true);
  assert.equal(mainKt.includes('ReceiptExportPlugin'), true);
  assert.equal(mainKt.includes('Intent.ACTION_CREATE_DOCUMENT'), true);
  assert.equal(mainKt.includes('Intent.ACTION_SEND'), true);
  assert.equal(mainKt.includes('FLAG_GRANT_READ_URI_PERMISSION'), true);
  assert.equal(mainKt.includes('WindowInsetsCompat.Type.systemBars()'), true);
});
