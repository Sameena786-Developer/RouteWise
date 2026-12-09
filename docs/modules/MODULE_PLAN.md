# RouteWise module plan

## Module 0 — Foundation
- Initialize React/Vite and Spring Boot projects.
- Establish package structure, environment templates, health endpoint, database configuration and build scripts.
- Verify frontend build and backend compilation.
- Deliverable: both projects start independently; MySQL connection can be verified.

## Module 1 — Home / landing vertical slice
Frontend: responsive home page, navigation, hero, product explanation, CTA and visual design system.
Backend: only implement backend capabilities genuinely needed by this page (health/status and optional public configuration). Do not create artificial CRUD endpoints just to claim frontend/backend parity.
Deliverable: polished landing page connected to backend health/config where appropriate.

## Module 2 — Authentication and profile
Registration/login, secure password hashing, JWT security, validation, user persistence, profile endpoint and protected routes.
Deliverable: real account creation/login backed by MySQL.

## Module 3 — Route planner input
Origin, multiple destinations, add/remove/reorder, travel mode, objective selection, input validation and voice-to-structured-command fallback.
Backend: planning request DTOs and validation.
Deliverable: planner form and contract-tested request flow.

## Module 4 — Geocoding and map
Provider adapter, location search, coordinate selection, Leaflet map, attribution, caching/rate limits and graceful provider errors.
Deliverable: real location selection and map markers.

## Module 5 — Routing and metrics
Road routing adapter, route geometry, leg distance and duration, estimates for fuel/cost with explicit assumptions; walking-mode behavior.
Deliverable: real provider-backed route legs.

## Module 6 — Optimization engine
Nearest-neighbour initial order, 2-opt improvement, objective scoring, comparisons, deterministic tests and explanation.
Deliverable: optimized destination priority order and map route.

## Module 7 — Dashboard and journeys
Persist journeys, recent history, saved journeys, details, deletion and user ownership.
Deliverable: real MySQL-backed dashboard.

## Module 8 — Assistant and polish
Natural-language parsing abstraction, template fallback, route explanations, accessibility, responsive polish and animations.
Deliverable: assistant works in fallback mode without paid key.

## Module 9 — QA and release
Unit/integration tests, production build, Maven tests, security review, README, environment documentation, GitHub readiness and ZIP.
Deliverable: tested project release.

## Per-module completion gate
A module is complete only when its UI, backend (where required), API contract, persistence (where required), validation, error/loading states and tests are verified and `PROJECT_STATUS.md` is updated.
