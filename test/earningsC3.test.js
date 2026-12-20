import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  IST_TIMEZONE,
  getIstDateKey,
  istDateRangeToUtcIso,
  getIstPeriodBounds,
  formatIstDateTime,
  buildEarningsChartSeries,
  computeCaptainEarningsDashboard
} from '../src/services/earningsAnalytics.js';
import {
  PAYMENT_ENVIRONMENTS,
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  VERIFICATION_TYPES
} from '../src/services/paymentRules.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('Stage C3: enforces exact Asia/Kolkata midnight and week/month date boundaries', () => {
  assert.equal(IST_TIMEZONE, 'Asia/Kolkata');
  // 2026-12-20T18:29:59.999Z === 2026-12-20 23:59:59.999 IST
  assert.equal(getIstDateKey('2026-12-20T18:29:59.999Z'), '2026-12-20');
  // 2026-12-20T18:30:00.000Z === 2026-12-21 00:00:00.000 IST
  assert.equal(getIstDateKey('2026-12-20T18:30:00.000Z'), '2026-12-21');

  const decRange = istDateRangeToUtcIso('2026-12-20', '2026-12-20');
  assert.equal(decRange.startIso, '2026-12-19T18:30:00.000Z');
  assert.equal(decRange.endIso, '2026-12-20T18:29:59.999Z');

  assert.throws(() => istDateRangeToUtcIso('2026-12-22', '2026-12-20'), /after end date/i);

  // Sunday 2026-12-20T11:30:00Z = 2026-12-20 17:00 IST -> week is Mon 2026-12-14 .. Sun 2026-12-20
  const now = new Date('2026-12-20T11:30:00.000Z');
  const weekBounds = getIstPeriodBounds('week', { now });
  assert.equal(weekBounds.startDateKey, '2026-12-14');
  assert.equal(weekBounds.endDateKey, '2026-12-20');

  const monthBounds = getIstPeriodBounds('month', { now });
  assert.equal(monthBounds.startDateKey, '2026-12-01');
  assert.equal(monthBounds.endDateKey, '2026-12-31');

  assert.match(formatIstDateTime('2026-12-20T11:36:00.000Z'), /20 Dec.*5:06 PM/);
});

