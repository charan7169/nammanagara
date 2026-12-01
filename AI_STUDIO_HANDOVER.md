# NAMMA NAGARA — AI Studio Handover Document

**Tagline:** ನಮ್ಮ ನಗರ, ನಮ್ಮ ಜವಾಬ್ದಾರಿ — *Our City, Our Responsibility*  
**Last Updated:** 1 December 2026  
**Project Root:** `namma nagara/`

---

## A. Project Overview

**NAMMA NAGARA** is a smart municipal waste-management and collection-monitoring platform designed for Bengaluru, Karnataka. It connects citizens, waste collection teams (Collector Units), Zonal Offices, and Super Admins into a single automated civic-tech workflow.

### Problem Being Solved
- Unmonitored municipal waste accumulation and slow manual complaint triage.
- Fragmented coordination between drivers, vehicles, and collection zones.
- Lack of verifiable proof that reported waste was actually cleared.

### Target Users & Four Core Roles
1. **Super Admin (`super_admin`)** — Platform-wide oversight across all Zonal Offices, user/staff management, fleet/collector monitoring, exceptional complaint intervention, and immutable audit logs.
2. **Zonal Office (`zonal_officer` — roles: `manager`, `supervisor`, `operator`)** — Zone-isolated operations: PostGIS Collection Area polygon management, unified Collector Unit (driver + vehicle) management, geographic-exception complaint triage, task monitoring, and citizen dispute adjudication.
3. **Driver / Waste Collector (`driver`)** — Operates an assigned Collector Unit (via Web Driver Portal or Android Collector App): starts/ends duty, streams live GPS telemetry while on duty, receives automatically allocated tasks, transitions task states, navigates to sites, and uploads geotagged completion evidence.
4. **Citizen (`citizen`)** — Signs in via Google OAuth, submits geotagged waste complaints with photos, tracks real-time status, and verifies completed collections (**YES, RESOLVED** or **NO, NOT RESOLVED** dispute with photos).

### End-to-End Application Workflow
1. Citizen submits a complaint with photo(s) and GPS coordinates (`POST /api/v1/citizen/complaints`).
2. Server validates image bytes (`sharp`), looks up the covering `collection_areas` polygon via PostGIS `ST_Covers`, and runs `tryAllocateComplaint()` (`allocation.service.ts`) to score and assign the best on-duty Collector Unit.
3. If no area covers the point, the complaint is flagged for Zonal Office geographical exception triage (`/zonal/complaints/:id/assign-area`).
4. Assigned Collector Unit receives real-time `task:assigned` via Socket.IO, navigates to the site, transitions status (`assigned` → `en_route` → `arrived` → `in_progress`), and submits completion photo(s) + GPS (`POST /api/v1/driver/tasks/:taskId/complete`), moving the complaint to `awaiting_verification`.
5. Citizen reviews the completion photo and confirms **YES, RESOLVED** (`resolved`) or submits **NO, NOT RESOLVED** (`disputed`) for Zonal Office adjudication.

---

## B. Technology Stack (Verified from Package Manifests)

### Frontend Web (`client/package.json`)
- **Framework:** React `18.2.0`, TypeScript `5.3.2`, Vite `5.0.7`
- **Routing & State:** `react-router-dom` `6.21.0`, `@tanstack/react-query` `5.13.0`
- **Styling & Icons:** Tailwind CSS `3.3.6`, `clsx` `2.0.0`, `tailwind-merge` `2.1.0`, `lucide-react` `0.294.0`, `react-hot-toast` `2.4.1`
- **Maps & HTTP & Realtime:** `leaflet` `1.9.4`, `react-leaflet` `4.2.1`, `axios` `1.6.2`, `socket.io-client` `4.7.2`, `date-fns` `3.0.0`
- **Testing:** `vitest` `1.6.1`

### Backend (`server/package.json`)
- **Runtime & Framework:** Node.js `v24.22.1`, Express `4.18.2`, TypeScript `5.3.2`
- **Database Client:** `pg` `8.12.0` (PostgreSQL `17.12` + PostGIS `3.3` on Supabase)
- **Auth & Security:** `jsonwebtoken` `9.0.2`, `argon2` `0.31.2`, `google-auth-library` `9.4.1`, `helmet` `7.1.0`, `cors` `2.8.5`, `express-rate-limit` `7.1.4`
- **Validation, Files, Realtime & Logging:** `zod` `3.22.4`, `multer` `1.4.5-lts.1`, `sharp` `0.33.5`, `socket.io` `4.7.2`, `winston` `3.11.0`, `morgan` `1.10.0`, `compression` `1.7.4`, `dotenv` `16.3.1`, `uuid` `9.0.0`
- **Testing:** Node.js built-in test runner (`node --test test/**/*.test.mjs`)

