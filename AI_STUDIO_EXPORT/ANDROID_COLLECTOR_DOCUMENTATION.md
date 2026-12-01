# NAMMA NAGARA — Android Collector Application Documentation

**Directory:** `mobile/`  
**Package ID:** `com.nammanagara.collector`  
**Stack:** Expo `~58.1.0` (SDK 58), React Native `0.88.1`, React `19.3.0`, TypeScript `~6.0.3`

---

## 1. Architecture & Navigation

- **Entry:** `mobile/index.ts` → `mobile/App.tsx` (imports `locationService.ts` at startup so `TaskManager.defineTask` registers at top level).
- **Navigation (`mobile/src/navigation/AppNavigator.tsx`):**
  - Unauthenticated: `LoginScreen`
  - Authenticated Bottom Tabs (`MainTabs`): `HomeScreen` (`HomeTab`), `MyTasksScreen` (`TasksTab`), `DutyHistoryScreen` (`HistoryTab`), `ProfileScreen` (`ProfileTab`)
  - Authenticated Stack Screens: `TaskDetailScreen`, `NavigationScreen`, `CompletionScreen`, `NotificationsScreen`, `SettingsScreen`

---

## 2. Core Services (`mobile/src/services/`)

- **`storage.ts`:** `expo-secure-store` for JWT token (`nn_collector_jwt`) and user JSON (`nn_collector_user`); `AsyncStorage` for settings, notifications, cached dashboard, and offline queue.
- **`locationService.ts`:**
  - Registers `NAMMA_NAGARA_BACKGROUND_LOCATION` via `TaskManager.defineTask`.
  - Requests foreground → background location permissions.
  - Starts/stops Android Foreground Service (`Namma Nagara — On Duty`) **only while a duty session is active**.
  - Posts GPS coordinates to `POST /api/v1/driver/location` (or queues offline on network error).
- **`socketService.ts`:** Connects Socket.IO with JWT auth, listens for `task:assigned` and `complaint:verified`, and triggers local notifications via `expo-notifications`.
- **`offlineQueue.ts`:** Deduplicated AsyncStorage queue for `location`, `task_status`, and multipart `task_complete` actions; auto-flushed via `@react-native-community/netinfo` when connectivity returns.

---

## 3. Android Permissions (`mobile/app.json`)

`ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `CAMERA`, `POST_NOTIFICATIONS`, `INTERNET`, `ACCESS_NETWORK_STATE`.

---

## 4. Native Android Build Configuration (`mobile/android/`)

- Generated via `npx expo prebuild --platform android`.
- `mobile/android/app/build.gradle` includes the Windows CMake/Ninja path-length workaround:
  - `buildStagingDirectory = file("C:/nn_cxx")`
  - `arguments "-DCMAKE_OBJECT_PATH_MAX=240"`
- **Standalone APK Build:** `.\gradlew.bat clean assembleRelease` produces `mobile/android/app/build/outputs/apk/release/app-release.apk` (`106,883,574` bytes) with embedded `assets/index.android.bundle` (`2,453,068` bytes, no Metro required).

---

## 5. Physical Device Status

**IMPORTANT:** Although `app-release.apk` builds cleanly and embeds `index.android.bundle`, it **currently crashes on a physical Android phone** and has **not** been debugged via `adb logcat` yet. Do not treat it as production-ready until the crash is diagnosed and verified on hardware.
