<div align="center">

<img src="./docs/assets/hero-banner.svg" alt="RideMesh — Smart Rides. Better Connections." width="100%" />

<br />

<img src="./public/ridemesh-logo.png" alt="RideMesh Official Emblem" width="96" />

### Corridor-First Ride-Sharing & Multi-Modal Carpooling for India

<p>
  <a href="#features--visual-experience">Features</a> &nbsp;•&nbsp;
  <a href="#multi-modal-fleet">Fleet</a> &nbsp;•&nbsp;
  <a href="#technology-stack">Tech Stack</a> &nbsp;•&nbsp;
  <a href="#system-architecture">Architecture</a> &nbsp;•&nbsp;
  <a href="#stage-roadmap--deep-dives">Stages A–D2.3</a> &nbsp;•&nbsp;
  <a href="#verification--test-scorecard">Verification</a> &nbsp;•&nbsp;
  <a href="#getting-started">Quick Start</a>
</p>

[![Checkpoint](https://img.shields.io/badge/Main%20Release-v0.4.0--stage--d1-051F20?style=for-the-badge&logo=github&logoColor=DAF1DE)](https://github.com/Rehanraza009/RideMesh/releases/tag/v0.4.0-stage-d1)
[![Dev Branch](https://img.shields.io/badge/Dev%20Branch-Stage%20D2.2%E2%80%93D2.3-163832?style=for-the-badge&logo=git&logoColor=DAF1DE)](https://github.com/Rehanraza009/RideMesh/tree/stage-d2-notifications)
[![Android](https://img.shields.io/badge/Android-Capacitor%208%20%2B%20Kotlin-0B2B26?style=for-the-badge&logo=android&logoColor=DAF1DE)](https://github.com/Rehanraza009/RideMesh)
[![Maps](https://img.shields.io/badge/Maps-Leaflet%20%2B%20OSM%20%2B%20OSRM-163832?style=for-the-badge&logo=openstreetmap&logoColor=DAF1DE)](https://github.com/Rehanraza009/RideMesh)
[![Unit Tests](https://img.shields.io/badge/Node%20Tests-94%2F94%20Passing-235347?style=for-the-badge&logo=node.js&logoColor=white)](https://github.com/Rehanraza009/RideMesh)
[![Security](https://img.shields.io/badge/Firestore%20Rules-30%2F30%20Passing-235347?style=for-the-badge&logo=firebase&logoColor=white)](https://github.com/Rehanraza009/RideMesh)
[![Device QA](https://img.shields.io/badge/Physical%20QA-45%2F45%20D1%20%2B%2018%2F18%20D2.2-8EB69B?style=for-the-badge&logo=androidstudio&logoColor=051F20)](https://github.com/Rehanraza009/RideMesh)

<br />

<table>
  <tr>
    <td align="center" width="20%">
      <h3><code>94 / 94</code></h3>
      <sub>Node &amp; Backend Tests</sub>
    </td>
    <td align="center" width="20%">
      <h3><code>30 / 30</code></h3>
      <sub>Emulator Rule Checks</sub>
    </td>
    <td align="center" width="20%">
      <h3><code>45 + 18</code></h3>
      <sub>D1 &amp; D2.2 Device QA</sub>
    </td>
    <td align="center" width="20%">
      <h3><code>10</code></h3>
      <sub>Languages + RTL</sub>
    </td>
    <td align="center" width="20%">
      <h3><code>0</code></h3>
      <sub>Fatal Runtime Events</sub>
    </td>
  </tr>
</table>

</div>

<p align="center">
  <img src="./docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Overview

**RideMesh** is an intelligent corridor carpooling and multi-modal mobility platform engineered for Indian urban commuter routes (such as **Greater Noida – Noida – Delhi NCR**). It connects **Passengers** and **Captains** through multi-factor corridor route matching, **SmartShare** seat splitting, optimized pickup hubs, live **OpenStreetMap + Leaflet** navigation, hosted dynamic **4-digit OTP boarding verification**, and integer-paise payment ledgers backed by **Firebase Authentication**, **Cloud Firestore**, and an isolated **Render Free OTP Backend**.

RideMesh runs both as a responsive **React 18 + Vite** web application and as a native-packaged **Capacitor 8 Android** build (`MainActivity.kt` extends `BridgeActivity`, loading the synced Vite bundle from `android/app/src/main/assets/public/` while managing runtime GPS/camera permissions, native Android UPI intents, Storage Access Framework PDF exports, and `FileProvider` receipt sharing).

> [!NOTE]
> **Current Milestone Scope (`main`: `v0.4.0-stage-d1` | `stage-d2-notifications`: Stage D2.2 + D2.3 Local Verified):** RideMesh operates strictly on the **Firebase Spark Free Plan** and **Render Free Web Service** without paid cloud billing, Firebase Storage, or live money settlement. Stage D2.2 (Native FCM Foundation & Notification Settings) passed **18/18 physical device QA checks**, and Stage D2.3 (Notification Backend, Device Registry & Security Rules) is complete and verified locally with remote push registration disabled by default (`VITE_ENABLE_PUSH_NOTIFICATIONS=false`, `ENABLE_PUSH_NOTIFICATIONS=false`) pending rules/IAM deployment. See [Remaining Limitations](#remaining-limitations).

<p align="center">
  <img src="./docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Features & Visual Experience

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./public/assets/images/onboarding_ai_map.jpg" alt="Corridor Route Matching" width="100%" /><br /><br />
      <b>Intelligent Route Matching</b><br />
      <sub>Multi-factor corridor proximity, detour limits, canonical hub pins &amp; Distance+Time fares</sub>
    </td>
    <td align="center" width="33%">
      <img src="./public/assets/images/onboarding_commuters.jpg" alt="SmartShare Carpooling" width="100%" /><br /><br />
      <b>SmartShare Corridor Splitting</b><br />
      <sub>Atomic seat allocation, shared-ride tracking isolation &amp; strict vehicle seat ceilings</sub>
    </td>
    <td align="center" width="33%">
      <img src="./public/assets/images/onboarding_live_tracking.jpg" alt="Live GPS and Hosted OTP" width="100%" /><br /><br />
      <b>Live GPS &amp; Cryptographic OTP</b><br />
      <sub>Quota-aware foreground GPS tracking, custom vehicle markers &amp; HKDF/AES-GCM 4-digit OTP</sub>
    </td>
  </tr>
</table>

### Passenger vs. Captain Portal Capabilities

| Capability Area | Passenger Portal | Captain Portal |
| :--- | :--- | :--- |
| **Route Discovery & Rides** | Instant pickup/drop search, canonical corridor pin alignment, live vehicle selection &amp; SmartShare splits | Instant (`now`) &amp; scheduled ride creation, schedule edits, seat management &amp; online toggle |
| **Live GPS &amp; Mapping** | Real-time Captain vehicle marker, throttled OSRM route, pickup distance/ETA &amp; freshness indicator | Adaptive foreground GPS broadcast (`15 s` moving / `60 s` stationary heartbeat) &amp; shared-ride isolation |
| **Boarding OTP Security** | Booking-bound dynamic 4-digit OTP display with cooldown-protected refresh &amp; cold-start retry | Hosted `/api/otp/verify` check required before transitioning booking state to `IN_PROGRESS` |
| **Payments &amp; Receipts** | Cash handover, Android native Direct UPI intent launcher, retry recovery &amp; local A4 PDF receipts | Private UPI VPA config, explicit receipt confirmation &amp; real-time IST Earnings Dashboard |
| **Push &amp; Notification Controls** | In-app `NotificationCenter` + gear shortcut (`Screen39_NotificationSettings.jsx`), 3 Android channels, lockscreen-safe inbox | Per-UID preference persistence (`ridemesh-notifications` backend + `dispatch`), `<= 250 m` arrival verification *(flag-gated)* |
| **Accessibility &amp; UI** | 10-language `i18next` localization, RTL layout support, voice cues &amp; Light/Dark toggle | `Verification Pending` onboarding gate, scoped `.rm-cap-*` styling &amp; Light/Dark toggle |

<p align="center">
  <img src="./docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Multi-Modal Fleet

All four category assets live in `src/assets/vehicles/` and enforce strict category passenger limits (`maxSeatsForCategory`, excluding the Captain seat) across React validation, backend checks, and `firestore.rules`:

<table>
  <tr>
    <td align="center" width="25%">
      <img src="./src/assets/vehicles/bike.jpg" alt="Bike" width="100" /><br /><br />
      <b>Bike</b><br />
      <code>maxSeats: 1</code><br />
      <sub>Fast solo corridor commutes</sub>
    </td>
    <td align="center" width="25%">
      <img src="./src/assets/vehicles/auto.png" alt="Auto" width="100" /><br /><br />
      <b>Auto</b><br />
      <code>maxSeats: 3</code><br />
      <sub>Everyday shared urban hops</sub>
    </td>
    <td align="center" width="25%">
      <img src="./src/assets/vehicles/car-go.png" alt="Cab Go" width="100" /><br /><br />
      <b>Cab Go</b><br />
      <code>maxSeats: 4</code><br />
      <sub>Comfortable 4-seat carpooling</sub>
    </td>
    <td align="center" width="25%">
      <img src="./src/assets/vehicles/car-xl.png" alt="Cab XL" width="100" /><br /><br />
      <b>Cab XL</b><br />
      <code>maxSeats: 7</code><br />
      <sub>High-capacity group corridors</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="./docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend &amp; Native Mobile** | ![React](https://img.shields.io/badge/React%2018-0B2B26?style=flat-square&logo=react&logoColor=8EB69B) ![Vite](https://img.shields.io/badge/Vite%205-163832?style=flat-square&logo=vite&logoColor=DAF1DE) ![Bootstrap](https://img.shields.io/badge/Bootstrap%205-235347?style=flat-square&logo=bootstrap&logoColor=white) ![Capacitor](https://img.shields.io/badge/Capacitor%208-051F20?style=flat-square&logo=capacitor&logoColor=8EB69B) ![Kotlin](https://img.shields.io/badge/Android%20Kotlin-163832?style=flat-square&logo=kotlin&logoColor=DAF1DE) ![i18next](https://img.shields.io/badge/i18next%20(10%20Langs)-235347?style=flat-square) |
| **Maps &amp; Geospatial** | ![Leaflet](https://img.shields.io/badge/Leaflet%201.9-163832?style=flat-square&logo=leaflet&logoColor=DAF1DE) ![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap%20Nominatim-235347?style=flat-square&logo=openstreetmap&logoColor=white) ![OSRM](https://img.shields.io/badge/OSRM%20Routing-0B2B26?style=flat-square) |
| **Backend, Auth &amp; Security** | ![Firebase](https://img.shields.io/badge/Firebase%20Auth%20%2B%20Firestore%20(Spark)-0B2B26?style=flat-square&logo=firebase&logoColor=8EB69B) ![Node.js](https://img.shields.io/badge/Node.js%20%2B%20Express-163832?style=flat-square&logo=node.js&logoColor=DAF1DE) ![Render](https://img.shields.io/badge/Render%20Free%20OTP%20API-235347?style=flat-square&logo=render&logoColor=white) ![Crypto](https://img.shields.io/badge/HKDF%20%2B%20HMAC--SHA256%20%2B%20AES--GCM-051F20?style=flat-square) |
| **Payments, Receipts &amp; QA** | ![jsPDF](https://img.shields.io/badge/jsPDF%20Local%20A4%20Receipts-163832?style=flat-square) ![Razorpay](https://img.shields.io/badge/Razorpay%20Test%20Sandbox%20(Isolated)-235347?style=flat-square&logo=razorpay&logoColor=8EB69B) ![Node Test](https://img.shields.io/badge/Node%20Test%20Runner-0B2B26?style=flat-square) ![Gradle](https://img.shields.io/badge/Gradle%20Android%20QA-051F20?style=flat-square&logo=gradle&logoColor=DAF1DE) |

## Brand Identity & Design System

Official logo files are maintained at `public/ridemesh-logo.png`, `src/assets/ridemesh-logo.png`, and `android/app/src/main/res/`, styled with Bootstrap 5, `Lucide React`, persistent Light/Dark mode toggles on both Home headers, and scoped `.rm-cap-*` Captain CSS (`src/styles/captain.css`).

| Swatch | Color Name | Hex Code | Surface &amp; Semantic Role |
| :---: | :--- | :--- | :--- |
| ![#051F20](https://img.shields.io/badge/%20-%23051F20?style=flat-square&color=051F20) | **Deep Forest** | `#051F20` | Dark theme background &amp; splash surface |
| ![#0B2B26](https://img.shields.io/badge/%20-%230B2B26?style=flat-square&color=0B2B26) | **Forest Green** | `#0B2B26` | Primary brand accent &amp; dark headers |
| ![#163832](https://img.shields.io/badge/%20-%23163832?style=flat-square&color=163832) | **Dark Emerald** | `#163832` | Cards, elevated panels &amp; dark navigation |
| ![#235347](https://img.shields.io/badge/%20-%23235347?style=flat-square&color=235347) | **Jade Green** | `#235347` | Primary buttons, CTAs &amp; active selections |
| ![#8EB69B](https://img.shields.io/badge/%20-%238EB69B?style=flat-square&color=8EB69B) | **Sage Green** | `#8EB69B` | Secondary highlights, borders &amp; status pills |
| ![#DAF1DE](https://img.shields.io/badge/%20-%23DAF1DE?style=flat-square&color=DAF1DE) | **Soft Mint** | `#DAF1DE` | Light backgrounds &amp; high-contrast mint text |

<p align="center">
  <img src="./docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## System Architecture

### End-to-End Synchronized Ride & Settlement Flow

```mermaid
flowchart LR
    S1["1. Search & Match<br/>Corridor + SmartShare"] --> S2["2. Atomic Booking<br/>tx.set + Seat Lock"]
    S2 --> S3["3. Live Foreground GPS<br/>rideTracking/{rideId}"]
    S3 --> S4["4. Hosted 4-Digit OTP<br/>Render /api/otp/verify"]
    S4 --> S5["5. Trip Completion<br/>Captain-Authorized COMPLETED"]
    S5 --> S6["6. Cash / Direct UPI<br/>Captain Receipt Confirm"]
    S6 --> S7["7. Digital A4 Receipt<br/>SAF Export + FileProvider Share"]
```

### Layered Architecture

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
        PUSH_CLIENT["Stage D2.2-D2.3 Native FCM + Notification Settings & API Client (Flag-Gated)"]
        CAP["Captain Rules & Registration Validation (Plate, Capacity & Access State)"]
        GEO["OpenStreetMap Nominatim + OSRM + Canonical Corridor Alignment"]
    end

    subgraph L4["Backend Services (Firebase Spark Plan + Hosted OTP/Notify & Local Test Backends)"]
        FIREBASE["Firebase Authentication + Cloud Firestore + Hardened Security Rules & Indexes"]
        OTP_BE["Render Free Hosted Backend (/api/otp/* + Isolated /api/notifications/* — Separate Named Admin App)"]
        RZP_BE["Node.js/Express Razorpay Test Backend (Local QA Only — Disabled by Default)"]
    end

    L1 --> L2
    L2 --> L3
    L3 --> L4
    TRACK --> FIREBASE
    OTP_CLIENT --> OTP_BE
    PUSH_CLIENT --> OTP_BE
    OTP_BE --> FIREBASE
    PAY --> RZP_BE
```

<p align="center">
  <img src="./docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Stage Roadmap & Deep-Dives

| Stage | Milestone | Core Implemented Capabilities |
| :--- | :--- | :--- |
| **Stage A** | Firebase Auth, Profiles &amp; Spark Rules | UID-scoped `/users/{uid}`, Indian/BH plate &amp; seat validation, `Verification Pending` Captain gating, Spark storage isolation |
| **Stage B** | Ride Discovery, Matching &amp; Atomic Bookings | Instant/scheduled listings, corridor alignment, deterministic IDs (`{rideId}_{passengerId}`), atomic seats, composite indexes |
| **Stage C1** | Secure Payment &amp; Earnings Foundation | Integer-paise 1:1 `payments/{bookingId}` + `earnings/{bookingId}`, immutable fields, rule-level `getAfter()` checks |
| **Stage C2** | Passenger &amp; Captain Settlement Integration | Cash &amp; native Android Direct UPI launcher, retry/Cash recovery, private UPI VPAs, Leaflet zoom/pan &amp; pickup preservation |
| **Stage C3** | Real-Time Captain Earnings Dashboard | IST day/week/month/custom analytics, `getAggregateFromServer`, bounded listeners + cached cursor backfills (`5,000` cap) |
| **Stage C4** | Transaction History &amp; Digital PDF Receipts | Search/filters/cursor pagination, participant-gated receipts (`RM-RCP-...`), local `jsPDF`, Android SAF + `FileProvider` share |
| **Stage C5** | Isolated Razorpay Test Mode (`QA Only`) | Disabled by default (`VITE_ENABLE_RAZORPAY_TEST=false`), server-verified `rzp_test_*` in `testPayments`, watermarked test receipts |
| **Stage C6** | Concurrency, Timeout &amp; UI Hardening | Synchronous `useRef` double-tap locks, pre-retry `syncPaymentStatus`, `15 s` request timeouts, verify-vs-cancel locks |
| **Stage D1** | **Foreground Live GPS &amp; Hosted Dynamic OTP** | Quota-throttled foreground GPS, shared-ride isolation, custom vehicle markers, hosted **Render Free** `/api/otp/*` service |
| **Stage D2.1** | **Push Notifications Audit &amp; Quota Design** | Spark-Free FCM v1 architecture, 11-event privacy-safe matrix, separate IAM design &amp; D1+D2 quota reconciliation |
| **Stage D2.2** | **Native Android FCM &amp; Notification Settings** | `@capacitor/push-notifications` lifecycle, 3 Android channels, Android 13+ permissions, `Screen39_NotificationSettings.jsx` + gear shortcut |
| **Stage D2.3** | **Notification Backend, Device Registry &amp; Rules** *(Local QA Ready)* | Isolated `/api/notifications/*` dispatcher, transactional device ownership, `CAPTAIN_NEARBY_250M` GPS check, hardened `/notifications` rules *(push disabled by default)* |

### Payment & Verification Security Matrix

| Method | Collection | Environment | Confirmation Authority | Production Earnings Impact |
| :--- | :--- | :--- | :--- | :--- |
| **Cash (`CASH`)** | `/payments/{bookingId}` | Production (Spark) | Manual Captain Confirmation (`UNVERIFIED_MANUAL`) | Creates `/earnings/{bookingId}` atomically |
| **Direct UPI (`DIRECT_UPI`)** | `/payments/{bookingId}` | Production (Spark) | Manual Captain Confirmation after bank/UPI check | Creates `/earnings/{bookingId}` atomically |
| **Razorpay Test (`RAZORPAY_TEST`)** | `/testPayments/{bookingId}` | Local Sandbox QA Only | Local Node server + Razorpay Test API (`GATEWAY_TEST_SERVER_VERIFIED`) | **Isolated** — never writes `/payments` or `/earnings` |

### Push Notification Collection & IAM Isolation Matrix (`Stage D2.3`)

| Resource / Endpoint | Client Read | Client Write | Enforcement &amp; Isolation |
| :--- | :--- | :--- | :--- |
| `/users/{uid}/pushDevices/{deviceId}` | **Denied** | **Denied** | Admin SDK only (`registrationVersion` guard, max 5 devices/user, token hash eviction) |
| `/pushTokenOwnership/{tokenHash}` | **Denied** | **Denied** | Server SHA-256 token index; atomic cross-account reassignment on login |
| `/notificationDispatches/{eventKey}` | **Denied** | **Denied** | Durable lease machine (`PENDING -> SENDING -> SENT / RETRYABLE_FAILED / PERMANENT_FAILED`) |
| `/notifications/{recipientId}__{eventKey}` | Recipient only | **Create/Delete Denied** | Recipient may only update unread -> read (`read: true`, `readAt == request.time`, immutable text) |
| `/api/notifications/*` &amp; `FCM_*` IAM | N/A | Bearer ID Token (`checkRevoked=true`) | Isolated named Admin app (`ridemesh-notifications`); never blocks or alters `/api/otp/verify` |

> [!IMPORTANT]
> **Test Captain Approval vs. Genuine Document Verification:**  
> During Stage A–D1 development and QA, synthetic emulator accounts (`scripts/emulatorApproveCaptain.mjs --both`) or manual test Captain approvals in Firebase Console are used strictly to test approved Captain workflows (`Go Online`, ride creation, booking acceptance). Test approval is **not** genuine identity, DL, RC, Insurance, or government RTO/Parivahan verification. Production Captain verification remains locked (`isAdmin()` claim required in `firestore.rules`) and must only be granted after authorized review of authentic documents.

> [!WARNING]
> **Manual Cash &amp; Direct UPI Confirmation Notice:**  
> **Cash and Direct UPI settlements—and the resulting Captain Earnings Dashboard totals, Transaction History statuses, and Digital Ride Receipts (`CAPTAIN_MANUAL_CONFIRMATION`)—rely exclusively on manual Captain confirmation** after the Captain checks receipt of cash or funds in their own UPI/bank app. **Manually confirmed payments and earnings are not independently bank-verified or gateway-verified**, returning from a UPI intent never marks a booking `PAID`, Digital Receipts are informational proof of RideMesh booking settlement (not a GST tax invoice), and live real-money payment webhooks remain disabled on the Spark Free Plan.

<details>
<summary><b>Stage A — Live Firebase Authentication, Profiles &amp; Spark-Plan Security</b> (expand details)</summary>

- **Real Firebase Authentication (`src/firebase/auth.js`, `src/services/authService.js`)**: Email/password signup, login, logout, password reset, email verification (`sendEmailVerification`), and session persistence, with silent mock auth fallbacks excluded from production builds.
- **Cloud Firestore Profile &amp; Vehicle Persistence (`src/services/userService.js`, `src/services/captainService.js`)**:
  - UID-scoped Passenger and Captain profiles under `/users/{uid}` with creation/update timestamps and role-switch privilege resets.
  - Personal information editing across Passenger and Captain profiles (`Screen26_Profile.jsx`).
  - Owner-scoped vehicle registration under `/vehicles/{vehicleId}` validating Indian state &amp; BH-series plates (`validateIndianVehiclePlate`) and category passenger seat limits excluding the Captain (`validatePassengerCapacity`).
- **Limited Captain Dashboard Access Until Approved (`captainRules.js`, `Screen22_DriverDashboard.jsx`)**:
  - Pending Captains can access profile, vehicle details, verification status, settings, and help (`Verification Pending` banner).
  - Going online (`isOnline`), publishing rides, accepting bookings, and financial operations remain disabled in both UI and `firestore.rules` until authorized verification completes.
- **Firebase Storage Status (Spark Free Plan)**:
  - Project `ridemesh-8acbe` operates on the **Spark Free Plan** (`isStorageEnabled` disabled cleanly unless explicitly configured on a paid plan).
  - Selected DL, RC, Insurance, and photo files undergo client file-type, size, and dimension validation without simulating fake uploads or storing sensitive documents/Base64 blobs in Firestore.

</details>

<details>
<summary><b>Stage B — Real-Time Ride Discovery, Matching, Atomic Bookings &amp; Security Rules</b> (expand details)</summary>

- **Real-Time Captain Ride Management (`src/services/rideService.js`, `Screen23_CreateRide.jsx`)**:
  - Approved Captains publish instant (`timingMode: 'now'`) or scheduled rides with corridor coordinates, numeric departure timestamps (`departureTimestampMs`), Distance+Time per-seat fares, and category-bounded seats (`bike <= 1`, `auto <= 3`, `cab <= 4`, `cab_xl <= 7`).
  - Captains can edit scheduled rides and cancel rides cleanly in Firestore, with real-time `onSnapshot` synchronization across Captain and Passenger sessions.
- **Passenger Search, Matching &amp; Corridor Alignment (`src/services/matchingEngine.js`, `src/services/geoUtils.js`, `LocationSearchPanel.jsx`, `Screen8_HomePassenger.jsx`)**:
  - Multi-factor matching filters real Firestore `SCHEDULED` / `CONFIRMED` rides (`availableSeats > 0`) by capacity fit, departure time window (handling `timingMode: 'now'` live epoch timestamps, locale AM/PM strings, and midnight wrap), route corridor proximity (reconciling OSM Nominatim vs canonical corridor pins for known hubs), detour limits, and vehicle category (**Bike**, **Auto**, **Cab Go**, **Cab XL**).
  - Preserves Distance+Time fare calculation (`costCalculator.js`), SmartShare splits, pickup point optimization (`pickupOptimizer.js`), and dev-only (`import.meta.env.DEV`) matching diagnostics.
- **Atomic Booking Lifecycle (`src/services/rideRequestService.js`, `Screen13_ConfirmRequest.jsx`, `Screen14_RequestReceived.jsx`, `Screen15_ActiveRideTracking.jsx`)**:
  - Deterministic request document IDs (`{rideId}_{passengerId}`) prevent duplicate active bookings and self-booking.
  - Booking submission (`sendRequest`) runs inside a Firestore transaction (`firestoreRunTransaction`) using full-document replacement (`tx.set`) so safe rebooking after `CANCELLED` or `DECLINED` strips all stale lifecycle fields (`acceptedAt`, `cancelledAt`, `completedAt`, `declinedAt`, `cancelReason`) while concurrent duplicate races cannot overwrite active (`PENDING` / `ACCEPTED` / `IN_PROGRESS`) or `COMPLETED` bookings.
  - Captain acceptance (`PENDING -> ACCEPTED`) atomically decrements `availableSeats`, increments `occupiedSeats`, and confirms the ride inside a Firestore transaction; cancellation by either Passenger or Captain from `ACCEPTED`/`ARRIVING`/`ARRIVED` atomically restores seats.
  - Authoritative completion tracking in `Screen15_ActiveRideTracking.jsx` binds Passenger completion strictly to Captain-authorized Firestore `COMPLETED` status (`isAuthoritativelyCompleted`), preventing premature Passenger ride completion.
- **Hardened Firestore Rules &amp; Composite Indexes (`firestore.rules`, `firestore.indexes.json`)**:
  - Owner-only `/users/{uid}` and `/vehicles/{vehicleId}`, public-PII stripping (`isSafePublicRideData`) on `/rides/{rideId}`, category capacity ceilings (`maxSeatsForCategory`), rule-level `get()`/`getAfter()` atomic seat allocation/restoration verification on both `/rides` and `/rideRequests`, and read-only protection on `/transactions`, `/earnings`, and `/notifications`.
  - Four deployed booking/ride composite indexes (`rides` by `driverId`/`createdAt`, `rides` by `status`/`vehicleCategory`/`createdAt`, `rideRequests` by `driverId`/`status`/`createdAt`, `rideRequests` by `passengerId`/`createdAt`).

</details>

<details>
<summary><b>Stage C1 &amp; C2 — Secure Payment Foundation, Native UPI &amp; Tracking Regression Fixes</b> (expand details)</summary>

- **Canonical 1:1 Payment Architecture (`src/services/paymentRules.js`, `src/services/paymentService.js`)**:
  - One canonical `/payments/{bookingId}` document per completed booking using integer paise (`amountInPaise`, currency `INR`) computed strictly from the authoritative booking fare—never trusting client-supplied UI amounts.
  - Controlled payment lifecycle FSM (`PENDING -> PROCESSING -> AWAITING_CONFIRMATION -> PAID / FAILED / CANCELLED`), supporting `CASH` and `DIRECT_UPI` in production while keeping `RAZORPAY_TEST` disabled by default (`VITE_ENABLE_RAZORPAY_TEST=false`).
  - Immutable core payment attributes enforced in `firestore.rules` alongside rule-level `get()`/`getAfter()` validation tying `/payments/{bookingId}` confirmation atomically to `/earnings/{bookingId}` creation after `COMPLETED` booking status.
  - Seven total composite indexes configured in `firestore.indexes.json` (adding `payments` by `passengerId`/`createdAt`, `payments` by `captainId`/`createdAt`, and `earnings` by `driverId`/`confirmedAt`).
- **Passenger Ride Settlement (`src/components/screens/Screen30_Payment.jsx`)**:
  - Live Firestore `/payments/{bookingId}` updates with authoritative INR formatting (`formatInrFromPaise`), deduplicated completed-ride selector chips, short `#...` booking references, Cash handover, and Direct UPI intent launch with retry, cancellation recovery, and `"Switch to Cash"` pre-settlement switching (`PENDING`/`FAILED`, locked once `AWAITING_CONFIRMATION` or `PAID`).
- **Private Captain UPI Settings &amp; Android UPI Launcher (`Screen26_Profile.jsx`, `src/services/upiLauncher.js`, `MainActivity.kt`, `AndroidManifest.xml`)**:
  - Verified Captains store personal UPI VPAs (`UPI_ID_REGEX`) in Captain-owned private settings without leaking UPI IDs in public ride listings.
  - Native Capacitor `UpiLauncherPlugin` (`MainActivity.kt`) declares `<data android:scheme="upi" />` + major Indian UPI packages in `AndroidManifest.xml`, queries handlers without forcing `CATEGORY_BROWSABLE`, binds `launchedUpiId` + `launchedAmountInPaise`, and falls back to `Intent.createChooser` when needed; returning from an external UPI app never auto-marks payment `PAID`.
- **Captain Confirmation &amp; Lifecycle Regression Fixes (`CaptainPaymentConfirmationList.jsx`, `GoogleMapView.jsx`, `Screen15_ActiveRideTracking.jsx`, `Screen14_RequestReceived.jsx`, `Screen19_RideCompleted.jsx`, `AndroidStatusBar.jsx`)**:
  - Preserved manual pinch-to-zoom and panning on Leaflet/OpenStreetMap without continuous `fitBounds`/`setView` resets and cleared map zoom controls (`controlsTopOffset={82}`) below the floating header.
  - Resolved corridor hubs (`Jamia Millia Islamia`, `Okhla Vihar Metro`, `Kalindi Kunj`) cleanly and separated Passenger `from`/`pickupPoint`/`destination`/`coords` from `captainFrom`/`captainTo` across tracking, settlement, and receipts.
  - Fixed sequential Captain lifecycle transitions (`ARRIVING -> ARRIVED -> IN_PROGRESS -> COMPLETED`) and suppressed the simulated `9:41` status bar on native Android (`Capacitor.isNativePlatform()`).

</details>

<details>
<summary><b>Stage C3 &amp; C4 — Real-Time Earnings Dashboard, Transaction History &amp; Digital PDF Receipts</b> (expand details)</summary>

- **Captain Earnings Dashboard (`src/components/captain/CaptainEarningsDashboard.jsx`, `Screen25_SustainabilityDashboard.jsx`, `Screen22_DriverDashboard.jsx`)**:
  - Live integer-paise metrics backed strictly by canonical `earnings/{bookingId}` records (`Total Confirmed`, `Today IST`, `This Week Mon–Sun IST`, `This Month IST`, `Cash`, `Direct UPI`, `Pending Payment`, `Completed Bookings`, `Unique Completed Rides`), supporting Today (24h IST bars), Week, Month, and Custom (`YYYY-MM-DD`) charts in Light &amp; Dark themes.
- **Scalable Spark-Plan Aggregation &amp; Pagination (`src/services/earningsAnalytics.js`, `src/services/earningsService.js`, `src/firebase/firestore.js`)**:
  - Keeps `onSnapshot` subscriptions strictly bounded (`25` for `earnings`, `50` for `payments`/`rideRequests`/`rides`), uses `getAggregateFromServer` (`count()`, `sum('amountInPaise')`), cursor-paginates (`startAfter` chunks of `250`, capped at `20` pages = `5,000` docs) via `fetchCaptainEarningsSummaryDataset`, paginates history independently (`15` per cursor page), and surfaces `isLifetimeExact`/`isPartialSummary`/`partialNotice` so capped totals never pose as full lifetime figures.
- **Passenger &amp; Captain Transaction History (`src/services/transactionRules.js`, `src/services/transactionService.js`, `TransactionHistoryPanel.jsx`, `Screen21_RideHistory.jsx`)**:
  - Displays completed payments, pending receivables, unpaid completed bookings prior to `/payments` initialization, IST date filters, status filters, and text search across IDs/routes/names, while stripping private contact/UPI fields from list projections and clearing caches on logout (`clearPassengerTransactionCache`).
- **Digital Receipts, Android SAF Export &amp; Native Sharing (`Screen38_TransactionDetails.jsx`, `receiptPdfService.js`, `MainActivity.kt`, `file_paths.xml`)**:
  - Participant-gated (`PAID`-only) deterministic receipts (`RM-RCP-...`, `RideMesh-Receipt-...pdf`), locally rendered A4 `jsPDF` documents with overflow page breaks and `%PDF-` byte checks, native Android Storage Access Framework `savePdfWithPicker` (`ACTION_CREATE_DOCUMENT`), and `sharePdfFile` via declared `${applicationId}.fileprovider` (`cacheDir/receipts/`, `FLAG_GRANT_READ_URI_PERMISSION`, zero storage permissions required).
  - Includes `ViewCompat.setOnApplyWindowInsetsListener` edge-to-edge bottom inset handling (`targetSdk 36`), non-overlapping `receipt-action-dock`, and browser `<a download>` / Web Share fallbacks.

</details>

<details>
<summary><b>Stage C5 &amp; C6 — Isolated Razorpay Test Mode &amp; Payment Concurrency Hardening</b> (expand details)</summary>

- **Dedicated Node.js &amp; Express Payment Backend (`server/src/razorpayBackendService.js`, `server/src/razorpayCrypto.js`)**:
  - Uses official `razorpay`, `firebase-admin`, `express`, `cors`, `express-rate-limit`, and `dotenv` without paid Firebase Cloud Functions. Enforces Firebase token revocation checks (`verifyIdToken(token, true)`), CORS allowlist, `30 req / 60s` rate limiting, and `rzp_test_*` test-key-only enforcement (`rzp_live_*` rejected).
  - Validates authoritative booking fare server-side, verifies `HMAC-SHA256` signatures via `crypto.timingSafeEqual`, checks Razorpay API `captured` status (`409 PAYMENT_AUTHORIZED_UNCAPTURED` if uncaptured), and claims replay locks in `testPaymentByGatewayId/{razorpayPaymentId}`.
- **Strict Test Payment Isolation (`testPayments`) &amp; Watermarked Receipts**:
  - Stores Razorpay Test records exclusively in server-only `testPayments/{bookingId}` (`isSimulated: true`, `countsTowardActualEarnings: false`, zero client writes allowed). Never touches `/payments` or `/earnings`. Hidden in UI whenever `VITE_ENABLE_RAZORPAY_TEST=false`.
- **Stage C6 Concurrency, Timeout &amp; Build Separation**:
  - Added synchronous `useRef` double-tap guards (`actionLockRef`, `rzpLockRef`, `submittingLockRef`) in `Screen30_Payment.jsx` and `CaptainPaymentConfirmationList.jsx`, pre-retry `syncPaymentStatus` sync, `15,000 ms` `AbortController` timeouts (`NETWORK_TIMEOUT`), `409 VERIFICATION_IN_PROGRESS` verify-vs-cancel backend locking, Dark Mode contrast fixes, and debug-only USB ADB reverse loopback rules (`android/app/src/debug/` + `FLAG_DEBUGGABLE`).

</details>

<details>
<summary><b>Stage D1 — Foreground Real-Time GPS Tracking, Vehicle Markers &amp; Hosted Dynamic OTP</b> (expand details)</summary>

- **Adaptive Foreground GPS Tracking (`src/services/locationService.js`, `src/services/trackingRules.js`, `src/services/trackingCoordinator.js`, `src/services/rideTrackingService.js`, `src/hooks/useRideTracking.js`)**:
  - Captures live coordinates in the active WebView/Capacitor foreground session with quota-aware throttling (`15 s` moving publish cadence, `>= 20 m` movement threshold, `60 s` stationary heartbeat, `10 s` hard floor, `1000 m` accuracy cutoff, `80 m` low-accuracy indicator, `60 s` future skew clamp, and `75 s` / `150 s` delayed/offline freshness thresholds).
  - Isolates shared and simultaneous rides cleanly: Captains publish to `rideTracking/{rideId}` only while at least one booking holds an eligible status (`CONFIRMED`, `ARRIVING`, `ARRIVED`, `IN_PROGRESS`), so cancelling/completing one co-passenger never breaks live tracking for remaining passengers and simultaneous rides never cross-publish.
  - Cleans up GPS watchers, Firestore listeners, timers, and local tracking buffers cleanly on ride termination, logout, or account switch.
- **Route Corrections &amp; Live Vehicle Experience (`src/components/common/VehicleMarkerIcons.js`, `src/components/common/GoogleMapView.jsx`, `Screen15_ActiveRideTracking.jsx`, `Screen22_DriverDashboard.jsx`)**:
  - Resolved Captain-side pickup/drop swap &amp; ride completed summary mismatches and added throttled OSRM route recalculation (`45 s` cooldown, `150 m` minimum movement, `120 s` error backoff) alongside real-time pickup distance/ETA readouts and custom Leaflet SVG vehicle icons (`Bike`, `Auto`, `Car Go`, `Car XL`).
- **Hosted Cryptographic Dynamic 4-Digit OTP Backend (`server/src/otpApp.js`, `server/src/otpBackendService.js`, `server/src/otpCrypto.js`, `server/src/otpIndex.js`, `src/services/otpApiClient.js`, `render.yaml`)**:
  - Deployed as an isolated Node.js/Express Web Service on **Render Free Tier** (`https://ridemesh-otp-backend.onrender.com`) exposing strictly `/api/otp/*` (`GET /api/otp/health`, `POST /api/otp/issue`, `POST /api/otp/replace`, `GET /api/otp/passenger/:bookingId`, `POST /api/otp/verify`) with zero Razorpay routes mounted.
  - Generates unbiased 4-digit OTPs (preserving leading zeros) via Node `crypto.randomInt(0, 10000)`, binds HKDF-SHA-256 subkeys to `{bookingId, bookingGeneration, rideId, passengerId, captainId}`, verifies via `crypto.timingSafeEqual` over HMAC-SHA-256 digests, and stores Passenger recovery ciphertexts using AES-256-GCM with booking AAD inside server-only Firestore `bookingOtps` documents.
  - Enforces `bookingGeneration` invalidation on cancel/rebook, `5` failed attempt lockouts (`300 s`), `21600 s` (6h) TTL, replacement cooldowns (`30 s`, max `5`), strict CORS allowlist, `Cache-Control: no-store`, IP + `(user, booking)` rate limits, idempotent verification (`idempotencyKey`), and Render free-tier cold-start retry tolerance (`25 s` timeout + automatic retry).
- **Least-Privilege IAM &amp; Deployed Firestore Isolation (`firestore.rules`)**:
  - Dedicated Render Firebase Admin service account scoped strictly to `Cloud Datastore User` (`roles/datastore.user`) and `Firebase Authentication Viewer`, enabling token revocation checks and Firestore OTP transactions without admin-wide privileges.
  - Deployed Stage D1 `firestore.rules` restrict `rideTracking` reads to active ride participants only (preventing historical coordinate exposure after completion/cancellation) and lock `bookingOtps` from all client reads/writes.

</details>

<details>
<summary><b>Stage D2.1–D2.3 — Native FCM Foundation, Notification Settings, Dispatcher &amp; Hardened Rules</b> (expand details)</summary>

- **Stage D2.1 Architecture, Privacy &amp; Quota Design**:
  - Designed Spark-Free **FCM HTTP v1** + Capacitor push architecture without Blaze/Cloud Functions, defining an **11-event ride/payment notification matrix** whose lock-screen titles/bodies never include boarding OTPs, UPI VPAs, raw coordinates, phone numbers, or payment references.
  - Reconciled combined Stage D1 (~495 reads/ride) + Stage D2.3 (~100 reads/ride across 9 lifecycle events &amp; inbox reads) = **~595 reads** &amp; **~100 writes/deletes** per single-passenger ride (`~5,950` reads at 10 rides/day, `~29,750` at 50/day, `~44,625` at 75/day, exceeding 50k Spark read ceiling at 100/day).
- **Stage D2.2 Native Android FCM &amp; Accessibility (`PushPermissionHelperPlugin`, `Screen39_NotificationSettings.jsx`, `NotificationCenter.jsx`, `pushNotificationRules.js`, `pushNotificationService.js`)**:
  - Integrated `@capacitor/push-notifications@8.1.4`, three Android notification channels (`ridemesh_rides_urgent`, `ridemesh_payments`, `ridemesh_reminders`), monochrome `ic_stat_ridemesh` icon, Android 13+ `POST_NOTIFICATIONS` contextual prompts + Settings fallback, per-UID notification preference persistence across restarts/account switches, and a compact settings gear shortcut in `NotificationCenter.jsx` opening `Screen39_NotificationSettings.jsx` (18/18 physical device checks passed; remote push remains disabled by default).
- **Stage D2.3 Isolated Notification Backend, Registry &amp; Security (`server/src/notificationApp.js`, `notificationDeviceService.js`, `notificationDispatchService.js`, `notificationRules.js`, `notificationApiClient.js`)**:
  - Exposes `/api/notifications/*` (`health`, `devices/register`, `devices/revoke`, `devices/preferences`, `dispatch`, `reconcile`) with Firebase ID token revocation checks (`verifyIdToken(token, true)`), SHA-256 server token hashing, atomic cross-account `/pushTokenOwnership/{tokenHash}` reassignment, max 5 active devices per user, `registrationVersion` conflict guard (`409`), stale-revoke `expectedTokenHash` protection, and native `pushPlugin.unregister()` cleanup on logout.
  - Authorizes all 11 events against live Firestore booking/ride/payment state (plus server-side `<= 250 m` Haversine, `<= 75 s` freshness, `<= 80 m` accuracy verification for `CAPTAIN_NEARBY_250M`), claims bounded 30 s leases (`PENDING -> SENDING -> SENT | RETRYABLE_FAILED | PERMANENT_FAILED`) without holding transactions open during FCM HTTP calls, persists `/notifications/{recipientId}__{eventKey}` inbox entries independently of FCM delivery, prunes only `UNREGISTERED` tokens on partial multicast responses, and supports bounded `/reconcile` recovery (`limit <= 20`).
  - Uses a dedicated named Admin instance (`ridemesh-notifications` via `FCM_FIREBASE_SERVICE_ACCOUNT_JSON`) strictly isolated from OTP IAM &amp; startup latency (`onOtpVerifiedHook` triggers post-commit via `queueMicrotask`/`setImmediate` without ever failing or delaying `/api/otp/verify`).
  - Tightens local `firestore.rules` + `firestore.indexes.json`: blocks all client read/write to `pushDevices`, `pushTokenOwnership`, and `notificationDispatches`, locks `/users/{uid}.notificationsEnabled` from client edits, restricts `/notifications/{id}` updates solely to recipient `read: false -> true` with `readAt == request.time`, and adds the `notifications(recipientId ASC, createdAtMs DESC)` index *(pending deployment approval)*.

</details>

<p align="center">
  <img src="./docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Verification & Test Scorecard

| Verification Suite | Scope &amp; Targets | Result |
| :--- | :--- | :--- |
| **Node Unit &amp; Backend Tests** (`npm test`) | Matching, Captain rules, Payments C1–C6, Earnings C3, Receipts/PDF C4, Razorpay C5, GPS Tracking D1, OTP D1 &amp; Notifications D2.2–D2.3 (`13` test files) | **94 / 94 Passing** |
| **Firebase Auth &amp; Firestore Rules** (`node test/firestoreRules.verify.mjs`) | Participant-only `rideTracking`, `bookingOtps`, `pushDevices`, `pushTokenOwnership`, `notificationDispatches`, `/notifications` read-only transition &amp; C1–C6 ledgers | **30 / 30 Passing** |
| **Physical-Device QA** (`ridemesh-8acbe` + Render OTP / D2.2 APK) | Stage D1 GPS, OTP &amp; Payments (`45/45`) + Stage D2.2 Permissions, Settings UI &amp; Preference Persistence (`18/18`) | **45 / 45 D1 + 18 / 18 D2.2** |
| **Live Hosted Render &amp; Security Probes** | `GET /api/otp/health` (`ok: true`, `firebaseAdminReady: true`, `otpCryptoConfigured: true`, `sparkPlanCompatible: true`) + cross-booking probe | **HTTP 200 / 403 Verified** (`hasOtp: false`) |
| **Headless Chrome Runtime Smoke** | Full Passenger &amp; Captain E2E DOM/auth/route/theme smoke against local emulators | **`fatalEvents: 0`** |
| **Production Bundle &amp; Android Gradle** | Default Vite build (`mockFcm: 0`, `emuUrl: 0`, `liveSecrets: 0`, `otpLocal: 0`, `rzpTestFlagTrue: false`, `pushFlagTrue: false`) + `assembleDebug` + `testDebugUnitTest` | **BUILD SUCCESSFUL** |

### Remaining Limitations

- **Render Free Tier Cold Starts:** The OTP backend runs on Render's Free Web Service and spins down after ~15 minutes of inactivity, adding ~20–30 s latency on the first request after idle (mitigated via automatic client retry and connecting indicators).
- **Foreground GPS Tracking Only:** Live GPS publishing operates while the app is open in the foreground/WebView; native Android background service tracking when the screen is locked or app is closed is not yet implemented.
- **Firebase Spark Plan Quotas &amp; Client Cursor Caps:** Operates within Firebase Spark Free Plan daily read/write/delete limits, public OSRM routing rate limits (throttled client-side), and safety-bounded `20`-page (`5,000`-document) cursor scans for earnings/transaction analytics.
- **OTP Backend Dependency Maintenance:** `server/` carries documented moderate transitive `npm audit` advisories in upstream dependencies (no critical runtime exposure identified during Stage D1 audit; schedule dependency upgrades before commercial launch).
- **Play Store Release Signing &amp; App Check Missing:** Android artifacts are debug-signed APKs for QA (`app-debug.apk`); production keystore signing, R8/ProGuard hardening, and Firebase App Check are not yet configured.
- **Manual Confirmation for Cash &amp; Direct UPI:** Offline Cash and Direct UPI settlements remain Captain-confirmed (`UNVERIFIED_MANUAL` / `DIRECT_UPI`), without automated bank or NPCI settlement verification.
- **Live Real-Money Gateway &amp; Webhooks Disabled:** Razorpay Test Mode (`rzp_test_*`) is disabled by default (`VITE_ENABLE_RAZORPAY_TEST=false`); live gateway settlement (`rzp_live_*`) and hosted payment webhooks (`webhookConfigured: false`) are inactive.
- **Storage Disabled on Spark &amp; Manual Captain KYC:** Firebase Storage remains disabled (`VITE_FIREBASE_STORAGE_ENABLED=false`); document uploads, RTO/Parivahan API verification, and Blaze-backed storage remain inactive.
- **Stage D2 Rollout &amp; Pending Deployment (`stage-d2-notifications`):** Remote push registration and `/api/notifications/*` dispatch remain **disabled by default** (`VITE_ENABLE_PUSH_NOTIFICATIONS=false`, `ENABLE_PUSH_NOTIFICATIONS=false`). Stage D2.3 hardened `firestore.rules` + `firestore.indexes.json`, dedicated GCP IAM service account (`FCM_FIREBASE_SERVICE_ACCOUNT_JSON`), live FCM message delivery tests, and Stage D2.4–D2.6 lifecycle trigger wiring / local scheduled reminders are pending approval and deployment.

<p align="center">
  <img src="./docs/assets/section-divider.svg" alt="" width="100%" />
</p>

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
├── docs/assets/                                      # Custom Forest Green SVG hero, divider & footer visuals
├── public/ridemesh-logo.png                          # Public web logo & favicon
├── render.yaml                                       # Render Free Web Service Blueprint for isolated OTP backend
├── scripts/
│   └── emulatorApproveCaptain.mjs                    # Emulator-only synthetic Captain/Passenger seeder
├── server/                                           # Isolated backends (Render OTP & Notify + local Razorpay Test)
│   ├── src/                                          # otp*, notification*, razorpay* & Firebase Admin modules
│   ├── .env.example                                  # Razorpay local test backend config template (zero secrets)
│   ├── otp.env.example                               # Render OTP + Push Notification config template (zero secrets)
│   └── package.json
├── src/
│   ├── assets/                                       # RideMesh logo & Passenger vehicle category icons
│   │   └── vehicles/                                 # bike.jpg, auto.png, car-go.png, car-xl.png
│   ├── components/
│   │   ├── captain/                                  # Captain headers, earnings dashboard & payment confirmations
│   │   ├── common/                                   # Bottom nav, Leaflet OSM map, NotificationCenter, Logo, Receipts UI
│   │   ├── passenger/                                # Location search, trip, vehicle & SmartShare UI
│   │   └── screens/
│   │       ├── captain/                              # Stage 1 Captain onboarding & verification screens
│   │       └── Screen1..Screen39                     # Auth, Tracking, Settlement, Captain, Receipts & Notification Settings
│   ├── context/RideMeshContext.jsx                   # Shared auth, realtime listeners, trip & routing state
│   ├── firebase/                                     # Firebase config, Auth, Firestore helpers, aggregates & cursor scans
│   ├── hooks/
│   │   └── useRideTracking.js                        # Foreground Captain/Passenger GPS lifecycle & cleanup hook
│   ├── i18n/                                         # 10-language i18next translations & config
│   ├── services/                                     # Matching, geo, GPS, OTP & Notification clients, payments & receipts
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
│   ├── notificationsD2_2.test.js                     # Stage D2.2 permissions, channels, preferences & settings UI tests
│   ├── notificationsD2_3.test.js                     # Stage D2.3 auth, ownership, 250 m GPS, leases, retries & OTP isolation tests
│   └── firestoreRules.verify.mjs                     # 30-check Firebase Auth & Firestore Emulator security suite
├── .env.emulator                                     # Non-secret emulator mode flags for isolated test builds
├── .env.example                                      # Environment variable template (zero credentials)
├── firestore.rules                                   # Security rules (Stage A-D1 live; Stage D2.3 hardened rules pending deploy)
├── firestore.indexes.json                            # Composite indexes (live Stage A-D1 + D2.3 notifications index pending)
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
git checkout stage-d2-notifications   # Stage D2.2-D2.3 notification branch (omit for main v0.4.0-stage-d1)
npm install
npm run dev
```

Preview the production bundle locally:
```bash
npm run preview
```

### 3. Run Automated Tests & Security Verification
```bash
# Unit, GPS tracking, OTP crypto, notification & payment tests (94/94)
npm test

# Firebase Auth + Firestore Emulator security & Stage A-D2.3 rules suite (30/30)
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
- `VITE_ENABLE_PUSH_NOTIFICATIONS=false` *(Default disabled until Stage D2.3 rules &amp; Render FCM IAM are deployed)*

*(Keep `VITE_FIREBASE_STORAGE_ENABLED=false`, `VITE_ENABLE_RAZORPAY_TEST=false`, and `VITE_ENABLE_PUSH_NOTIFICATIONS=false` by default while on the Spark Free Plan until Stage D2 push rollout is explicitly enabled.)*

### 6. Hosted Stage D1 OTP & Stage D2.3 Notification Backend (Render Free Web Service)
The dynamic 4-digit OTP and notification routes run on the isolated Express backend (`render.yaml`, `rootDir: server`, `npm run start:otp`), connecting to `ridemesh-8acbe` with separate least-privilege Firebase Admin service accounts:
1. **OTP Credentials (Active on Render):** Configure `FIREBASE_PROJECT_ID=ridemesh-8acbe`, `FIREBASE_SERVICE_ACCOUNT_JSON` (`Cloud Datastore User` + `Firebase Authentication Viewer`), `OTP_HMAC_SECRET`, and `OTP_ENCRYPTION_KEY` in **Render Dashboard → Environment**.
2. **Notification Credentials (Isolated, Inactive by Default):** Keep `ENABLE_PUSH_NOTIFICATIONS="false"` until approved for rollout, then provision a separate service account (`Cloud Datastore User` + `Firebase Authentication Viewer` + FCM send permission) in `FCM_FIREBASE_SERVICE_ACCOUNT_JSON` without altering OTP IAM permissions. See `server/otp.env.example`.
3. Verify readiness at `https://<your-render-service>.onrender.com/api/otp/health` and `/api/notifications/health`.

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

<br />

<div align="center">
  <img src="./docs/assets/footer-banner.svg" alt="RideMesh — Built for the Indian Urban Mobility Ecosystem" width="100%" />
</div>
