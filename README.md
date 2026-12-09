# RouteWise

A modular full-stack, multi-destination delivery route optimization application.

## Product definition
A user provides a starting point, multiple destinations and a travel mode. RouteWise obtains real location/road-network data where available, evaluates candidate visit orders and recommends a priority sequence according to the selected objective: distance, time, estimated fuel/cost, or a documented safety-aware preference when reliable data exists.

RouteWise is an optimizer, not merely a map or distance calculator.

## Technology baseline
- Frontend: React + Vite, React Router, Lucide icons, and a custom responsive CSS design system (Leaflet to be added in the map module).
- Backend: Java 21 + Spring Boot + Maven + Spring Security + JJWT + Spring Data JPA.
- Database: MySQL (`routewise_db`).
- Routing: provider adapter, initially OSRM where public endpoint terms permit (upcoming module).
- Geocoding: provider adapter, initially evaluate Photon and its current usage policy (upcoming module).
- Voice: browser speech APIs when supported, with text fallback (upcoming module).

## Environment setup
Never commit real credentials, passwords, or JWT signing keys.

1. Copy `.env.example` at the repository root to `.env` (or export environment variables in your shell) and fill in your local values:
   - `MYSQL_HOST` (default: `localhost`)
   - `MYSQL_PORT` (default: `3306`)
   - `MYSQL_DATABASE` (default: `routewise_db`)
   - `MYSQL_USERNAME`
   - `MYSQL_PASSWORD`
   - `JWT_SECRET` (at least 32 characters for HS256 signing)
   - `JWT_EXPIRATION_MS` (default: `86400000`)
   `backend/src/main/resources/application.yml` automatically imports `.env` / `../.env` when present via `spring.config.import` (and OS environment variables override file values).
2. Ensure `routewise_db` and your local MySQL user have privileges configured in MySQL 8.0.
3. Copy `frontend/.env.example` to `frontend/.env` if not present:
   - `VITE_API_BASE_URL=http://localhost:8080/api/v1`

## Exact run commands

### Backend (Spring Boot)
```powershell
cd backend
mvn clean test
mvn clean package
mvn spring-boot:run
```
Backend default URL: `http://localhost:8080` (Health endpoint: `GET http://localhost:8080/api/v1/health`).

### Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
Production build:
```powershell
cd frontend
npm run build
```
Frontend default URL: `http://localhost:5173`.

## Start here (for contributors / agents)
1. Read `AGENTS.md`.
2. Read `docs/architecture/SYSTEM_ARCHITECTURE.md`.
3. Read `docs/modules/MODULE_PLAN.md`.
4. Read `docs/api-contracts/API_CONTRACT_INDEX.md`.
5. Read `PROJECT_STATUS.md`.
6. Implement only the next module listed as `NEXT` in `PROJECT_STATUS.md`.