### Android Collector App (`mobile/package.json`)
- **Framework:** Expo `~58.1.0` (SDK 58), React Native `0.88.1`, React `19.3.0`, TypeScript `~6.0.3`
- **Navigation:** `@react-navigation/native` `^7.5.2`, `@react-navigation/bottom-tabs` `^7.22.0`, `@react-navigation/native-stack` `^7.21.1`, `react-native-screens` `~4.30.1`, `react-native-safe-area-context` `~5.11.1`
- **Native Capabilities:** `expo-location` `~58.0.23`, `expo-task-manager` `~58.0.14`, `expo-camera` `~58.0.14`, `expo-image-picker` `~58.0.10`, `expo-secure-store` `~58.0.3`, `expo-notifications` `~58.1.10`, `expo-constants` `~58.0.16`, `react-native-maps` `1.29.11`
- **Storage, Network & Realtime:** `@react-native-async-storage/async-storage` `2.2.0`, `@react-native-community/netinfo` `12.0.1`, `axios` `^1.21.1`, `socket.io-client` `^4.8.4`, `@expo/vector-icons` `^15.0.2`
- **Android Native Build Tools:** Gradle `9.4.1`, Android Build-Tools `37.0.0`, `compileSdk 37`, `targetSdk 36`, `minSdk 24`, NDK `27.1.12297006`, Android SDK CMake `3.22.1`, Kotlin `2.2.10`

---

## C. Complete Project Structure

```text
namma nagara/
├── PROJECT_STATUS.md            # Phase-by-phase progress & verification log
├── AI_STUDIO_HANDOVER.md        # Master handover guide (this file)
├── docs/                        # Database & migration notes + design specs
│   ├── development-database.md
│   ├── supabase-migration.md
│   └── superpowers/
├── client/                      # React 18 + Vite + Tailwind web app
│   ├── package.json / package-lock.json
│   ├── vite.config.ts / tailwind.config.js / tsconfig.json
│   └── src/
│       ├── App.tsx              # Role-based router (/citizen, /driver, /zonal, /admin)
│       ├── contexts/AuthContext.tsx
│       ├── utils/api.ts         # Axios client + JWT storage
│       ├── components/          # Shared UI, layout shells, citizen & map widgets
│       └── pages/               # auth/, citizen/, driver/, zonal/, admin/
├── server/                      # Express + TypeScript + Socket.IO backend
│   ├── package.json / package-lock.json / tsconfig.json
│   ├── .env.example             # Environment variable template (never commit .env)
│   ├── prisma/
│   │   ├── schema.sql           # Core 25-table PostgreSQL + PostGIS schema
│   │   ├── supabase-security.sql# RLS hardening policies
│   │   └── migrations/
│   │       ├── 004_collector_units.sql
│   │       └── 005_task_allocation_constraints.sql
│   ├── scripts/                 # DB initialization & migration scripts
│   ├── test/                    # 5 .test.mjs suites (21 unit tests)
│   └── src/
│       ├── index.ts             # Express app, Helmet, CORS, rate limiters, Socket.IO
│       ├── config/              # env.ts, database.ts, socket.ts
│       ├── middleware/          # auth.ts (verifyToken, requireRole, requireZonalOffice), validate.ts, errorHandler.ts
│       ├── routes/              # index.ts, auth.routes.ts
│       ├── controllers/         # auth.controller.ts
│       ├── services/            # auth.service.ts
│       ├── types/index.ts       # Shared enums & interfaces
│       ├── utils/               # audit.ts, logger.ts, response.ts
│       └── modules/
│           ├── complaints/      # Citizen reporting, verification, disputes, notifications
│           ├── driver/          # Collector duty, GPS, task transitions, completion evidence
│           ├── allocation/      # Automatic scoring & transactional task allocation
│           ├── zonal/           # Zonal Office overview, areas, Collector Units, disputes
│           └── admin/           # Super Admin dashboard, zones, users, monitoring, audit logs
└── mobile/                      # Expo SDK 58 + React Native Android Collector App
    ├── app.json / package.json / package-lock.json / tsconfig.json
    ├── App.tsx / index.ts
    ├── android/                 # Prebuilt native Android project (Gradle + CMake config)
    └── src/
        ├── api/client.ts        # Axios + dynamic server URL + SecureStore JWT
        ├── config/env.ts
        ├── contexts/            # AuthContext.tsx, AppStateContext.tsx
        ├── services/            # storage.ts, locationService.ts, socketService.ts, offlineQueue.ts
        ├── components/          # AuthImage.tsx, StatusBanner.tsx, TaskCard.tsx
        ├── navigation/          # AppNavigator.tsx (Bottom tabs + Stack)
        ├── screens/             # 10 collector screens
        ├── i18n/strings.ts      # English strings (structured for Kannada)
        ├── theme/colors.ts
        └── types/index.ts
```

