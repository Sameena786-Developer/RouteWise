# RouteWise

A modular full-stack, multi-destination delivery route optimization application.

## Product definition
A user provides a starting point, multiple destinations and a travel mode. RouteWise obtains real location/road-network data where available, evaluates candidate visit orders and recommends a priority sequence according to the selected objective: distance, time, estimated fuel/cost, or a documented safety-aware preference when reliable data exists.

RouteWise is an optimizer, not merely a map or distance calculator.

## Technology baseline
- Frontend: React + Vite, React Router, Lucide icons, Leaflet + react-leaflet (OpenStreetMap tiles), and a custom responsive CSS design system.
- Backend: Java 21 + Spring Boot + Maven + Spring Security + JJWT + Spring Data JPA.
- Database: MySQL (`routewise_db`).
- Routing: TomTom primary when `TOMTOM_API_KEY` is set, Geoapify next, OSRM fallback where public endpoint terms permit.
- Traffic: TomTom live traffic provides traffic-aware duration, delay, congestion status and turn-by-turn guidance. Without a key, RouteWise shows "Live traffic unavailable – using standard routing." and uses static road-network durations.
- Geocoding: Geoapify primary, OpenStreetMap Nominatim next, Photon last (India-restricted
  results with a Davanagere/Ranebennur/Karnataka search bias).
- Places: OpenStreetMap Overpass API adds named streets, shops, hospitals, colleges, markets
  and landmarks when the address search returns few matches.
- Voice: browser speech APIs when supported, with a typed command fallback.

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
   - `TOMTOM_API_KEY` (optional; enables live traffic-aware routing)
   - `TOMTOM_BASE_URL` (default: `https://api.tomtom.com`)
   `backend/src/main/resources/application.yml` automatically imports `.env` / `../.env` when present via `spring.config.import` (and OS environment variables override file values).
2. Ensure `routewise_db` and your local MySQL user have privileges configured in MySQL 8.0.
3. Copy `frontend/.env.example` to `frontend/.env` if not present:
   - `VITE_API_BASE_URL=http://localhost:8080/api/v1`

## Exact run commands

### Backend (Spring Boot)
```powershell
# Start the backend on port 8080. Ensure the local MySQL80 service is running.
$env:PORT = "8080"
cd backend
mvn spring-boot:run
```
Backend default URL: `http://localhost:8080` (Health endpoint: `GET http://localhost:8080/api/v1/health`).

Note: `.env` connects to the local MySQL80 service on port 3306 as `routewise_user`. If you use a different MySQL instance, update `.env` (`MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USERNAME`, `MYSQL_PASSWORD`) before starting.

### Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
Unit tests:
```powershell
cd frontend
npm test
```

Production build:
```powershell
cd frontend
npm run build
```
Frontend default URL: `http://localhost:5173`.

## Using the planner
1. Sign in, then open `/planner` (navbar: **Plan route**).
2. Search the starting location and each delivery stop. Choose only from the suggestions, so coordinates are real.
3. Select a vehicle and a priority. Walking disables fuel and cost priorities.
4. Select **Optimize route**. The backend fetches road data and returns the visiting order, geometry, metrics and warnings.
5. The map draws the provider road line and numbered stops. The results panel shows the entered-order comparison and data limits.

Map tiles come from OpenStreetMap and require visible attribution. Public OSM tiles are suitable for light development use only; use a compliant tile provider for production traffic.

## Using the assistant
1. Sign in, then open `/assistant` (navbar: **Assistant**).
2. Ask a question or pick a suggested question, for example `What is my delivery progress?` or `What is my next stop?`.
3. The backend answers from your saved trips only. The reply shows delivery counts and the active trip status when they apply.
4. The assistant never changes a stop. Mark stops as delivered from the active trip data, not from chat.

`GEMINI_API_KEY` is optional. When it is empty, answers use the deterministic rule-based path. When it is set, Gemini can choose the intent name and reword the backend answer; the reword is rejected if it changes any number.

## Start here (for contributors / agents)
1. Read `AGENTS.md`.
2. Read `docs/architecture/SYSTEM_ARCHITECTURE.md`.
3. Read `docs/modules/MODULE_PLAN.md`.
4. Read `docs/api-contracts/API_CONTRACT_INDEX.md`.
5. Read `PROJECT_STATUS.md`.
6. Implement only the next module listed as `NEXT` in `PROJECT_STATUS.md`.
