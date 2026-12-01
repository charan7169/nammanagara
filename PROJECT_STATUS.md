# NAMMA NAGARA — Project Status

Last updated: 1 December 2026

## Completed foundation & vertical slices (Phases 1–9)

- **Foundation & Database:** React 18 + Vite + Tailwind CSS client; Express + TypeScript + Socket.IO server; Supabase PostgreSQL 17.12 + PostGIS 3.3 (`29` public tables across `schema.sql`, `004_collector_units.sql`, and `005_task_allocation_constraints.sql`) with RLS hardening.
- **Citizen Reporting & Verification (Phases 1, 8):** Camera/file photo upload with Sharp validation, GPS + Leaflet pin adjustment, PostGIS `ST_Covers` area lookup, complaint timeline, **YES, RESOLVED** confirmation, **NO, NOT RESOLVED** dispute submission with photos, and citizen notifications.
- **Collector Unit & Zonal Office Module (Phases 2–5):** Unified `collector_units` pairing one driver and one vehicle with full assignment history, strict zonal isolation (`requireZonalOffice`), Overview KPIs, Complaints & geographical-exception triage, PostGIS Collection Area polygon drawing/editing, Task Monitoring, Verification & Disputes adjudication, Analytics, and Settings.
- **Driver Duty, GPS & Task Execution (Phase 6):** `/api/v1/driver/*` endpoints and connected React screens (`DriverLayout`, `DriverHomePage`, `DriverMapPage`, `TaskDetailPage`, `DriverHistoryPage`, `DriverProfilePage`) for duty sessions, active-duty-only GPS telemetry + Socket.IO broadcast, task state machine, and completion evidence.
- **Automatic Task Allocation Engine (Phase 7):** `allocation.scoring.ts` and `allocation.service.ts` scoring eligible Collector Units on duty status, availability, authorized areas, PostGIS distance, workload, vehicle type/capacity, priority, complaint age, and remaining shift time with transactional locking.
- **Super Admin Module (Phase 9):**
  - `/api/v1/admin/*` protected by `verifyToken` + `requireRole(UserRole.SUPER_ADMIN)`:
    - `GET /admin/dashboard`: real-time platform KPIs, 14-day daily & 6-month monthly trends, zone-wise performance, waste category distribution, recent audit activities, and DB/PostGIS health.
    - `GET/POST /admin/zones`, `GET/PATCH /admin/zones/:zoneId`: Zonal Office registration (with optional initial manager), editing, deactivation without data deletion, and PostGIS `ST_Intersection` overlap prevention.
    - `GET /admin/users`, `GET /admin/users/:role/:userId`, `PATCH /admin/users/:role/:userId/status`, `POST /admin/users/super-admins`, `POST /admin/users/office-staff`, `PATCH /admin/users/office-staff/:userId/role`: account management with self-deactivation & final Super Admin protection and no privilege escalation.
    - `GET /admin/complaints`, `GET /admin/complaints/:complaintId`, `GET /admin/complaints/:complaintId/photos/:filename`, `POST /admin/complaints/:complaintId/intervene`: cross-zone monitoring and audited exceptional interventions.
    - `GET /admin/collectors`, `GET /admin/vehicles`, `GET /admin/audit-logs`: read-only fleet/unit oversight and immutable audit trail.
  - Frontend pages under `/admin/*`: `AdminDashboardPage`, `AdminZonesPage`, `AdminZoneDetailPage`, `AdminUsersPage`, `AdminUserDetailPage`, `AdminComplaintsPage`, `AdminCollectorsPage`, `AdminVehiclesPage`, and `AdminAuditLogsPage`.

