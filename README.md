<div align="center">

# 🚗 RideMesh — Move Smarter.

**An Intelligent Dynamic Carpooling and Real-Time Mobility Management System**  
*Optimized for Indian Urban Corridors • OpenStreetMap Integration • Algorithmic Multi-Factor Matching*

[![Build Status](https://img.shields.io/badge/Build-Passing-10B981?style=for-the-badge&logo=vite)](https://github.com/Rehanraza009/RideMesh)
[![Unit Tests](https://img.shields.io/badge/Tests-18%2F18%20Passing-2563EB?style=for-the-badge&logo=node.js)](https://github.com/Rehanraza009/RideMesh)
[![Capacitor Android](https://img.shields.io/badge/Capacitor-Android%20v8.5-38B2AC?style=for-the-badge&logo=android)](https://github.com/Rehanraza009/RideMesh)
[![Map Provider](https://img.shields.io/badge/Map-OpenStreetMap%20(Zero%20Billing)-F59E0B?style=for-the-badge&logo=openstreetmap)](https://github.com/Rehanraza009/RideMesh)
[![Market](https://img.shields.io/badge/Market-India%20(%E2%82%B9%20INR)-E11D48?style=for-the-badge)](https://github.com/Rehanraza009/RideMesh)

</div>

---

## 📌 Executive Summary

**RideMesh** is an open, cost-effective, and intelligent dynamic carpooling platform engineered specifically for high-density urban transit corridors in India (such as the Greater Noida – Noida – Delhi Expressway). 

Unlike conventional high-commission ride-hailing services, RideMesh operates on a **zero-billing OpenStreetMap mapping engine** and a transparent **Fair-Share Operating Cost Model**, saving commuters up to 50% on daily travel expenses while reducing traffic congestion and vehicular emissions.

---

## 📐 System Architecture (5-Layer Modular Design)

```mermaid
flowchart TD
    subgraph L1["Layer 1: Commuter Interface (Figma Approved)"]
        UI_PASS["Passenger App (P-01 to P-12)"]
        UI_CAPT["Captain / Driver Dashboard"]
        UI_ADMIN["Admin Verification Console"]
    end

    subgraph L2["Layer 2: Mobility Application Services"]
        AUTH["Firebase Authentication (+91 OTP / Google)"]
        DISCOV["Immediate Corridor Ride Discovery"]
        LIFECYCLE["5-Stage Ride Lifecycle Machine"]
    end

    subgraph L3["Layer 3: Geospatial Intelligence & Decision Engine"]
        MATCH["Multi-Factor Matching Engine\n(Score = w1·Route + w2·Time + w3·Pickup + w4·Cap - w5·Wait - w6·Detour)"]
        OPT_PICK["Dynamic Pickup Point Optimizer (Walking vs Detour)"]
        DEV_MON["Real-Time Route Deviation & Telemetry Service"]
        COST["Fair-Share Cost & Fuel Split Calculator"]
    end

    subgraph L4["Layer 4: Data & Cloud Infrastructure"]
        OSM["OpenStreetMap & Leaflet Geospatial Tiles (No Billing)"]
        FIRESTORE["Cloud Firestore (Real-Time Subscriptions)"]
        STORAGE["Firebase Cloud Storage (Encrypted KYC Docs)"]
    end

    subgraph L5["Layer 5: Verification & Benchmark Reproducibility"]
        TESTS["Node.js Test Suite (18/18 Passing Across 6 Modules)"]
        BENCH["Scenario Evaluation Module & CSV Benchmark"]
    end

    L1 --> L2
    L2 --> L3
    L3 --> L4
    L5 -.-> L3
```

---

## 🌟 Key Application Features

### 1. 🗺️ Zero-Billing OpenStreetMap Integration
- **Independent Geospatial Infrastructure:** Completely free from proprietary Google Maps API billing limits.
- **Corridor Route Visualization:** High-performance polyline rendering with interactive transit waypoints and real-time GPS telemetry.
- **Dynamic Recenter & Waypoints:** Live user geolocation tracking with high-contrast pickup (🟢 Green) and destination (🔴 Red) beacons.

### 2. ⚡ 5-Step Seamless Passenger Flow (`P-03` to `P-11`)
- **P-03 — Ride Home:** Maximized interactive map with compact floating destination search bar and quick transit hubs (*Pari Chowk, Sector 62, Galgotias University, Botanical Garden*).
- **P-04 — Location Selection:** Clean pickup & destination inputs with one-tap location swap and duplicate-location validation.
- **P-05 — Ride Timing:** Seamless selection between `⚡ Ride Now` (2-5 min pickup) and `📅 Schedule Ride`, with passenger counter stepper.
- **P-06 — Vehicle Categories:** Dedicated Indian mobility cards:
  - 🛵 **Bike:** ₹42 • 2 min away • Quickest in traffic
  - 🛺 **Auto:** ₹70 • 3 min away • Eco-friendly 3-seater
  - 🚗 **Cab Go:** ₹110 • 5 min away • AC Hatchback / Sedan
  - 🚙 **Cab XL:** ₹145 • 6 min away • Spacious 6-7 seater MUV/SUV
- **P-07 & P-08 — SmartShare Carpool Matching:**
  - **Algorithmic Fit Badge:** Displays genuine compatibility (e.g., `88/100 Fit`).
  - **4-Metric Transparency Grid:** Route overlap (88%), Added waiting (~2 min), Driver detour (+0.4 km), and Estimated savings (₹45).
  - **Clear Savings:** Shared fare comparison (**₹82** vs ~~₹128~~ solo fare).
- **P-09 — Dynamic Pickup Point Optimization:** Evaluates 3 intelligent meeting points (*Recommended 10m walk, Less Walking doorstep, Lower Detour*).
- **P-10 — Trip Summary & Explicit Booking Confirmation:** Transparent itemized receipt (Base Fare, Distance, SmartShare discount, Platform fee) with UPI payment selection and strict explicit confirmation.
- **P-11 — Live Ride Tracking:** 5-stage progress indicator (*Requested → Assigned → Arriving → Started → Completed*), Security OTP code (`4829`), Driver profile card, and instant Call, Chat, Emergency SOS, and Cancel options.

### 3. 🛡️ Captain Verification & Safety
- **Indian KYC Onboarding:** DL (Driving Licence), RC (Registration Certificate), Insurance, and PUC document uploads with verification state tracking.
- **In-App Safety & Emergency SOS:** Direct one-tap SOS emergency trigger dispatching location telemetry.

---

## 🧮 Algorithmic Formulation

### 1. Multi-Factor Compatibility Score
Candidate ranking calculates a normalized, reproducible weighted score:

$$\text{Score} = w_{\text{route}} \cdot S_{\text{route}} + w_{\text{time}} \cdot S_{\text{time}} + w_{\text{pickup}} \cdot S_{\text{pickup}} + w_{\text{cap}} \cdot S_{\text{cap}} - w_{\text{wait}} \cdot P_{\text{wait}} - w_{\text{detour}} \cdot P_{\text{detour}}$$

Where:
- $w_{\text{route}} = 0.35$ (corridor spatial overlap)
- $w_{\text{time}} = 0.25$ (departure time window alignment)
- $w_{\text{pickup}} = 0.15$ (proximity and pickup feasibility)
- $w_{\text{capacity}} = 0.10$ (vehicle seat capacity fit)
- $w_{\text{wait}} = 0.08$ (passenger wait penalty)
- $w_{\text{detour}} = 0.07$ (driver detour penalty)

### 2. Fair-Share Cost Calculation
$$\text{Cost}_{\text{passenger}} = \frac{\text{Distance} \times \text{Rate}_{\text{category}} + \text{TollShare}}{1 + \text{Occupants}} + \text{PlatformFee}$$

---

## 📂 Project Directory Structure

```text
RideMesh/
├── android/                        # Android Studio Native / Capacitor Project
│   ├── app/src/main/
│   │   ├── assets/public/          # Compiled Production Web Assets
│   │   ├── java/com/ridemesh/app/  # Kotlin Android Activities & ViewModels
│   │   └── AndroidManifest.xml     # Location & Network Permissions
├── src/
│   ├── components/
│   │   ├── common/                 # Reusable UI (OSM Map, BottomNav, StatusBar)
│   │   │   ├── GoogleMapView.jsx   # Leaflet OpenStreetMap Engine
│   │   │   └── AndroidBottomNav.jsx # Role-Aware 4-Tab Navigation
│   │   └── screens/                # Application Screens (P-01 to P-30)
│   │       ├── Screen8_HomePassenger.jsx      # Passenger Experience & Matching
│   │       ├── Screen15_ActiveRideTracking.jsx # Live Ride Tracking & Stepper
│   │       └── Screen22_DriverDashboard.jsx   # Captain Operations & Ride Offers
│   ├── context/
│   │   └── RideMeshContext.jsx     # Global Application State & Store
│   └── services/
│       ├── matchingEngine.js       # Algorithmic Route-Aware Matcher
│       ├── pickupOptimizer.js      # Optimal Meeting Point Selector
│       ├── routeDeviationService.js # Corridor Telemetry & Deviation Alerts
│       ├── costCalculator.js       # Transparent Fare Splitting
│       └── rideService.js          # Firestore & Mobility Service Layer
├── test/                           # Automated Verification Suite
│   ├── matchingEngine.test.js      # Unit Tests for Multi-Factor Engine
│   ├── pickupOptimizer.test.js     # Unit Tests for Pickup Selection
│   └── costCalculator.test.js      # Tests for Operating Cost Calculation
├── capacitor.config.json           # Capacitor Native Configuration
├── package.json                    # Project Dependencies & Scripts
└── vite.config.js                  # Vite Build Configuration
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher
- **Android Studio**: Iguana / Jellyfish / Ladybug (for building APK)
- **Java JDK**: 17 or 21

### 1. Installation
```bash
# Clone the repository
git clone https://github.com/Rehanraza009/RideMesh.git
cd RideMesh

# Install dependencies
npm install
```

### 2. Running Web Development Server
```bash
npm run dev
# Server running at http://localhost:5173
```

### 3. Running Automated Test Suite
```bash
npm test
# Executes all 18 unit tests across 6 test suites
```

### 4. Compiling & Synchronizing Native Android Build
```bash
# Build production web bundle
npm run build

# Synchronize assets into Android Studio project
npx cap sync android

# Open project in Android Studio
npx cap open android
```

---

## 🧪 Automated Test Verification

RideMesh includes a built-in automated test suite covering all decision logic:

```text
TAP version 13
ok 1 - RideMesh Matching Engine & Intelligence Layer (8 tests)
ok 2 - Dynamic Pickup Point Optimizer (2 tests)
ok 3 - Cost Calculator & Operating Model (2 tests)
ok 4 - Ride-State Machine & Role Authorization (2 tests)
ok 5 - Route Deviation Monitoring Service (2 tests)
ok 6 - Research Evaluation Module & Benchmark Reproducibility (2 tests)
1..6
# tests 18
# suites 6
# pass 18
# fail 0
```

---

## 📄 License & Attribution

Developed with ❤️ for the Indian Mobility Ecosystem.  
Licensed under the [MIT License](LICENSE).
