# NAMMA NAGARA — Master Context for Google AI Studio

**Tagline:** ನಮ್ಮ ನಗರ, ನಮ್ಮ ಜವಾಬ್ದಾರಿ — *Our City, Our Responsibility*  
**Last Updated:** 1 December 2026  
**Purpose:** Single-file comprehensive context for Google AI Studio (when uploading individual files rather than folders/ZIPs).

---

## 1. Project Overview & Goals
NAMMA NAGARA is a smart municipal waste-management and collection-monitoring platform for Bengaluru, Karnataka. It connects **Citizens**, **Waste Collectors (Collector Units)**, **Zonal Offices**, and **Super Admins** into a unified, automated workflow:
- Citizens report waste issues with geotagged photos and verify completed cleanups.
- PostGIS `ST_Covers` maps complaints to Collection Areas and automatically scores/assigns the best on-duty **Collector Unit** (one driver + one vehicle managed as a single operational entity).
- Collectors execute tasks via Web Driver Portal or the Android Collector App with active-duty-only background GPS, turn-by-turn navigation, camera proof, and offline sync.
- Zonal Offices manage Collector Units, PostGIS polygons, geographical exceptions, and citizen disputes within strict zone isolation.
- Super Admins oversee all zones, users, fleet, cross-zone complaints, and immutable audit logs.

---

## 2. Technology Stack & Exact Versions
- **Web Frontend (`client/`):** React `18.2.0`, TypeScript `5.3.2`, Vite `5.0.7`, Tailwind CSS `3.3.6`, `react-router-dom` `6.21.0`, `@tanstack/react-query` `5.13.0`, `axios` `1.6.2`, `leaflet` `1.9.4`, `react-leaflet` `4.2.1`, `socket.io-client` `4.7.2`, `lucide-react` `0.294.0`, `vitest` `1.6.1`.
- **Backend (`server/`):** Node.js `v24.22.1`, Express `4.18.2`, TypeScript `5.3.2`, `pg` `8.12.0`, `jsonwebtoken` `9.0.2`, `argon2` `0.31.2`, `google-auth-library` `9.4.1`, `zod` `3.22.4`, `multer` `1.4.5-lts.1`, `sharp` `0.33.5`, `socket.io` `4.7.2`, `helmet` `7.1.0`, `winston` `3.11.0`, Node test runner (`node --test`).
- **Database (`server/prisma/`):** Supabase PostgreSQL `17.12` + PostGIS `3.3` (`29` public tables, `25` RLS policies).
- **Android Collector App (`mobile/`):** Expo `~58.1.0` (SDK 58), React Native `0.88.1`, React `19.3.0`, TypeScript `~6.0.3`, `@react-navigation/native` `^7.5.2`, `expo-location` `~58.0.23`, `expo-task-manager` `~58.0.14`, `expo-camera` `~58.0.14`, `expo-image-picker` `~58.0.10`, `expo-secure-store` `~58.0.3`, `expo-notifications` `~58.1.10`, `react-native-maps` `1.29.11`, `@react-native-async-storage/async-storage` `2.2.0`, `@react-native-community/netinfo` `12.0.1`, `axios` `^1.21.1`, `socket.io-client` `^4.8.4`.
- **Android Native Build Tools:** Gradle `9.4.1`, Build-Tools `37.0.0`, `compileSdk 37`, `targetSdk 36`, `minSdk 24`, NDK `27.1.12297006`, Android SDK CMake `3.22.1`, Kotlin `2.2.10`.

---

## 3. Folder Structure
- `client/src/` — React 18 SPA (`App.tsx`, `contexts/`, `components/`, `pages/{auth,citizen,driver,zonal,admin}/`, `utils/`, `types/`).
- `server/src/` — Express API + Socket.IO (`index.ts`, `config/`, `middleware/`, `routes/`, `controllers/`, `services/`, `modules/{complaints,driver,allocation,zonal,admin}/`, `utils/`, `types/`).
- `server/prisma/` — `schema.sql` (25 tables), `supabase-security.sql` (25 RLS policies), `migrations/004_collector_units.sql` (4 tables), `migrations/005_task_allocation_constraints.sql`.
- `server/test/` — 5 `.test.mjs` suites (21 unit tests).
- `mobile/` — Expo SDK 58 Android app (`app.json`, `App.tsx`, `index.ts`, `src/{api,components,config,contexts,i18n,navigation,screens,services,theme,types}/`, `android/`).

---

## 4. Roles, Auth & Workflows
1. **Super Admin (`super_admin`):** Email + Argon2id login (`POST /api/v1/auth/login`). Manages Zonal Offices, staff/users, cross-zone complaints/interventions, and read-only audit logs.
2. **Zonal Office (`zonal_officer` — `manager`/`supervisor`/`operator`):** Email + Argon2id login. Strictly scoped by `requireZonalOffice` to `req.user.zonalOfficeId`. Manages PostGIS Collection Areas, unified Collector Units (`driver + vehicle`), geographical exceptions, and disputes.
3. **Driver / Collector (`driver`):** Email + Argon2id login. Starts/ends duty (`location_sessions`), streams GPS only during active duty, receives `task:assigned` via Socket.IO, transitions tasks (`assigned` → `en_route` → `arrived` → `in_progress`), and uploads completion photo(s) + GPS (`awaiting_verification`).
4. **Citizen (`citizen`):** Google OAuth (`POST /api/v1/auth/google`). Submits complaints (`POST /api/v1/citizen/complaints`), tracks status, and confirms **YES, RESOLVED** (`/verify`) or disputes **NO, NOT RESOLVED** (`/dispute`).