---

## D. Backend Documentation

Base URL: `/api/v1` (Health check also at `/health` and `/api/v1/health`).

### Authentication & RBAC (`server/src/middleware/auth.ts`, `server/src/routes/auth.routes.ts`)
- `POST /api/v1/auth/login` — Staff login (`super_admins`, `office_users`, `drivers`) with Argon2id password verification. Returns `{ token, user }`.
- `POST /api/v1/auth/google` — Citizen Google OAuth ID token verification (`google-auth-library`), upserting into `citizens`.
- `GET /api/v1/auth/me` — Returns current authenticated user (`verifyToken`).
- `POST /api/v1/auth/logout` — Logout endpoint.
- **JWT Claims:** `{ userId, role, zonalOfficeId? }`.
- **RBAC Middlewares:** `verifyToken`, `requireRole(...roles)`, `requireZonalOffice` (enforces `office_users` roles and binds `zonalOfficeId`).

### Citizen Module (`/api/v1/citizen/complaints/*`)
- `POST /` — Submit waste complaint (multipart up to 3 photos validated by `sharp`, GPS coords, PostGIS `ST_Covers` area lookup, triggers `tryAllocateComplaint`).
- `GET /` — List citizen's own complaints.
- `GET /:complaintId`, `GET /:complaintId/status`, `GET /:complaintId/photos/:filename` — Complaint detail, status timeline, protected photo streaming.
- `POST /:complaintId/verify` — Citizen **YES, RESOLVED** confirmation.
- `POST /:complaintId/dispute` — Citizen **NO, NOT RESOLVED** dispute with up to 3 photos.
- `GET /notifications`, `PATCH /notifications/:notificationId/read` — Citizen notifications.

### Driver / Collector Unit Module (`/api/v1/driver/*`)
- `GET /dashboard` — Collector Unit info, active duty session, current/upcoming tasks, daily stats.
- `POST /duty/start` — Starts `location_sessions` row, validates shift, triggers `allocatePendingComplaintsForUnit`.
- `POST /duty/end` — Closes active `location_sessions` row.
- `POST /location` — Records GPS telemetry (`latitude`, `longitude`, `accuracy`, `speed`, `heading`) only when a duty session is active.
- `GET /tasks/:taskId`, `GET /tasks/:taskId/photos/:filename` — Task details and protected photos.
- `PATCH /tasks/:taskId/status` — Enforces state machine (`assigned` → `en_route` → `arrived` → `in_progress`).
- `POST /tasks/:taskId/complete` — Multipart upload (1–3 completion photos + GPS + notes) → sets complaint to `awaiting_verification`.
- `GET /history` — Completed collection history (`range=today|week|month`).
- `GET /profile` — Full driver, unit, vehicle, shift, and authorized areas profile.

### Zonal Office Module (`/api/v1/zonal/*`)
- `GET /overview` — Zone KPIs.
- `GET /complaints`, `GET /complaints/:complaintId`, `GET /complaints/:complaintId/photos/:filename`, `POST /complaints/:complaintId/assign-area` — Complaint list & geographical exception triage.
- `GET /areas`, `POST /areas`, `PUT /areas/:areaId`, `PATCH /areas/:areaId/status` — PostGIS collection area polygon CRUD.
- `GET /units`, `GET /units/resources/available`, `POST /units`, `GET /units/:unitId`, `PATCH /units/:unitId`, `POST /units/:unitId/replace-driver`, `POST /units/:unitId/replace-vehicle`, `PUT /units/:unitId/areas` — Unified Collector Unit lifecycle & historical assignment tracking.
- `GET /tasks` — Zone task monitoring.
- `GET /disputes`, `POST /disputes/:complaintId/adjudicate` — Dispute resolution.
- `GET /analytics`, `GET /settings` — Zone analytics and settings.

