# NAMMA NAGARA — Google AI Studio Single-File Upload Guide

**ನಮ್ಮ ನಗರ, ನಮ್ಮ ಜವಾಬ್ದಾರಿ — Our City, Our Responsibility.**

Because Google AI Studio accepts **individual file uploads** (and not folders or `.zip` archives), this export is organized so you can upload context and priority source files in clean batches.

---

## Step 1 — Upload These Files FIRST (Core Context)

Upload these 3 files first so Google AI Studio immediately understands the full system, file map, and current Android crash status:

1. `AI_STUDIO_EXPORT/NAMMA_NAGARA_MASTER_CONTEXT.md` *(complete architecture, APIs, DB, status, and Android crash overview in one file)*
2. `AI_STUDIO_EXPORT/SOURCE_FILE_MANIFEST.md` *(every important source file and its purpose)*
3. `AI_STUDIO_EXPORT/KNOWN_ISSUES.md` *(exact known issues, including the physical-device Android crash)*

---

## Step 2 — Essential Source Files (For Android Crash Debugging & Core Flow)

All priority files are pre-collected under `AI_STUDIO_EXPORT/AI_STUDIO_PRIORITY_FILES/` with preserved relative paths.

For investigating the **Android Collector physical-device crash**, upload these essential files next:
- `AI_STUDIO_PRIORITY_FILES/mobile/app.json`
- `AI_STUDIO_PRIORITY_FILES/mobile/package.json`
- `AI_STUDIO_PRIORITY_FILES/mobile/index.ts`
- `AI_STUDIO_PRIORITY_FILES/mobile/App.tsx`
- `AI_STUDIO_PRIORITY_FILES/mobile/android/app/build.gradle`
- `AI_STUDIO_PRIORITY_FILES/mobile/android/build.gradle`
- `AI_STUDIO_PRIORITY_FILES/mobile/android/settings.gradle`
- `AI_STUDIO_PRIORITY_FILES/mobile/android/gradle.properties`
- `AI_STUDIO_PRIORITY_FILES/mobile/src/services/locationService.ts`
- `AI_STUDIO_PRIORITY_FILES/mobile/src/services/socketService.ts`
- `AI_STUDIO_PRIORITY_FILES/mobile/src/navigation/AppNavigator.tsx`
- `AI_STUDIO_PRIORITY_FILES/mobile/src/screens/NavigationScreen.tsx`

---

## Step 3 — Files That Can Be Uploaded Later (As Needed by Task)

Upload these only when working on the corresponding layer:
- **Mobile Screens & Services:** remaining files in `AI_STUDIO_PRIORITY_FILES/mobile/src/**`
- **Backend API & Allocation:** `AI_STUDIO_PRIORITY_FILES/server/src/index.ts`, `routes/`, `middleware/auth.ts`, and `modules/{driver,allocation,complaints,zonal,admin}/`
- **Database Schema & RLS:** `AI_STUDIO_PRIORITY_FILES/server/prisma/schema.sql`, `migrations/`, `supabase-security.sql`
- **Web Frontend:** `AI_STUDIO_PRIORITY_FILES/client/src/App.tsx`, `utils/api.ts`, `contexts/AuthContext.tsx`, and `pages/**`
- **Tests:** `AI_STUDIO_EXPORT/server/test/*.test.mjs` and `client/src/utils/reportDraft.test.ts`

---

## Step 4 — Files That Should NEVER Be Uploaded

- `server/.env` or any `.env.local` (contains `DATABASE_URL` password, `JWT_SECRET`, OAuth secrets, or Supabase keys)
- `node_modules/`
- `*.apk`, `dist/`, `android/build/`, `android/.gradle/`, `android/app/.cxx/`
- Private signing keystores (`*.jks`, `*.p12`, `*.pem`, `*.key`)

*(None of these are included in `AI_STUDIO_EXPORT/`.)*

---

## Local Development & Build Commands (Reference)

```bash
# Install dependencies
npm install --prefix server
npm install --prefix client
npm install --prefix mobile

# Run tests & typechecks
npm test --prefix server
npm test --prefix client
npm run typecheck --prefix mobile

# Build standalone Android release APK (from mobile/android)
.\gradlew.bat clean assembleRelease
```