test('Stage C3: computes daily, weekly, monthly, Cash/Direct UPI & manual vs server breakdowns', () => {
  const now = new Date('2026-12-20T12:00:00.000Z'); // 20 Dec 2026 17:30 IST (Sunday)
  const capId = 'cap_c3';

  const earningsDocs = [
    // Today IST (20 Dec): Cash ₹45 (4500 paise)
    {
      earningId: 'b_today_cash',
      bookingId: 'b_today_cash',
      rideId: 'r_today',
      driverId: capId,
      captainId: capId,
      amountInPaise: 4500,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: false,
      confirmedAt: '2026-12-20T06:15:00.000Z' // 11:45 IST
    },
    // Duplicate of b_today_cash -> must NOT double-count
    {
      earningId: 'b_today_cash',
      bookingId: 'b_today_cash',
      rideId: 'r_today',
      driverId: capId,
      captainId: capId,
      amountInPaise: 4500,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: false,
      confirmedAt: '2026-12-20T06:15:00.000Z'
    },
    // Today IST (just after 00:00 IST on 20 Dec = 2026-12-19T18:35:00Z): Direct UPI ₹80 (8000 paise)
    {
      earningId: 'b_today_upi',
      bookingId: 'b_today_upi',
      rideId: 'r_today', // Same ride as b_today_cash -> 2 completed bookings, 1 unique ride
      driverId: capId,
      captainId: capId,
      amountInPaise: 8000,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: false,
      confirmedAt: '2026-12-19T18:35:00.000Z' // 20 Dec 00:05 IST
    },
    // Earlier this week (Wed 16 Dec IST): Server-verified ₹150 (15000 paise)
    {
      earningId: 'b_week_server',
      bookingId: 'b_week_server',
      rideId: 'r_week',
      driverId: capId,
      captainId: capId,
      amountInPaise: 15000,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
      verificationType: VERIFICATION_TYPES.SERVER_VERIFIED,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: false,
      confirmedAt: '2026-12-16T08:00:00.000Z'
    },
    // Earlier this month (2 Dec IST): Cash ₹120 (12000 paise)
    {
      earningId: 'b_month_cash',
      bookingId: 'b_month_cash',
      rideId: 'r_month',
      driverId: capId,
      captainId: capId,
      amountInPaise: 12000,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: false,
      confirmedAt: '2026-12-02T10:00:00.000Z'
    },
    // Previous month (28 Nov IST): Cash ₹200 (20000 paise)
    {
      earningId: 'b_prev_month',
      bookingId: 'b_prev_month',
      rideId: 'r_prev',
      driverId: capId,
      captainId: capId,
      amountInPaise: 20000,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: false,
      confirmedAt: '2026-11-28T10:00:00.000Z'
    },
    // Simulated / TEST record -> MUST be excluded from all confirmed earnings
    {
      earningId: 'b_test_excluded',
      bookingId: 'b_test_excluded',
      rideId: 'r_test',
      driverId: capId,
      captainId: capId,
      amountInPaise: 99900,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
      verificationType: VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED,
      environment: PAYMENT_ENVIRONMENTS.TEST,
      isSimulated: true,
      confirmedAt: '2026-12-20T09:00:00.000Z'
    },
    // Another Captain's earning -> MUST be isolated
    {
      earningId: 'b_other_captain',
      bookingId: 'b_other_captain',
      rideId: 'r_other',
      driverId: 'cap_other',
      captainId: 'cap_other',
      amountInPaise: 75000,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: false,
      confirmedAt: '2026-12-20T09:00:00.000Z'
    }
  ];

  const bookingDocs = [
    { id: 'b_today_cash', rideId: 'r_today', driverId: capId, status: 'COMPLETED', estimatedCost: 45, from: 'Jamia Millia Islamia', destination: 'Noida Sector 62' },
    { id: 'b_today_upi', rideId: 'r_today', driverId: capId, status: 'COMPLETED', estimatedCost: 80, from: 'Okhla Vihar Metro', destination: 'Noida Sector 62' },
    { id: 'b_week_server', rideId: 'r_week', driverId: capId, status: 'COMPLETED', estimatedCost: 150, from: 'Pari Chowk', destination: 'Botanical Garden' },
    { id: 'b_month_cash', rideId: 'r_month', driverId: capId, status: 'COMPLETED', estimatedCost: 120 },
    { id: 'b_prev_month', rideId: 'r_prev', driverId: capId, status: 'COMPLETED', estimatedCost: 200 },
    // Eligible COMPLETED booking WITHOUT any initialized payment doc -> must count toward pendingPaymentInPaise!
    { id: 'b_uninit_pending', rideId: 'r_today', driverId: capId, status: 'COMPLETED', estimatedCost: 55, from: 'Kalindi Kunj', destination: 'Noida Sector 18' },
    // Eligible COMPLETED booking with AWAITING_CONFIRMATION payment -> counts toward pendingPaymentInPaise
    { id: 'b_awaiting_pending', rideId: 'r_pending_2', driverId: capId, status: 'COMPLETED', estimatedCost: 65 },
    // Cancelled & Declined bookings -> MUST NOT count as receivables or completed rides
    { id: 'b_cancelled', rideId: 'r_cancel', driverId: capId, status: 'CANCELLED', estimatedCost: 300 },
    { id: 'b_declined', rideId: 'r_declined', driverId: capId, status: 'DECLINED', estimatedCost: 400 }
  ];

  const paymentDocs = [
    {
      bookingId: 'b_awaiting_pending',
      rideId: 'r_pending_2',
      captainId: capId,
      amountInPaise: 6500,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
      paymentStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
      verificationType: VERIFICATION_TYPES.NONE,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION
    },
    {
      bookingId: 'b_test_payment',
      rideId: 'r_test',
      captainId: capId,
      amountInPaise: 50000,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
      paymentStatus: PAYMENT_STATES.PENDING,
      verificationType: VERIFICATION_TYPES.NONE,
      environment: PAYMENT_ENVIRONMENTS.TEST
    }
  ];

  const rideDocs = [
    { id: 'r_today', driverId: capId, status: 'COMPLETED' },
    { id: 'r_week', driverId: capId, status: 'COMPLETED' },
    { id: 'r_month', driverId: capId, status: 'COMPLETED' },
    { id: 'r_prev', driverId: capId, status: 'COMPLETED' },
    { id: 'r_pending_2', driverId: capId, status: 'COMPLETED' },
    { id: 'r_cancel', driverId: capId, status: 'CANCELLED' }
  ];

  const dash = computeCaptainEarningsDashboard({
    captainId: capId,
    earningsDocs,
    paymentDocs,
    bookingDocs,
    rideDocs,
    period: 'today',
    now
  });

  // Confirmed INR totals in paise
  assert.equal(dash.todayConfirmedInPaise, 4500 + 8000); // 12500
  assert.equal(dash.weeklyConfirmedInPaise, 4500 + 8000 + 15000); // 27500
  assert.equal(dash.monthlyConfirmedInPaise, 4500 + 8000 + 15000 + 12000); // 39500
  assert.equal(dash.totalConfirmedInPaise, 4500 + 8000 + 15000 + 12000 + 20000); // 59500

  // Cash vs Direct UPI & Manual vs Server-verified breakdown
  assert.equal(dash.cashConfirmedInPaise, 4500 + 12000 + 20000); // 36500
  assert.equal(dash.directUpiConfirmedInPaise, 8000 + 15000); // 23000
  assert.equal(dash.manuallyConfirmedInPaise, 4500 + 8000 + 12000 + 20000); // 44500
  assert.equal(dash.gatewayVerifiedInPaise, 15000);

  // Pending includes completed bookings both with & without payment docs, excludes cancelled/declined/test
  assert.equal(dash.pendingPaymentInPaise, 5500 + 6500); // 12000
  assert.equal(dash.pendingBookingsCount, 2);
  assert.equal(dash.uninitializedCompletedBookingsCount, 1);

  // Multi-passenger booking ride distinction: 7 completed bookings across 5 unique rides
  assert.equal(dash.confirmedBookingsCount, 5);
  assert.equal(dash.completedBookingsCount, 7);
  assert.equal(dash.uniqueCompletedRidesCount, 5);

  // Passenger pickup & destination preserved on confirmed entries
  const firstToday = dash.confirmedEntries.find((e) => e.bookingId === 'b_today_cash');
  assert.equal(firstToday.pickup, 'Jamia Millia Islamia');
  assert.equal(firstToday.destination, 'Noida Sector 62');
  assert.equal(firstToday.shortRef, '#Y_CASH');
  assert.match(firstToday.verificationMeta.label, /Not Bank-Verified/i);

  // Today chart has 24 hourly IST buckets; 00:00 IST has 8000, 11:00 IST has 4500, others 0
  assert.equal(dash.chartSeries.length, 24);
  assert.equal(dash.chartSeries[0].amountInPaise, 8000);
  assert.equal(dash.chartSeries[11].amountInPaise, 4500);
  assert.equal(dash.chartSeries[15].amountInPaise, 0);

  // Weekly chart has 7 Mon..Sun buckets with accurate zero days
  const weekDash = computeCaptainEarningsDashboard({
    captainId: capId,
    earningsDocs,
    paymentDocs,
    bookingDocs,
    rideDocs,
    period: 'week',
    now
  });
  assert.equal(weekDash.chartSeries.length, 7);
  assert.equal(weekDash.periodConfirmedInPaise, 27500);
  assert.equal(weekDash.chartSeries[0].amountInPaise, 0); // Mon 14 Dec = 0
  assert.equal(weekDash.chartSeries[2].amountInPaise, 15000); // Wed 16 Dec = 15000
  assert.equal(weekDash.chartSeries[6].amountInPaise, 12500); // Sun 20 Dec = 12500
});

