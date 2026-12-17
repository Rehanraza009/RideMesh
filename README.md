<div align="center">

<img src="./public/ridemesh-logo.png" alt="RideMesh — Smart Rides. Better Connections." width="140" />

# RideMesh — Smart Rides. Better Connections.

**Intelligent Corridor Carpooling & Multi-Modal Mobility Platform**  
*Built for Indian Urban Corridors • React 18 + Vite + Bootstrap 5 + Capacitor 8 Android*

[![Capacitor Android](https://img.shields.io/badge/Android-Capacitor%208%20%2B%20Kotlin-0B2B26?style=for-the-badge&logo=android)](https://github.com/Rehanraza009/RideMesh)
[![Leaflet OSM](https://img.shields.io/badge/Maps-Leaflet%20%2B%20OpenStreetMap-235347?style=for-the-badge&logo=openstreetmap)](https://github.com/Rehanraza009/RideMesh)
[![Unit Tests](https://img.shields.io/badge/Node%20Tests-22%2F22%20Passing-163832?style=for-the-badge&logo=node.js)](https://github.com/Rehanraza009/RideMesh)
[![Firebase](https://img.shields.io/badge/Backend-Firebase%20%2B%20Firestore%20%2B%20Storage-8EB69B?style=for-the-badge&logo=firebase)](https://github.com/Rehanraza009/RideMesh)

</div>

---

## Overview

**RideMesh** is an intelligent ride-sharing and corridor carpooling platform tailored for Indian urban routes (such as **Greater Noida – Noida – Delhi NCR**). It connects Passengers and Captains through multi-factor route matching, SmartShare cost splitting, optimized pickup hubs, and live OpenStreetMap navigation.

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
- **Light & Dark Themes:** Full theme switching paired with Bootstrap 5 utilities, `Lucide React` icons, and scoped `.rm-cap-*` styling (`src/styles/captain.css`) for the Captain portal.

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

    subgraph L3["Matching, Safety & Captain Services"]
        MATCH["Multi-Factor Ride Matching Engine & SmartShare Split"]
        PICKUP["Dynamic Pickup Point Optimizer & Cost Calculator"]
        CAP["Captain Rules & Storage Service (Plate/Seat Validation + Private Docs)"]
        GEO["OpenStreetMap Nominatim Geocoding + Leaflet Routing"]
    end

    subgraph L4["Persistence & Storage"]
        FIREBASE["Firebase Auth, Firestore & Storage (with localStorage fallback)"]
    end

    L1 --> L2
    L2 --> L3
    L3 --> L4
```

---

## Implemented Modules

### 1. Passenger Experience (Protected Production Flow)
- **Home Dashboard & Discovery (`PassengerHomeDashboard.jsx`, `Screen8_HomePassenger.jsx`)**: Clean dashboard with live GPS location, notification center, custom vehicle category icons (`src/assets/vehicles/`), service shortcuts, and quick saved-place actions.
- **OpenStreetMap & Leaflet (`GoogleMapView.jsx`)**: Live GPS marker, pickup/destination markers, route polyline fitting, and interactive address selection (`LocationSearchPanel.jsx`).
- **Step-by-Step Booking Flow**:
  - `TripPlanningSheet.jsx`: Route distance, duration, rider count, and Ride Now / Schedule options.
  - `VehicleSelectionSheet.jsx`: Fare, ETA, and custom vehicle cards across **Bike**, **Auto**, **Cab Go**, and **Cab XL**.
  - `MatchingAndSmartShareView.jsx`: Intelligent ride ranking, SmartShare compatibility, and pickup optimization (`Screen12_PickupPointMap.jsx`).
  - `Screen13_ConfirmRequest.jsx`, `Screen15_ActiveRideTracking.jsx`, `Screen21_RideHistory.jsx`: Explicit confirmation, real-time ride status listeners, and ride history tabs.
- **Profile & Gallery Upload (`Screen26_Profile.jsx`, `profilePhotoService.js`)**: Capacitor Camera (`@capacitor/camera`) and web gallery upload with compression and Firebase Storage persistence.
- **Multilingual & Accessibility (`src/i18n/`, `LanguageSelectionModal.jsx`, `voiceService.js`)**: 10 supported languages with persisted selection and Easy Mode / voice assistance.

### 2. Captain / Driver Module — Stage 1 (Onboarding & Verification)
Implemented with dedicated routes, scoped styling (`src/styles/captain.css`), and strict state persistence without modifying the Passenger module:
- **Entry & Verification Routing (`Screen1_Splash.jsx`, `Screen2_Onboarding1.jsx`, `Screen5_Login.jsx`, `Screen7_ChooseRole.jsx`)**: Direct Captain Portal access from Welcome/Login and role selection, automatically resuming incomplete onboarding or verification status rather than bypassing to the dashboard.
- **Stage 1 Screens (`src/components/screens/captain/`)**:
  - `CaptainWelcomeScreen.jsx` (`/captain/welcome`): Branded onboarding hero with Register, Login, and Language selector.
  - `CaptainLoginScreen.jsx` (`/captain/login`): Firebase login, Forgot Password reset, Demo Captain login, and Captain Onboarding test flow.
  - `CaptainRegisterScreen.jsx` (`/captain/register`): Full name, phone, email, DOB (18+ validation), password, and compressed profile photo upload.
  - `CaptainVehicleCategoryScreen.jsx` (`/captain/vehicle-category`): Dedicated **Bike** (1 passenger seat cap), **Auto**, **Cab Go**, and **Cab XL** selection cards.
  - `CaptainVehicleRegistrationScreen.jsx` (`/captain/vehicle-registration`): Make, model, Indian state & BH-series registration plate validation (`validateIndianVehiclePlate`), colour, year, seat capacity checks excluding driver seat (`validatePassengerCapacity`), and vehicle photo upload.
  - `CaptainDocumentUploadScreen.jsx` (`/captain/documents`): Driving Licence, RC, Insurance, and Permit uploads to owner-only Firebase Storage paths (`/verification/{uid}/...`, enforced in `storage.rules`) with preview, replace, and retry states.
  - `CaptainVerificationStatusScreen.jsx` (`/captain/verification`): Displays real persisted states (`registration_incomplete`, `documents_submitted`, `verification_pending`, `approved`, `rejected`, `additional_info_required`) without fake auto-approval.
- **Captain Rules & Persistence (`captainRules.js`, `captainService.js`)**: Pure validation helpers, plate masking, draft persistence (`localStorage` + Firestore `users` / `vehicles`), and next-screen resolution.
- **Existing Operations Views (`Screen22_DriverDashboard.jsx`, `Screen23_CreateRide.jsx`, `Screen14_RequestReceived.jsx`)**: Approved Captains access ride creation, listings, and incoming requests.

### 3. Geospatial Intelligence & Safety Services
- **Multi-Factor Compatibility (`matchingEngine.js`)**: Filters candidates by active status, seat count, time window (`<= 45 min`), origin/destination proximity, detour threshold, and vehicle category, ranking feasible matches in `[0, 100]`.
- **Transparent Fare & Split (`costCalculator.js`)**: Corridor operating cost calculations with SmartShare occupancy splits and GST breakdown.
- **Pickup Hub Optimization (`pickupOptimizer.js`)**: Evaluates transit pickup points by passenger walk distance vs driver detour utility.
- **Lifecycle & Safety (`rideLifecycle.js`, `routeDeviationService.js`, `evaluationEngine.js`)**: Role-authorized state transitions, anti-jitter route deviation checks, and deterministic benchmark evaluation (`CSV` export).

---

## Project Structure

```text
RideMesh/
├── android/                                          # Capacitor 8 Android shell + Gradle project
│   └── app/src/main/
│       ├── java/com/ridemesh/app/MainActivity.kt     # BridgeActivity + runtime GPS/audio permissions
│       └── assets/public/                            # Synced Vite production bundle
├── public/ridemesh-logo.png                          # Public web logo & favicon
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
│   ├── context/RideMeshContext.jsx                   # Shared auth, trip, language & routing state
│   ├── firebase/                                     # Firebase Auth, Firestore, Messaging & Storage
│   ├── i18n/                                         # 10-language i18next translations & config
│   ├── services/                                     # Matching, cost, pickup, OSM geo, Captain rules
│   ├── styles/captain.css                            # Scoped Forest Green styles for Captain UI
│   ├── App.jsx                                       # Main router & role/auth guards
│   └── main.jsx                                      # Vite + Bootstrap + i18n bootstrap
├── test/
│   ├── matching.test.js                              # Matching, cost, pickup, lifecycle & eval suites
│   └── captainStage1.test.js                         # Indian plate, capacity & verification routing tests
├── firestore.rules                                   # Owner-scoped user & vehicle Firestore rules
├── storage.rules                                     # Private /verification/{uid}/... & /vehicles/... rules
├── capacitor.config.json
├── package.json
└── vite.config.js
```

---

## Getting Started

### 1. Prerequisites
- **Node.js 18+** and **npm 9+**
- **JDK 17** and **Android SDK / Android Studio** (for APK builds)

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

### 3. Run Tests & Production Build
```bash
npm test
npm run build
```

Current Node test suite (`node --test test/**/*.test.js`) runs **22 test cases passing** (`# tests 22`, `# suites 6`, 7 top-level groups):
- Captain Stage 1 validation & verification routing (`3` tests)
- Matching Engine candidate filtering & scoring (`8` tests)
- Dynamic Pickup Optimizer (`2` tests)
- Cost Calculator (`2` tests)
- Ride Lifecycle State Machine (`2` tests)
- Route Deviation Monitor (`2` tests)
- Research Evaluation & CSV Export (`2` tests)

### 4. Sync & Build Android APK
```powershell
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug testDebugUnitTest --no-daemon
```
The debug APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`.

### 5. Firebase Environment Variables (Optional Local Fallback)
For live cloud Auth, Firestore, and Storage, set in `.env`:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID`

When these keys are unset, `src/firebase/firestore.js` and `captainService.js` fall back gracefully to `localStorage` so onboarding, search history, and local test flows continue functioning offline.

---

## License

Developed for the Indian Urban Mobility Ecosystem.
