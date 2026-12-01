# NAMMA NAGARA — Backend API Documentation

Base API prefix: `/api/v1`  
Health endpoints: `GET /health` and `GET /api/v1/health`

---

## 1. Authentication (`/api/v1/auth`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/auth/login` | Public (rate-limited) | Staff login (`super_admins`, `office_users`, `drivers`) via email + Argon2id password |
| POST | `/auth/google` | Public (rate-limited) | Citizen Google OAuth ID token login/upsert |
| GET | `/auth/me` | Authenticated | Returns current user profile from JWT |
| POST | `/auth/logout` | Public / Authenticated | Logout handler |

---

## 2. Citizen Complaints & Verification (`/api/v1/citizen/complaints`)
Protected by `verifyToken` + `requireRole(UserRole.CITIZEN)`.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/citizen/complaints` | Multipart upload (`photos` up to 3, Sharp-validated) + GPS + category; runs PostGIS `ST_Covers` & `tryAllocateComplaint()` |
| GET | `/citizen/complaints` | List citizen's own complaints |
| GET | `/citizen/complaints/:complaintId` | Complaint details, photos, and resolution verification data |
| GET | `/citizen/complaints/:complaintId/status` | Complaint status & timeline |
| GET | `/citizen/complaints/:complaintId/photos/:filename` | Stream protected complaint/completion photo |
| POST | `/citizen/complaints/:complaintId/verify` | Citizen **YES, RESOLVED** confirmation |
| POST | `/citizen/complaints/:complaintId/dispute` | Citizen **NO, NOT RESOLVED** dispute (multipart up to 3 photos + reason) |
| GET | `/citizen/complaints/notifications` | List citizen notifications |
| PATCH | `/citizen/complaints/notifications/:notificationId/read` | Mark notification read |

---

## 3. Driver / Collector Unit (`/api/v1/driver`)
Protected by `verifyToken` + `requireRole(UserRole.DRIVER)`. Used by both Web Driver Portal and Android Collector App.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/driver/dashboard` | Assigned Collector Unit, active duty session, current task, upcoming tasks, daily stats |
| POST | `/driver/duty/start` | Starts `location_sessions` row (optional lat/lng/accuracy) & allocates pending complaints |
| POST | `/driver/duty/end` | Ends active duty session |
| POST | `/driver/location` | Records GPS telemetry (`latitude`, `longitude`, `accuracy?`, `speed?`, `heading?`); requires active session |
| GET | `/driver/tasks/:taskId` | Full task details, photos, completion photos, timeline |
| GET | `/driver/tasks/:taskId/photos/:filename` | Stream protected task photo |
| PATCH | `/driver/tasks/:taskId/status` | Transition task status (`en_route`, `arrived`, `in_progress`) |
| POST | `/driver/tasks/:taskId/complete` | Multipart completion (`photos` up to 3, `latitude`, `longitude`, `notes?`) → `awaiting_verification` |
| GET | `/driver/history` | Completed collections (`range=today\|week\|month`, `page`, `limit`) |
| GET | `/driver/profile` | Driver profile, Collector Unit, vehicle, shift, authorized areas |

---

## 4. Zonal Office (`/api/v1/zonal`)
Protected by `verifyToken` + `requireZonalOffice` (strictly isolated to `req.user.zonalOfficeId`).

| Method | Endpoint | Description |
|---|---|---|
| GET | `/zonal/overview` | Zone KPIs (complaints, active units, pending disputes) |
| GET | `/zonal/complaints` | Zone complaints & geographical exceptions |
| GET | `/zonal/complaints/:complaintId` | Complaint detail |
| GET | `/zonal/complaints/:complaintId/photos/:filename` | Stream complaint photo |
| POST | `/zonal/complaints/:complaintId/assign-area` | Assign collection area to out-of-polygon complaint |
| GET/POST | `/zonal/areas` | List / create PostGIS collection area polygons |
| PUT | `/zonal/areas/:areaId` | Update collection area |
| PATCH | `/zonal/areas/:areaId/status` | Activate / deactivate collection area |
| GET/POST | `/zonal/units` | List / create unified Collector Units (driver + vehicle) |
| GET | `/zonal/units/resources/available` | Available unassigned drivers & vehicles |
| GET/PATCH | `/zonal/units/:unitId` | Unit detail / update |
| POST | `/zonal/units/:unitId/replace-driver` | Replace driver with history preservation |
| POST | `/zonal/units/:unitId/replace-vehicle` | Replace vehicle with history preservation |
| PUT | `/zonal/units/:unitId/areas` | Authorize collection areas for unit |
| GET | `/zonal/tasks` | Zone task monitoring |
| GET | `/zonal/disputes` | List disputed complaints |
| POST | `/zonal/disputes/:complaintId/adjudicate` | Adjudicate citizen dispute |
| GET | `/zonal/analytics` | Zone performance analytics |
| GET | `/zonal/settings` | Zonal office settings |

---

## 5. Super Admin (`/api/v1/admin`)
Protected by `verifyToken` + `requireRole(UserRole.SUPER_ADMIN)`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/admin/dashboard` | Platform KPIs, 14-day/6-month trends, zone performance, DB/PostGIS health |
| GET/POST | `/admin/zones` | List / create Zonal Offices (with `ST_Intersection` overlap prevention) |
| GET/PATCH | `/admin/zones/:zoneId` | Zone detail / edit / deactivate |
| GET | `/admin/users` | List users across roles |
| POST | `/admin/users/super-admins` | Create Super Admin |
| POST | `/admin/users/office-staff` | Create Zonal Office staff |
| PATCH | `/admin/users/office-staff/:userId/role` | Update staff role |
| GET | `/admin/users/:role/:userId` | User detail |
| PATCH | `/admin/users/:role/:userId/status` | Activate / deactivate user (protects self & final Super Admin) |
| GET | `/admin/complaints` | Cross-zone complaint monitoring |
| GET | `/admin/complaints/:complaintId` | Complaint detail |
| GET | `/admin/complaints/:complaintId/photos/:filename` | Stream complaint photo |
| POST | `/admin/complaints/:complaintId/intervene` | Audited exceptional intervention |
| GET | `/admin/collectors` | Platform Collector Unit oversight |
| GET | `/admin/vehicles` | Platform vehicle oversight |
| GET | `/admin/audit-logs` | Read-only immutable audit logs |

---

## 6. Socket.IO Real-Time Events

- **Auth:** JWT via `socket.handshake.auth.token` or `Authorization: Bearer <token>`
- **Rooms:** `user:${userId}`, `zone:${zonalOfficeId}`, `complaint:${complaintId}`
- **Server → Client:** `task:assigned`, `complaint:verified`, `driver:location:update`
- **Client → Server:** `join:complaint`, `leave:complaint`, `driver:location`