### Super Admin Module (`/api/v1/admin/*`)
- `GET /dashboard` — Platform-wide KPIs, 14-day/6-month trends, zone performance, DB/PostGIS health.
- `GET /zones`, `POST /zones`, `GET /zones/:zoneId`, `PATCH /zones/:zoneId` — Zonal Office registration & polygon overlap prevention (`ST_Intersection`).
- `GET /users`, `POST /users/super-admins`, `POST /users/office-staff`, `PATCH /users/office-staff/:userId/role`, `GET /users/:role/:userId`, `PATCH /users/:role/:userId/status` — Account management with self-deactivation & final Super Admin protection.
- `GET /complaints`, `GET /complaints/:complaintId`, `GET /complaints/:complaintId/photos/:filename`, `POST /complaints/:complaintId/intervene` — Cross-zone monitoring & audited intervention.
- `GET /collectors`, `GET /vehicles`, `GET /audit-logs` — Fleet oversight and read-only audit trail.

### Automatic Allocation & Socket.IO
- `server/src/modules/allocation/allocation.scoring.ts` & `allocation.service.ts` score eligible Collector Units on duty status, availability, authorized areas, PostGIS distance, workload, vehicle capacity, priority, complaint age, and remaining shift time using transactional locks.
- `server/src/index.ts` authenticates Socket.IO connections via JWT, joins `user:${userId}` and `zone:${zonalOfficeId}`, handles `join:complaint`, `leave:complaint`, and `driver:location`, and emits `task:assigned` and `complaint:verified`.

---

## E. Database Documentation

- **Engine:** Supabase PostgreSQL `17.12` with PostGIS `3.3` (`DATABASE_URL` + `DB_SSL=true` in `server/.env`).
- **Tables (29 total):**
  - **25 core tables (`server/prisma/schema.sql`):** `super_admins`, `zonal_offices`, `office_users`, `citizens`, `drivers`, `vehicles`, `collection_areas`, `driver_area_assignments`, `driver_shifts`, `driver_attendance`, `driver_status_history`, `location_sessions`, `driver_locations`, `complaints`, `complaint_photos`, `collection_tasks`, `task_assignments`, `task_status_history`, `task_sla`, `task_evidence`, `completion_verifications`, `incentive_rules`, `driver_incentives`, `notifications`, `audit_logs`.
  - **4 Collector Unit tables (`server/prisma/migrations/004_collector_units.sql`):** `collector_units`, `collector_unit_driver_history`, `collector_unit_vehicle_history`, `collector_unit_area_assignments`.
- **Constraints (`005_task_allocation_constraints.sql`):** Prevents duplicate active task allocations.
- **Functions & Triggers:** `set_updated_at()` on core tables + `collector_units`; `generate_complaint_number()` trigger on `complaints`.
- **Row Level Security:** `server/prisma/supabase-security.sql` enables RLS and defines 25 policies across tables.

---

## F. Frontend Documentation (`client/`)

- **Auth Routes:** `/auth/citizen` (`CitizenAuthPage`), `/auth/login` (`LoginPage`).
- **Citizen (`/citizen/*` via `CitizenLayout`):** `HomePage`, `ReportPage`, `ReportsPage`, `ComplaintDetailPage` (includes **YES, RESOLVED** / **NO, NOT RESOLVED** verification).
- **Driver (`/driver/*` via `DriverLayout`):** `DriverHomePage`, `DriverMapPage`, `DriverHistoryPage`, `DriverProfilePage`, `TaskDetailPage`.
- **Zonal Office (`/zonal/*` via `ZonalLayout`):** `ZonalDashboardPage`, `ComplaintsPage`, `CollectionAreasPage`, `CollectorUnitsPage`, `TaskMonitoringPage`, `VerificationPage`, `AnalyticsPage`, `SettingsPage`.
- **Super Admin (`/admin/*` via `AdminLayout`):** `AdminDashboardPage`, `AdminZonesPage`, `AdminZoneDetailPage`, `AdminUsersPage`, `AdminUserDetailPage`, `AdminComplaintsPage`, `AdminCollectorsPage`, `AdminVehiclesPage`, `AdminAuditLogsPage`.

---

## G. Android Collector Application (`mobile/`)

- **Package:** `com.nammanagara.collector` (Expo SDK 58, React Native `0.88.1`, TypeScript).
- **10 Screens:** `LoginScreen`, `HomeScreen`, `MyTasksScreen`, `TaskDetailScreen`, `NavigationScreen`, `CompletionScreen`, `NotificationsScreen`, `ProfileScreen`, `DutyHistoryScreen`, `SettingsScreen`.
- **Core Services:**
  - `storage.ts`: `expo-secure-store` for JWT/user; `AsyncStorage` for settings, notifications, cached dashboard, and offline queue.
  - `locationService.ts`: Top-level `TaskManager.defineTask('NAMMA_NAGARA_BACKGROUND_LOCATION', ...)` + Android foreground service (`Notification: Namma Nagara — On Duty`).
  - `offlineQueue.ts`: Deduplicated queue for `location`, `task_status`, and multipart `task_complete`, auto-flushed via `NetInfo`.
  - `socketService.ts`: Socket.IO client + `expo-notifications` local alerts.
