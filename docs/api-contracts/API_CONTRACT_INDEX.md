# API contract index

This index is the source of truth for endpoint contracts. Before coding an endpoint, define its method, path, authentication, request DTO, response DTO, validation and error cases in a dedicated document here.

## Implemented API contracts
- Health: `GET /api/v1/health` — [HEALTH_API.md](./HEALTH_API.md)
- Authentication & User Profile:
  - `POST /api/v1/auth/register` — [AUTH_API.md](./AUTH_API.md)
  - `POST /api/v1/auth/login` — [AUTH_API.md](./AUTH_API.md)
  - `POST /api/v1/auth/logout` — [AUTH_API.md](./AUTH_API.md)
  - `GET /api/v1/users/me` — [AUTH_API.md](./AUTH_API.md)
- Locations & Route Optimization:
  - `GET /api/v1/routes/config` — [ROUTES_API.md](./ROUTES_API.md)
  - `GET /api/v1/locations/autocomplete` — [ROUTES_API.md](./ROUTES_API.md)
  - `GET /api/v1/locations/reverse` — [ROUTES_API.md](./ROUTES_API.md)
  - `POST /api/v1/routes/optimize` — [ROUTES_API.md](./ROUTES_API.md)
- Trips & Delivery Data:
  - `POST /api/v1/trips` — [TRIPS_API.md](./TRIPS_API.md)
  - `GET /api/v1/trips` — [TRIPS_API.md](./TRIPS_API.md)
  - `GET /api/v1/trips/active` — [TRIPS_API.md](./TRIPS_API.md)
  - `GET /api/v1/trips/{tripId}` — [TRIPS_API.md](./TRIPS_API.md)
  - `PATCH /api/v1/trips/{tripId}/stops/{stopId}/delivered` — [TRIPS_API.md](./TRIPS_API.md)

- Assistant:
  - `POST /api/v1/assistant/chat` — [ASSISTANT_API.md](./ASSISTANT_API.md)

## Frontend consumers
- `/planner` (protected) uses `GET /routes/config`, `GET /locations/autocomplete`, `GET /locations/reverse` and `POST /routes/optimize`.
- Request service: `frontend/src/services/routes/routeService.js`. Geocoding service: `frontend/src/services/geocoding/geocodingService.js`.
- `/assistant` (protected) uses `POST /api/v1/assistant/chat` through `frontend/src/services/assistant/assistantService.js`.
- The frontend sends only documented DTO fields and draws map geometry only from `data.fullPolyline`.

## Planned API groups (not implemented yet)
- Journeys: `/api/v1/journeys/**`

These are planned namespaces, not a claim that endpoints already exist. Finalize exact endpoint contracts before implementation and keep frontend services synchronized.

## Contract checklist
- [x] HTTP method and path
- [x] Authentication requirement
- [x] Request DTO and field types
- [x] Response DTO and field types
- [x] Validation rules
- [x] Error response structure
- [x] Persistence effects
- [x] Provider dependencies and timeout behavior
- [x] Frontend service and tests
