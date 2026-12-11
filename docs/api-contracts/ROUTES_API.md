# Routes & Locations API Contract

## Security Mechanism
- `GET /api/v1/routes/config` is public and exposes only safe capability metadata, default fuel assumptions, limits, and active provider/fallback status (zero secrets).
- `GET /api/v1/locations/autocomplete`, `GET /api/v1/locations/reverse`, and `POST /api/v1/routes/optimize` require a valid JWT via the `HttpOnly` `rw_access_token` cookie (or `Authorization: Bearer <token>` header).

---

## 1. Planner Configuration
`GET /api/v1/routes/config`

### Authentication
None (public).

### Response (`200 OK`)
`ApiResponse<RouteConfigResponse>` containing supported `vehicles` (`CAR`, `MOTORCYCLE`, `VAN`, `WALKING`), `priorities` (`MIN_TIME`, `MIN_DISTANCE`, `MIN_FUEL`, `MIN_COST`, `BALANCED`), `fuelDefaults`, `providerStatus` (`geoapifyConfigured`, `geocodingFallbackActive`, `routingFallbackActive`, `llmConfigured`, `notices`), `limits` (`minQueryLength: 2`, `maxDestinations: 25`, `exactHeldKarpMaxDestinations: 12`, `maxMatrixElements: 1000`), and `mapAttribution`.

---

## 2. Location Autocomplete (India-Only, Karnataka-Biased)
`GET /api/v1/locations/autocomplete?q={query}&limit={1..8}`

### Provider chain
`Geoapify` (when a key is configured) -> `OpenStreetMap Nominatim` -> `Photon`.
Nominatim requests are India-restricted, biased toward the Davanagere/Ranebennur/Haveri belt,
throttled to at most one request per second, and cached. When a query names a place or point of
interest and returns fewer matches than requested, the `Overpass API` adds named OpenStreetMap
features (streets, shops, hospitals, colleges, markets, bus stands and landmarks) inside Karnataka.
Provider failures fall through to the next provider and never produce invented places.

### Authentication
Required (JWT).

### Validation Rules
- `q`: required, trimmed 2 to 120 characters.
- `limit`: optional integer `1..8` (default `6`).
- All returned coordinates lie within India (`lat 6.0..37.5`, `lon 68.0..97.5`, `countryCode = "IN"`), with Karnataka locations prioritized first (`inKarnataka: true`).

---

## 3. Reverse Geocoding
`GET /api/v1/locations/reverse?lat={latitude}&lon={longitude}`

### Authentication
Required (JWT).

### Validation Rules
- `lat`: `6.0` to `37.5` (India latitude bounds).
- `lon`: `68.0` to `97.5` (India longitude bounds).

---

## 4. Multi-Destination Route Optimization
`POST /api/v1/routes/optimize`

### Authentication
Required (JWT).

### Request DTO (`RouteOptimizeRequest`)
```json
{
  "origin": {
    "label": "Bengaluru Majestic",
    "formattedAddress": "Majestic, Bengaluru, Karnataka, India",
    "latitude": 12.9767,
    "longitude": 77.5713,
    "placeId": "geo:blr",
    "state": "Karnataka",
    "countryCode": "IN"
  },
  "destinations": [
    {
      "label": "Mysuru",
      "formattedAddress": "Mysuru, Karnataka, India",
      "latitude": 12.2958,
      "longitude": 76.6394,
      "placeId": "geo:mys",
      "state": "Karnataka",
      "countryCode": "IN"
    },
    {
      "label": "Davanagere",
      "formattedAddress": "Davanagere, Karnataka, India",
      "latitude": 14.4644,
      "longitude": 75.9218,
      "placeId": "geo:dvg",
      "state": "Karnataka",
      "countryCode": "IN"
    }
  ],
  "vehicleType": "CAR",
  "priority": "MIN_DISTANCE",
  "shortestPathAlgorithm": "AUTO",
  "roundTrip": false,
  "includeExplanation": false
}
```