test('Stage C3: handles empty earnings ledger & monthly/custom zero-value chart series cleanly', () => {
  const now = new Date('2026-12-20T12:00:00.000Z');
  const dash = computeCaptainEarningsDashboard({
    captainId: 'cap_empty',
    earningsDocs: [],
    paymentDocs: [],
    bookingDocs: [],
    rideDocs: [],
    period: 'month',
    now
  });

  assert.equal(dash.totalConfirmedInPaise, 0);
  assert.equal(dash.todayConfirmedInPaise, 0);
  assert.equal(dash.weeklyConfirmedInPaise, 0);
  assert.equal(dash.monthlyConfirmedInPaise, 0);
  assert.equal(dash.pendingPaymentInPaise, 0);
  assert.equal(dash.completedBookingsCount, 0);
  assert.equal(dash.uniqueCompletedRidesCount, 0);
  assert.equal(dash.chartSeries.length, 31); // December has 31 days
  assert.equal(dash.chartSeries.every((b) => b.amountInPaise === 0), true);

  const customSeries = buildEarningsChartSeries([], getIstPeriodBounds('custom', {
    now,
    customStartDate: '2026-12-18',
    customEndDate: '2026-12-20'
  }));
  assert.equal(customSeries.length, 3);
});

test('Stage C3 UI: Screen25 uses theme variables, removes fake demo metrics, and prevents duplicate listeners', () => {
  const screen25 = fs.readFileSync(path.join(rootDir, 'src/components/screens/Screen25_SustainabilityDashboard.jsx'), 'utf8');
  const capDash = fs.readFileSync(path.join(rootDir, 'src/components/captain/CaptainEarningsDashboard.jsx'), 'utf8');
  const screen22 = fs.readFileSync(path.join(rootDir, 'src/components/screens/Screen22_DriverDashboard.jsx'), 'utf8');
  const screen21 = fs.readFileSync(path.join(rootDir, 'src/components/screens/Screen21_RideHistory.jsx'), 'utf8');

  assert.equal(screen25.includes('2480'), false);
  assert.equal(screen25.includes('Automated cost sharing settled to bank via UPI'), false);
  assert.equal(capDash.includes('var(--rm-text-primary)'), true);
  assert.equal(capDash.includes('var(--rm-card') || capDash.includes('className="rm-card"'), true);
  assert.equal(capDash.includes('Not independently bank-verified'), true);
  assert.equal(capDash.includes('CaptainPaymentConfirmationList'), true);
  assert.equal(screen22.includes('externalPayments={driverEarningsDataset?.paymentDocs || driverPayments}'), true);
  assert.equal(screen21.includes('externalPayments={driverPayments}'), true);

  // Guard firestoreListenQuery parameter order in earningsService
  const earnSrc = fs.readFileSync(path.join(rootDir, 'src/services/earningsService.js'), 'utf8');
  assert.match(
    earnSrc,
    /subscribeCaptainEarningsRecords[\s\S]*firestoreListenQuery\(\s*COLLECTIONS\.EARNINGS,\s*\[\{\s*field:\s*'driverId'[^}]*\}\],\s*callback,\s*onError,\s*\{\s*field:\s*'confirmedAt',\s*dir:\s*'desc'\s*\}/
  );
  assert.equal(earnSrc.includes('fetchCaptainEarningsSummaryDataset'), true);
  assert.equal(earnSrc.includes('fetchEarningsHistoryPage'), true);
  assert.equal(earnSrc.includes('clearCaptainEarningsCache'), true);

  const fsSrc = fs.readFileSync(path.join(rootDir, 'src/firebase/firestore.js'), 'utf8');
  assert.equal(fsSrc.includes('firestoreAggregateQuery'), true);
  assert.equal(fsSrc.includes('firestoreQueryDocsPage'), true);
  assert.equal(fsSrc.includes('firestoreScanCursorBounded'), true);

  const ctxSrc = fs.readFileSync(path.join(rootDir, 'src/context/RideMeshContext.jsx'), 'utf8');
  assert.equal(ctxSrc.includes('clearCaptainEarningsCache'), true);
});

