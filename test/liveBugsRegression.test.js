import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  resolveCoordinates,
  calculateRouteSummary,
  CORRIDOR_LOCATIONS
} from '../src/services/geoUtils.js';
import { optimizePickupPoints } from '../src/services/pickupOptimizer.js';
import { runRideMatching } from '../src/services/matchingEngine.js';

const readSrc = (relPath) => fs.readFileSync(path.resolve(relPath), 'utf8');

test('Issue 1 regression: GoogleMapView preserves manual zoom/pan, touchZoom, and non-overlapping controls', () => {
  const mapSrc = readSrc('src/components/common/GoogleMapView.jsx');
  assert.match(mapSrc, /touchZoom:\s*true/);
  assert.match(mapSrc, /dragging:\s*true/);
  assert.match(mapSrc, /touchAction:\s*'none'/);
  assert.match(mapSrc, /controlsTopOffset\s*=\s*10/);
  assert.match(mapSrc, /userInteractedRef/);
  assert.match(mapSrc, /lastRouteFitKeyRef/);
  assert.match(mapSrc, /stopPropagation/);

  const trackingSrc = readSrc('src/components/screens/Screen15_ActiveRideTracking.jsx');
  assert.match(trackingSrc, /controlsTopOffset=\{82\}/);
  assert.match(trackingSrc, /touchAction:\s*'pan-y'/);
});

test('Issue 2 regression: Jamia Millia Islamia resolves accurately and is never replaced by Galgotias University', async () => {
  const jamiaCoords = resolveCoordinates('Jamia Millia Islamia');
  assert.equal(jamiaCoords.lat, CORRIDOR_LOCATIONS.JAMIA_MILLIA_ISLAMIA.lat);
  assert.equal(jamiaCoords.lng, CORRIDOR_LOCATIONS.JAMIA_MILLIA_ISLAMIA.lng);
  assert.notEqual(jamiaCoords.lat, CORRIDOR_LOCATIONS.GALGOTIAS_UNIVERSITY.lat);
  assert.notEqual(jamiaCoords.lat, CORRIDOR_LOCATIONS.PARI_CHOWK.lat);

  const summary = calculateRouteSummary('Jamia Millia Islamia', 'Botanical Garden Metro Station');
  assert.equal(summary.isValid, true);
  assert.ok(summary.distanceKm > 3 && summary.distanceKm < 15);

  const pickups = optimizePickupPoints(
    { name: 'Jamia Millia Islamia', lat: jamiaCoords.lat, lng: jamiaCoords.lng },
    { from: 'Galgotias University', to: 'Botanical Garden Metro Station' }
  );
  assert.equal(pickups[0].name, 'Jamia Millia Islamia');
  assert.equal(pickups[0].lat, jamiaCoords.lat);
  assert.equal(pickups[0].lng, jamiaCoords.lng);

  // Matching permits Jamia Millia Islamia pickup along compatible Okhla/Jamia -> Botanical Garden corridor
  const driverOffers = [
    {
      id: 'ride_jamia_corridor_1',
      driverId: 'cap_1',
      driverName: 'Verified Captain',
      from: 'Okhla Vihar Metro',
      to: 'Botanical Garden Metro Station',
      vehicleCategory: 'bike',
      vehicle: 'Honda Splendor',
      availableSeats: 1,
      timingMode: 'now',
      departureTimestampMs: Date.now(),
      status: 'SCHEDULED'
    }
  ];
  const matchRes = await runRideMatching(
    {
      from: 'Jamia Millia Islamia',
      to: 'Botanical Garden Metro Station',
      fromCoords: jamiaCoords,
      toCoords: resolveCoordinates('Botanical Garden Metro Station'),
      vehicleCategory: 'bike',
      searchTimestampMs: Date.now(),
      passengers: 1
    },
    driverOffers
  );
  assert.equal(matchRes.feasibleMatches.length, 1);

  const trackingSrc = readSrc('src/components/screens/Screen15_ActiveRideTracking.jsx');
  assert.equal(/Pickup:\s*Galgotias University/.test(trackingSrc), false);
  assert.equal(/Drop:\s*Noida Sector 62/.test(trackingSrc), false);
  assert.match(trackingSrc, /trackingFromLocation/);
  assert.match(trackingSrc, /trackingPickupLabel/);

  const reqSvcSrc = readSrc('src/services/rideRequestService.js');
  assert.match(reqSvcSrc, /captainFrom:\s*rideDoc\.from/);
  assert.match(reqSvcSrc, /fromCoords:\s*normalizeCoords/);
});