- **Phase 10 — Android Collector App (`mobile/`):**
  - Built with React Native, TypeScript, and Expo SDK 58 (`com.nammanagara.collector`) inside `mobile/`, consuming existing `/api/v1/auth/*` and `/api/v1/driver/*` endpoints without duplicating backend logic.
  - **Core Infrastructure:** `src/api/client.ts` (Axios + JWT interceptor + dynamic server URL), `src/services/storage.ts` (`expo-secure-store` for JWT/user + AsyncStorage for settings, notifications, cached dashboard, and offline queue), `src/services/locationService.ts` (`expo-task-manager` + `expo-location` Android foreground service for active-duty-only background GPS telemetry), `src/services/socketService.ts` (Socket.IO `task:assigned` and `complaint:verified` listeners + `expo-notifications` local alerts), `src/services/offlineQueue.ts` (NetInfo-driven deduplicated queue for location, task transitions, and multipart photo completions), and `src/i18n/strings.ts` (English with Kannada-ready structure).
  - **10 Screens Implemented:** `LoginScreen`, `HomeScreen`, `MyTasksScreen`, `TaskDetailScreen`, `NavigationScreen` (`react-native-maps` + Google Maps deep link), `CompletionScreen` (`expo-image-picker` camera/gallery + GPS capture + multipart upload), `NotificationsScreen`, `ProfileScreen`, `DutyHistoryScreen`, and `SettingsScreen`.
  - **Android Permissions Configured (`app.json` + `expo prebuild`):** `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `CAMERA`, `POST_NOTIFICATIONS`.

## Database changes

- **None required in Phases 9–10:** All Super Admin and Mobile Collector operations reuse existing tables (`super_admins`, `zonal_offices`, `office_users`, `citizens`, `drivers`, `vehicles`, `collector_units`, `collection_areas`, `complaints`, `complaint_photos`, `collection_tasks`, `completion_verifications`, `audit_logs`).

## Verified checks

- `npm run typecheck --prefix mobile`: `tsc --noEmit` passed with 0 errors.
- `npx expo prebuild --platform android` (in `mobile/`): succeeded and generated `mobile/android/`.
- `.\gradlew.bat assembleDebug` (in `mobile/android/`): **BUILD SUCCESSFUL** (`411` tasks, Android SDK CMake `3.22.1` + NDK `27.1.12297006`), generating `mobile/android/app/build/outputs/apk/debug/app-debug.apk` (`213,745,890` bytes, development/Metro build).
- `.\gradlew.bat clean assembleRelease` (in `mobile/android/`): **BUILD SUCCESSFUL** (`513` tasks on rebuild after ProGuard + LAN config), generating standalone `mobile/android/app/build/outputs/apk/release/app-release.apk` (`107,065,497` bytes) with embedded `assets/index.android.bundle` (`2,453,120` bytes, no Metro required).
- **Android LAN & Collector Auth Verification:**
  - `server/src/index.ts` binds explicitly to `0.0.0.0:5000`; `mobile/android/app/src/main/res/xml/network_security_config.xml` restricts cleartext HTTP to `10.10.19.150` and loopback (`cleartextTrafficPermitted="false"` globally).
  - Verified `GET http://127.0.0.1:5000/health` (`200`), `GET http://10.10.19.150:5000/health` (`200`), `POST /api/v1/auth/login` invalid credentials (`401`), valid Collector login (`200`, `role: driver`, JWT issued), and `GET /api/v1/driver/dashboard` (`200`, unit `CU-DEV-01`) with no credentials/tokens in server logs.
- `npm test --prefix server`: `tsc` build + **21 / 21** unit tests passed (including `admin.test.mjs`).
- `npm test --prefix client`: **2 / 2** Vitest tests passed.
- `npm run build --prefix server`: `tsc` passed cleanly.
- `npm run build --prefix client`: `tsc && vite build` passed (`1864` modules).
- Live Supabase DB verification (`verify-phase9.js`): verified dashboard metrics, Zonal Office creation with polygon & overlap rejection (`409`), office deactivation preserving staff, user filtering, self-deactivation & final Super Admin protection (`403`), exceptional complaint intervention, and immutable audit logs; temporary fixtures cleaned up.

## Known limitations & remaining phases

- **Google Maps API Key:** `mobile/app.json` currently has an empty `android.config.googleMaps.apiKey`; add a valid Maps SDK for Android key before release builds if Google-tiled map rendering is required (external turn-by-turn Google Maps navigation deep link works independently).
- **Physical Device Testing:** Standalone `app-release.apk` launches and displays the login screen on a physical Android phone after adding WorkManager/Room/Startup ProGuard keep rules; live on-device login, background GPS foreground service, camera capture, and push notifications await final phone testing.
- **Production HTTPS Switch:** Before production release, replace `http://10.10.19.150:5000` in `mobile/app.json` and `mobile/src/config/env.ts` with the production `https://` API URL and remove the LAN IP from `mobile/android/app/src/main/res/xml/network_security_config.xml`.
- **Known Limitations (Web):** Zonal Office boundary drawing in `AdminZonesPage` accepts polygon coordinates via API (visual map display is rendered in `AdminZoneDetailPage`, while interactive polygon drawing on the Super Admin zone creation modal can be added if needed; collection area polygon drawing is already interactive in `CollectionAreasPage`).
- **Phase 11:** Final end-to-end integration testing and security verification.
