# NAMMA NAGARA — Known Issues & Pending Work

1. **Android Collector APK Physical-Device Verification:**
   - Startup crash (`androidx.work.impl.WorkDatabase`) was resolved by adding AndroidX WorkManager, Room, and Startup keep rules to `mobile/android/app/proguard-rules.pro`; the release APK now opens and displays the login screen on a physical phone.
   - Configured `0.0.0.0:5000` backend binding, `network_security_config.xml` (cleartext HTTP restricted to `10.10.19.150` and loopback), and default LAN URL `http://10.10.19.150:5000/api/v1`.
   - On-device login, background GPS, camera capture, and Maps rendering still need live phone verification.

2. **Empty Google Maps API Key (`mobile/app.json`):**
   - `android.config.googleMaps.apiKey` is `""`. Rendering `react-native-maps` `MapView` on Android without a valid API key can cause a native crash.

3. **Google OAuth Credentials (`server/.env`):**
   - Citizen Google Sign-In requires valid `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` configured in `server/.env`.

4. **Super Admin Interactive Polygon Drawing (`client/`):**
   - `AdminZonesPage` accepts Zonal Office polygon coordinates via API (`AdminZoneDetailPage` renders the map); interactive polygon drawing on the zone creation modal is not yet implemented (`CollectionAreasPage` already has interactive drawing).

5. **Mobile Automated Tests:**
   - `mobile/` has `tsc --noEmit` verification, but no Jest/RNTL unit tests yet.

6. **Phase 11 (Not Started):**
   - Final end-to-end integration testing across all 4 roles, physical device verification, and final security audit.
