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

The repository contains:
1. **Native Android App (`android/`)** — Powered by **Kotlin**, **Jetpack Compose**, **MapLibre Native Android SDK**, **OpenStreetMap** (Photon geocoding & road routing), **Google Play Services Fused Location**, and **Firebase** (`Auth`, `Firestore`, `Realtime Database`).
2. **React + Vite Web Companion (`src/`)** — A modular Passenger & Captain web experience backed by **OpenStreetMap Nominatim** search, Firebase/`localStorage` persistence, and deterministic algorithmic unit tests.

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
Feasible candidates are scored in `[0, 100]` after passing hard filters (driver availability, seat capacity, departure time tolerance, corridor proximity, detour limit, and vehicle category):

$$\text{Score} = w_{\text{route}} \cdot S_{\text{route}} + w_{\text{time}} \cdot S_{\text{time}} + w_{\text{pickup}} \cdot S_{\text{pickup}} + w_{\text{cap}} \cdot S_{\text{cap}} - w_{\text{wait}} \cdot P_{\text{wait}} - w_{\text{detour}} \cdot P_{\text{detour}}$$

### Transparent Multi-Modal Fare Model (`CostCalculator`)
Fares scale transparently by vehicle class (**Bike**, **Auto**, **Cab Go**, **Cab XL**), road distance, duration, corridor toll sharing, and SmartShare occupant splitting in Indian Rupees (`₹ INR`).

---

## Project Structure

```text
RideMesh/
├── android/                                          # Native Android Kotlin + Compose Project
│   └── app/src/main/
│       ├── java/com/ridemesh/app/
│       │   ├── data/                                 # Models & Repositories (Auth, Ride, Admin)
│       │   ├── domain/                               # Matching, Pickup, Cost, OSM Geo, Lifecycle
│       │   ├── ui/
│       │   │   ├── components/                       # MapContainer, RideMeshBottomBar, RideMeshLogo
│       │   │   ├── navigation/                       # Screen routes & RideMeshNavGraph
│       │   │   ├── screens/                          # PassengerHomeScreen & all Compose screens
│       │   │   ├── theme/                            # Material 3 colors & typography
│       │   │   └── viewmodel/                        # Passenger, Driver, Auth, Admin ViewModels
│       │   ├── MainActivity.kt                       # Jetpack Compose entry activity
│       │   └── RideMeshApplication.kt                # MapLibre & crash handler initialization
│       └── res/drawable/ridemesh_logo.png            # Canva RideMesh logo drawable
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

---

## License

Developed for the Indian Urban Mobility Ecosystem.
