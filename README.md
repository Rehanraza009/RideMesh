<div align="center">

<img src="./public/ridemesh-logo.png" alt="RideMesh — Smart Rides. Better Connections." width="136" />

# RideMesh — Smart Rides. Better Connections.

**Intelligent Corridor Carpooling & Multi-Modal Urban Mobility Platform**  
*Built for Indian Urban Corridors (`Greater Noida – Noida – Delhi NCR`) • React 18 + Vite + Bootstrap 5 + Capacitor 8 Android*

<p>
  <a href="#features--experience">Features</a> •
  <a href="#multi-modal-fleet">Fleet</a> •
  <a href="#system-architecture">Architecture</a> •
  <a href="#stage-roadmap--technical-deep-dives">Stages A–D1</a> •
  <a href="#verification--test-scorecard">Verification</a> •
  <a href="#getting-started">Getting Started</a>
</p>

[![Release](https://img.shields.io/badge/Checkpoint-v0.4.0--stage--d1-051F20?style=for-the-badge&logo=github)](https://github.com/Rehanraza009/RideMesh/releases/tag/v0.4.0-stage-d1)
[![Capacitor Android](https://img.shields.io/badge/Android-Capacitor%208%20%2B%20Kotlin-0B2B26?style=for-the-badge&logo=android)](https://github.com/Rehanraza009/RideMesh)
[![Leaflet OSM](https://img.shields.io/badge/Maps-Leaflet%20%2B%20OpenStreetMap-235347?style=for-the-badge&logo=openstreetmap)](https://github.com/Rehanraza009/RideMesh)
[![Unit Tests](https://img.shields.io/badge/Node%20Tests-79%2F79%20Passing-163832?style=for-the-badge&logo=node.js)](https://github.com/Rehanraza009/RideMesh)
[![Security Rules](https://img.shields.io/badge/Emulator%20Rules-29%2F29%20Passing-235347?style=for-the-badge&logo=firebase)](https://github.com/Rehanraza009/RideMesh)
[![Physical QA](https://img.shields.io/badge/Device%20QA-45%2F45%20Passing-8EB69B?style=for-the-badge&logo=androidstudio)](https://github.com/Rehanraza009/RideMesh)

</div>

---

## Overview

**RideMesh** is a corridor-first ride-sharing and carpooling application designed for Indian urban mobility routes (such as **Greater Noida – Noida – Delhi NCR**). It connects **Passengers** and **Captains** through multi-factor corridor matching, **SmartShare** seat splitting, optimized pickup hubs, live **OpenStreetMap + Leaflet** navigation, hosted dynamic **4-digit OTP boarding verification**, and integer-paise payment ledgers backed by **Firebase Authentication**, **Cloud Firestore**, and an isolated **Render Free OTP Backend**.

RideMesh ships as both a responsive React web app and a native **Capacitor 8 Android** build (`MainActivity.kt` extends `BridgeActivity`, loading the bundled Vite web build from `android/app/src/main/assets/public/` while handling runtime permissions, native UPI intents, SAF PDF export, and `FileProvider` sharing).

> [!NOTE]
> **Current Milestone Scope:** `v0.4.0-stage-d1` is an evaluated **Stage D1 QA release** operating strictly on the **Firebase Spark Free Plan** + **Render Free Web Service**, and is not yet a full commercial production launch. See [Verification & Remaining Limitations](#remaining-limitations) for exact scope boundaries.

---

## Features & Experience

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./public/assets/images/onboarding_ai_map.jpg" alt="Corridor Route Matching" width="100%" /><br />
      <b>Intelligent Route Matching</b><br />
      <sub>Multi-factor corridor proximity, detour limits, hub reconciliation & Distance+Time fare calculation</sub>
    </td>
    <td align="center" width="33%">
      <img src="./public/assets/images/onboarding_commuters.jpg" alt="SmartShare Carpooling" width="100%" /><br />
      <b>SmartShare Carpooling</b><br />
      <sub>Atomic seat allocation, shared-ride tracking isolation & Captain seat capacity ceilings</sub>
    </td>
    <td align="center" width="33%">
      <img src="./public/assets/images/onboarding_live_tracking.jpg" alt="Live GPS & Hosted OTP" width="100%" /><br />
      <b>Live GPS & Cryptographic OTP</b><br />
      <sub>Quota-aware foreground GPS tracking, live vehicle markers & hosted HKDF/AES-GCM 4-digit OTP</sub>
    </td>
  </tr>
</table>

### Passenger vs. Captain Dual-Portal Matrix

| Area | Passenger Experience | Captain Experience |
| :--- | :--- | :--- |
| **Discovery & Trips** | Instant pickup/drop search, canonical corridor pin alignment, live vehicle selection & SmartShare splits | Instant (`now`) & scheduled ride publishing, editable schedules & seat availability management |
| **Navigation & GPS** | Real-time Captain tracking marker, throttled OSRM route, pickup distance/ETA & freshness states | Adaptive foreground GPS publishing (`15 s` moving / `60 s` stationary heartbeat) & shared-ride isolation |
| **Boarding Security** | Displays dynamic booking-bound 4-digit OTP with refresh/replacement cooldown controls | Verifies Passenger OTP against hosted `/api/otp/verify` before ride transitions to `IN_PROGRESS` |
| **Payments & Receipts** | Cash handover, native Direct UPI intent launcher, offline-safe settlement recovery & A4 PDF receipts | Private UPI VPA settings, explicit payment receipt confirmations & real-time IST Earnings Dashboard |
| **Accessibility & UI** | 10-language `i18next` localization, RTL support, voice cues & Light/Dark theme switcher | Onboarding gate (`Verification Pending` limited access), Light/Dark theme & scoped Forest Green UI |

---

## Multi-Modal Fleet

All four category icons are integrated from `src/assets/vehicles/` and enforced by category passenger seat limits (`maxSeatsForCategory`, excluding the Captain seat) in both client validation and `firestore.rules`:

<table>
  <tr>
    <td align="center" width="25%">
      <img src="./src/assets/vehicles/bike.jpg" alt="Bike" width="96" /><br />
      <b>Bike</b><br />
      <sub>Max <b>1</b> Passenger Seat</sub>
    </td>
    <td align="center" width="25%">
      <img src="./src/assets/vehicles/auto.png" alt="Auto" width="96" /><br />
      <b>Auto</b><br />
      <sub>Max <b>3</b> Passenger Seats</sub>
    </td>
    <td align="center" width="25%">
      <img src="./src/assets/vehicles/car-go.png" alt="Cab Go" width="96" /><br />
      <b>Cab Go</b><br />
      <sub>Max <b>4</b> Passenger Seats</sub>
    </td>
    <td align="center" width="25%">
      <img src="./src/assets/vehicles/car-xl.png" alt="Cab XL" width="96" /><br />
      <b>Cab XL</b><br />
      <sub>Max <b>7</b> Passenger Seats</sub>
    </td>
  </tr>
</table>

---

## Brand Identity & Design System

Official branding assets live in `public/ridemesh-logo.png`, `src/assets/ridemesh-logo.png`, and `android/app/src/main/res/`, styled with Bootstrap 5 utilities, `Lucide React` icons, persistent Light/Dark toggles on both Home screens, and scoped `.rm-cap-*` Captain CSS (`src/styles/captain.css`).

| Token Role | Color Name | Hex Code | Usage in App |
| :--- | :--- | :--- | :--- |
| Dark Surface | **Deep Forest** | `#051F20` | Dark theme background & splash surface |
| Primary Brand | **Forest Green** | `#0B2B26` | Primary brand accent & dark headers |
| Dark Containers | **Dark Emerald** | `#163832` | Cards, elevated containers & dark navigation |
| Interactive Primary | **Jade Green** | `#235347` | Primary buttons, CTAs & active selections |
| Highlights | **Sage Green** | `#8EB69B` | Secondary highlights, subtle borders & badges |
| Light Surface | **Soft Mint** | `#DAF1DE` | Light theme surface & high-contrast mint text |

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
        PAY["Stage C1-C6 Payments, Earnings, Digital Receipts & Isolated Razorpay Test"]
        TRACK["Stage D1 Foreground GPS Tracking, Quota Policy & Live Vehicle Markers"]
        OTP_CLIENT["Stage D1 Hosted Dynamic 4-Digit OTP Client (Cold-Start Retries)"]
        CAP["Captain Rules & Registration Validation (Plate, Capacity & Access State)"]
        GEO["OpenStreetMap Nominatim + OSRM + Canonical Corridor Alignment"]
    end

    subgraph L4["Backend Services (Firebase Spark Plan + Hosted OTP & Local Test Backends)"]
        FIREBASE["Firebase Authentication + Cloud Firestore + Hardened Security Rules & Indexes"]
        OTP_BE["Render Free OTP Backend (/api/otp/* — Crypto randomInt + HMAC-SHA256 + AES-256-GCM)"]
        RZP_BE["Node.js/Express Razorpay Test Backend (Local QA Only — Disabled by Default)"]
    end

    L1 --> L2
    L2 --> L3
    L3 --> L4
    TRACK --> FIREBASE
    OTP_CLIENT --> OTP_BE
    OTP_BE --> FIREBASE
    PAY --> RZP_BE
```

---

## Stage Roadmap & Technical Deep-Dives

| Stage | Milestone Summary | Key Modules & Guarantees |
| :--- | :--- | :--- |
| **Stage A** | Live Firebase Auth, Profiles & Spark-Plan Security | UID-scoped `/users/{uid}`, Indian/BH plate validation, Limited Captain access (`Verification Pending`), storage disabled cleanly on Spark |
| **Stage B** | Real-Time Discovery, Matching & Atomic Bookings | Instant/scheduled rides, corridor alignment, deterministic booking IDs (`{rideId}_{passengerId}`), transactional seat updates, composite indexes |
| **Stage C1** | Secure 1:1 Payment & Earnings Ledger | Integer-paise `INR` amounts (`payments/{bookingId}` + `earnings/{bookingId}`), immutable core fields, rule-level `getAfter()` atomic checks |
| **Stage C2** | Passenger & Captain Payments + Tracking Fixes | Cash & native Android Direct UPI launcher, retry/Cash recovery, private Captain UPI VPAs, Leaflet zoom/pan & Jamia/Galgotias pickup fixes |
| **Stage C3** | Real-Time Captain Earnings Dashboard | IST day/week/month/custom analytics, `getAggregateFromServer`, bounded listeners + cached cursor backfills (`5,000` cap), explicit partial notices |
| **Stage C4** | Transaction History & Local A4 PDF Receipts | Search/filters/cursor pagination, participant-gated receipts (`RM-RCP-...`), local `jsPDF` generation, Android SAF `ACTION_CREATE_DOCUMENT` + `FileProvider` share |
| **Stage C5** | Isolated Razorpay Test Mode (`QA Only`) | Disabled by default (`VITE_ENABLE_RAZORPAY_TEST=false`), server-verified `rzp_test_*` orders in isolated `testPayments`, watermarked receipts, local ADB-reverse QA |
| **Stage C6** | Payment Regression, Concurrency & UI Hardening | Synchronous `useRef` double-tap locks, pre-retry `syncPaymentStatus`, `15 s` request timeouts, verify-vs-cancel race locks, Dark Mode contrast |
| **Stage D1** | **Foreground GPS Tracking & Hosted Dynamic OTP** | Quota-throttled foreground GPS, shared-ride isolation, custom vehicle markers, hosted **Render Free** `/api/otp/*` service with HKDF/HMAC/AES-256-GCM & lockouts |

### Payment & Verification Security Matrix

| Method | Collection | Environment | Confirmation Authority | Production Earnings Impact |
| :--- | :--- | :--- | :--- | :--- |
| **Cash (`CASH`)** | `/payments/{bookingId}` | Production (Spark) | Manual Captain Confirmation (`UNVERIFIED_MANUAL`) | Creates `/earnings/{bookingId}` atomically |
| **Direct UPI (`DIRECT_UPI`)** | `/payments/{bookingId}` | Production (Spark) | Manual Captain Confirmation after bank/UPI app check | Creates `/earnings/{bookingId}` atomically |
| **Razorpay Test (`RAZORPAY_TEST`)** | `/testPayments/{bookingId}` | Local Sandbox QA Only | Local Node server + Razorpay Test API (`GATEWAY_TEST_SERVER_VERIFIED`) | **Isolated** — never writes `/payments` or `/earnings` |

> [!IMPORTANT]
> **Test Captain Approval vs. Genuine Document Verification:**  
> During Stage A–D1 development and QA, synthetic emulator accounts (`scripts/emulatorApproveCaptain.mjs --both`) or manual test Captain approvals in Firebase Console are used strictly to test approved Captain workflows (`Go Online`, ride creation, booking acceptance). Test approval is **not** genuine identity, DL, RC, Insurance, or government RTO/Parivahan verification. Production Captain verification remains locked (`isAdmin()` claim required in `firestore.rules`) and must only be granted after authorized review of authentic documents.

> [!WARNING]
> **Manual Cash & Direct UPI Confirmation Notice:**  
> **Cash and Direct UPI settlements—and the resulting Captain Earnings Dashboard totals, Transaction History statuses, and Digital Ride Receipts (`CAPTAIN_MANUAL_CONFIRMATION`)—rely exclusively on manual Captain confirmation** after the Captain checks receipt of cash or funds in their own UPI/bank app. **Manually confirmed payments and earnings are not independently bank-verified or gateway-verified**, returning from a UPI intent never marks a booking `PAID`, Digital Receipts are informational proof of RideMesh booking settlement (not a GST tax invoice), and live real-money payment webhooks remain disabled on the Spark Free Plan.

<details>
<summary><b>Stage A — Live Firebase Authentication, Profiles & Spark-Plan Security</b> (click to expand)</summary>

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

</details>

<details>
<summary><b>Stage B — Real-Time Ride Discovery, Matching, Atomic Bookings & Security Rules</b> (click to expand)</summary>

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
  - Four deployed booking/ride composite indexes (`rides` by `driverId`/`createdAt`, `rides` by `status`/`vehicleCategory`/`createdAt`, `rideRequests` by `driverId`/`status`/`createdAt`, `rideRequests` by `passengerId`/`createdAt`).

</details>

<details>
<summary><b>Stage C1 & C2 — Secure Payment Foundation, Native UPI & Tracking Regression Fixes</b> (click to expand)</summary>

- **Canonical 1:1 Payment Architecture (`src/services/paymentRules.js`, `src/services/paymentService.js`)**:
  - One canonical `/payments/{bookingId}` document per completed booking using integer paise (`amountInPaise`, currency `INR`) computed strictly from the authoritative booking fare—never trusting client-supplied UI amounts.
  - Controlled payment lifecycle FSM (`PENDING -> PROCESSING -> AWAITING_CONFIRMATION -> PAID / FAILED / CANCELLED`), supporting `CASH` and `DIRECT_UPI` in production while keeping `RAZORPAY_TEST` disabled by default (`VITE_ENABLE_RAZORPAY_TEST=false`).
  - Immutable core payment attributes enforced in `firestore.rules` alongside rule-level `get()`/`getAfter()` validation tying `/payments/{bookingId}` confirmation atomically to `/earnings/{bookingId}` creation after `COMPLETED` booking status.
  - Seven total composite indexes configured in `firestore.indexes.json` (adding `payments` by `passengerId`/`createdAt`, `payments` by `captainId`/`createdAt`, and `earnings` by `driverId`/`confirmedAt`).
- **Passenger Ride Settlement (`src/components/screens/Screen30_Payment.jsx`)**:
  - Live Firestore `/payments/{bookingId}` updates with authoritative INR formatting (`formatInrFromPaise`), deduplicated completed-ride selector chips, short `#...` booking references, Cash handover, and Direct UPI intent launch with retry, cancellation recovery, and `"Switch to Cash"` pre-settlement switching (`PENDING`/`FAILED`, locked once `AWAITING_CONFIRMATION` or `PAID`).
- **Private Captain UPI Settings & Android UPI Launcher (`Screen26_Profile.jsx`, `src/services/upiLauncher.js`, `MainActivity.kt`, `AndroidManifest.xml`)**:
  - Verified Captains store personal UPI VPAs (`UPI_ID_REGEX`) in Captain-owned private settings without leaking UPI IDs in public ride listings.
  - Native Capacitor `UpiLauncherPlugin` (`MainActivity.kt`) declares `<data android:scheme="upi" />` + major Indian UPI packages in `AndroidManifest.xml`, queries handlers without forcing `CATEGORY_BROWSABLE`, binds `launchedUpiId` + `launchedAmountInPaise`, and falls back to `Intent.createChooser` when needed; returning from an external UPI app never auto-marks payment `PAID`.
- **Captain Confirmation & Lifecycle Regression Fixes (`CaptainPaymentConfirmationList.jsx`, `GoogleMapView.jsx`, `Screen15_ActiveRideTracking.jsx`, `Screen14_RequestReceived.jsx`, `Screen19_RideCompleted.jsx`, `AndroidStatusBar.jsx`)**:
  - Preserved manual pinch-to-zoom and panning on Leaflet/OpenStreetMap without continuous `fitBounds`/`setView` resets and cleared map zoom controls (`controlsTopOffset={82}`) below the floating header.
  - Resolved corridor hubs (`Jamia Millia Islamia`, `Okhla Vihar Metro`, `Kalindi Kunj`) cleanly and separated Passenger `from`/`pickupPoint`/`destination`/`coords` from `captainFrom`/`captainTo` across tracking, settlement, and receipts.
  - Fixed sequential Captain lifecycle transitions (`ARRIVING -> ARRIVED -> IN_PROGRESS -> COMPLETED`) and suppressed the simulated `9:41` status bar on native Android (`Capacitor.isNativePlatform()`).

</details>

<details>
<summary><b>Stage C3 & C4 — Real-Time Earnings Dashboard, Transaction History & Digital PDF Receipts</b> (click to expand)</summary>

- **Captain Earnings Dashboard (`src/components/captain/CaptainEarningsDashboard.jsx`, `Screen25_SustainabilityDashboard.jsx`, `Screen22_DriverDashboard.jsx`)**:
  - Live integer-paise metrics backed strictly by canonical `earnings/{bookingId}` records (`Total Confirmed`, `Today IST`, `This Week Mon–Sun IST`, `This Month IST`, `Cash`, `Direct UPI`, `Pending Payment`, `Completed Bookings`, `Unique Completed Rides`), supporting Today (24h IST bars), Week, Month, and Custom (`YYYY-MM-DD`) charts in Light & Dark themes.
- **Scalable Spark-Plan Aggregation & Pagination (`src/services/earningsAnalytics.js`, `src/services/earningsService.js`, `src/firebase/firestore.js`)**:
  - Keeps `onSnapshot` subscriptions strictly bounded (`25` for `earnings`, `50` for `payments`/`rideRequests`/`rides`), uses `getAggregateFromServer` (`count()`, `sum('amountInPaise')`), cursor-paginates (`startAfter` chunks of `250`, capped at `20` pages = `5,000` docs) via `fetchCaptainEarningsSummaryDataset`, paginates history independently (`15` per cursor page), and surfaces `isLifetimeExact`/`isPartialSummary`/`partialNotice` so capped totals never pose as full lifetime figures.
- **Passenger & Captain Transaction History (`src/services/transactionRules.js`, `src/services/transactionService.js`, `TransactionHistoryPanel.jsx`, `Screen21_RideHistory.jsx`)**:
  - Displays completed payments, pending receivables, unpaid completed bookings prior to `/payments` initialization, IST date filters, status filters, and text search across IDs/routes/names, while stripping private contact/UPI fields from list projections and clearing caches on logout (`clearPassengerTransactionCache`).
- **Digital Receipts, Android SAF Export & Native Sharing (`Screen38_TransactionDetails.jsx`, `receiptPdfService.js`, `MainActivity.kt`, `file_paths.xml`)**:
  - Participant-gated (`PAID`-only) deterministic receipts (`RM-RCP-...`, `RideMesh-Receipt-...pdf`), locally rendered A4 `jsPDF` documents with overflow page breaks and `%PDF-` byte checks, native Android Storage Access Framework `savePdfWithPicker` (`ACTION_CREATE_DOCUMENT`), and `sharePdfFile` via declared `${applicationId}.fileprovider` (`cacheDir/receipts/`, `FLAG_GRANT_READ_URI_PERMISSION`, zero storage permissions required).
  - Includes `ViewCompat.setOnApplyWindowInsetsListener` edge-to-edge bottom inset handling (`targetSdk 36`), non-overlapping `receipt-action-dock`, and browser `<a download>` / Web Share fallbacks.

</details>

<details>
<summary><b>Stage C5 & C6 — Isolated Razorpay Test Mode & Payment Concurrency Hardening</b> (click to expand)</summary>

- **Dedicated Node.js & Express Payment Backend (`server/src/razorpayBackendService.js`, `server/src/razorpayCrypto.js`)**:
  - Uses official `razorpay`, `firebase-admin`, `express`, `cors`, `express-rate-limit`, and `dotenv` without paid Firebase Cloud Functions. Enforces Firebase token revocation checks (`verifyIdToken(token, true)`), CORS allowlist, `30 req / 60s` rate limiting, and `rzp_test_*` test-key-only enforcement (`rzp_live_*` rejected).
  - Validates authoritative booking fare server-side, verifies `HMAC-SHA256` signatures via `crypto.timingSafeEqual`, checks Razorpay API `captured` status (`409 PAYMENT_AUTHORIZED_UNCAPTURED` if uncaptured), and claims replay locks in `testPaymentByGatewayId/{razorpayPaymentId}`.
- **Strict Test Payment Isolation (`testPayments`) & Watermarked Receipts**:
  - Stores Razorpay Test records exclusively in server-only `testPayments/{bookingId}` (`isSimulated: true`, `countsTowardActualEarnings: false`, zero client writes allowed). Never touches `/payments` or `/earnings`. Hidden in UI whenever `VITE_ENABLE_RAZORPAY_TEST=false`.
- **Stage C6 Concurrency, Timeout & Build Separation**:
  - Added synchronous `useRef` double-tap guards (`actionLockRef`, `rzpLockRef`, `submittingLockRef`) in `Screen30_Payment.jsx` and `CaptainPaymentConfirmationList.jsx`, pre-retry `syncPaymentStatus` sync, `15,000 ms` `AbortController` timeouts (`NETWORK_TIMEOUT`), `409 VERIFICATION_IN_PROGRESS` verify-vs-cancel backend locking, Dark Mode contrast fixes, and debug-only USB ADB reverse loopback rules (`android/app/src/debug/` + `FLAG_DEBUGGABLE`).

</details>

<details>
<summary><b>Stage D1 — Foreground Real-Time GPS Tracking, Vehicle Markers & Hosted Dynamic OTP</b> (click to expand)</summary>

- **Adaptive Foreground GPS Tracking (`src/services/locationService.js`, `src/services/trackingRules.js`, `src/services/trackingCoordinator.js`, `src/services/rideTrackingService.js`, `src/hooks/useRideTracking.js`)**:
  - Captures live coordinates in the active WebView/Capacitor foreground session with quota-aware throttling (`15 s` moving publish cadence, `>= 20 m` movement threshold, `60 s` stationary heartbeat, `10 s` hard floor, `1000 m` accuracy cutoff, `80 m` low-accuracy indicator, `60 s` future skew clamp, and `75 s` / `150 s` delayed/offline freshness thresholds).
  - Isolates shared and simultaneous rides cleanly: Captains publish to `rideTracking/{rideId}` only while at least one booking holds an eligible status (`CONFIRMED`, `ARRIVING`, `ARRIVED`, `IN_PROGRESS`), so cancelling/completing one co-passenger never breaks live tracking for remaining passengers and simultaneous rides never cross-publish.
  - Cleans up GPS watchers, Firestore listeners, timers, and local tracking buffers cleanly on ride termination, logout, or account switch.
- **Route Corrections & Live Vehicle Experience (`src/components/common/VehicleMarkerIcons.js`, `src/components/common/GoogleMapView.jsx`, `Screen15_ActiveRideTracking.jsx`, `Screen22_DriverDashboard.jsx`)**:
  - Resolved Captain-side pickup/drop swap & ride completed summary mismatches and added throttled OSRM route recalculation (`45 s` cooldown, `150 m` minimum movement, `120 s` error backoff) alongside real-time pickup distance/ETA readouts and custom Leaflet SVG vehicle icons (`Bike`, `Auto`, `Car Go`, `Car XL`).
- **Hosted Cryptographic Dynamic 4-Digit OTP Backend (`server/src/otpApp.js`, `server/src/otpBackendService.js`, `server/src/otpCrypto.js`, `server/src/otpIndex.js`, `src/services/otpApiClient.js`, `render.yaml`)**:
  - Deployed as an isolated Node.js/Express Web Service on **Render Free Tier** (`https://ridemesh-otp-backend.onrender.com`) exposing strictly `/api/otp/*` (`GET /api/otp/health`, `POST /api/otp/issue`, `POST /api/otp/replace`, `GET /api/otp/passenger/:bookingId`, `POST /api/otp/verify`) with zero Razorpay routes mounted.
  - Generates unbiased 4-digit OTPs (preserving leading zeros) via Node `crypto.randomInt(0, 10000)`, binds HKDF-SHA-256 subkeys to `{bookingId, bookingGeneration, rideId, passengerId, captainId}`, verifies via `crypto.timingSafeEqual` over HMAC-SHA-256 digests, and stores Passenger recovery ciphertexts using AES-256-GCM with booking AAD inside server-only Firestore `rideOtps` documents.
  - Enforces `bookingGeneration` invalidation on cancel/rebook, `5` failed attempt lockouts (`300 s`), `21600 s` (6h) TTL, replacement cooldowns (`30 s`, max `5`), strict CORS allowlist, `Cache-Control: no-store`, IP + `(user, booking)` rate limits, idempotent verification (`idempotencyKey`), and Render free-tier cold-start retry tolerance (`25 s` timeout + automatic retry).
- **Least-Privilege IAM & Deployed Firestore Isolation (`firestore.rules`)**:
  - Dedicated Render Firebase Admin service account scoped strictly to `Cloud Datastore User` (`roles/datastore.user`) and `Firebase Authentication Viewer`, enabling token revocation checks and Firestore OTP transactions without admin-wide privileges.
  - Deployed Stage D1 `firestore.rules` restrict `rideTracking` reads to active ride participants only (preventing historical coordinate exposure after completion/cancellation) and lock `rideOtps` from all client reads/writes.

</details>

---

## Verification & Test Scorecard

| Verification Suite | Scope & Targets | Result |
| :--- | :--- | :--- |
| **Node Unit & Backend Tests** (`npm test`) | Matching, Captain rules, Payments C1–C6, Earnings C3, Receipts/PDF C4, Razorpay C5, GPS Tracking D1 & OTP Crypto/Client D1 (11 test files) | **79 / 79 Passing** |
| **Firebase Auth & Firestore Rules** (`node test/firestoreRules.verify.mjs`) | Participant-only `rideTracking`, completed-ride GPS isolation, server-only `rideOtps`, immutable ledger & `testPayments` lockdown | **29 / 29 Passing** |
| **Physical-Device Stage D1 QA** (`ridemesh-8acbe` + Render OTP) | Basic & GPS (`12/12`), OTP Verification & Security (`17/17`), Network & Recovery (`5/5`), Completion & Payments (`11/11`) | **45 / 45 Passing** |
| **Live Hosted Render & Security Probes** | `GET /api/otp/health` (`ok: true`, `firebaseAdminReady: true`, `otpCryptoConfigured: true`, `sparkPlanCompatible: true`) + cross-booking probe | **HTTP 200 / 403 Verified** (`hasOtp: false`) |
| **Headless Chrome Runtime Smoke** | Full Passenger & Captain E2E DOM/auth/route/theme smoke against local emulators | **`fatalEvents: 0`** |
| **Production Bundle & Android Gradle** | Default Vite build (`EMU_URL_HITS=0`, `liveSecrets=0`, `localOtp=0`, `RZP_127_HITS=0`) + `assembleDebug` + `testDebugUnitTest` | **BUILD SUCCESSFUL** |

### Remaining Limitations

- **Render Free Tier Cold Starts:** The OTP backend runs on Render's Free Web Service and spins down after ~15 minutes of inactivity, adding ~20–30 s latency on the first request after idle (mitigated via automatic client retry and connecting indicators).
- **Foreground GPS Tracking Only:** Live GPS publishing operates while the app is open in the foreground/WebView; native Android background service tracking when the screen is locked or app is closed is not yet implemented.
- **Firebase Spark Plan Quotas & Client Cursor Caps:** Operates within Firebase Spark Free Plan daily read/write/delete limits, public OSRM routing rate limits (throttled client-side), and safety-bounded `20`-page (`5,000`-document) cursor scans for earnings/transaction analytics.
- **OTP Backend Dependency Maintenance:** `server/` carries documented moderate transitive `npm audit` advisories in upstream dependencies (no critical runtime exposure identified during Stage D1 audit; schedule dependency upgrades before commercial launch).
- **Play Store Release Signing & App Check Missing:** Android artifacts are debug-signed APKs for QA (`app-debug.apk`); production keystore signing, R8/ProGuard hardening, and Firebase App Check are not yet configured.
- **Manual Confirmation for Cash & Direct UPI:** Offline Cash and Direct UPI settlements remain Captain-confirmed (`UNVERIFIED_MANUAL` / `DIRECT_UPI`), without automated bank or NPCI settlement verification.
- **Live Real-Money Gateway & Webhooks Disabled:** Razorpay Test Mode (`rzp_test_*`) is disabled by default (`VITE_ENABLE_RAZORPAY_TEST=false`); live gateway settlement (`rzp_live_*`) and hosted payment webhooks (`webhookConfigured: false`) are inactive.
- **Storage Disabled on Spark & Manual Captain KYC:** Firebase Storage remains disabled (`VITE_FIREBASE_STORAGE_ENABLED=false`); document uploads, RTO/Parivahan API verification, and Blaze-backed storage remain inactive.
- **Stage D1 QA Scope (Not Full Commercial Launch):** Stage D1 completes foreground GPS tracking and hosted dynamic OTP verification; push notifications (FCM), native background tracking, automated disputes, and SLA-backed paid hosting remain planned for Stage D2+.

---

## Project Structure

<details>
<summary><b>Inspect complete repository layout</b></summary>

```text
RideMesh/
├── android/                                          # Capacitor 8 Android shell + Gradle project
│   └── app/src/
│       ├── debug/                                    # Debug-only loopback HTTP network_security_config & manifest
│       └── main/
│           ├── AndroidManifest.xml                   # GPS, audio, FileProvider & Android 11+ UPI <queries>
│           ├── res/xml/file_paths.xml                # FileProvider paths (cache/receipts/, files/receipts/)
│           ├── java/com/ridemesh/app/MainActivity.kt # BridgeActivity, UPI & PDF plugins, insets, debug mixed-content
│           └── assets/public/                        # Synced Vite production bundle (git-ignored)
├── public/ridemesh-logo.png                          # Public web logo & favicon
├── render.yaml                                       # Render Free Web Service Blueprint for isolated OTP backend
├── scripts/
│   └── emulatorApproveCaptain.mjs                    # Emulator-only synthetic Captain/Passenger seeder
├── server/                                           # Isolated backends (Render OTP /api/otp/* + local Razorpay Test)
│   ├── src/                                          # otpApp, otpBackendService, otpCrypto, otpIndex, payment & Firebase Admin
│   ├── .env.example                                  # Razorpay local test backend config template (zero secrets)
│   ├── otp.env.example                               # Render OTP backend config template (zero secrets)
│   └── package.json
├── src/
│   ├── assets/                                       # RideMesh logo & Passenger vehicle category icons
│   │   └── vehicles/                                 # bike.jpg, auto.png, car-go.png, car-xl.png
│   ├── components/
│   │   ├── captain/                                  # Captain headers, earnings dashboard & payment confirmations
│   │   ├── common/                                   # Bottom nav, Leaflet OSM map, VehicleMarkerIcons, Logo, Receipts UI
│   │   ├── passenger/                                # Location search, trip, vehicle & SmartShare UI
│   │   └── screens/
│   │       ├── captain/                              # Stage 1 Captain onboarding & verification screens
│   │       └── Screen1..Screen38                     # Splash, Auth, Tracking, Settlement, Captain & Digital Receipt views
│   ├── context/RideMeshContext.jsx                   # Shared auth, realtime listeners, trip & routing state
│   ├── firebase/                                     # Firebase config, Auth, Firestore helpers, aggregates & cursor scans
│   ├── hooks/
│   │   └── useRideTracking.js                        # Foreground Captain/Passenger GPS lifecycle & cleanup hook
│   ├── i18n/                                         # 10-language i18next translations & config
│   ├── services/                                     # Matching, geo, GPS tracking, OTP API, payments, earnings & PDF receipts
│   ├── styles/captain.css                            # Scoped Forest Green styles for Captain UI
│   ├── App.jsx                                       # Main router & role/auth guards
│   └── main.jsx                                      # Vite + Bootstrap + i18n bootstrap
├── test/
│   ├── matching.test.js                              # Matching, cost, pickup, lifecycle & Stage B unit tests
│   ├── captainStage1.test.js                         # Indian plate, capacity & verification routing tests
│   ├── paymentC1.test.js                             # Stage C1 integer-paise payment & earnings ledger tests
│   ├── paymentC2.test.js                             # Stage C2 Direct UPI, switching & regression unit tests
│   ├── earningsC3.test.js                            # Stage C3 IST boundaries, >150/>50 accuracy & partial-safety tests
│   ├── transactionsC4.test.js                        # Stage C4 transactions, PDF receipts, SAF & FileProvider checks
│   ├── razorpayC5.test.js                            # Stage C5 backend HTTP, HMAC, replay, capture & isolation tests
│   ├── stageC6Regression.test.js                     # Stage C6 timeouts, concurrency locks, historical immutability & UI tokens
│   ├── liveBugsRegression.test.js                    # Active ride tracking, route, UPI & UI regression tests
│   ├── trackingD1.test.js                            # Stage D1 GPS cadence, clock skew, staleness & shared-ride tests
│   ├── otpD1.test.js                                 # Stage D1 OTP crypto, lockouts, rebooking, CORS & retry client tests
│   └── firestoreRules.verify.mjs                     # 29-check Firebase Auth & Firestore Emulator security suite
├── .env.emulator                                     # Non-secret emulator mode flags for isolated test builds
├── .env.example                                      # Environment variable template (zero credentials)
├── firestore.rules                                   # Production Stage A-D1 rules (tracking isolation + server-only rideOtps)
├── firestore.indexes.json                            # Deployed composite indexes (rides, requests, payments, earnings, testPayments)
├── storage.rules                                     # Owner-scoped Storage rules (for future Blaze activation)
├── firebase.json                                     # Firebase rules, indexes & emulator port config
├── capacitor.config.json
├── package.json
└── vite.config.js
```

</details>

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

Preview the production bundle locally:
```bash
npm run preview
```

### 3. Run Automated Tests & Security Verification
```bash
# Unit, GPS tracking, OTP crypto, payment, earnings, receipts & C6 regression tests (79/79)
npm test

# Firebase Auth + Firestore Emulator security & Stage D1 rules suite (29/29)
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
- `VITE_OTP_API_BASE_URL` *(Public Render HTTPS base URL, e.g. `https://ridemesh-otp-backend.onrender.com`; never secrets)*

*(Keep `VITE_FIREBASE_STORAGE_ENABLED=false` and `VITE_ENABLE_RAZORPAY_TEST=false` by default while on the Spark Free Plan.)*

### 6. Hosted Stage D1 OTP Backend Configuration (Render Free Web Service)
The dynamic 4-digit OTP backend runs independently using `render.yaml` (`rootDir: server`, `npm run start:otp`) and connects to `ridemesh-8acbe` with a least-privilege Firebase Admin service account (`Cloud Datastore User` + `Firebase Authentication Viewer`).
1. Generate two independent 32+ byte random secrets locally and configure them directly in **Render Dashboard → Environment** (never commit secrets or service account JSON files):
   - `FIREBASE_PROJECT_ID=ridemesh-8acbe`
   - `FIREBASE_SERVICE_ACCOUNT_JSON` *(secret)*
   - `OTP_HMAC_SECRET` *(distinct 64-hex random secret)*
   - `OTP_ENCRYPTION_KEY` *(distinct 64-hex random secret)*
   - See `server/otp.env.example` for default policy limits (`OTP_MAX_ATTEMPTS=5`, `OTP_LOCKOUT_SECONDS=300`, `OTP_TTL_SECONDS=21600`, `ALLOWED_ORIGINS`).
2. Verify readiness at `https://<your-render-service>.onrender.com/api/otp/health` (`ok: true`, `firebaseAdminReady: true`, `otpCryptoConfigured: true`).

### 7. Local Stage C5 Razorpay Sandbox Backend & USB ADB Setup (Optional QA)
1. Copy `server/.env.example` to `server/.env` and fill your Razorpay **Test Mode** credentials (`rzp_test_...`) and external Firebase Admin service account JSON path (stored outside the repository):
   - `RAZORPAY_TEST_MODE=true`
   - `RAZORPAY_KEY_ID=rzp_test_replace_with_your_test_key_id`
   - `RAZORPAY_KEY_SECRET=replace_with_your_test_key_secret`
   - `RAZORPAY_WEBHOOK_SECRET=replace_with_your_webhook_secret`
   - `FIREBASE_PROJECT_ID=ridemesh-8acbe`
   - `FIREBASE_SERVICE_ACCOUNT_PATH=...` *(keep the JSON file outside the repo)*
2. Install and start the local backend (`http://127.0.0.1:8787`):
   ```powershell
   npm --prefix server install
   npm run backend:start
   ```
3. Build a dedicated local sandbox Android debug APK over USB ADB reverse (leaving `.env` disabled by default):
   ```powershell
   $env:VITE_ENABLE_RAZORPAY_TEST='true'
   $env:VITE_PAYMENT_API_BASE_URL='http://127.0.0.1:8787'
   npx vite build
   npx cap sync android
   cd android; .\gradlew.bat assembleDebug --no-daemon; cd ..
   adb reverse tcp:8787 tcp:8787
   adb install -r android\app\build\outputs\apk\debug\app-debug.apk
   ```

---

<div align="center">

**Developed for the Indian Urban Mobility Ecosystem**  
*RideMesh • Forest Green Identity • Smart Corridor Carpooling*

</div>
