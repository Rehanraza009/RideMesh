<div align="center">

<img src="./public/ridemesh-logo.png" alt="RideMesh — Connecting Mobility" width="140" />

# RideMesh — Connecting Mobility

**Dynamic Corridor Carpooling & Multi-Modal Mobility Platform**  
*Built for Indian Urban Corridors • Native Kotlin Jetpack Compose (Android) + React & Vite (Web)*

[![Android Compose](https://img.shields.io/badge/Android-Kotlin%20%2B%20Jetpack%20Compose-2864F0?style=for-the-badge&logo=android)](https://github.com/Rehanraza009/RideMesh)
[![MapLibre OSM](https://img.shields.io/badge/Maps-MapLibre%20%2B%20OpenStreetMap-35D6B0?style=for-the-badge&logo=openstreetmap)](https://github.com/Rehanraza009/RideMesh)
[![Unit Tests](https://img.shields.io/badge/Web%20Tests-18%2F18%20Passing-101B35?style=for-the-badge&logo=node.js)](https://github.com/Rehanraza009/RideMesh)
[![Firebase](https://img.shields.io/badge/Backend-Firebase%20%2B%20Firestore-F59E0B?style=for-the-badge&logo=firebase)](https://github.com/Rehanraza009/RideMesh)

</div>

---

## Overview

**RideMesh** is a corridor-aware carpooling and multi-modal ride-hailing platform designed for high-density Indian commuter routes (such as **Greater Noida – Noida – Delhi NCR**).

The repository contains two complementary applications:
1. **Native Android App (`android/`)** — Active Android entry point (`MainActivity.kt` launches the Jetpack Compose `RideMeshNavGraph` directly). Built with **Kotlin**, **Jetpack Compose**, **MapLibre Native Android SDK**, **OpenStreetMap** (Photon geocoding & road routing), **Google Play Services Fused Location**, and **Firebase** (`Auth`, `Firestore`, `Realtime Database`).
2. **React + Vite Web Companion (`src/`)** — A modular Passenger & Captain web application powered by **OpenStreetMap Nominatim** autocomplete, automatic **Firestore / `localStorage`** persistence fallback when `VITE_FIREBASE_*` environment variables are unset, and algorithmic Node unit tests (`capacitor.config.json` bundles Vite output separately from the native Compose UI).

---

## Brand Identity

- **Logo Asset:** Custom **RideMesh — Connecting Mobility** emblem (`android/app/src/main/res/drawable/ridemesh_logo.png`, `src/assets/ridemesh-logo.png`, `public/ridemesh-logo.png`)
- **Primary Palette:**
  - Deep Navy: `#101B35`
  - Electric Blue: `#2864F0`
  - Mint Accent: `#35D6B0`
  - Light Surface: `#F5F7FB`

---

## System Architecture

```mermaid
flowchart TD
    subgraph L1["Layer 1: Client Applications"]
        ANDROID["Native Android App (Kotlin + Jetpack Compose + MapLibre)"]
        WEB["React + Vite Web App (Modular Passenger & Captain Flows)"]
    end

    subgraph L2["Layer 2: Navigation & Lifecycle"]
        AUTH["Firebase Auth & Role Routing (Passenger / Captain / Admin)"]
        STATE["Validated Ride Lifecycle State Machine & Live Listeners"]
    end

    subgraph L3["Layer 3: Geospatial Intelligence"]
        MATCH["Multi-Factor Ride Matching Engine\n(Route, Time, Pickup Proximity, Capacity, Detour)"]
        PICKUP["Dynamic Pickup Point Optimizer (Walk vs. Detour Utility)"]
        COST["Transparent Operating Cost & SmartShare Split Calculator"]
        GEO["OpenStreetMap Geocoding (Photon / Nominatim) & Routing"]
    end

    subgraph L4["Layer 4: Maps & Cloud Persistence"]
        MAPLIBRE["MapLibre Native SDK + OSM Tiles"]
        FIREBASE["Cloud Firestore & Realtime Database"]
    end

    L1 --> L2
    L2 --> L3
    L3 --> L4
```

---

## Implemented Features

### Native Android App (`android/`)
- **Map-First Passenger Home (`PassengerHomeScreen.kt`)**:
  - Clean floating header displaying the `R.drawable.ridemesh_logo` asset, interactive **Pickup Location** selector, and **Profile** button.
  - **MapLibre OpenStreetMap (`MapContainer.kt`)**: Full-screen OSM standard / Carto Positron tile switching, zoom controls, route polyline rendering, and tap-to-pick coordinates (`Set on Map`).
  - **Runtime GPS Pickup Detection**: Uses `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` runtime permissions + `LocationServices.getFusedLocationProviderClient` + `OsmGeocodingService.reverseGeocode(...)`.
  - **Route & Vehicle Selection**: `"Where to?"` trigger, OSM Photon search-as-you-type autocomplete overlay, pickup/destination swap, `Ride Now` vs `Schedule` picker, **RideMesh SmartShare**, and **Bike / Auto / Cab Go / Cab XL** fare & availability cards (`CostCalculator`).
- **Captain & Operations Modules**: Dedicated Driver dashboard/ride creation (`DriverDashboardScreen.kt`, `DriverCreateRideScreen.kt`, `DriverRequestsScreen.kt`) and Admin verification console (`AdminDashboardScreen.kt`, `AdminViewModel.kt`).

### React + Vite Web App (`src/`)
- **Step-by-Step Passenger Flow (`Screen8_HomePassenger.jsx` + `src/components/passenger/`)**:
  - `LocationSearchPanel.jsx`: Debounced OpenStreetMap Nominatim address search, GPS pickup shortcut, user-configured **Home / Work** saved places, and persisted **Recent Searches**.
  - `TripPlanningSheet.jsx`: Route metrics summary, stops, rider count, and departure timing.
  - `VehicleSelectionSheet.jsx`: Bike, Auto, Cab Go, and Cab XL fare calculation cards.
  - `MatchingAndSmartShareView.jsx`: SmartShare carpooling results, pickup point optimization, and explicit **Confirm Booking** confirmation with inline error handling.
- **Booking & Trip Lifecycle (`RideMeshContext.jsx`, `Screen15`, `Screen19`, `Screen21`)**:
  - Real request/ride listeners (`rideRequestService.subscribeRequest`, `rideService.subscribeRide`), persisted upcoming/completed/cancelled trip history, and clean empty states.
- **Role-Based Bottom Navigation (`AndroidBottomNav.jsx`)**: Clean **Home**, **Rides**, **Activity**, and **Profile** tabs for Passengers.

---

## Matching & Cost Formulation

### Multi-Factor Compatibility Score (`MatchingEngine`)
Feasible candidates are scored in `[0, 100]` after passing hard constraints (active driver status, seat availability, `<= 45 min` departure tolerance, `<= 5.0 km` origin proximity, `<= 6.0 km` destination proximity, `<= 4.5 km` detour limit, and vehicle category):

$$\text{Score} = w_{\text{route}} \cdot S_{\text{route}} + w_{\text{time}} \cdot S_{\text{time}} + w_{\text{pickup}} \cdot S_{\text{pickup}} + w_{\text{cap}} \cdot S_{\text{cap}} - w_{\text{wait}} \cdot P_{\text{wait}} - w_{\text{detour}} \cdot P_{\text{detour}}$$

| Weight | Value | Factor |
| :--- | :---: | :--- |
| `w_route` | `0.35` | Spatial corridor overlap |
| `w_time` | `0.25` | Departure window alignment |
| `w_pickup` | `0.15` | Pickup proximity & feasibility |
| `w_capacity` | `0.10` | Available seat capacity fit |
| `w_wait_penalty` | `0.08` | Passenger waiting time penalty |
| `w_detour_penalty` | `0.07` | Driver corridor detour penalty |

### Transparent Multi-Modal Fare Model (`CostCalculator`)
- **Native Android (`CostCalculator.kt`)**: Base + per-km + per-minute rates across **Bike** (`₹20` base, `₹5.50/km`), **Auto** (`₹30` base, `₹8.50/km`), **Cab Go** (`₹50` base, `₹12.00/km`), and **Cab XL** (`₹80` base, `₹16.50/km`), splitting route tolls (`₹30`) and operating costs transparently when SmartShare occupancy > 1.
- **Web Companion (`costCalculator.js`)**: Divides trip operating expenditure (`₹6.50/km` + corridor toll `₹30`) across driver + co-riders plus platform maintenance fee (`₹5` + `18%` GST).

### Dynamic Pickup Optimization (`PickupOptimizer`)
Evaluates verified transit hubs (such as Metro gates, campus exits, and expressway service ramps) by balancing **passenger walking distance** against **driver corridor detour**, lighting/accessibility scores, and time saved.

### Corridor Safety & Research Evaluation (Layer 5)
- **Route-Deviation Monitoring (`routeDeviationService.js` / `RouteDeviationMonitor.kt`)**: Evaluates GPS coordinates against the planned corridor polyline (`DEFAULT_THRESHOLD_METERS = 500 m`, `CONSECUTIVE_BREACH_COUNT = 2`, and `MIN_SPEED_MS = 1.5 m/s` anti-jitter threshold) without flagging traffic stops or missing telemetry as false deviations.
- **Benchmark Evaluation Engine (`evaluationEngine.js` / `ResearchEvaluationEngine.kt`)**: Compares four strategies (*Nearest Driver*, *Fixed Pickup*, *Rule-Based Matching*, and *RideMesh Weighted Matching + Pickup Optimization*) across match success rate, latency, wait time, detour, fare (`₹`), acceptance rate, and CO₂ saved, with CSV export support.

---

## Project Structure

```text
RideMesh/
├── android/                                          # Native Android Kotlin + Compose Project
│   └── app/src/
│       ├── main/
│       │   ├── java/com/ridemesh/app/
│       │   │   ├── data/                             # Models & Repositories (Auth, Ride, Admin)
│       │   │   ├── domain/                           # Matching, Pickup, Cost, OSM Geo, Lifecycle
│       │   │   ├── ui/
│       │   │   │   ├── components/                   # MapContainer, RideMeshBottomBar, RideMeshLogo
│       │   │   │   ├── navigation/                   # Screen routes & RideMeshNavGraph
│       │   │   │   ├── screens/                      # PassengerHomeScreen & all Compose screens
│       │   │   │   ├── theme/                        # Material 3 colors & typography
│       │   │   │   └── viewmodel/                    # Passenger, Driver, Auth, Admin ViewModels
│       │   │   ├── MainActivity.kt                   # Jetpack Compose entry activity
│       │   │   └── RideMeshApplication.kt            # MapLibre & crash handler initialization
│       │   └── res/drawable/ridemesh_logo.png        # Canva RideMesh logo drawable
│       └── test/java/com/ridemesh/app/               # Kotlin unit tests (Matching, OSM, Admin)
├── public/ridemesh-logo.png                          # Public web logo & favicon asset
├── src/
│   ├── assets/ridemesh-logo.png                      # Bundled Vite Canva logo asset
│   ├── components/
│   │   ├── common/                                   # AndroidBottomNav, RideMeshLogo, GoogleMapView
│   │   ├── passenger/                                # Modular Location, Trip, Vehicle & Match sheets
│   │   └── screens/                                  # Passenger & Driver screen components
│   ├── context/RideMeshContext.jsx                   # Persisted state, search & booking flows
│   ├── firebase/                                     # Firebase config & Firestore/localStorage adapter
│   └── services/                                     # Matching engine, cost calculator, geoUtils & APIs
├── test/matching.test.js                             # 18 Node unit tests across 6 suites
├── package.json
└── vite.config.js
```

---

## Getting Started

### 1. Native Android Build (Kotlin + Jetpack Compose)
Requires **Android Studio** and **JDK 17**:

```powershell
cd android
.\gradlew.bat assembleDebug
.\gradlew.bat testDebugUnitTest
```

Or open the `android/` directory directly in Android Studio and run on an Android device/emulator (`minSdk 24`, `compileSdk 35`).

Android test suites in `android/app/src/test/java/com/ridemesh/app/`:
- `MatchingEngineTest.kt`
- `OsmMappingTest.kt`
- `AdminVerificationTest.kt`

### 2. Web App & Unit Tests (React + Vite)
Requires **Node.js 18+** and **npm 9+**:

```bash
git clone https://github.com/Rehanraza009/RideMesh.git
cd RideMesh
npm install
npm run dev
```

Run tests and production bundle:

```bash
npm test
npm run build
```

### 3. Firebase Configuration (Optional for Web Local Mode)
For live cloud Firestore sync on the web app, define the following in `.env`:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID`

When `VITE_FIREBASE_*` keys are unset, `src/firebase/firestore.js` automatically falls back to `localStorage` persistence so the Passenger booking, search history, and tracking flows still operate locally.

---

## License

Developed for the Indian Urban Mobility Ecosystem.
