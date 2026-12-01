# NAMMA NAGARA — Source File Manifest

Complete inventory of important source, configuration, database, and test files for individual upload to Google AI Studio.

---

## 1. Client (`client/src/`)

- `client/src/App.tsx` — Root router with role-based `ProtectedRoute` guards (`/citizen`, `/driver`, `/zonal`, `/admin`).
- `client/src/main.tsx` — React DOM entry point with QueryClient and global styles.
- `client/src/contexts/AuthContext.tsx` — Web authentication state, JWT persistence, and role redirect helpers.
- `client/src/types/index.ts` — Shared frontend TypeScript types and `UserRole` enum.
- `client/src/utils/api.ts` — Axios instance with JWT interceptor and 401 handling.
- `client/src/utils/cn.ts` — Tailwind class-merging utility.
- `client/src/utils/reportDraft.ts` — Citizen complaint draft persistence helper.
- `client/src/styles/globals.css` — Global Tailwind CSS styles.
- `client/src/components/common/ProtectedRoute.tsx` — Role-based route guard.
- `client/src/components/citizen/ComplaintImage.tsx` — Authenticated image loader for complaint/completion photos.
- `client/src/components/citizen/LocationPicker.tsx` — Interactive Leaflet GPS pin picker.
- `client/src/components/layout/AdminLayout.tsx` — Super Admin shell layout.
- `client/src/components/layout/CitizenLayout.tsx` — Citizen portal shell layout.
- `client/src/components/layout/DriverLayout.tsx` — Web Driver portal shell + active-duty GPS telemetry loop.
- `client/src/components/layout/ZonalLayout.tsx` — Zonal Office shell layout.
- `client/src/components/layout/MobileNav.tsx`, `Sidebar.tsx`, `TopBar.tsx` — Shared navigation chrome.
- `client/src/components/ui/*` — Reusable UI primitives (`Avatar.tsx`, `Badge.tsx`, `Button.tsx`, `Card.tsx`, `EmptyState.tsx`, `Input.tsx`, `LoadingSpinner.tsx`, `StatusIndicator.tsx`).
- `client/src/pages/auth/CitizenAuthPage.tsx`, `LoginPage.tsx` — Citizen Google OAuth and staff login pages.
- `client/src/pages/citizen/*` — `HomePage.tsx`, `ReportPage.tsx`, `ReportsPage.tsx`, `ComplaintDetailPage.tsx` (with YES/NO verification).
- `client/src/pages/driver/*` — `DriverHomePage.tsx`, `DriverMapPage.tsx`, `DriverHistoryPage.tsx`, `DriverProfilePage.tsx`, `TaskDetailPage.tsx`.
- `client/src/pages/zonal/*` — `ZonalDashboardPage.tsx`, `ComplaintsPage.tsx`, `CollectionAreasPage.tsx`, `CollectorUnitsPage.tsx`, `TaskMonitoringPage.tsx`, `VerificationPage.tsx`, `AnalyticsPage.tsx`, `SettingsPage.tsx`.
- `client/src/pages/admin/*` — `AdminDashboardPage.tsx`, `AdminZonesPage.tsx`, `AdminZoneDetailPage.tsx`, `AdminUsersPage.tsx`, `AdminUserDetailPage.tsx`, `AdminComplaintsPage.tsx`, `AdminCollectorsPage.tsx`, `AdminVehiclesPage.tsx`, `AdminAuditLogsPage.tsx`.

---

## 2. Server (`server/src/`)

- `server/src/index.ts` — Express server bootstrap, Helmet, CORS, rate limiting, and Socket.IO JWT auth & events.
- `server/src/config/env.ts` — Environment variable validation and defaults.
- `server/src/config/database.ts` — PostgreSQL `pg` connection pool and query helper.
- `server/src/config/socket.ts` — Socket.IO singleton (`setIO`/`getIO`).
- `server/src/types/index.ts` — Backend enums (`UserRole`, `TaskStatus`, etc.) and `JwtPayload`.
- `server/src/middleware/auth.ts` — `verifyToken`, `requireRole`, `requireZonalOffice`.
- `server/src/middleware/errorHandler.ts` — `AppError`, `asyncHandler`, `notFoundHandler`, `globalErrorHandler`.
- `server/src/middleware/validate.ts` — Zod request validation middleware.
- `server/src/routes/index.ts` — `/api/v1` router mounting all feature modules.
- `server/src/routes/auth.routes.ts` — `/auth/login`, `/auth/google`, `/auth/me`, `/auth/logout`.
- `server/src/controllers/auth.controller.ts` & `server/src/services/auth.service.ts` — Argon2id staff auth and Google OAuth citizen auth.
- `server/src/utils/audit.ts`, `logger.ts`, `response.ts` — Audit logging, Winston logger, standard JSON responses.
- `server/src/modules/allocation/allocation.scoring.ts`, `allocation.service.ts` — Collector Unit eligibility scoring and transactional task allocation.
- `server/src/modules/complaints/*` — `complaint.routes.ts`, `complaint.controller.ts`, `complaint.service.ts`, `complaint.validation.ts`, `complaint.allocation.ts`, `complaint.errors.ts`.
- `server/src/modules/driver/*` — `driver.routes.ts`, `driver.controller.ts`, `driver.service.ts`, `driver.validation.ts`.
- `server/src/modules/zonal/*` — `zonal.routes.ts`, `zonal.controller.ts`, `zonal.overview.service.ts`, `zonal.areas.service.ts`, `zonal.units.service.ts`, `zonal.disputes.service.ts`, `zonal.validation.ts`.
- `server/src/modules/admin/*` — `admin.routes.ts`, `admin.controller.ts`, `admin.service.ts`, `admin.validation.ts`.