---

## 5. Backend API Surface (`/api/v1`)
- **Auth (`/auth`):** `POST /login`, `POST /google`, `GET /me`, `POST /logout`.
- **Citizen (`/citizen/complaints`):** `POST /`, `GET /`, `GET /:id`, `GET /:id/status`, `GET /:id/photos/:filename`, `POST /:id/verify`, `POST /:id/dispute`, `GET /notifications`, `PATCH /notifications/:id/read`.
- **Driver (`/driver`):** `GET /dashboard`, `POST /duty/start`, `POST /duty/end`, `POST /location`, `GET /tasks/:taskId`, `GET /tasks/:taskId/photos/:filename`, `PATCH /tasks/:taskId/status`, `POST /tasks/:taskId/complete`, `GET /history`, `GET /profile`.
- **Zonal (`/zonal`):** `GET /overview`, `GET /complaints`, `GET /complaints/:id`, `GET /complaints/:id/photos/:filename`, `POST /complaints/:id/assign-area`, `GET/POST /areas`, `PUT /areas/:id`, `PATCH /areas/:id/status`, `GET/POST /units`, `GET /units/resources/available`, `GET/PATCH /units/:id`, `POST /units/:id/replace-driver`, `POST /units/:id/replace-vehicle`, `PUT /units/:id/areas`, `GET /tasks`, `GET /disputes`, `POST /disputes/:id/adjudicate`, `GET /analytics`, `GET /settings`.
- **Admin (`/admin`):** `GET /dashboard`, `GET/POST /zones`, `GET/PATCH /zones/:id`, `GET /users`, `POST /users/super-admins`, `POST /users/office-staff`, `PATCH /users/office-staff/:id/role`, `GET /users/:role/:id`, `PATCH /users/:role/:id/status`, `GET /complaints`, `GET /complaints/:id`, `GET /complaints/:id/photos/:filename`, `POST /complaints/:id/intervene`, `GET /collectors`, `GET /vehicles`, `GET /audit-logs`.
- **Socket.IO:** JWT handshake (`auth.token`), rooms `user:${userId}`, `zone:${zonalOfficeId}`, `complaint:${complaintId}`; emits `task:assigned`, `complaint:verified`, `driver:location:update`.

---

## 6. Database & Supabase
- PostgreSQL `17.12` + PostGIS `3.3`, `pg` pool with `DB_SSL=true`.
- `29` tables (`25` in `schema.sql` + `4` in `004_collector_units.sql`).
- Triggers: `set_updated_at()`, `generate_complaint_number()`.
- RLS: `25` policies in `supabase-security.sql`.
- Never expose `server/.env`, `DATABASE_URL`, `JWT_SECRET`, or `SUPABASE_SERVICE_ROLE_KEY`.

---

## 7. Android Collector Architecture (`mobile/`)
- **Package:** `com.nammanagara.collector`
- **10 Screens:** `LoginScreen`, `HomeScreen`, `MyTasksScreen`, `TaskDetailScreen`, `NavigationScreen`, `CompletionScreen`, `NotificationsScreen`, `ProfileScreen`, `DutyHistoryScreen`, `SettingsScreen`.
- **Background GPS (`locationService.ts`):** Top-level `TaskManager.defineTask('NAMMA_NAGARA_BACKGROUND_LOCATION', ...)` + Android foreground service, active only while on duty.
- **Offline Queue (`offlineQueue.ts`):** Deduplicated `AsyncStorage` queue for `location`, `task_status`, and multipart `task_complete`, auto-flushed via `NetInfo`.
- **Secure Storage (`storage.ts`):** `expo-secure-store` for JWT/user; `AsyncStorage` for settings/notifications/cache/queue.
- **Native Build (`mobile/android/app/build.gradle`):** Includes Windows CMake/Ninja path workaround (`buildStagingDirectory = file("C:/nn_cxx")`, `-DCMAKE_OBJECT_PATH_MAX=240`).

---

## 8. Current Status, Known Issues & Android Crash Details
- **Phases 1–9 (Backend + Web):** Implemented, `21/21` server tests passed, `2/2` client Vitest tests passed, verified against live Supabase DB, production builds clean.
- **Phase 10 (Android Collector):** All 10 screens & services implemented, `tsc --noEmit` passed (0 errors), standalone `app-release.apk` (`106,883,574` bytes) built with embedded `assets/index.android.bundle` (`2,453,068` bytes, no Metro required).
- **CRITICAL ISSUE — Physical Device Crash:** `app-release.apk` currently crashes on a physical Android phone. Not yet diagnosed via `adb logcat`. Primary suspects: empty `android.config.googleMaps.apiKey` in `mobile/app.json`, R8/Proguard rules, Expo SDK 58 / RN `0.88.1` New Architecture compatibility, or startup module initialization (`locationService.ts` / `socketService.ts`).
- **Other Pending Items:** Google OAuth credentials in `server/.env`, interactive Zonal polygon drawing in `AdminZonesPage`, mobile unit tests, and **Phase 11** (final E2E & security verification).

---

## 9. Development Rules
- Preserve existing architecture, API contracts, database migrations, and Windows CMake/Ninja build settings.
- Diagnose the Android crash via `adb logcat` before refactoring Collector architecture.
- Never commit secrets or `.env` files.
- Re-run `npm test --prefix server`, `npm test --prefix client`, and `npm run typecheck --prefix mobile` after edits, and update `PROJECT_STATUS.md`.
