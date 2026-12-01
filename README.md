<div align="center">

# 🚗 RideMesh — Move Smarter.

**An Intelligent Dynamic Carpooling and Real-Time Mobility Management System**  
*Built for Indian Urban Corridors • React + Capacitor + Kotlin Jetpack Compose • Algorithmic Multi-Factor Matching*

[![Build Status](https://img.shields.io/badge/Build-Passing-10B981?style=for-the-badge&logo=vite)](https://github.com/Rehanraza009/RideMesh)
[![Unit Tests](https://img.shields.io/badge/Tests-18%2F18%20Passing-2563EB?style=for-the-badge&logo=node.js)](https://github.com/Rehanraza009/RideMesh)
[![Android Compose](https://img.shields.io/badge/Android-Jetpack%20Compose%20%2B%20Capacitor-38B2AC?style=for-the-badge&logo=android)](https://github.com/Rehanraza009/RideMesh)
[![MapLibre](https://img.shields.io/badge/Native%20Maps-MapLibre%20OSM-F59E0B?style=for-the-badge&logo=openstreetmap)](https://github.com/Rehanraza009/RideMesh)
[![Market](https://img.shields.io/badge/Market-India%20(%E2%82%B9%20INR)-E11D48?style=for-the-badge)](https://github.com/Rehanraza009/RideMesh)

</div>

---

## 📌 Overview

**RideMesh** is a dynamic carpooling and real-time mobility management platform tailored for high-density Indian commuter corridors (such as the **Greater Noida – Noida – Delhi NCR Expressway**).

Instead of relying on high-commission solo cab dispatch, RideMesh combines **corridor-aware multi-factor ride matching**, **dynamic pickup-point optimization**, and a **transparent fair-share operating cost model** (₹ INR) across both a **React + Vite + Capacitor** mobile web application and a **Kotlin + Jetpack Compose + MapLibre** native Android codebase.

---

## 📐 System Architecture (5-Layer Design)

```mermaid
flowchart TD
    subgraph L1["Layer 1: Commuter & Operations UI"]
        UI_PASS["Passenger Flow (Home, Discovery, Tracking, Chat, SOS)"]
        UI_CAPT["Captain / Driver Dashboard & Ride Publishing"]
        UI_ADMIN["Native Kotlin Admin & Verification Console"]
    end

    subgraph L2["Layer 2: Application & Lifecycle Services"]
        AUTH["Firebase Auth (+91 / Google / Email)"]
        DISCOV["Immediate Debounced Corridor Discovery"]
        LIFECYCLE["6-Stage Active Ride Progression & State Machine"]
    end

    subgraph L3["Layer 3: Geospatial Intelligence Engine"]
        MATCH["Multi-Factor Matching Engine\n(Route, Time, Pickup, Capacity, Wait & Detour Penalties)"]
        OPT_PICK["Dynamic Pickup Point Optimizer (Walk vs. Detour Utility)"]
        DEV_MON["Route Deviation & Corridor Telemetry Monitor"]
        COST["Fair-Share Operating Cost & Fuel Split Calculator"]
    end

    subgraph L4["Layer 4: Mapping & Cloud Infrastructure"]
        MAPS["MapLibre Native SDK (Android) & Interactive Map View (Web)"]
        FIREBASE["Cloud Firestore, Realtime Database & Cloud Storage"]
    end

    subgraph L5["Layer 5: Verification & Benchmarking"]
        TESTS["Node Test Runner (18/18 Unit Tests Across 6 Suites)"]
        BENCH["Evaluation Engine & Deterministic CSV Benchmark"]
    end

    L1 --> L2
    L2 --> L3
    L3 --> L4
    L5 -.-> L3
```

---

## 🌟 Core Features

### 1. 🧭 Streamlined Passenger Experience (`Screen8_HomePassenger.jsx`)
- **Personalized Home & Map-First Layout:** Clean RideMesh header with greeting, unread notification indicator, profile shortcut, floating route summary pill, and GPS recenter button.
- **In-Place Location Selection:** Direct editable Pickup (🟢) and Destination (🔴) inputs with instant clear controls, one-tap location swap, focus-aware verified transit hub chips (*Pari Chowk, Noida Sector 62, Galgotias University, Botanical Garden, Connaught Place, Knowledge Park II*), and same-location validation.
- **Ride Timing & Riders:** Quick toggle between `Ride Now` and `Schedule`, plus an interactive rider count stepper (`1–4`).
- **4 Indian Mobility Categories:**
  - 🛵 **Bike** — Fastest through traffic (1 seat)
  - 🛺 **Auto** — Eco-friendly urban transit (up to 3 seats)
  - 🚗 **Cab Go** — Comfortable AC carpool (up to 4 seats)
  - 🚙 **Cab XL** — Spacious 6–7 seater SUV/MUV carpool
- **SmartShare Best Match Card:** Highlights the top-ranked captain with algorithmic compatibility score (`% Fit`), 4-metric breakdown (*Route Overlap, Added Waiting, Driver Detour, Estimated Savings*), verified badge, vehicle & plate info, and solo-vs-shared fare comparison.
- **Explicit Booking Review Sheet:** Displays route summary, captain details, itemized fare breakdown (base fare, distance fare, SmartShare discount, platform fee), UPI/Cash payment selector, and an explicit **Confirm Booking** button before creating a booking.

### 2. 🛰️ 6-Stage Active Ride Tracking (`Screen15_ActiveRideTracking.jsx`)
- Interactive **6-Stage Ride Status Stepper**:
  1. **Finding Captain**
  2. **Captain Assigned**
  3. **Captain Arriving** (live ETA & distance countdown)
  4. **Captain Reached Pickup**
  5. **Ride Started**
  6. **Ride Completed**
- Includes **Security OTP Badge** (`4829`), Share Trip, direct **Call**, **In-App Chat** (`Screen18`), **Emergency SOS** (`Screen17`), and **Cancel Ride** confirmation dialog.

### 3. 📱 Role-Aware Navigation & Theme Support (`AndroidBottomNav.jsx`)
- **Passenger Navigation:** 4 consistent tabs — **Home**, **My Rides**, **Activity**, and **Profile** with Android safe-area padding.
- **Driver Navigation:** **Home**, **My Rides**, **Earnings**, and **Profile**.
- **Light & Dark Themes:** Full CSS variable theming (`[data-theme="dark"]` & light defaults).

### 4. 🤖 Native Android Module (`android/`)
- **Kotlin + Jetpack Compose** (`compileSdk 35`, `minSdk 24`, Material 3, Navigation Compose) with ViewModels (including `AdminViewModel.kt`), Firebase Auth/Firestore/Realtime DB, Google Play Services Location, and **MapLibre Native Android SDK** (`org.maplibre.gl:android-sdk:11.5.2`) for OpenStreetMap rendering.

---

## 🧮 Algorithmic Formulation

### 1. Multi-Factor Compatibility Score (`src/services/matchingEngine.js`)
Feasible candidates are scored in $[0, 100]$ after passing hard constraints (driver status, seat availability, departure time tolerance, origin/destination proximity, detour limit, and selected vehicle category):

$$\text{Score} = w_{\text{route}} \cdot S_{\text{route}} + w_{\text{time}} \cdot S_{\text{time}} + w_{\text{pickup}} \cdot S_{\text{pickup}} + w_{\text{cap}} \cdot S_{\text{cap}} - w_{\text{wait}} \cdot P_{\text{wait}} - w_{\text{detour}} \cdot P_{\text{detour}}$$

Configured weights:
- $w_{\text{route}} = 0.35$ — Spatial corridor overlap
- $w_{\text{time}} = 0.25$ — Departure time window alignment
- $w_{\text{pickup}} = 0.15$ — Pickup proximity & feasibility
- $w_{\text{capacity}} = 0.10$ — Vehicle seat capacity fit
- $w_{\text{wait}} = 0.08$ — Passenger waiting penalty
- $w_{\text{detour}} = 0.07$ — Driver detour penalty

### 2. Fair-Share Cost Model (`src/services/costCalculator.js`)
Passenger fuel and toll expenses are split transparently among vehicle occupants (`₹6.50/km` baseline operating cost + corridor toll allocation + `₹5` platform fee + 18% GST on platform fee).

---

## 📂 Project Structure

```text
RideMesh/
├── android/                                  # Native Android & Capacitor Project
│   └── app/src/main/
│       ├── assets/public/                    # Synced Vite production bundle
│       ├── java/com/ridemesh/app/
│       │   ├── data/                         # Repositories & data models
│       │   ├── domain/                       # Domain logic
│       │   ├── ui/                           # Compose screens, components & ViewModels
│       │   ├── MainActivity.kt               # Main Android entry activity
│       │   └── RideMeshApplication.kt        # Application setup
│       └── AndroidManifest.xml
├── src/
│   ├── components/
│   │   ├── common/
│   │   │   ├── AndroidBottomNav.jsx          # Role-based 4-tab bottom navigation
│   │   │   ├── AndroidStatusBar.jsx          # Mobile status bar
│   │   │   ├── GoogleMapView.jsx             # Map view (Google Maps JS SDK / interactive fallback)
│   │   │   └── ...                           # Search sheets, pickers, notifications, modals
│   │   └── screens/                          # Application screens (Screen1 – Screen30)
│   │       ├── Screen8_HomePassenger.jsx     # Passenger Home, Location, Vehicle & Best Match UI
│   │       ├── Screen15_ActiveRideTracking.jsx # 6-stage live tracking & safety controls
│   │       ├── Screen22_DriverDashboard.jsx  # Captain dashboard
│   │       └── ...
│   ├── config/maps.js                        # Verified Delhi NCR hubs & map config
│   ├── context/RideMeshContext.jsx           # Global state, auth, search & booking context
│   └── services/                             # Matching, pickup optimization, cost & Firebase services
├── test/
│   └── matching.test.js                      # 18 automated unit tests across 6 suites
├── capacitor.config.json
├── package.json
└── vite.config.js
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** v18+ & **npm** v9+
- **Android Studio** & **Java JDK 17** (for native Android builds)

### Install & Run Web App
```bash
git clone https://github.com/Rehanraza009/RideMesh.git
cd RideMesh
npm install
npm run dev
```

### Run Automated Tests
```bash
npm test
```

```text
TAP version 13
ok 1 - RideMesh Matching Engine & Intelligence Layer (8 tests)
ok 2 - Dynamic Pickup Point Optimizer (2 tests)
ok 3 - Cost Calculator & Operating Model (2 tests)
ok 4 - Ride-State Machine & Role Authorization (2 tests)
ok 5 - Route Deviation Monitoring Service (2 tests)
ok 6 - Research Evaluation Module & Benchmark Reproducibility (2 tests)
# tests 18 | suites 6 | pass 18 | fail 0
```

### Build & Sync Android Assets
```bash
npm run build
npx cap sync android
npx cap open android
```

---

## 📄 License

Developed for the Indian Urban Mobility Ecosystem.
