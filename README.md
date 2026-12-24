<div align="center">

<img src="./public/ridemesh-logo.png" alt="RideMesh — Smart Rides. Better Connections." width="140" />

# RideMesh — Smart Rides. Better Connections.

**Intelligent Corridor Carpooling & Multi-Modal Mobility Platform**  
*Built for Indian Urban Corridors • React 18 + Vite + Bootstrap 5 + Capacitor 8 Android*

[![Capacitor Android](https://img.shields.io/badge/Android-Capacitor%208%20%2B%20Kotlin-0B2B26?style=for-the-badge&logo=android)](https://github.com/Rehanraza009/RideMesh)
[![Leaflet OSM](https://img.shields.io/badge/Maps-Leaflet%20%2B%20OpenStreetMap-235347?style=for-the-badge&logo=openstreetmap)](https://github.com/Rehanraza009/RideMesh)
[![Unit Tests](https://img.shields.io/badge/Node%20Tests-79%2F79%20Passing-163832?style=for-the-badge&logo=node.js)](https://github.com/Rehanraza009/RideMesh)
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

### Stage C3 — Real-Time Captain Earnings Dashboard & Aggregation Architecture
- **Captain Earnings Dashboard (`src/components/captain/CaptainEarningsDashboard.jsx`, `Screen25_SustainabilityDashboard.jsx`, `Screen22_DriverDashboard.jsx`)**:
  - Replaced legacy demo metrics in Driver Mode with live integer-paise metrics backed strictly by canonical `earnings/{bookingId}` records, while preserving Passenger Mode (`Your Impact`) unchanged.
  - Displays **Total Confirmed Earnings**, **Today (IST)**, **This Week (Mon–Sun IST)**, **This Month (IST)**, **Cash Earnings**, **Direct UPI Earnings**, **Pending Payment** (including `COMPLETED` bookings without initialized `payments` documents while excluding cancelled/rejected bookings and test/simulated records), **Completed Bookings**, and **Unique Completed Rides** (distinguishing multiple Passenger bookings within a single carpool ride).
  - Supports **Today** (24 hourly IST bars), **This Week**, **This Month**, and **Custom** (`YYYY-MM-DD` IST) analytics charts with accurate zero-value slots, Light & Dark theme tokens, offline/loading/empty/error states, safe-area padding, and embedded `CaptainPaymentConfirmationList` actions with immediate real-time updates.
- **Scalable Spark-Plan Aggregation & Pagination Architecture (`src/services/earningsAnalytics.js`, `src/services/earningsService.js`, `src/firebase/firestore.js`, `RideMeshContext.jsx`)**:
  - **Bounded Live Listeners:** Keeps `onSnapshot` subscriptions strictly bounded (`25` for `earnings`, `50` for `payments`/`rideRequests`/`rides`) for instant confirmation reactivity without open-ended listener reads.
  - **Server-Side Aggregations (`getAggregateFromServer`):** Computes authoritative server `count()` and `sum('amountInPaise')` over existing composite indexes (`(driverId ASC, confirmedAt DESC)` on `earnings` and `(driverId ASC, status ASC, createdAt DESC)` on `rideRequests`).
  - **Session-Cached Cursor Backfill & Separated History:** When real records exceed bounded listener windows (`>25` earnings or `>50` requests/payments), `fetchCaptainEarningsSummaryDataset` cursor-paginates (`startAfter` in chunks of `250`, capped at `20` pages = `5,000` docs per collection) and caches by live listener signature, while `fetchEarningsHistoryPage` paginates **Recent Confirmed Earnings** independently (`15` records per cursor page).
  - **No Silent Partial Totals:** Explicit completeness metadata (`isLifetimeExact`, `isPartialSummary`, `partialNotice`) ensures capped or offline states never silently masquerade as complete lifetime totals, without introducing client-writable summary documents.

> **Important Payment & Earnings Verification Notice:**  
> **Cash and Direct UPI settlements—and the resulting Captain Earnings Dashboard totals, Transaction History statuses, and Digital Ride Receipts (`CAPTAIN_MANUAL_CONFIRMATION`)—rely exclusively on manual Captain confirmation** after the Captain verifies receipt of cash or incoming funds in their own UPI/bank app. **Manually confirmed payments and earnings are not independently bank-verified or gateway-verified**, returning from a UPI intent never marks a booking `PAID`, Digital Receipts are informational proof of RideMesh booking settlement (not a GST tax invoice), and Razorpay/server-verified gateway webhooks remain disabled while Firebase runs on the Spark Free Plan.

### Stage C4 — Transaction History, Digital Ride Receipts & Android Native Export
- **Passenger & Captain Transaction History (`src/services/transactionRules.js`, `src/services/transactionService.js`, `src/components/common/TransactionHistoryPanel.jsx`)**:
  - **Passenger View (`Screen21_RideHistory.jsx`, `Screen26_Profile.jsx`, `Screen30_Payment.jsx`)**: Displays confirmed payments total, pending amount, completed unpaid bookings even before a `/payments/{bookingId}` document exists, Passenger-specific pickup/destination, authorized Captain & vehicle details, short `#...` booking reference, and direct links to Transaction Details, Payment Settlement/Recovery, or Official Digital Receipt.
  - **Captain View (`CaptainEarningsDashboard.jsx`, `Screen25_SustainabilityDashboard.jsx`)**: Integrates confirmed earnings transactions, pending receivables, Cash/Direct UPI breakdown, and Passenger-specific booking context inside the existing earnings portal.
  - **Search, Filters & Scalable Pagination**: Supports IST date windows (`Today`, `This Week`, `This Month`, `Custom`, `All`), status filters (`ALL`, `PAID`, `AWAITING_CONFIRMATION`, `PENDING`, `FAILED`), and text search across booking/payment/receipt IDs, routes, and participant names beyond initial listener limits via cursor-paginated `fetchTransactionSummaryDataset` and `fetchTransactionHistoryPage`.
- **Authorized Digital Ride Receipts (`src/components/screens/Screen38_TransactionDetails.jsx`)**:
  - Strictly participant-gated (only the booking's Passenger or Captain) and generated exclusively for `PAID` settlements with deterministic receipt numbers (`RM-RCP-...`), filenames (`RideMesh-Receipt-...pdf`), preserved historical `amountInPaise` fares, IST timestamps, explicit manual confirmation disclosures, and `"TEST - NOT A REAL PAYMENT"` watermarks on any simulated test records.
- **Local A4 PDF Generation, Android SAF Export & Native Sharing (`src/services/receiptPdfService.js`, `MainActivity.kt`, `AndroidManifest.xml`, `file_paths.xml`)**:
  - Generates A4 receipt PDFs locally on-device with `jsPDF` (brand logo, header, authoritative INR fare, route/participant details, wrapping & overflow page-break guard, and `%PDF-` / byte-size validation) without uploading files to Firebase Storage.
  - **Android `ReceiptExportPlugin` (`MainActivity.kt`)**:
    - `savePdfWithPicker`: Uses Storage Access Framework (`Intent.ACTION_CREATE_DOCUMENT`, MIME `application/pdf`) so users choose the save destination, writes validated PDF bytes via `ContentResolver.openOutputStream`, and distinguishes user cancellation (`cancelled: true`) from write failures without false success messages.
    - `sharePdfFile`: Writes temporary PDFs into `cacheDir/receipts/`, resolves secure `content://` URIs via declared `androidx.core.content.FileProvider` (`${applicationId}.fileprovider` + `file_paths.xml`), grants temporary `FLAG_GRANT_READ_URI_PERMISSION`, opens the native Android share sheet (`Intent.ACTION_SEND`, WhatsApp/Gmail/Bluetooth compatible), expires stale cache files safely, and requires zero `WRITE_EXTERNAL_STORAGE`/`READ_EXTERNAL_STORAGE` permissions.
  - **Browser Support**: Preserves local `Blob` `<a download>` and Web Share API fallback on web browsers.
- **Android Receipt Export & Safe-Area Fixes**:
  - Fixed missing `${applicationId}.fileprovider` manifest declaration, added `ViewCompat.setOnApplyWindowInsetsListener` bottom `systemBars`/IME inset handling on `MainActivity` (`targetSdk 36` edge-to-edge), moved PDF actions into a non-overlapping `receipt-action-dock` footer with safe-area padding and Light/Dark theme support in `Screen38_TransactionDetails.jsx`, and added per-action loading spinners, duplicate-click locks, and stale feedback clearing.
- **Security Architecture & Privacy Isolation**:
  - Participant UID checks prevent cross-user transaction/receipt access; summary builders strip sensitive private fields (`captainUpiId`, `driverPhone`, `passengerPhone`) from list projections; logout clears in-memory transaction caches (`clearPassengerTransactionCache`); Firestore rules (`firestore.rules`) continue to enforce immutable core payment fields and atomic confirmation.

### Stage C5 — Secure Razorpay Test Mode Integration (Strictly Isolated Sandbox)
- **Dedicated Node.js & Express Payment Backend (`server/`)**:
  - Built using official `razorpay`, `firebase-admin`, `express`, `cors`, `express-rate-limit`, and `dotenv` without requiring Firebase Cloud Functions or upgrading from the Spark Free Plan.
  - Enforces Firebase ID token verification (`admin.auth().verifyIdToken(token, true)`), restricted CORS (`https://localhost`, `http://localhost`, `capacitor://localhost`, dev origins), rate limiting (`30 req / 60s`), `rzp_test_*` test-key enforcement (strictly blocking `rzp_live_*`), and disabled-by-default frontend gating (`VITE_ENABLE_RAZORPAY_TEST=false`).
- **Server-Side Order Creation, Capture Verification & Replay Protection (`server/src/razorpayBackendService.js`, `server/src/razorpayCrypto.js`)**:
  - `POST /api/payments/razorpay/create-order`: Authenticates the booking Passenger, verifies `booking.status === 'COMPLETED'`, derives integer paise fare exclusively from Firestore `rideRequests/{bookingId}` (or parent `rides/{rideId}`), rejects manipulated client amounts, deduplicates concurrent/active orders via single-flight + transactional locks, and creates `INR` orders with `payment_capture: 1`.
  - `POST /api/payments/razorpay/verify`, `sync-status`, and `cancel`: Reject client-spoofed `PAID`/`SERVER_VERIFIED` flags, validate `orderId|paymentId` HMAC-SHA256 signatures via `crypto.timingSafeEqual`, fetch payment status directly from Razorpay API (`razorpay.payments.fetch`), verify amount/currency/`captured` status (rejecting uncaptured `'authorized'` payments with `409 PAYMENT_AUTHORIZED_UNCAPTURED`), claim atomic replay locks in `testPaymentByGatewayId/{razorpayPaymentId}`, and support interrupted-callback recovery via `orders.fetchPayments`.
  - `POST /api/payments/razorpay/webhook`: Verifies raw-body `X-Razorpay-Signature` with duplicate/out-of-order event idempotency, while rejecting requests (`503 WEBHOOK_NOT_CONFIGURED`) when `RAZORPAY_WEBHOOK_SECRET` holds a placeholder or is unset.
- **Strict Test Payment Isolation & Watermarked Test Receipts (`testPayments` Collection)**:
  - Stores Razorpay Test Mode transactions strictly in `testPayments/{bookingId}` (client reads for participants only; client writes completely denied in `firestore.rules`) with `verificationType: 'GATEWAY_TEST_SERVER_VERIFIED'`, `environment: 'TEST'`, `isSimulated: true`, and `countsTowardActualEarnings: false`.
  - **Never overwrites `payments/{bookingId}`**, **never creates `earnings/{bookingId}`**, and **never reduces Cash or Direct UPI outstanding fares**.
  - `Screen30_Payment.jsx` keeps the Razorpay option completely hidden with zero technical configuration text when `VITE_ENABLE_RAZORPAY_TEST=false`, and shows a clearly badged `TEST MODE` Checkout option (`razorpayApiClient.js` + `razorpayTestService.js`) when explicitly enabled in dedicated local test builds.
  - Watermarked `RM-TEST-...` (`RideMesh-Test-Receipt-...pdf`) receipts are issued only after trusted backend verification and carry the `"TEST — NOT A REAL PAYMENT"` watermark in UI and exported A4 PDFs.
- **Android USB ADB Reverse & Debug-Only Loopback Safety (`android/app/src/debug/`)**:
  - Debug-only `network_security_config.xml` + `AndroidManifest.xml` permit HTTP loopback traffic **exclusively** for `127.0.0.1` and `localhost` over `adb reverse tcp:8787 tcp:8787`, paired with debug-only `FLAG_DEBUGGABLE` mixed-content support in `MainActivity.kt`—leaving release builds (`android/app/src/main/AndroidManifest.xml`) completely restricted.

> **Stage C5 Live Deployment & Sandbox Disclosures:**  
> - **Live Razorpay Payments Disabled:** Production builds enforce `VITE_ENABLE_RAZORPAY_TEST=false`, and the backend rejects any `rzp_live_*` key. No real money transactions are supported.  
> - **Local Backend & Webhook Status:** The Stage C5 verification backend runs locally on `http://127.0.0.1:8787` during sandbox QA, and live Razorpay **webhook delivery is not configured** (`webhookConfigured: false` with placeholder `RAZORPAY_WEBHOOK_SECRET`; settlement relies on authenticated server-side `/verify` and `/sync-status` calls).

### Stage C6 — Payment System Regression, Concurrency Hardening & Stability
- **Concurrency, Synchronous Re-Entrancy & Timeout Hardening (`Screen30_Payment.jsx`, `CaptainPaymentConfirmationList.jsx`, `razorpayApiClient.js`, `razorpayBackendService.js`)**:
  - **Synchronous Client Action Locks:** Added synchronous `useRef` guards (`actionLockRef`, `rzpLockRef`, `submittingLockRef`) alongside React busy state with `finally`-block release so rapid same-render double-taps cannot dispatch duplicate Cash handovers, UPI launches, method switches, Captain confirmations, or Razorpay Checkout orders.
  - **Pre-Retry Authenticated Status Sync:** Before opening Checkout on an existing unresolved Razorpay Test order, `Screen30_Payment.jsx` calls `syncPaymentStatus` first so an already-captured sandbox payment after a previous timeout or dropped callback settles immediately without triggering a redundant Checkout attempt.
  - **Network Timeout & Verify-vs-Cancel Protection:** `callRazorpayBackend` enforces fast offline detection (`OFFLINE`) and `15,000 ms` `AbortController` timeouts (`NETWORK_TIMEOUT`); backend `markCancelledOrFailed` rejects concurrent cancellations (`409 VERIFICATION_IN_PROGRESS`) while `/verify` is in flight, blocks downgrading `AUTHORIZED_UNCAPTURED` or `PAID` test payments, and preserves Cash/Direct UPI/earnings isolation.
- **UI Accessibility, Safe-Area & Build Separation**:
  - Fixed Dark Mode fare and settlement text contrast using `--rm-green-text` / `--rm-success` / `--rm-danger` semantic CSS variables and applied `calc(22px + env(safe-area-inset-bottom, 12px))` bottom footer clearance on `Screen30_Payment.jsx`.
  - Separated and audited two isolated Android debug builds (`VITE_ENABLE_RAZORPAY_TEST=false` default APK vs local ADB-reverse Razorpay sandbox APK), restoring default production assets in `dist/` and `android/app/src/main/assets/public/`.

> **Stage C6 Production Safety & Honesty Disclosures:**  
> - **Manual Settlement Confirmation:** Production **Cash** and **Direct UPI** transactions remain manually confirmed by the Captain (`MANUAL_CAPTAIN_CONFIRMED` / `MANUAL_UPI_CAPTAIN_CONFIRMED`) and are **not** bank- or gateway-verified.  
> - **Sandbox-Only Razorpay Mode:** Razorpay Checkout (`RAZORPAY_TEST`) is strictly isolated to local QA (`testPayments`, `"TEST — NOT A REAL PAYMENT"` receipts), requires explicit opt-in (`VITE_ENABLE_RAZORPAY_TEST=true`) and local backend + ADB reverse (`http://127.0.0.1:8787`), does not touch production `payments`/`earnings`, and disables real-money **Live Mode** (`rzp_live_*` rejected).  
> - **Infrastructure & Spark Plan Scope:** No public HTTPS payment server or live webhook endpoint is deployed (`webhookConfigured: false`); Android builds are debug-signed APKs for local QA.

### Stage D1 — Foreground Real-Time GPS Tracking & Hosted Dynamic 4-Digit OTP
- **Adaptive Foreground GPS Tracking (`src/services/locationService.js`, `src/services/trackingRules.js`, `src/services/trackingCoordinator.js`, `src/services/rideTrackingService.js`, `src/hooks/useRideTracking.js`):**
  - Captures live coordinates in the active WebView/Capacitor foreground session with quota-aware throttling (`15 s` moving publish cadence, `>= 20 m` movement threshold, `60 s` stationary heartbeat, `10 s` hard floor, `1000 m` accuracy cutoff, `80 m` low-accuracy indicator, `60 s` future skew clamp, and `75 s` / `150 s` delayed/offline freshness thresholds).
  - Isolates shared and simultaneous rides cleanly: Captains publish to `rideTracking/{rideId}` only while at least one booking holds an eligible status (`CONFIRMED`, `ARRIVING`, `ARRIVED`, `IN_PROGRESS`), so cancelling/completing one co-passenger never breaks live tracking for remaining passengers and simultaneous rides never cross-publish.
  - Cleans up GPS watchers, Firestore listeners, timers, and local tracking buffers cleanly on ride termination, logout, or account switch.
- **Route Corrections & Live Vehicle Experience (`src/components/common/VehicleMarkerIcons.js`, `src/components/common/GoogleMapView.jsx`, `Screen15_ActiveRideTracking.jsx`, `Screen22_DriverDashboard.jsx`):**
  - Resolved Captain-side pickup/drop swap & ride completed summary mismatches and added throttled OSRM route recalculation (`45 s` cooldown, `150 m` minimum movement, `120 s` error backoff) alongside real-time pickup distance/ETA readouts and custom Leaflet SVG vehicle icons (`Bike`, `Auto`, `Car Go`, `Car XL`).
- **Hosted Cryptographic Dynamic 4-Digit OTP Backend (`server/src/otpApp.js`, `server/src/otpBackendService.js`, `server/src/otpCrypto.js`, `server/src/otpIndex.js`, `src/services/otpApiClient.js`, `render.yaml`):**
  - Deployed as an isolated Node.js/Express Web Service on **Render Free Tier** (`https://ridemesh-otp-backend.onrender.com`) exposing strictly `/api/otp/*` (`GET /api/otp/health`, `POST /api/otp/issue`, `POST /api/otp/replace`, `GET /api/otp/passenger/:bookingId`, `POST /api/otp/verify`) with zero Razorpay routes mounted.
  - Generates unbiased 4-digit OTPs (preserving leading zeros) via Node `crypto.randomInt(0, 10000)`, binds HKDF-SHA-256 subkeys to `{bookingId, bookingGeneration, rideId, passengerId, captainId}`, verifies via `crypto.timingSafeEqual` over HMAC-SHA-256 digests, and stores Passenger recovery ciphertexts using AES-256-GCM with booking AAD inside server-only Firestore `rideOtps` documents.
  - Enforces `bookingGeneration` invalidation on cancel/rebook, `5` failed attempt lockouts (`300 s`), `21600 s` (6h) TTL, replacement cooldowns (`30 s`, max `5`), strict CORS allowlist, `Cache-Control: no-store`, IP + `(user, booking)` rate limits, idempotent verification (`idempotencyKey`), and Render free-tier cold-start retry tolerance (`25 s` timeout + automatic retry).
- **Least-Privilege IAM & Deployed Firestore Isolation (`firestore.rules`):**
  - Dedicated Render Firebase Admin service account scoped strictly to `Cloud Datastore User` (`roles/datastore.user`) and `Firebase Authentication Viewer`, enabling token revocation checks and Firestore OTP transactions without admin-wide privileges.
  - Deployed Stage D1 `firestore.rules` restrict `rideTracking` reads to active ride participants only (preventing historical coordinate exposure after completion/cancellation) and lock `rideOtps` from all client reads/writes.

---

## Verification & Test Summary

- **Node Unit & Backend Security Tests (`npm test`):** **79 / 79 passing** across 11 test files (`test/matching.test.js`, `test/captainStage1.test.js`, `test/paymentC1.test.js`, `test/paymentC2.test.js`, `test/liveBugsRegression.test.js`, `test/earningsC3.test.js`, `test/transactionsC4.test.js`, `test/razorpayC5.test.js`, `test/stageC6Regression.test.js`, `test/trackingD1.test.js`, `test/otpD1.test.js`), verifying GPS policy/quota/staleness, shared-ride tracking isolation, OSRM cooldowns, OTP cryptography, attempt lockouts, expiry, `bookingGeneration` invalidation, cold-start retries, payment locks, and UI tokens.
- **Firebase Auth & Firestore Emulator Security Suite (`node test/firestoreRules.verify.mjs`):** **29 / 29 checks passing**, verifying Stage A–D1 security rules (participant-only `rideTracking` reads, blocked historical GPS reads on completed rides, server-only `rideOtps` lockdown, immutable financial fields, and server-only `testPayments`).
- **Physical-Device Stage D1 QA (`ridemesh-8acbe` + Hosted Render OTP):** **45 / 45 user-confirmed checks passing** (`12/12` basic functionality & GPS, `17/17` OTP verification & security, `5/5` network & recovery, `11/11` ride completion & payments), building upon all Stage A–C6 regression checklists.
- **Live Backend Probes, Cross-Booking Isolation & Headless Smoke:** Hosted `GET /api/otp/health` returned HTTP `200` (`ok: true`, `firebaseAdminReady: true`, `otpCryptoConfigured: true`, `sparkPlanCompatible: true`); live cross-booking isolation check returned `HTTP 403 UNAUTHORIZED_PASSENGER` (`hasOtp: false`); Headless Chrome CDP smoke verification recorded `fatalEvents: 0`.
- **Production Bundle & Android Build Hygiene:** Default production Vite build (`VITE_ENABLE_RAZORPAY_TEST=false`, `VITE_FIREBASE_STORAGE_ENABLED=false`, `VITE_OTP_API_BASE_URL=https://ridemesh-otp-backend.onrender.com`) verified zero emulator leakage, zero private keys, and disabled local Razorpay fallback (`isRazorpayTestEnabled` requires `VITE_ENABLE_RAZORPAY_TEST === 'true'`). Android `assembleDebug` and `testDebugUnitTest` pass cleanly.

### Remaining Limitations
- **Render Free Tier Cold Starts:** Because the OTP backend runs on Render's Free Web Service, instances spin down after ~15 minutes of inactivity and may add ~20–30 s latency on the first request after idle (mitigated via automatic client retry and connecting states).
- **Foreground GPS Tracking Only:** Live GPS publishing operates while the app is open in the foreground/WebView; native Android background service tracking when the screen is off or app is swiped away is not yet implemented.
- **Firebase Spark Plan Quotas & Client Cursor Caps:** Operates within Firebase Spark Free Plan daily read/write/delete limits, public OSRM routing rate limits (throttled client-side), and safety-bounded `20`-page (`5,000`-document) cursor scans for earnings/transaction analytics.
- **OTP Backend Dependency Maintenance:** `server/` carries documented moderate transitive `npm audit` advisories in upstream dependencies (no critical runtime exposure identified during Stage D1 audit; schedule dependency upgrades before commercial launch).
- **Play Store Release Signing & App Check Missing:** Android builds are debug-signed APKs for QA (`app-debug.apk`); production keystore signing, R8/ProGuard hardening, and Firebase App Check are not yet enabled.
- **Manual Confirmation for Cash & Direct UPI:** Offline Cash and Direct UPI settlements remain Captain-confirmed (`UNVERIFIED_MANUAL` / `DIRECT_UPI`), without automated bank or NPCI settlement verification.
- **Live Real-Money Gateway & Webhooks Disabled:** Razorpay Test Mode (`rzp_test_*`) is disabled by default (`VITE_ENABLE_RAZORPAY_TEST=false`); live gateway settlement (`rzp_live_*`) and hosted payment webhooks (`webhookConfigured: false`) are inactive.
- **Storage Disabled on Spark & Manual Captain KYC:** Firebase Storage remains disabled (`VITE_FIREBASE_STORAGE_ENABLED=false`); document uploads/RTO Parivahan API verification and Blaze-backed storage remain inactive.
- **Stage D1 QA Scope (Not Full Production Launch):** Stage D1 completes live foreground GPS tracking and hosted dynamic OTP security; push notifications (FCM), native background tracking, automated disputes, and SLA-backed paid hosting remain out of scope until Stage D2+.

---

## Project Structure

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

## License

Developed for the Indian Urban Mobility Ecosystem.
