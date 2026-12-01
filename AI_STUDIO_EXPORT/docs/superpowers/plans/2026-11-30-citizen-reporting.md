# Citizen Reporting Vertical Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow a citizen to submit a photographed, geolocated garbage complaint and track the persisted result.

**Architecture:** Add a focused complaint validation/service/controller/router layer to the Express API. Persist uploaded images locally and complaint/photo records atomically in PostgreSQL; query PostGIS boundaries during creation. Add report, report-list, and detail pages to the existing React citizen route tree.

**Tech Stack:** TypeScript, Express, Multer, PostgreSQL/PostGIS, React, React Leaflet, Vite.

**Spec:** `docs/superpowers/specs/2026-11-30-citizen-reporting-design.md`

## Global Constraints

- Preserve existing authentication, layouts, schema tables, and design system.
- All APIs validate input and enforce citizen ownership.
- No mock submissions, driver allocation, or municipal-system integrations.
- Out-of-area complaints persist and record geographic-allocation review.

## Review Focus

- A malicious file with an image MIME type must not be accepted merely because of its filename.
- Latitude/longitude boundaries and malformed numeric values must be rejected before database queries.
- A citizen must never retrieve another citizen’s complaint by guessing an ID.
- A database transaction failure must not leave orphaned photo records or report a false success.
- A location outside configured areas must be preserved and visibly marked as pending allocation.

### Task 1: Complaint validation and server test harness

**Files:**
- Create: `server/src/modules/complaints/complaint.validation.ts`
- Create: `server/test/complaint.validation.test.mjs`
- Modify: `server/package.json`

**Interfaces:**
- Produces `validateComplaintPayload(input)` and `validateImageFile(file)` for the controller.

- [ ] Write failing Node tests for valid payloads and rejected coordinates, categories, descriptions, and photo MIME/size values.
- [ ] Run the test command and confirm failures because the module does not exist.
- [ ] Implement the validators with Zod and explicit image constraints.
- [ ] Run the tests after compiling the server and confirm they pass.

### Task 2: Complaint persistence and API routes

**Files:**
- Create: `server/src/modules/complaints/complaint.service.ts`
- Create: `server/src/modules/complaints/complaint.controller.ts`
- Create: `server/src/modules/complaints/complaint.routes.ts`
- Modify: `server/src/index.ts`, `server/src/routes/index.ts`

**Interfaces:**
- Consumes the Task 1 validators and authenticated citizen payload.
- Produces `POST /api/v1/citizen/complaints`, `GET /api/v1/citizen/complaints`, `GET /api/v1/citizen/complaints/:complaintId`, and `GET /api/v1/citizen/complaints/:complaintId/status`.

- [ ] Write failing tests for payload parsing and the out-of-area allocation state mapper.
- [ ] Implement transactional persistence, PostGIS containment lookup, scoped reads, and disk-upload cleanup on failure.
- [ ] Verify validators and server build pass.

### Task 3: Citizen report and tracking screens

**Files:**
- Create: `client/src/pages/citizen/ReportPage.tsx`, `ReportsPage.tsx`, `ComplaintDetailPage.tsx`
- Create: `client/src/components/citizen/LocationPicker.tsx`
- Modify: `client/src/App.tsx`, `client/src/types/index.ts`, `client/src/utils/api.ts`, `client/package.json`

**Interfaces:**
- Consumes Task 2 endpoints using multipart form data and typed complaint responses.
- Produces live reporting, list, detail, and status views in citizen routes.

- [ ] Add client-side submission-state tests only where a runnable test harness exists; otherwise rely on TypeScript and production build verification.
- [ ] Implement photo selection/capture, geolocation permission errors, category selection, optional description, visible coordinate adjustment, and Leaflet pin selection.
- [ ] Implement list and detail pages that render server-provided photos, numbers, locations, dates, and statuses.
- [ ] Run the client production build.

### Task 4: Documentation and final verification

**Files:**
- Modify: `PROJECT_STATUS.md`

- [ ] Run server tests, server build, and client build.
- [ ] Record runtime limitations and exact next steps in the project handoff.
