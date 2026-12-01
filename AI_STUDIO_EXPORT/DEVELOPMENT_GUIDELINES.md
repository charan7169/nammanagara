# NAMMA NAGARA — Development Guidelines for Google AI Studio

1. **Understand the existing project before modifying anything.** Inspect `AI_STUDIO_HANDOVER.md`, `API_DOCUMENTATION.md`, and `DATABASE_DOCUMENTATION.md` first.
2. **Preserve the current architecture.** Do not replace Express + PostgreSQL/PostGIS, React 18 + Vite, or Expo SDK 58 + React Native.
3. **Do not recreate existing features unnecessarily.** All Phase 1–9 web/backend modules are implemented and tested.
4. **Do not replace working modules with simplified demonstrations.**
5. **Do not change database schemas without understanding existing migrations** (`schema.sql`, `004_collector_units.sql`, `005_task_allocation_constraints.sql`, `supabase-security.sql`).
6. **Preserve all backend API contracts**, especially `/api/v1/driver/*` shared by the Web Driver Portal and Android Collector App.
7. **Never expose credentials** (`.env`, `DATABASE_URL`, `JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`).
8. **Investigate the Android crash via `adb logcat` before changing the Collector architecture.** Preserve the Windows CMake/Ninja workaround (`buildStagingDirectory = file("C:/nn_cxx")`, `-DCMAKE_OBJECT_PATH_MAX=240`) in `mobile/android/app/build.gradle`.
9. **Preserve background GPS (active-duty-only), offline synchronization, notifications, authentication, and completion evidence.**
10. **Test every change** (`npm test --prefix server`, `npm test --prefix client`, `npm run typecheck --prefix mobile`).
11. **Maintain `PROJECT_STATUS.md`** after every verified milestone.
12. **Explain changes and their impact before making major architectural modifications.**
