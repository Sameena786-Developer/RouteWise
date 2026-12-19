# Assistant API Contract

This contract covers the grounded delivery assistant. The assistant answers from the authenticated user's saved trip data only. It does not call the route optimization engine, and it does not invent locations, delivery statuses, distances or durations.

## Security mechanism
`POST /api/v1/assistant/chat` requires a valid JWT via the `HttpOnly` `rw_access_token` cookie or an `Authorization: Bearer <token>` header. All data is scoped to the authenticated user.

---

## 1. Ask the delivery assistant
`POST /api/v1/assistant/chat`

### Authentication
Required (JWT).

### Request DTO (`AssistantChatRequest`)
```json
{
  "message": "What is my delivery progress?"
}
```

### Validation rules
- `message`: required, not blank, trimmed, max 500 chars.

### Supported intents
The intent names are stable for both the rule-based path and the optional Gemini classifier.

- `ACTIVE_TRIP_PROGRESS`: stop counts, delivered and pending counts, remaining saved leg duration. Example: `What is my delivery progress?`
- `NEXT_STOP`: first `PENDING` stop by saved stop sequence, with its saved leg distance and duration. Example: `What is my next stop?`
- `STOP_STATUS`: status of a named stop in the active trip, or the pending and delivered stop lists. Example: `Is Mysuru delivered?`
- `TRIP_SUMMARY`: vehicle, round-trip flag, origin, stop count, total saved distance, total saved duration, delivered count. Example: `Give me a summary of my route`
- `TRIP_HISTORY`: saved trips for this user, newest first. Shows up to the 5 most recent. Example: `Show my trip history`
- `UNKNOWN`: lists the topics the assistant can answer.

### Answer source and optional Gemini use
- Without `GEMINI_API_KEY`, answers use the deterministic rule-based path and `answerSource = "RULE_BASED"`.
- With a key, Gemini can choose one intent name from the list above and reword the backend-built answer. A reworded answer returns `answerSource = "GEMINI"`.
- Gemini never receives raw trip queries or write access. It receives only the fixed prompt with the user question and the backend-built answer text.
- A reworded answer is accepted only when it is not empty, is at most 800 characters, and keeps exactly the same numbers as the backend answer. Any new, missing or changed number rejects the reword and the rule-based answer is returned.
- If Gemini is missing, slow, rate-limited, returns an error, returns an unknown intent or returns a rejected reword, the rule-based path answers. The endpoint still returns `200 OK`.

### Data rules
- Progress, next stop, stop status and summary read the user's `ACTIVE` trip through `TripService.getActiveTrip`, which is the same source as `GET /api/v1/trips/active`.
- History reads the user's trip list through `TripService.listTrips`, which is the same source as `GET /api/v1/trips`.
- Stop status changes only through `PATCH /api/v1/trips/{tripId}/stops/{stopId}/delivered`. The assistant never changes a stop.
- The assistant never calls the routing engine and never recalculates a route.
- `remaining saved leg duration` is the sum of `legDurationSeconds` for `PENDING` stops from the saved route snapshot. It is not a live ETA.
- No active trip returns a fixed message with null trip fields. It does not invent a trip.

### Successful response (`200 OK`)
`ApiResponse<AssistantChatResponse>`:
```json
{
  "success": true,
  "message": "Assistant reply generated",
  "data": {
    "answer": "Active trip #12 has 3 stops: 1 delivered and 2 pending. Remaining saved leg duration: 49 min.",
    "intent": "ACTIVE_TRIP_PROGRESS",
    "answerSource": "RULE_BASED",
    "tripId": 12,
    "tripStatus": "ACTIVE",
    "totalStopCount": 3,
    "deliveredStopCount": 1,
    "pendingStopCount": 2,
    "referencedStopId": null
  },
  "timestamp": "2026-12-17T10:00:00Z"
}
```

Fields that do not apply to the question are `null`.

### Error cases (`ApiErrorResponse`)
- `400 VALIDATION_ERROR`: missing, blank or oversized `message`.
- `401 UNAUTHORIZED`: missing or invalid JWT.
- `500 INTERNAL_ERROR`: unexpected server error.

## Persistence effects
None. The assistant only reads trips and stops.

## Frontend consumer
`/assistant` (protected) uses `POST /api/v1/assistant/chat` through `frontend/src/services/assistant/assistantService.js`. The page shows suggested questions, loading, error, empty-trip and delivery snapshot states.
