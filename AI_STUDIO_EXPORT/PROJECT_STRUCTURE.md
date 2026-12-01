# NAMMA NAGARA — Project Structure

```text
namma nagara/
├── PROJECT_STATUS.md                 # Authoritative phase-by-phase status log
├── AI_STUDIO_HANDOVER.md             # Master handover guide
├── docs/
│   ├── development-database.md       # Local/Supabase dev DB instructions
│   ├── supabase-migration.md         # Supabase migration guide
│   └── superpowers/                  # Design specs & implementation plans
├── client/                           # React 18 + Vite + Tailwind web application
│   ├── index.html
│   ├── package.json / package-lock.json
│   ├── vite.config.ts / tailwind.config.js / postcss.config.js / tsconfig.json
│   └── src/
│       ├── App.tsx                   # Role-protected routes (/citizen, /driver, /zonal, /admin)
│       ├── main.tsx
│       ├── contexts/AuthContext.tsx
│       ├── types/                    # TypeScript interfaces & UserRole enum
│       ├── utils/                    # api.ts (Axios), cn.ts, reportDraft.test.ts
│       ├── components/
│       │   ├── common/               # ProtectedRoute
│       │   ├── layout/               # CitizenLayout, DriverLayout, ZonalLayout, AdminLayout, TopBar, Sidebar
│       │   ├── citizen/              # ComplaintImage, etc.
│       │   └── ui/                   # Button, Card, Badge, Input, Avatar, EmptyState, LoadingSpinner
│       └── pages/
│           ├── auth/                 # CitizenAuthPage, LoginPage
│           ├── citizen/              # HomePage, ReportPage, ReportsPage, ComplaintDetailPage
│           ├── driver/               # DriverHomePage, DriverMapPage, DriverHistoryPage, DriverProfilePage, TaskDetailPage
│           ├── zonal/                # ZonalDashboardPage, ComplaintsPage, CollectionAreasPage, CollectorUnitsPage, TaskMonitoringPage, VerificationPage, AnalyticsPage, SettingsPage
│           └── admin/                # AdminDashboardPage, AdminZonesPage, AdminZoneDetailPage, AdminUsersPage, AdminUserDetailPage, AdminComplaintsPage, AdminCollectorsPage, AdminVehiclesPage, AdminAuditLogsPage
├── server/                           # Express + TypeScript + Socket.IO backend
│   ├── package.json / package-lock.json / tsconfig.json
│   ├── .env.example
│   ├── prisma/
│   │   ├── schema.sql                # 25 core tables + PostGIS + triggers
│   │   ├── supabase-security.sql     # 25 RLS policies
│   │   └── migrations/
│   │       ├── 004_collector_units.sql
│   │       └── 005_task_allocation_constraints.sql
│   ├── scripts/                      # initialize-db.js, apply-migrations.js
│   ├── test/                         # 5 test files (21 unit tests)
│   └── src/
│       ├── index.ts                  # Express server, middleware, Socket.IO
│       ├── config/                   # env.ts, database.ts, socket.ts
│       ├── middleware/               # auth.ts, validate.ts, errorHandler.ts
│       ├── routes/                   # index.ts, auth.routes.ts
│       ├── controllers/              # auth.controller.ts
│       ├── services/                 # auth.service.ts
│       ├── types/index.ts
│       ├── utils/                    # audit.ts, logger.ts, response.ts
│       └── modules/
│           ├── complaints/           # Citizen complaints, verification, disputes, notifications
│           ├── driver/               # Collector duty, GPS, task state machine, completion
│           ├── allocation/           # Scoring & transactional task allocation
│           ├── zonal/                # Zonal Office management & Collector Units
│           └── admin/                # Super Admin platform management
└── mobile/                           # Expo SDK 58 + React Native Android Collector App
    ├── app.json / package.json / package-lock.json / tsconfig.json
    ├── App.tsx / index.ts
    ├── assets/                       # App icons & splash assets
    ├── android/                      # Prebuilt Android Gradle project (incl. CMake/Ninja workaround)
    └── src/
        ├── api/client.ts
        ├── config/env.ts
        ├── contexts/                 # AuthContext.tsx, AppStateContext.tsx
        ├── services/                 # storage.ts, locationService.ts, socketService.ts, offlineQueue.ts
        ├── components/               # AuthImage.tsx, StatusBanner.tsx, TaskCard.tsx
        ├── navigation/               # AppNavigator.tsx
        ├── screens/                  # 10 collector screens
        ├── i18n/strings.ts
        ├── theme/colors.ts
        └── types/index.ts
```