test('Issue 3 regression: Captain lifecycle enforces sequential transitions and avoids missing composite index', () => {
  const reqSvcSrc = readSrc('src/services/rideRequestService.js');
  // Must query rideRequests by single indexed driverId rather than unindexed (rideId + driverId)
  assert.equal(/field:\s*'rideId'[\s\S]{0,80}field:\s*'driverId'/.test(reqSvcSrc), false);
  assert.match(reqSvcSrc, /ARRIVED:\s*\['SCHEDULED',\s*'CONFIRMED',\s*'ACCEPTED',\s*'ARRIVING'\]/);
  assert.match(reqSvcSrc, /IN_PROGRESS:\s*\['ARRIVED'\]/);
  assert.match(reqSvcSrc, /COMPLETED:\s*\['IN_PROGRESS'\]/);

  const screen14Src = readSrc('src/components/screens/Screen14_RequestReceived.jsx');
  assert.equal(/nextStatus:\s*REQUEST_STATUS\.IN_PROGRESS/.test(screen14Src), false);
  assert.match(screen14Src, /nextStatus:\s*REQUEST_STATUS\.ARRIVING/);

  const trackingSrc = readSrc('src/components/screens/Screen15_ActiveRideTracking.jsx');
  assert.match(trackingSrc, /authoritativeDriverStatus === REQUEST_STATUS\.ARRIVED/);
  assert.match(trackingSrc, /disabled=\{!isDriverRideStarted \|\| isDriverRideCompleted \|\| lifecycleBusy\}/);
  assert.match(trackingSrc, /isDriverRideStarted \? 'Ride Started' : 'Start Ride'/);
});

test('Issue 4 regression: Native Android UPI detection declares scheme visibility and drops forcing BROWSABLE', () => {
  const manifestSrc = readSrc('android/app/src/main/AndroidManifest.xml');
  assert.match(manifestSrc, /<data android:scheme="upi"\s*\/>/);
  assert.match(manifestSrc, /com\.google\.android\.apps\.nbu\.paisa\.user/);
  assert.match(manifestSrc, /com\.phonepe\.app/);
  assert.match(manifestSrc, /net\.one97\.paytm/);
  assert.match(manifestSrc, /in\.org\.npci\.upiapp/);

  const mainKtSrc = readSrc('android/app/src/main/java/com/ridemesh/app/MainActivity.kt');
  assert.match(mainKtSrc, /@CapacitorPlugin\(name = "UpiLauncher"\)/);
  assert.match(mainKtSrc, /registerPlugin\(UpiLauncherPlugin::class\.java\)/);
  assert.equal(/CATEGORY_BROWSABLE/.test(mainKtSrc), false);
  assert.match(mainKtSrc, /queryIntentActivities/);
  assert.match(mainKtSrc, /fun getInstalledUpiApps/);

  const launcherSrc = readSrc('src/services/upiLauncher.js');
  assert.match(launcherSrc, /export async function getInstalledUpiApps/);
  assert.match(launcherSrc, /fallbackUsed:\s*Boolean\(res\?\.fallbackUsed\)/);
});

test('Issue 5 regression: Ride Settlement deduplicates chips, shortens booking ref, consolidates errors, and provides Switch to Cash', () => {
  const paySrc = readSrc('src/components/screens/Screen30_Payment.jsx');
  assert.match(paySrc, /seenIds\.has\(item\.id\)/);
  assert.match(paySrc, /Booking Ref:\s*#\{formatShortBookingRef\(resolvedBookingId\)\}/);
  assert.match(paySrc, /consolidatedErrorText/);
  assert.match(paySrc, /handleSwitchToCashAction/);
  assert.match(paySrc, /Switch to Cash/);
  assert.match(paySrc, /minHeight:\s*0,\s*overflowY:\s*'auto'/);
});

test('Issue 6 regression: Active Ride Tracking omits simulated status bar and AndroidStatusBar hides 9:41 on native Android', () => {
  const statusBarSrc = readSrc('src/components/common/AndroidStatusBar.jsx');
  assert.match(statusBarSrc, /Capacitor\?\.isNativePlatform\?\.\(\)/);
  assert.match(statusBarSrc, /env\(safe-area-inset-top,\s*0px\)/);

  const trackingSrc = readSrc('src/components/screens/Screen15_ActiveRideTracking.jsx');
  assert.equal(/<AndroidStatusBar/.test(trackingSrc), false);
  assert.match(trackingSrc, /calc\(12px \+ env\(safe-area-inset-top, 0px\)\)/);
});
