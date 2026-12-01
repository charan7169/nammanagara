# Citizen Reporting Vertical Slice Design

## Intent

Give authenticated citizens one reliable path to report waste with photograph evidence and their real device location, then view the saved report and its current operational status.

## Scope

- A mobile-first report form within the existing citizen layout.
- Browser camera/file selection, device geolocation, and a map click for an explicit location adjustment.
- Authenticated complaint creation, photo persistence, citizen-only listing, detail, and status endpoints.
- PostGIS collection-area lookup that assigns the responsible zonal office when a boundary contains the point.
- A persisted geographic-allocation review audit event when no boundary contains the point.

## Non-goals

- Driver allocation, BBMP integrations, reverse geocoding, notifications, or a staff workflow for geographic review.

## Chosen approach

The existing Express/PostgreSQL stack remains the system of record. The server accepts multipart complaint submissions, validates every field and image, writes files to the configured local upload directory, and wraps the complaint/photo inserts in one PostgreSQL transaction. The browser map uses Leaflet with OpenStreetMap tiles solely to let a citizen adjust the pin; the submitted coordinates stay visible and editable for accessibility.

If a point is outside every collection-area boundary, the complaint is still created with null area and office identifiers, and an audit entry records that geographic allocation review is required. The citizen UI clearly states that the report is awaiting area allocation rather than claiming dispatch has begun.

## Constraints

- Preserve current authentication, design system, layouts, and database tables.
- Do not use mock submission data or silently claim success.
- Do not create driver allocation behavior or external municipal integrations.
- All complaint reads are scoped to the authenticated citizen.

## Verification

- Unit tests cover coordinate/category/photo validation and geographic-allocation response mapping.
- Compilation and production builds cover frontend and backend integration.
- Live database/API tests require a configured PostgreSQL/PostGIS instance and Google-authenticated citizen session; they cannot be fabricated without those runtime prerequisites.