### Validation Rules
- `origin`: required, valid `LocationPointDto` (`label` non-blank <= 160 chars, `latitude` `6.0..37.5`, `longitude` `68.0..97.5`).
- `destinations`: required, 1 to 25 valid `LocationPointDto` entries (respecting Geoapify's 1,000-element synchronous matrix ceiling: `26 * 26 = 676 <= 1000`).
- `vehicleType`: required (`CAR`, `MOTORCYCLE`, `VAN`, `WALKING`).
- `priority`: required (`MIN_TIME`, `MIN_DISTANCE`, `MIN_FUEL`, `MIN_COST`, `BALANCED`).
- `WALKING` mode rejects `MIN_FUEL` and `MIN_COST` (`400 VALIDATION_ERROR`).
- `fuelPriceInrPerLiter` (`1.0..500.0`) and `efficiencyKmPerLiter` (`1.0..150.0`) are optional; when omitted, configured backend defaults are applied automatically.

### Successful Response (`200 OK`)
Returns `ApiResponse<RouteOptimizeResponse>` including:
- `origin` and `originalDestinations`
- `orderedStops`: numbered `visitOrder` (`1..k`), `inputOrder` (`1..k`), `location`, and `legFromPrevious` (`distanceMeters`, `durationSeconds`, `estimatedFuelLiters`, `estimatedCostInr`, `coordinates`)
- `returnLegToOrigin`: populated when `roundTrip: true`, otherwise `null`
- `fullPolyline`: ordered `[latitude, longitude]` points from the routing provider
- `bounds`: `{ minLat, minLon, maxLat, maxLon }` for map fitting
- `summary`: total distance, duration, estimated fuel/cost (`null` for `WALKING`), `fuelAssumptions`, and `metricIntegrity`
- `baselineComparison`: as-entered visiting order metrics and calculated savings
- `optimizationInfo`: `orderAlgorithm` (`EXACT_HELD_KARP` or `HEURISTIC_NN_2OPT`), `exactOptimal`, `shortestPathDiagnostics` (Dijkstra vs A\* on waypoint graph), and `providerInfo` (`routingProvider`, `fallbackUsed`, `warnings`, `limitations`)
- `explanation`: populated in Phase 5 (`null` when disabled or prior to LLM integration)

### Error Cases (`ApiErrorResponse`)
- `400 VALIDATION_ERROR`: invalid coordinates, empty/oversized destination list, or fuel objective with `WALKING`.
- `401 UNAUTHORIZED`: missing or invalid JWT.
- `422 UNROUTABLE_LOCATION`: routing provider cannot connect one or more stops.
- `429 PROVIDER_RATE_LIMITED`: upstream provider rate limit exceeded.
- `502 PROVIDER_UNAVAILABLE` / `504 PROVIDER_TIMEOUT`: upstream provider unreachable or timed out (never returns fabricated distances).

---

## Algorithm & Estimation Rules
1. **Matrix & Geometry**: Pairwise distances and durations come from `RoutingGatewayService` (primary Geoapify Route Matrix + Routing API; keyless Photon + OSRM fallback when `GEOAPIFY_API_KEY` is absent or unavailable).
2. **Visiting-Order Optimization**:
   - `1..12` destinations: **Held–Karp** exact dynamic programming ($O(k^2 \cdot 2^k)$), flagged `exactOptimal: true`.
   - `13..25` destinations: **Nearest-Neighbour + asymmetric-safe 2-opt**, flagged `exactOptimal: false`.
   - Both support open paths (`roundTrip: false`) and closed tours (`roundTrip: true`) on asymmetric road matrices.
3. **Graph Shortest-Path Solvers**: `DijkstraShortestPathSolver` and `AStarShortestPathSolver` (with admissible Haversine lower-bound heuristics) are implemented independently and evaluated on the waypoint graph for diagnostics; full road-network geometry comes from the routing provider.
4. **Priority Weighting**:
   - `MIN_TIME`: minimizes matrix duration.
   - `MIN_DISTANCE`: minimizes matrix road distance.
   - `MIN_FUEL` / `MIN_COST`: minimizes estimated fuel / fuel cost (note: with constant vehicle efficiency and fuel price, `MIN_DISTANCE`, `MIN_FUEL`, and `MIN_COST` have proportional weights and may produce identical sequences).
   - `BALANCED`: $0.50 \cdot (t_{ij} / T_{\max}) + 0.50 \cdot (d_{ij} / D_{\max})$, balancing time and distance without double-counting distance-derived fuel/cost.
5. **Fuel Defaults (Configurable Estimates)**: `CAR = 15.0 km/L`, `MOTORCYCLE = 45.0 km/L`, `VAN = 11.0 km/L`, `FUEL_PRICE_INR_PER_LITER = 102.0 INR/L`.
