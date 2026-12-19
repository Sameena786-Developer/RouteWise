# Database schema plan

Database name target: `routewise_db` (verified locally on MySQL 8.0).

## Implemented entities

### `users`
Maps to `com.routewise.auth.entity.User`:
- `id`: `BIGINT NOT NULL AUTO_INCREMENT` (Primary Key)
- `full_name`: `VARCHAR(100) NOT NULL`
- `email`: `VARCHAR(254) NOT NULL` (Unique index on `email`)
- `password_hash`: `VARCHAR(255) NOT NULL` (BCrypt hash; plaintext passwords are never stored)
- `created_at`: `DATETIME(6) NOT NULL`
- `updated_at`: `DATETIME(6) NOT NULL`

Schema evolution strategy:
- Hibernate uses `spring.jpa.hibernate.ddl-auto=update` (non-destructive; never drops tables or columns).
- Existing `routewise_db.users` rows were preserved when adding `updated_at` (`NULL` -> backfilled from `created_at` -> `NOT NULL`).

### `trips`
Maps to `com.routewise.trip.entity.Trip`. Stores an optimized route that a user explicitly saved. The route is stored as returned by the route engine and is never recalculated on save.
- `id`: `BIGINT NOT NULL AUTO_INCREMENT` (Primary Key)
- `user_id`: `BIGINT NOT NULL` (FK `fk_trips_user` -> `users.id`, `ON DELETE CASCADE`)
- `status`: `VARCHAR(20) NOT NULL` (`ACTIVE` or `COMPLETED`; at most one `ACTIVE` trip per user, enforced in the service with a user-row lock)
- `vehicle_type`: `VARCHAR(20) NOT NULL` (`CAR`, `MOTORCYCLE`, `VAN`, `WALKING`)
- `round_trip`: `BOOLEAN NOT NULL`
- `origin_label`: `VARCHAR(160) NOT NULL`
- `origin_formatted_address`: `VARCHAR(300) NULL`
- `origin_latitude`: `DOUBLE NOT NULL`
- `origin_longitude`: `DOUBLE NOT NULL`
- `origin_place_id`: `VARCHAR(120) NULL`
- `origin_state`: `VARCHAR(100) NULL`
- `origin_country_code`: `VARCHAR(10) NULL`
- `total_distance_meters`: `DOUBLE NOT NULL`
- `total_duration_seconds`: `DOUBLE NOT NULL`
- `idempotency_key`: `VARCHAR(100) NULL` (unique together with `user_id` via `uk_trips_user_idempotency`; multiple `NULL` values are allowed)
- `request_fingerprint`: `VARCHAR(64) NOT NULL` (SHA-256 of the saved route snapshot, used to stop duplicate saves of the same active route)
- `created_at`: `DATETIME(6) NOT NULL`
- `updated_at`: `DATETIME(6) NOT NULL`
- `completed_at`: `DATETIME(6) NULL` (set when the trip stops being the active trip)
- Indexes: `idx_trips_user_status (user_id, status)`, `idx_trips_user_created (user_id, created_at)`

### `trip_stops`
Maps to `com.routewise.trip.entity.TripStop`. Stores the destination coordinates and delivery status of each stop in optimized order.
- `id`: `BIGINT NOT NULL AUTO_INCREMENT` (Primary Key)
- `trip_id`: `BIGINT NOT NULL` (FK `fk_trip_stops_trip` -> `trips.id`, `ON DELETE CASCADE`)
- `stop_sequence`: `INT NOT NULL` (optimized visit order, `1..n`; unique together with `trip_id` via `uk_trip_stops_trip_sequence`)
- `input_order`: `INT NOT NULL` (order the user entered the destination)
- `label`: `VARCHAR(160) NOT NULL`
- `formatted_address`: `VARCHAR(300) NULL`
- `latitude`: `DOUBLE NOT NULL`
- `longitude`: `DOUBLE NOT NULL`
- `place_id`: `VARCHAR(120) NULL`
- `state`: `VARCHAR(100) NULL`
- `country_code`: `VARCHAR(10) NULL`
- `leg_distance_meters`: `DOUBLE NOT NULL` (distance from the previous point)
- `leg_duration_seconds`: `DOUBLE NOT NULL` (duration from the previous point)
- `delivery_status`: `VARCHAR(20) NOT NULL` (`PENDING` or `DELIVERED`, default `PENDING`)
- `delivered_at`: `DATETIME(6) NULL` (set when the stop is marked `DELIVERED`)
- `created_at`: `DATETIME(6) NOT NULL`
- `updated_at`: `DATETIME(6) NOT NULL`
- Index: `idx_trip_stops_trip (trip_id)`

Relationship: one `users` row has many `trips`; one `trips` row has many `trip_stops`. Deleting a user or trip deletes its child rows.

## Planned entities (future modules)
- `user_preferences`: user_id, preferred_vehicle, default_objective, units and relevant settings.
- `saved_routes` (optional): user_id, trip_id or route snapshot, name, created_at.

## Rules
- Finalize types, indexes, constraints, deletion policy and relationships before entity implementation.
- Never store plaintext passwords.
- Enforce ownership at service/API level.
- Avoid storing unnecessary provider payloads or personal location history.
- Never commit credentials. Use environment variables.