test('Stage C3 Accuracy: aggregates >150 confirmed earnings and >50 unpaid completed bookings accurately without truncation', () => {
  const now = new Date('2026-12-20T12:00:00.000Z'); // 20 Dec 2026 17:30 IST
  const capId = 'cap_scale';

  // 220 confirmed earnings records (>150 window):
  // - First 10 on Today IST (20 Dec) = 10 * 5000 = 50,000 paise (CASH)
  // - Next 20 earlier This Week (15-18 Dec) = 20 * 4000 = 80,000 paise (DIRECT_UPI)
  // - Next 40 earlier This Month (1-10 Dec) = 40 * 3000 = 120,000 paise (CASH)
  // - Remaining 150 in previous months (Oct/Nov 2026, strictly beyond latest 150 slice!) = 150 * 2500 = 375,000 paise (75 CASH + 75 DIRECT_UPI)
  const earningsDocs = [];
  const bookingDocs = [];
  const rideDocs = [];
  const paymentDocs = [];

  for (let i = 0; i < 220; i++) {
    let confirmedAt;
    let amountInPaise;
    let method;
    let rideId = `ride_paid_${i}`;

    if (i < 10) {
      confirmedAt = `2026-12-20T05:${String(i).padStart(2, '0')}:00.000Z`; // Today IST
      amountInPaise = 5000;
      method = STAGE_C1_PAYMENT_METHODS.CASH;
      // Group first 3 today bookings onto a single carpool ride!
      if (i < 3) rideId = 'ride_shared_pool';
    } else if (i < 30) {
      const day = 15 + (i % 4);
      confirmedAt = `2026-12-${day}T09:00:00.000Z`; // This Week IST
      amountInPaise = 4000;
      method = STAGE_C1_PAYMENT_METHODS.DIRECT_UPI;
    } else if (i < 70) {
      const day = String(1 + (i % 10)).padStart(2, '0');
      confirmedAt = `2026-12-${day}T10:00:00.000Z`; // This Month IST
      amountInPaise = 3000;
      method = STAGE_C1_PAYMENT_METHODS.CASH;
    } else {
      // Oct & Nov 2026 (outside subscription window of 25/150)
      const day = String(1 + (i % 25)).padStart(2, '0');
      const month = i % 2 === 0 ? '11' : '10';
      confirmedAt = `2026-${month}-${day}T08:00:00.000Z`;
      amountInPaise = 2500;
      method = i % 2 === 0 ? STAGE_C1_PAYMENT_METHODS.CASH : STAGE_C1_PAYMENT_METHODS.DIRECT_UPI;
    }

    const bookingId = `b_paid_${i}`;
    earningsDocs.push({
      earningId: bookingId,
      bookingId,
      rideId,
      driverId: capId,
      captainId: capId,
      amountInPaise,
      paymentMethod: method,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: false,
      confirmedAt
    });
    bookingDocs.push({
      id: bookingId,
      rideId,
      driverId: capId,
      status: 'COMPLETED',
      estimatedCost: amountInPaise / 100
    });
    rideDocs.push({ id: rideId, driverId: capId, status: 'COMPLETED' });
  }

  // Add 75 completed UNPAID bookings (>50 window!):
  // - 40 with NO payment doc initialized (₹60 each = 6000 paise)
  // - 35 with PENDING / AWAITING_CONFIRMATION payment docs (₹45 each = 4500 paise)
  // First 2 unpaid share one ride (`ride_unpaid_pool`)
  for (let j = 0; j < 75; j++) {
    const bookingId = `b_unpaid_${j}`;
    const rideId = j < 2 ? 'ride_unpaid_pool' : `ride_unpaid_${j}`;
    const isUninit = j < 40;
    const costInr = isUninit ? 60 : 45;
    bookingDocs.push({
      id: bookingId,
      rideId,
      driverId: capId,
      status: 'COMPLETED',
      estimatedCost: costInr
    });
    rideDocs.push({ id: rideId, driverId: capId, status: 'COMPLETED' });
    if (!isUninit) {
      paymentDocs.push({
        bookingId,
        rideId,
        captainId: capId,
        amountInPaise: 4500,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
        paymentStatus: j % 2 === 0 ? PAYMENT_STATES.PENDING : PAYMENT_STATES.AWAITING_CONFIRMATION,
        verificationType: VERIFICATION_TYPES.NONE,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION
      });
    }
  }

  // Add 10 CANCELLED / DECLINED bookings that MUST NOT count as receivables or completed
  for (let k = 0; k < 10; k++) {
    bookingDocs.push({
      id: `b_void_${k}`,
      rideId: `ride_void_${k}`,
      driverId: capId,
      status: k % 2 === 0 ? 'CANCELLED' : 'DECLINED',
      estimatedCost: 90
    });
  }

  const dash = computeCaptainEarningsDashboard({
    captainId: capId,
    earningsDocs,
    paymentDocs,
    bookingDocs,
    rideDocs,
    period: 'custom',
    customStartDate: '2026-10-01',
    customEndDate: '2026-12-20',
    completeness: {
      earningsComplete: true,
      bookingsComplete: true,
      paymentsComplete: true,
      ridesComplete: true
    },
    now
  });

  const expectedToday = 10 * 5000; // 50,000
  const expectedWeek = expectedToday + 20 * 4000; // 130,000
  const expectedMonth = expectedWeek + 40 * 3000; // 250,000
  const expectedLifetime = expectedMonth + 150 * 2500; // 625,000 (₹6,250)
  const expectedCash = 10 * 5000 + 40 * 3000 + 75 * 2500; // 50,000 + 120,000 + 187,500 = 357,500
  const expectedUpi = 20 * 4000 + 75 * 2500; // 80,000 + 187,500 = 267,500
  const expectedPending = 40 * 6000 + 35 * 4500; // 240,000 + 157,500 = 397,500

  assert.equal(dash.isPartialSummary, false);
  assert.equal(dash.todayConfirmedInPaise, expectedToday);
  assert.equal(dash.weeklyConfirmedInPaise, expectedWeek);
  assert.equal(dash.monthlyConfirmedInPaise, expectedMonth);
  assert.equal(dash.totalConfirmedInPaise, expectedLifetime);
  assert.equal(dash.periodConfirmedInPaise, expectedLifetime);
  assert.equal(dash.cashConfirmedInPaise, expectedCash);
  assert.equal(dash.directUpiConfirmedInPaise, expectedUpi);
  assert.equal(dash.pendingPaymentInPaise, expectedPending);
  assert.equal(dash.pendingBookingsCount, 75);
  assert.equal(dash.uninitializedCompletedBookingsCount, 40);
  assert.equal(dash.confirmedBookingsCount, 220);
  assert.equal(dash.completedBookingsCount, 295); // 220 paid + 75 unpaid completed
  // Unique rides: (220 paid - 2 grouped on ride_shared_pool) + (75 unpaid - 1 grouped on ride_unpaid_pool) = 218 + 74 = 292
  assert.equal(dash.uniqueCompletedRidesCount, 292);
  // Large custom range (Oct 1 -> Dec 20 = 81 daily IST buckets)
  assert.equal(dash.chartSeries.length, 81);
});

