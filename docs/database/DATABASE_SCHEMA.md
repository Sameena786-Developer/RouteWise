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

## Planned entities (future modules)
- `user_preferences`: user_id, preferred_vehicle, default_objective, units and relevant settings.
- `journeys`: id, user_id, origin label/coordinates, travel_mode, objective, status, aggregate metrics, created_at.
- `journey_destinations`: id, journey_id, sequence number, destination label/coordinates, leg metrics and provider metadata.
- `saved_routes` (optional): user_id, journey_id or route snapshot, name, created_at.

## Rules
- Finalize types, indexes, constraints, deletion policy and relationships before entity implementation.
- Never store plaintext passwords.
- Enforce ownership at service/API level.
- Avoid storing unnecessary provider payloads or personal location history.
- Never commit credentials. Use environment variables.
