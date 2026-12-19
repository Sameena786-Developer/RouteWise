# Trips & Delivery Data API Contract

This contract covers the delivery data layer only. It has no chatbot, AI, or route recalculation.

## Security mechanism
All `/api/v1/trips/**` endpoints require a valid JWT via the `HttpOnly` `rw_access_token` cookie or an `Authorization: Bearer <token>` header. All data is scoped to the authenticated user.

A user can have many trips, but at most one `ACTIVE` trip. Older trips stay as `COMPLETED` history.

### CORS
CORS is enabled for the configured frontend origins (`http://localhost:5173` and `http://127.0.0.1:5173` by default) with credentials. The allowed request headers are `Authorization`, `Content-Type`, `Accept`, `Origin` and `Idempotency-Key`. OPTIONS preflight requests do not need authentication. Actual trip requests still need a valid JWT.

---

## 1. Save an optimized route as a trip
`POST /api/v1/trips`

### Authentication
Required (JWT).

### Request headers
- `Idempotency-Key` (optional, max 100 chars): client key for retries.

### Request DTO (`SaveTripRequest`)
Send the route engine output that the user accepted. The backend stores it and does not call the routing engine again.

```json
{
  "idempotencyKey": "planner-save-123",
  "origin": {
    "label": "Bengaluru",
    "formattedAddress": "Bengaluru, Karnataka, India",
    "latitude": 12.9716,
    "longitude": 77.5946,
    "placeId": "geo:blr",
    "state": "Karnataka",
    "countryCode": "IN"
  },
  "vehicleType": "CAR",
  "roundTrip": false,
  "totalDistanceMeters": 435000.0,
  "totalDurationSeconds": 27600.0,
  "orderedStops": [
    {
      "visitOrder": 1,
      "inputOrder": 2,
      "location": {
        "label": "Mysuru",
        "formattedAddress": "Mysuru, Karnataka, India",
        "latitude": 12.2958,
        "longitude": 76.6394,
        "placeId": "geo:mys",
        "state": "Karnataka",
        "countryCode": "IN"
      },
      "legDistanceMeters": 145000.0,
      "legDurationSeconds": 9600.0
    }
  ]
}
```

### Validation rules
- `origin`: required valid `LocationPointDto` (India bounds).
- `vehicleType`: required (`CAR`, `MOTORCYCLE`, `VAN`, `WALKING`).
- `orderedStops`: 1 to 25 entries, each with valid `location`, `legDistanceMeters >= 0`, `legDurationSeconds >= 0`, unique `visitOrder` in `1..n`, unique `inputOrder >= 1`.
- `totalDistanceMeters`, `totalDurationSeconds`: required, `>= 0`. For open trips the total distance must equal the sum of stop leg distances (tolerance 1 m). For round trips the total distance must include all stop legs.
- `idempotencyKey` header or body field: optional, trimmed, max 100 chars. The header wins when both are sent.

### Duplicate prevention and active trip handling
- Same `Idempotency-Key` (or body `idempotencyKey`) from the same user with the same route payload returns the already-saved trip with `200 OK` and does not create a new row. This also holds when the first request is still in progress: the second request waits for the user row lock and then returns the saved trip.
- Same idempotency key from the same user with a different route payload returns `409 IDEMPOTENCY_CONFLICT`.
- Same route sent again without a key while that route is the user's `ACTIVE` trip returns the active trip with `200 OK`.
- A different route marks the previous `ACTIVE` trip as `COMPLETED` (sets `completed_at`) and creates a new `ACTIVE` trip. All saves for one user are serialized on the user row lock (`SELECT ... FOR UPDATE`). The idempotency-key lookup and the active-trip lookup use locking reads after the user lock, so they always see the latest committed state. Concurrent saves cannot create two `ACTIVE` trips. All historical trips and stops stay stored.
- The database unique constraint `(user_id, idempotency_key)` remains as a final safeguard.

### Successful response
- `201 Created` when a new trip is created.
- `200 OK` when an existing trip is returned (idempotent replay).

`ApiResponse<TripResponse>`:
```json
{
  "success": true,
  "message": "Trip saved successfully",
  "data": {
    "id": 1,
    "status": "ACTIVE",
    "vehicleType": "CAR",
    "roundTrip": false,
    "origin": {
      "label": "Bengaluru",
      "formattedAddress": "Bengaluru, Karnataka, India",
      "latitude": 12.9716,
      "longitude": 77.5946,
      "placeId": "geo:blr",
      "state": "Karnataka",
      "countryCode": "IN"
    },
    "totalDistanceMeters": 435000.0,
    "totalDurationSeconds": 27600.0,
    "stopCount": 1,
    "deliveredStopCount": 0,
    "createdAt": "2026-12-16T10:00:00Z",
    "updatedAt": "2026-12-16T10:00:00Z",
    "completedAt": null,
    "stops": [
      {
        "id": 10,
        "stopSequence": 1,
        "inputOrder": 2,
        "location": {
          "label": "Mysuru",
          "formattedAddress": "Mysuru, Karnataka, India",
          "latitude": 12.2958,
          "longitude": 76.6394,
          "placeId": "geo:mys",
          "state": "Karnataka",
          "countryCode": "IN"
        },
        "legDistanceMeters": 145000.0,
        "legDurationSeconds": 9600.0,
        "deliveryStatus": "PENDING",
        "deliveredAt": null
      }
    ]
  },
  "timestamp": "2026-12-16T10:00:00Z"
}
```

