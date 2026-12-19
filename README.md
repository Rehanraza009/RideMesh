<div align="center">

<img src="./public/ridemesh-logo.png" alt="RideMesh — Smart Rides. Better Connections." width="140" />

# RideMesh — Smart Rides. Better Connections.

**Intelligent Corridor Carpooling & Multi-Modal Mobility Platform**  
*Built for Indian Urban Corridors • React 18 + Vite + Bootstrap 5 + Capacitor 8 Android*

[![Capacitor Android](https://img.shields.io/badge/Android-Capacitor%208%20%2B%20Kotlin-0B2B26?style=for-the-badge&logo=android)](https://github.com/Rehanraza009/RideMesh)
[![Leaflet OSM](https://img.shields.io/badge/Maps-Leaflet%20%2B%20OpenStreetMap-235347?style=for-the-badge&logo=openstreetmap)](https://github.com/Rehanraza009/RideMesh)
[![Unit Tests](https://img.shields.io/badge/Node%20Tests-27%2F27%20Passing-163832?style=for-the-badge&logo=node.js)](https://github.com/Rehanraza009/RideMesh)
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

    subgraph L3["Matching, Booking & Safety Services"]
        MATCH["Multi-Factor Ride Matching Engine & SmartShare Split"]
        BOOK["Atomic Firestore Booking & Seat Transaction Service"]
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

---

## Verification & Test Summary

- **Node Unit & Service Tests (`npm test`):** **27 / 27 passing** across 7 suites (`test/matching.test.js`, `test/captainStage1.test.js`) covering Indian plate & seat validation, limited Captain dashboard routing, document specs, matching engine hard constraints & instant `timingMode=now` Bike discovery, pickup optimization, fare calculation, lifecycle FSM, route deviation, and evaluation benchmarks.
- **Firebase Auth & Firestore Emulator Security Suite (`node test/firestoreRules.verify.mjs`):** **15 / 15 checks passing**, verifying unauthenticated denial, role-switch & rating/finance tamper prevention, unverified Captain restrictions, concurrent booking race seat conservation, atomic seat restoration, rebooking stale-field rejection, duplicate overwrite denial, and premature completion prevention.
- **Real-Device Live Testing (`ridemesh-8acbe`):** **11 / 11 live device checks passed** across separate Android Passenger and test-approved Captain accounts (auth/profile persistence, Captain vehicle onboarding & limited mode, Bike instant ride publish/discovery, atomic confirm/accept/cancel seat lifecycle, and end-to-end ride completion).
- **Production Bundle Hygiene (`npm run build`):** Confirmed `PROD_BUNDLE_AUDIT_HITS=0` (zero emulator URLs, synthetic accounts, or dev diagnostic logs in `dist/`).

---

## Project Structure

```text
RideMesh/
├── android/                                          # Capacitor 8 Android shell + Gradle project
│   └── app/src/main/
│       ├── java/com/ridemesh/app/MainActivity.kt     # BridgeActivity + runtime GPS/audio permissions
│       └── assets/public/                            # Synced Vite production bundle
├── public/ridemesh-logo.png                          # Public web logo & favicon
├── scripts/
│   └── emulatorApproveCaptain.mjs                    # Emulator-only synthetic Captain/Passenger seeder
├── src/
│   ├── assets/                                       # RideMesh logo & Passenger vehicle category icons
│   │   └── vehicles/                                 # bike.jpg, auto.png, car-go.png, car-xl.png
│   ├── components/
│   │   ├── captain/CaptainUI.jsx                     # Captain headers, step bar & vehicle SVGs
│   │   ├── common/                                   # Bottom nav, Leaflet OSM map, Logo, UI kit
│   │   ├── passenger/                                # Location search, trip, vehicle & SmartShare UI
│   │   └── screens/
│   │       ├── captain/                              # Stage 1 Captain onboarding & verification screens
│   │       └── Screen1..Screen30                     # Splash, Auth, Passenger & Captain views
│   ├── context/RideMeshContext.jsx                   # Shared auth, realtime listeners, trip & routing state
│   ├── firebase/                                     # Firebase config, Auth, Firestore helpers & Storage guard
│   ├── i18n/                                         # 10-language i18next translations & config
│   ├── services/                                     # Matching, geoUtils, cost, pickup, ride & booking services
│   ├── styles/captain.css                            # Scoped Forest Green styles for Captain UI
│   ├── App.jsx                                       # Main router & role/auth guards
│   └── main.jsx                                      # Vite + Bootstrap + i18n bootstrap
├── test/
│   ├── matching.test.js                              # Matching, cost, pickup, lifecycle & Stage B unit tests
│   ├── captainStage1.test.js                         # Indian plate, capacity & verification routing tests
│   └── firestoreRules.verify.mjs                     # 15-check Firebase Auth & Firestore Emulator security suite
├── .env.emulator                                     # Non-secret emulator mode flags for isolated test builds
├── .env.example                                      # Environment variable template (zero credentials)
├── firestore.rules                                   # Production Stage B Firestore security rules
├── firestore.indexes.json                            # Production composite indexes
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
# Unit & Stage B matching/lifecycle tests (27/27)
npm test

# Firebase Auth + Firestore Emulator security suite (15/15)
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