---

## 3. Mobile (`mobile/`)

- `mobile/index.ts` — Expo root component registration.
- `mobile/App.tsx` — App root wrapping `SafeAreaProvider`, `AuthProvider`, `AppStateProvider`, `AppNavigator`, and importing `locationService`.
- `mobile/src/config/env.ts` — Default API URL (`10.0.2.2:5000/api/v1`) and Socket URL derivation.
- `mobile/src/api/client.ts` — Axios client with dynamic base URL, SecureStore JWT header, and multipart support.
- `mobile/src/services/storage.ts` — `expo-secure-store` + `AsyncStorage` persistence helpers.
- `mobile/src/services/locationService.ts` — `expo-task-manager` background GPS task and Android foreground service.
- `mobile/src/services/socketService.ts` — Socket.IO real-time listener and `expo-notifications` local alerts.
- `mobile/src/services/offlineQueue.ts` — Deduplicated offline action queue with `NetInfo` flush.
- `mobile/src/contexts/AuthContext.tsx` — Driver-only login/session restoration.
- `mobile/src/contexts/AppStateContext.tsx` — Network connectivity, offline queue sync, notifications, and settings state.
- `mobile/src/navigation/AppNavigator.tsx` — Auth stack + 4-tab main navigator + detail/action stack.
- `mobile/src/components/*` — `AuthImage.tsx`, `StatusBanner.tsx`, `TaskCard.tsx`.
- `mobile/src/screens/*` — `LoginScreen.tsx`, `HomeScreen.tsx`, `MyTasksScreen.tsx`, `TaskDetailScreen.tsx`, `NavigationScreen.tsx`, `CompletionScreen.tsx`, `NotificationsScreen.tsx`, `ProfileScreen.tsx`, `DutyHistoryScreen.tsx`, `SettingsScreen.tsx`.
- `mobile/src/i18n/strings.ts`, `mobile/src/theme/colors.ts`, `mobile/src/types/index.ts` — Localization strings, high-contrast theme, and TypeScript models.

---

## 4. Supabase & Database (`server/prisma/`)

- `server/prisma/schema.sql` — 25 core PostgreSQL + PostGIS tables, indexes, and triggers.
- `server/prisma/supabase-security.sql` — Row Level Security (RLS) enablement and 25 access policies.
- `server/prisma/migrations/004_collector_units.sql` — `collector_units`, assignment history, and area assignment tables.
- `server/prisma/migrations/005_task_allocation_constraints.sql` — Allocation uniqueness constraints.

---

## 5. Configuration

- `client/package.json`, `client/package-lock.json`, `client/vite.config.ts`, `client/tailwind.config.js`, `client/tsconfig.json`
- `server/package.json`, `server/package-lock.json`, `server/tsconfig.json`, `server/.env.example`
- `mobile/package.json`, `mobile/package-lock.json`, `mobile/app.json`, `mobile/tsconfig.json`
- `mobile/android/build.gradle`, `mobile/android/settings.gradle`, `mobile/android/gradle.properties`, `mobile/android/app/build.gradle` (includes Windows CMake/Ninja workaround)

---

## 6. Tests

- `client/src/utils/reportDraft.test.ts` — Vitest unit tests for citizen report draft helper (2 tests).
- `server/test/admin.test.mjs` — Super Admin RBAC and validation tests.
- `server/test/complaint.validation.test.mjs` — Complaint schema and Sharp image validation tests.
- `server/test/driver.allocation.test.mjs` — Driver GPS bounds, task state machine, and allocation scoring tests.
- `server/test/verification.test.mjs` — Citizen dispute validation tests.
- `server/test/zonal.validation.test.mjs` — Zonal polygon, area, Collector Unit, and RBAC tests.