### Error cases (`ApiErrorResponse`)
- `400 VALIDATION_ERROR`: missing/invalid fields, bad stop order, or total distance mismatch.
- `401 UNAUTHORIZED`: missing or invalid JWT.
- `409 IDEMPOTENCY_CONFLICT`: the same idempotency key was already used by this user with a different route payload.
- `409 DUPLICATE_TRIP`: final safeguard when the database unique constraint `(user_id, idempotency_key)` is hit.

---

## 2. List the user's trips (history)
`GET /api/v1/trips`

### Authentication
Required (JWT).

### Response (`200 OK`)
`ApiResponse<List<TripSummaryResponse>>`, newest first. Each item has `id`, `status`, `vehicleType`, `roundTrip`, `origin`, `totalDistanceMeters`, `totalDurationSeconds`, `stopCount`, `deliveredStopCount`, `createdAt`, `completedAt`.

---

## 3. Get the active trip
`GET /api/v1/trips/active`

### Authentication
Required (JWT).

### Response (`200 OK`)
`ApiResponse<TripResponse>` with stops (same shape as save response).

### Error cases
- `404 NO_ACTIVE_TRIP`: the user has no `ACTIVE` trip.
- `401 UNAUTHORIZED`.

---

## 4. Get one trip by ID
`GET /api/v1/trips/{tripId}`

### Authentication
Required (JWT). Only the owner can read the trip.

### Response (`200 OK`)
`ApiResponse<TripResponse>` with stops.

### Error cases
- `404 TRIP_NOT_FOUND`: trip does not exist or belongs to another user.
- `401 UNAUTHORIZED`.

---

## 5. Mark a stop as delivered
`PATCH /api/v1/trips/{tripId}/stops/{stopId}/delivered`

### Authentication
Required (JWT). Calls only work on the user's own `ACTIVE` trip.

### Behaviour
- Sets the stop `deliveryStatus` to `DELIVERED` and stores `deliveredAt`. It also updates the trip `updatedAt`.
- Repeating the call on a delivered stop returns `200 OK` and keeps the original `deliveredAt` and `updatedAt`.
- No background job or route step changes a stop status automatically.
- Locking order: user row (`SELECT ... FOR UPDATE`), then trip row scoped to the user, then stop row scoped to the trip. This is the same user → trip order as `POST /api/v1/trips`. After the locks, the backend rechecks trip ownership, trip status (`ACTIVE`), stop ownership, and stop delivery status.
- Concurrent delivery calls on the same stop serialize on the user lock. Only the first call changes the stop. Later calls return the stored stop and keep the original `deliveredAt`.
- A delivery update and a new-trip save serialize on the user lock. If the new trip completes the old trip first, the delivery update returns `409 TRIP_NOT_ACTIVE` and the old stop stays `PENDING`.

### Response (`200 OK`)
`ApiResponse<TripStopResponse>`:
```json
{
  "success": true,
  "message": "Stop marked as delivered",
  "data": {
    "id": 10,
    "stopSequence": 1,
    "inputOrder": 2,
    "location": {
      "label": "Mysuru",
      "formattedAddress": "Mysuru, Karnataka, India",
      "latitude": 12.2958,
      "longitude": 76.6394,
      "placeId": "geo:mys",
      "state": "Karnataka",
      "countryCode": "IN"
    },
    "legDistanceMeters": 145000.0,
    "legDurationSeconds": 9600.0,
    "deliveryStatus": "DELIVERED",
    "deliveredAt": "2026-12-16T10:15:00Z"
  },
  "timestamp": "2026-12-16T10:15:00Z"
}
```

### Error cases
- `404 TRIP_NOT_FOUND`: trip does not exist or belongs to another user.
- `404 STOP_NOT_FOUND`: stop does not belong to the given trip.
- `409 TRIP_NOT_ACTIVE`: the trip is `COMPLETED`, so its history cannot change.
- `401 UNAUTHORIZED`.

---

## Persistence effects
- `POST /api/v1/trips` writes one `trips` row and `n` `trip_stops` rows, all with `delivery_status = PENDING`. It also sets `completed_at` on the previous active trip, if any.
- `PATCH .../delivered` updates one `trip_stops` row.
- Existing `POST /api/v1/routes/optimize` behaviour is unchanged and still stateless. It saves nothing.
