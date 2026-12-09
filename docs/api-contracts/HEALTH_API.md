# Health API Contract

## Endpoint
`GET /api/v1/health`

## Authentication
None (public health/status check endpoint).

## Request
- Query parameters: none
- Request body: none

## Response (`200 OK`)
Content-Type: `application/json`

Uses the shared `ApiResponse<HealthStatusResponse>` envelope:

```json
{
  "success": true,
  "message": "RouteWise backend is operational",
  "data": {
    "status": "UP",
    "service": "routewise-backend",
    "version": "0.1.0",
    "timestamp": "2026-12-09T15:00:00Z",
    "database": {
      "configured": true,
      "status": "UP",
      "databaseName": "routewise_db",
      "details": "MySQL connection verified"
    }
  },
  "timestamp": "2026-12-09T15:00:00Z"
}
```

### Field definitions
- `success` (`boolean`): `true` when the request succeeded.
- `message` (`string`): human-readable status summary.
- `data.status` (`string`): `"UP"` when the API service is running.
- `data.service` (`string`): `"routewise-backend"`.
- `data.version` (`string`): current application version.
- `data.timestamp` (`string`, ISO-8601 UTC): server evaluation timestamp.
- `data.database.configured` (`boolean`): whether MySQL datasource credentials/URL are configured.
- `data.database.status` (`string`): `"UP"`, `"DOWN"`, or `"NOT_CONFIGURED"` based on an actual live `DataSource` connection check when configured (never fabricated).
- `data.database.databaseName` (`string`): configured target database name (e.g., `routewise_db`).
- `data.database.details` (`string`): concise non-sensitive diagnostic summary (no credentials).

## Validation Rules
- None.

## Error Responses (`4xx` / `5xx`)
Handled by `GlobalExceptionHandler` using `ApiErrorResponse`:

```json
{
  "success": false,
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "An unexpected error occurred",
    "details": []
  },
  "timestamp": "2026-12-09T15:00:00Z",
  "path": "/api/v1/health"
}
```

## Persistence Effects
- Read-only connection check when datasource is configured; no tables are created or modified.

## Provider Dependencies & Timeout Behavior
- Database check uses a short validation timeout (`2` seconds) and catches connection exceptions cleanly so the health endpoint still reports `status: "UP"` for the API while accurately reporting `database.status: "DOWN"` or `"NOT_CONFIGURED"`.
