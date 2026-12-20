<div align="center">

<img src="./public/ridemesh-logo.png" alt="RideMesh — Smart Rides. Better Connections." width="140" />

# RideMesh — Smart Rides. Better Connections.

**Intelligent Corridor Carpooling & Multi-Modal Mobility Platform**  
*Built for Indian Urban Corridors • React 18 + Vite + Bootstrap 5 + Capacitor 8 Android*

[![Capacitor Android](https://img.shields.io/badge/Android-Capacitor%208%20%2B%20Kotlin-0B2B26?style=for-the-badge&logo=android)](https://github.com/Rehanraza009/RideMesh)
[![Leaflet OSM](https://img.shields.io/badge/Maps-Leaflet%20%2B%20OpenStreetMap-235347?style=for-the-badge&logo=openstreetmap)](https://github.com/Rehanraza009/RideMesh)
[![Unit Tests](https://img.shields.io/badge/Node%20Tests-48%2F48%20Passing-163832?style=for-the-badge&logo=node.js)](https://github.com/Rehanraza009/RideMesh)
[![Firebase](https://img.shields.io/badge/Backend-Firebase%20Auth%20%2B%20Firestore%20(Spark)-8EB69B?style=for-the-badge&logo=firebase)](https://github.com/Rehanraza009/RideMesh)

</div>

---

## Overview

**RideMesh** is an intelligent ride-sharing and corridor carpooling platform tailored for Indian urban routes (such as **Greater Noida – Noida – Delhi NCR**). It connects Passengers and Captains through multi-factor route matching, SmartShare cost splitting, optimized pickup hubs, and live OpenStreetMap navigation backed by Firebase Authentication and Cloud Firestore.

The application runs as both a responsive web app and a native-packaged Android APK via **Capacitor 8** (`MainActivity.kt` extends `BridgeActivity`, loading the bundled Vite web build from `android/app/src/main/assets/public/` while managing runtime GPS and audio permissions).

---

## Brand Identity & Design System

- **Official Logo Assets:** `public/ridemesh-logo.png`, `src/assets/ridemesh-logo.png`, and Android adaptive/splash resources under `android/app/src/main/res/`.
- **Forest Green Theme Palette:**
  - Deep Forest (`#051F20`) — Dark surface & splash background
  - Forest Green (`#0B2B26`) — Primary brand accent
  - Dark Emerald (`#163832`) — Cards, headers & dark containers
  - Jade Green (`#235347`) — Primary CTAs & active selections
  - Sage Green (`#8EB69B`) — Secondary highlights & borders
  - Soft Mint (`#DAF1DE`) — Light background & high-contrast mint text
- **Light & Dark Themes:** Persistent theme toggles on both Passenger and Captain Home headers, Bootstrap 5 utilities, `Lucide React` icons, and scoped `.rm-cap-*` styling (`src/styles/captain.css`).

---

## System Architecture

```mermaid
flowchart TD
    subgraph L1["Client & Native Shell"]
        ANDROID["Android App (Capacitor 8 BridgeActivity + Permissions + Adaptive Icons)"]
        UI["React 18 + Vite + Bootstrap 5 (Passenger & Captain Portals)"]
    end

    subgraph L2["Navigation, Localization & State"]
        ROUTER["Role & Verification-Aware Router (src/App.jsx + RideMeshContext.jsx)"]
        I18N["10-Language i18next Localization + RTL Support + Voice Accessibility"]
    end

    subgraph L3["Matching, Booking, Payment & Safety Services"]
        MATCH["Multi-Factor Ride Matching Engine & SmartShare Split"]
        BOOK["Atomic Firestore Booking, Lifecycle & Seat Transaction Service"]
        PAY["Stage C1/C2 Secure Payment, Android UPI Intent & Earnings Ledger"]
        CAP["Captain Rules & Registration Validation (Plate, Capacity & Access State)"]
        GEO["OpenStreetMap Nominatim + OSRM + Canonical Corridor Alignment"]
    end

    subgraph L4["Live Backend (Firebase Spark Plan)"]
        FIREBASE["Firebase Authentication + Cloud Firestore + Hardened Security Rules & Indexes"]
    end

    L1 --> L2
    L2 --> L3
    L3 --> L4
```

---

## Completed Backend & Functional Stages

### Stage A — Live Firebase Authentication, Profiles & Spark-Plan Security
- **Real Firebase Authentication (`src/firebase/auth.js`, `src/services/authService.js`)**: Email/password signup, login, logout, password reset, email verification (`sendEmailVerification`), and session persistence, with silent mock auth fallbacks excluded from production builds.
- **Cloud Firestore Profile & Vehicle Persistence (`src/services/userService.js`, `src/services/captainService.js`)**:
  - UID-scoped Passenger and Captain profiles under `/users/{uid}` with creation/update timestamps and role-switch privilege resets.
  - Personal information editing across Passenger and Captain profiles (`Screen26_Profile.jsx`).
  - Owner-scoped vehicle registration under `/vehicles/{vehicleId}` validating Indian state & BH-series plates (`validateIndianVehiclePlate`) and category passenger seat limits excluding the Captain (`validatePassengerCapacity`).
- **Limited Captain Dashboard Access Until Approved (`captainRules.js`, `Screen22_DriverDashboard.jsx`)**:
  - Pending Captains can access profile, vehicle details, verification status, settings, and help (`Verification Pending` banner).
  - Going online (`isOnline`), publishing rides, accepting bookings, and financial operations remain disabled in both UI and `firestore.rules` until authorized verification completes.
- **Firebase Storage Status (Spark Free Plan)**:
  - Project `ridemesh-8acbe` operates on the **Spark Free Plan** (`isStorageEnabled` disabled cleanly unless explicitly configured on a paid plan).
  - Selected DL, RC, Insurance, and photo files undergo client file-type, size, and dimension validation without simulating fake uploads or storing sensitive documents/Base64 blobs in Firestore.

> **Important Distinction — Test Captain Approval vs. Genuine Document Verification:**  
> During Stage A/B development and QA, synthetic emulator accounts (`scripts/emulatorApproveCaptain.mjs --both`) or manual test Captain approvals in Firebase Console are used strictly to test approved Captain workflows (`Go Online`, ride creation, booking acceptance). Test approval is **not** genuine identity, DL, RC, Insurance, or government RTO/Parivahan verification. Production Captain verification remains locked (`isAdmin()` claim required in `firestore.rules`) and must only be granted after authorized review of authentic documents.

### Stage B — Real-Time Ride Discovery, Matching, Atomic Bookings & Security Rules
- **Real-Time Captain Ride Management (`src/services/rideService.js`, `Screen23_CreateRide.jsx`)**:
  - Approved Captains publish instant (`timingMode: 'now'`) or scheduled rides with corridor coordinates, numeric departure timestamps (`departureTimestampMs`), Distance+Time per-seat fares, and category-bounded seats (`bike <= 1`, `auto <= 3`, `cab <= 4`, `cab_xl <= 7`).
  - Captains can edit scheduled rides and cancel rides cleanly in Firestore, with real-time `onSnapshot` synchronization across Captain and Passenger sessions.
- **Passenger Search, Matching & Corridor Alignment (`src/services/matchingEngine.js`, `src/services/geoUtils.js`, `LocationSearchPanel.jsx`, `Screen8_HomePassenger.jsx`)**:
  - Multi-factor matching filters real Firestore `SCHEDULED` / `CONFIRMED` rides (`availableSeats > 0`) by capacity fit, departure time window (handling `timingMode: 'now'` live epoch timestamps, locale AM/PM strings, and midnight wrap), route corridor proximity (reconciling OSM Nominatim vs canonical corridor pins for known hubs), detour limits, and vehicle category (**Bike**, **Auto**, **Cab Go**, **Cab XL**).
  - Preserves Distance+Time fare calculation (`costCalculator.js`), SmartShare splits, pickup point optimization (`pickupOptimizer.js`), and dev-only (`import.meta.env.DEV`) matching diagnostics.
- **Atomic Booking Lifecycle (`src/services/rideRequestService.js`, `Screen13_ConfirmRequest.jsx`, `Screen14_RequestReceived.jsx`, `Screen15_ActiveRideTracking.jsx`)**:
  - Deterministic request document IDs (`{rideId}_{passengerId}`) prevent duplicate active bookings and self-booking.
  - Booking submission (`sendRequest`) runs inside a Firestore transaction (`firestoreRunTransaction`) using full-document replacement (`tx.set`) so safe rebooking after `CANCELLED` or `DECLINED` strips all stale lifecycle fields (`acceptedAt`, `cancelledAt`, `completedAt`, `declinedAt`, `cancelReason`) while concurrent duplicate races cannot overwrite active (`PENDING` / `ACCEPTED` / `IN_PROGRESS`) or `COMPLETED` bookings.
  - Captain acceptance (`PENDING -> ACCEPTED`) atomically decrements `availableSeats`, increments `occupiedSeats`, and confirms the ride inside a Firestore transaction; cancellation by either Passenger or Captain from `ACCEPTED`/`ARRIVING`/`ARRIVED` atomically restores seats.
  - Authoritative completion tracking in `Screen15_ActiveRideTracking.jsx` binds Passenger completion strictly to Captain-authorized Firestore `COMPLETED` status (`isAuthoritativelyCompleted`), preventing premature Passenger ride completion.
- **Hardened Firestore Rules & Composite Indexes (`firestore.rules`, `firestore.indexes.json`)**:
  - Owner-only `/users/{uid}` and `/vehicles/{vehicleId}`, public-PII stripping (`isSafePublicRideData`) on `/rides/{rideId}`, category capacity ceilings (`maxSeatsForCategory`), rule-level `get()`/`getAfter()` atomic seat allocation/restoration verification on both `/rides` and `/rideRequests`, and read-only protection on `/transactions`, `/earnings`, and `/notifications`.
  - Four deployed composite indexes (`rides` by `driverId`/`createdAt`, `rides` by `status`/`vehicleCategory`/`createdAt`, `rideRequests` by `driverId`/`status`/`createdAt`, `rideRequests` by `passengerId`/`createdAt`).

### Stage C1 — Secure Payment Foundation (Spark Free Plan)
- **Canonical 1:1 Payment Architecture (`src/services/paymentRules.js`, `src/services/paymentService.js`)**:
  - One canonical `/payments/{bookingId}` document per completed booking using integer paise (`amountInPaise`, currency `INR`) computed strictly from the authoritative booking fare—never trusting client-supplied UI amounts.
  - Controlled payment lifecycle FSM (`PENDING -> PROCESSING -> AWAITING_CONFIRMATION -> PAID / FAILED / CANCELLED`), supporting `CASH` and `DIRECT_UPI` in production while keeping `RAZORPAY_TEST` disabled by default (`VITE_ENABLE_RAZORPAY_TEST=false`).
  - Simulated or test payments are strictly isolated from genuine Captain earnings (`countsTowardActualEarnings`, `isSimulated`).
- **Firestore Payment & Earnings Security (`firestore.rules`, `firestore.indexes.json`)**:
  - Immutable core payment attributes (`paymentId`, `bookingId`, `rideId`, `passengerId`, `captainId`, `amountInPaise`, `currency`, `environment`, `createdAt`).
  - Passengers cannot alter fares, hijack `verificationType`, or mark payments `PAID`.
  - Atomic payment confirmation paired with `/earnings/{bookingId}` creation verified together at rule level via `get()` and `getAfter()`, preventing duplicate confirmations, earnings inflation, and premature settlements before `rideRequests/{bookingId}.status == 'COMPLETED'`.
  - Seven total composite indexes configured in `firestore.indexes.json` (adding `payments` by `passengerId`/`createdAt`, `payments` by `captainId`/`createdAt`, and `earnings` by `driverId`/`confirmedAt`).

### Stage C2 — Passenger & Captain Payment Integration & Ride Lifecycle Regression Fixes
- **Passenger Ride Settlement (`src/components/screens/Screen30_Payment.jsx`)**:
  - Connects completed bookings directly to live Firestore `/payments/{bookingId}` updates with authoritative INR display (`formatInrFromPaise`), deduplicated completed-ride selector chips, short readable `#...` booking references, consolidated error banners, and responsive scrolling/safe-area spacing.
  - Supports **Cash** (`AWAITING_CONFIRMATION` once handed over) and **Direct UPI** (deep-link launch with retry, safe cancellation recovery, and `"Switch to Cash"` pre-settlement method switching while `PENDING`/`FAILED`, locked once `AWAITING_CONFIRMATION` or `PAID`).
- **Private Captain UPI Settings & Android UPI Launcher (`Screen26_Profile.jsx`, `src/services/upiLauncher.js`, `MainActivity.kt`, `AndroidManifest.xml`)**:
  - Verified Captains configure their personal UPI VPA (`UPI_ID_REGEX`) in Captain-owned private payment settings without exposing UPI IDs in public ride listings.
  - Native Capacitor `UpiLauncherPlugin` (`MainActivity.kt`) declares `<data android:scheme="upi" />` + major Indian UPI packages in `AndroidManifest.xml`, queries installed UPI handlers cleanly without requiring `CATEGORY_BROWSABLE`, binds `launchedUpiId` and `launchedAmountInPaise`, and uses `Intent.createChooser` fallback when needed.
  - Returning from an external UPI app **never** auto-marks payment `PAID`; the payment stays pending/awaiting verification until confirmed.
- **Captain Payment Confirmation & Live Earnings (`src/components/captain/CaptainPaymentConfirmationList.jsx`, `src/services/earningsService.js`, `Screen22_DriverDashboard.jsx`)**:
  - Approved Captains review completed unpaid bookings in real time and explicitly acknowledge actual receipt (or reject non-receipt), atomically settling `/payments/{bookingId}` and `/earnings/{bookingId}` and refreshing live earnings totals.
- **Active Ride Tracking & Lifecycle Regression Fixes (`GoogleMapView.jsx`, `Screen15_ActiveRideTracking.jsx`, `Screen14_RequestReceived.jsx`, `Screen19_RideCompleted.jsx`, `AndroidStatusBar.jsx`, `rideRequestService.js`, `geoUtils.js`)**:
  - Preserved manual pinch-to-zoom and panning on Leaflet/OpenStreetMap without continuous `fitBounds`/`setView` resets and moved map zoom controls (`controlsTopOffset={82}`) clear of the floating header.
  - Resolved corridor hubs (`Jamia Millia Islamia`, `Okhla Vihar Metro`, `Kalindi Kunj`) cleanly and separated Passenger-specific `from`/`pickupPoint`/`destination`/`coords` from `captainFrom`/`captainTo` across tracking, payment settlement, and ride completion receipts.
  - Fixed sequential Captain lifecycle transitions (`ARRIVING -> ARRIVED -> IN_PROGRESS -> COMPLETED`) without missing composite indexes, synced Captain UI strictly to Firestore status, surfaced lifecycle errors cleanly, and suppressed the simulated `9:41` status bar on native Android (`Capacitor.isNativePlatform()`).

> **Important Payment Verification Notice:**  
> **Cash and Direct UPI settlements rely exclusively on manual Captain confirmation (`CAPTAIN_MANUAL_CONFIRMATION`)** after the Captain verifies receipt of cash or incoming funds in their own UPI/bank app. They are **not** bank-verified or payment-gateway-verified settlements; returning from a UPI intent never marks a booking `PAID`, and Razorpay/server-verified gateway webhooks remain disabled while Firebase runs on the Spark Free Plan.

---

## Verification & Test Summary

- **Node Unit & Service Tests (`npm test`):** **48 / 48 passing** across 7 suites (`test/matching.test.js`, `test/captainStage1.test.js`, `test/paymentC1.test.js`, `test/paymentC2.test.js`, `test/liveBugsRegression.test.js`), covering matching, Indian plate & capacity validation, integer-paise payment rules, UPI URI encoding & method switching, Captain earnings deduplication, Leaflet zoom preservation, Passenger pickup isolation, sequential lifecycle guards, Android UPI detection, settlement UI fixes, and native status bar handling.
- **Firebase Auth & Firestore Emulator Security Suite (`node test/firestoreRules.verify.mjs`):** **22 / 22 checks passing**, verifying unauthenticated denial, role-switch/verification tamper prevention, concurrent seat reservation/restoration, Stage C1/C2 payment immutability, fare/UPI destination tampering denial, Passenger self-confirmation prevention, method-switch locking during `AWAITING_CONFIRMATION`, atomic payment+earnings confirmation, recovery across re-login, and `Jamia Millia Islamia` pickup + sequential Captain lifecycle enforcement.
- **Physical-Device & Runtime Verification (`ridemesh-8acbe`):** **21 / 21 physical-device regression checks passed** (and **11 / 11 Stage A/B live device checks**), plus headless Chrome CDP runtime smoke verification with `fatalEvents: 0`.
- **Production Bundle & Android Build Hygiene:** `npm run build` confirmed `PROD_EMULATOR_URL_HITS=0`, and `.\gradlew.bat assembleDebug testDebugUnitTest --no-daemon` compiled `MainActivity.kt` and built the live-Firebase APK cleanly.

---

## Project Structure

```text
RideMesh/
├── android/                                          # Capacitor 8 Android shell + Gradle project
│   └── app/src/main/
│       ├── AndroidManifest.xml                       # GPS, audio & Android 11+ UPI scheme/package <queries>
│       ├── java/com/ridemesh/app/MainActivity.kt     # BridgeActivity + UpiLauncherPlugin + permissions
│       └── assets/public/                            # Synced Vite production bundle (git-ignored)
├── public/ridemesh-logo.png                          # Public web logo & favicon
├── scripts/
│   └── emulatorApproveCaptain.mjs                    # Emulator-only synthetic Captain/Passenger seeder
├── src/
│   ├── assets/                                       # RideMesh logo & Passenger vehicle category icons
│   │   └── vehicles/                                 # bike.jpg, auto.png, car-go.png, car-xl.png
│   ├── components/
│   │   ├── captain/                                  # Captain headers, vehicle SVGs & payment confirmations
│   │   ├── common/                                   # Bottom nav, Leaflet OSM map, Logo, AndroidStatusBar
│   │   ├── passenger/                                # Location search, trip, vehicle & SmartShare UI
│   │   └── screens/
│   │       ├── captain/                              # Stage 1 Captain onboarding & verification screens
│   │       └── Screen1..Screen30                     # Splash, Auth, Tracking, Settlement & Captain views
│   ├── context/RideMeshContext.jsx                   # Shared auth, realtime listeners, trip & routing state
│   ├── firebase/                                     # Firebase config, Auth, Firestore helpers & Storage guard
│   ├── i18n/                                         # 10-language i18next translations & config
│   ├── services/                                     # Matching, geo, paymentRules, payment, earnings, UPI & booking
│   ├── styles/captain.css                            # Scoped Forest Green styles for Captain UI
│   ├── App.jsx                                       # Main router & role/auth guards
│   └── main.jsx                                      # Vite + Bootstrap + i18n bootstrap
├── test/
│   ├── matching.test.js                              # Matching, cost, pickup, lifecycle & Stage B unit tests
│   ├── captainStage1.test.js                         # Indian plate, capacity & verification routing tests
│   ├── paymentC1.test.js                             # Stage C1 integer-paise payment & earnings ledger tests
│   ├── paymentC2.test.js                             # Stage C2 Direct UPI, switching & regression unit tests
│   ├── liveBugsRegression.test.js                    # Active ride tracking, route, UPI & UI regression tests
│   └── firestoreRules.verify.mjs                     # 22-check Firebase Auth & Firestore Emulator security suite
├── .env.emulator                                     # Non-secret emulator mode flags for isolated test builds
├── .env.example                                      # Environment variable template (zero credentials)
├── firestore.rules                                   # Production Stage A/B/C1/C2 Firestore security rules
├── firestore.indexes.json                            # Production composite indexes (rides, requests, payments, earnings)
├── storage.rules                                     # Owner-scoped Storage rules (for future Blaze activation)
├── firebase.json                                     # Firebase rules, indexes & emulator port config
├── capacitor.config.json
├── package.json
└── vite.config.js
```

---

## Getting Started

### 1. Prerequisites
- **Node.js 18+** and **npm 9+**
- **JDK 21** and **Android SDK / Android Studio** (for Android builds)
- **Firebase CLI** (optional, for running Firebase Emulator security tests locally)

### 2. Run Locally (Web)
```bash
git clone https://github.com/Rehanraza009/RideMesh.git
cd RideMesh
npm install
npm run dev
```

Preview the production bundle locally with:
```bash
npm run preview
```

### 3. Run Automated Tests & Security Verification
```bash
# Unit, payment & regression tests (48/48)
npm test

# Firebase Auth + Firestore Emulator security suite (22/22)
# Requires local Firestore emulator on 127.0.0.1:8080 and Auth emulator on 127.0.0.1:9099
node test/firestoreRules.verify.mjs
```

### 4. Sync & Build Android APK (Live Firebase)
```powershell
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug testDebugUnitTest --no-daemon
```
The live-Firebase debug APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`.

### 5. Firebase Environment Configuration
Copy `.env.example` to `.env` and populate your Firebase project (`ridemesh-8acbe`) keys locally (`.env` and `google-services.json` are git-ignored):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID`

*(Keep `VITE_FIREBASE_STORAGE_ENABLED=false` while on the Spark Free Plan.)*

---

## License

Developed for the Indian Urban Mobility Ecosystem.