- **Android Permissions (`app.json`):** `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `CAMERA`, `POST_NOTIFICATIONS`, `INTERNET`, `ACCESS_NETWORK_STATE`.
- **Native Windows CMake Workaround (`mobile/android/app/build.gradle`):** `buildStagingDirectory = file("C:/nn_cxx")` and `-DCMAKE_OBJECT_PATH_MAX=240` to prevent Ninja's 260-character Windows path limit failure.

---

## H. Current Development Status

| Area | Implemented | Automated Tests | Verified vs Supabase | Built | Physical Device Tested |
|---|---|---|---|---|---|
| Backend API (Phases 1–9) | Yes | **21/21** passed (`server/test`) | Yes (live DB verified) | Yes (`tsc`) | N/A |
| Web Frontend (Phases 1–9) | Yes | **2/2** passed (`client`) | Yes (via API) | Yes (`vite build`) | N/A |
| Android Collector App (Phase 10) | Yes (10 screens + services) | `tsc --noEmit` passed (0 unit tests in `mobile/`) | No | **Yes** (`app-release.apk` built) | **CRASHES ON LAUNCH / RUNTIME** (unverified) |
| Phase 11 (Final E2E & Security) | **Not started** | — | — | — | — |

### Android Build History (Metro Issue → Standalone Release APK)
1. The initial `app-debug.apk` (`assembleDebug`) failed on a physical phone with: *"Unable to load script. Make sure you're running Metro or that your bundle 'index.android.bundle' is packaged correctly for release."* because React Native skips JS bundling in the `debug` variant.
2. Building with `.\gradlew.bat clean assembleRelease` generated a **standalone** `mobile/android/app/build/outputs/apk/release/app-release.apk` (`106,883,574` bytes) containing `assets/index.android.bundle` (`2,453,068` bytes).

---

## I. Known Issues and Pending Work

1. **CRITICAL — Android Collector APK Crash on Physical Device:** The standalone `app-release.apk` currently crashes on a physical Android phone. Root cause has **not** yet been diagnosed (needs `adb logcat` stack trace inspection—possible candidates include React Native New Architecture / Bridgeless compatibility, `react-native-maps` missing Google Maps API key in `AndroidManifest.xml`, `expo-notifications` / `expo-task-manager` startup initialization, or Proguard/R8 stripping).
2. **Google Maps API Key Empty:** `mobile/app.json` has `android.config.googleMaps.apiKey: ""`. Rendering `MapView` on Android without a valid key can cause a native crash on some devices.
3. **Google OAuth Configuration:** `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `server/.env` depend on valid OAuth credentials for Citizen Google Sign-In in production.
4. **Web Zonal Polygon Creation:** Super Admin `AdminZonesPage` accepts polygon coordinates via API; interactive map drawing on the zone creation modal is not yet added (`CollectionAreasPage` already has interactive polygon drawing).
5. **Phase 11 Pending:** Final end-to-end integration testing, physical device validation, and final security verification have not started.

---

## J. Instructions for Google AI Studio

1. **Understand the existing project before modifying anything.** Read `AI_STUDIO_HANDOVER.md` and inspect target files first.
2. **Preserve the current architecture.** Keep Express + TypeScript + PostgreSQL/PostGIS, React 18 + Vite, and Expo SDK 58 + React Native.
3. **Do not recreate existing features unnecessarily.** Reuse `/api/v1/driver/*`, `/api/v1/zonal/*`, `/api/v1/admin/*`, and `/api/v1/citizen/complaints/*`.
4. **Do not replace working modules with simplified demonstrations.**
5. **Do not change database schemas without understanding existing migrations** (`schema.sql`, `004_collector_units.sql`, `005_task_allocation_constraints.sql`, `supabase-security.sql`).
6. **Preserve all backend API contracts.**
7. **Never expose credentials** (`.env`, `DATABASE_URL`, `JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`).
8. **Investigate the Android crash via `adb logcat` before changing the Collector architecture.** Check `react-native-maps` API key, `TaskManager` top-level registration, and R8/Proguard rules first.
9. **Preserve background GPS, offline synchronization, notifications, authentication, and completion evidence.**
10. **Test every change** (`npm test --prefix server`, `npm test --prefix client`, `npm run typecheck --prefix mobile`).
11. **Maintain `PROJECT_STATUS.md`** after every verified milestone.
12. **Explain changes and their impact before making major architectural modifications.**