test('Stage C3 Accuracy: never silently displays partial slice totals as complete lifetime totals', () => {
  const now = new Date('2026-12-20T12:00:00.000Z');
  const partialSlice = [
    {
      bookingId: 'b_1',
      driverId: 'cap_p',
      captainId: 'cap_p',
      amountInPaise: 5000,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: false,
      confirmedAt: '2026-12-20T09:00:00.000Z'
    }
  ];

  // Case A: Scan capped/incomplete but server aggregate gives true lifetime total (₹850)
  const withServerAgg = computeCaptainEarningsDashboard({
    captainId: 'cap_p',
    earningsDocs: partialSlice,
    serverAggregates: {
      lifetimeTotalInPaise: 85000,
      lifetimeCount: 18,
      periodTotalInPaise: 5000,
      periodCount: 1,
      completedBookingsCount: 25
    },
    completeness: {
      earningsComplete: false,
      bookingsComplete: false,
      paymentsComplete: false,
      ridesComplete: false
    },
    now
  });
  assert.equal(withServerAgg.totalConfirmedInPaise, 85000);
  assert.equal(withServerAgg.confirmedBookingsCount, 18);
  assert.equal(withServerAgg.completedBookingsCount, 25);
  assert.equal(withServerAgg.isLifetimeExact, true);
  assert.equal(withServerAgg.isPartialSummary, true);
  assert.match(withServerAgg.partialNotice, /method\/period breakdown covers scanned records/i);

  // Case B: Offline / no server aggregates AND incomplete scan -> strictly flagged incomplete
  const offlinePartial = computeCaptainEarningsDashboard({
    captainId: 'cap_p',
    earningsDocs: partialSlice,
    serverAggregates: null,
    completeness: {
      earningsComplete: false,
      bookingsComplete: false,
      paymentsComplete: false,
      ridesComplete: false
    },
    now
  });
  assert.equal(offlinePartial.isLifetimeExact, false);
  assert.equal(offlinePartial.isPartialSummary, true);
  assert.match(offlinePartial.partialNotice, /Unable to verify full lifetime ledger/i);
});
