# RouteWise project status

## Current state
- [x] Starter structure created
- [x] Product and agent instructions documented
- [x] Module plan and architecture outline documented
- [x] Frontend application initialized (React 18 + Vite + React Router + Lucide)
- [x] Backend Spring Boot application initialized (`com.routewise`, Java 21 target, Spring Boot 3.4.5)
- [x] MySQL datasource configured and live connectivity verified (`routewise_db` via `routewise_user`)
- [x] Module 0 & Module 1 vertical slice implemented & redesigned (compact single-screen SaaS Homepage + `GET /api/v1/health`)
- [x] Module 2 vertical slice implemented (Spring Security + BCrypt + HttpOnly JWT cookie + MySQL `users` persistence + Login/Register/Profile pages)
- [x] Phase 3 Stage 1: backend provider integrations (Geoapify primary, Photon + OSRM fallback, timeout/rate-limit handling, provider parsing + fallback tests)
- [x] Phase 3 Stage 2: backend optimization engine (Held-Karp exact <= 12 destinations, Nearest-Neighbour + Or-opt/2-opt heuristic > 12, Dijkstra / A* diagnostics, objective weighting for time/distance/fuel/cost/balanced)
- [x] Asymmetric 2-opt defect fixed: local search now combines segment reversal with Or-opt relocation (1-3 stops) and uses exact sequence cost on directed matrices

## Session 3 fix (asymmetric 2-opt)
- Failing test: `OptimizationEngineTest.twoOptImprovesAsymmetricPathWithoutSymmetryBug`.
- Cause: the heuristic only tried segment reversals. Reversing any range of the nearest-neighbour order `[0,2,3,4,1]` could not improve cost 50, because the needed move relocates stop `1` from last place to second place. That is a segment relocation, not a reversal.
- Fix: `NearestNeighbourTwoOptOptimizer` now applies Or-opt relocation of 1-3 consecutive stops as well as 2-opt reversals. Both moves are scored by exact sequence cost, so no symmetric delta formula is assumed on directed road matrices. The test was not changed.
- Tests: `cd backend; mvn test` -> 29 tests, 29 passed, 0 failed, 0 errors, 0 skipped.

## NEXT
**Module 3: Route planner frontend**
Backend route planning/optimization is ready. Next: planner input UI (origin, multi-destination add/remove/reorder, `CAR`/`BIKE`/`WALKING`, objective selector), aligned with `docs/api-contracts/ROUTES_API.md`, plus client-side validation. Do not start before backend tests pass (they now pass).

## Decisions confirmed
- MySQL schema/database: `routewise_db` verified live on MySQL 8.0 (`routewise_user`@`localhost`), preserving all pre-existing tables and user rows.
- Credentials & secrets: stored strictly in gitignored `.env` (loaded via `spring.config.import: optional:file:.env[.properties],optional:file:../.env[.properties]`) or OS environment variables; never committed to Git or exposed to the frontend.
- Authentication mechanism: HS256 JWT transmitted in an `HttpOnly`, `SameSite=Lax`, `Path=/` cookie (`rw_access_token`) with `credentials: 'include'` in `apiClient.js` and Bearer header fallback in `JwtAuthenticationFilter`.
- Hibernate schema strategy: `spring.jpa.hibernate.ddl-auto=update` (non-destructive); `updated_at` added safely to existing `users` table with zero data loss.
- Backend local port: `8080` (`http://localhost:8080`).
- Frontend local port: `5173` (`http://localhost:5173`).

## Session 2 handoff (Homepage Redesign + Authentication + MySQL Verification)
### Completed
- **Single-Screen Homepage Redesign**: Rebuilt `HomePage.jsx` / `HomePage.css`, `Navbar.jsx`, and `HeroRouteIllustration.jsx` around `Plan Smarter. Deliver Faster.` with Manrope/Inter typography, animated orange-to-cream ambient gradient, animated route-path SVG with staggered destination markers (`O` → `1–4`) and floating delivery vehicle indicator, compact modal for `Features` and `About`, and single-screen fit verified at `1366x768`.
- **MySQL Connection & Schema**: Verified `routewise_user`@`localhost` access to `routewise_db`, safely added and backfilled `updated_at` on existing `users` table (preserving all 4 existing rows), and verified `GET /api/v1/health` reports `database.status = "UP"`.
- **Spring Boot Authentication**: Added `spring-boot-starter-security` and `jjwt` (`0.12.6`); implemented `User`, `UserRepository`, `RegisterRequest`, `LoginRequest`, `AuthUserResponse`, `LoginResponse`, `JwtService`, `JwtAuthenticationFilter`, `RestAuthenticationEntryPoint`, `SecurityConfig`, `AuthService`, `AuthController`, `UserService`, and `UserController` (`POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/users/me`).
- **Frontend Authentication**: Updated `apiClient.js` (`credentials: 'include'`), created `authService.js`, `AuthContext.jsx`, `ProtectedRoute.jsx`, `LoginPage.jsx`, `RegisterPage.jsx`, `ProfilePage.jsx`, and `AuthPages.css` / `ProfilePage.css`, and integrated authenticated navbar/logout state.

### Files changed
- `backend/pom.xml`
- `backend/src/main/resources/application.yml`
- `backend/src/test/resources/application.yml`
- `backend/src/main/java/com/routewise/config/AppProperties.java`
- `backend/src/main/java/com/routewise/config/CorsConfig.java`
- `backend/src/main/java/com/routewise/config/SecurityConfig.java`
- `backend/src/main/java/com/routewise/auth/entity/User.java`
- `backend/src/main/java/com/routewise/auth/repository/UserRepository.java`
- `backend/src/main/java/com/routewise/auth/dto/RegisterRequest.java`
- `backend/src/main/java/com/routewise/auth/dto/LoginRequest.java`
- `backend/src/main/java/com/routewise/auth/dto/AuthUserResponse.java`
- `backend/src/main/java/com/routewise/auth/dto/LoginResponse.java`
- `backend/src/main/java/com/routewise/auth/security/JwtService.java`
- `backend/src/main/java/com/routewise/auth/security/JwtAuthenticationFilter.java`
- `backend/src/main/java/com/routewise/auth/security/RestAuthenticationEntryPoint.java`
- `backend/src/main/java/com/routewise/auth/service/AuthService.java`
- `backend/src/main/java/com/routewise/auth/controller/AuthController.java`
- `backend/src/main/java/com/routewise/user/service/UserService.java`
- `backend/src/main/java/com/routewise/user/controller/UserController.java`
- `backend/src/test/java/com/routewise/health/service/HealthServiceTest.java`
- `backend/src/test/java/com/routewise/health/controller/HealthControllerTest.java`
- `backend/src/test/java/com/routewise/auth/AuthIntegrationTest.java`
- `frontend/index.html`
- `frontend/src/styles/tokens.css`
- `frontend/src/services/api/apiClient.js`
- `frontend/src/services/auth/authService.js`
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/components/common/ProtectedRoute.jsx`
- `frontend/src/components/navigation/Navbar.jsx`, `Navbar.css`
- `frontend/src/components/routes/HeroRouteIllustration.jsx`, `HeroRouteIllustration.css`
- `frontend/src/layouts/MainLayout.jsx`
- `frontend/src/pages/home/HomePage.jsx`, `HomePage.css`
- `frontend/src/pages/auth/LoginPage.jsx`, `RegisterPage.jsx`, `ModulePreviewPage.jsx`, `AuthPages.css`
- `frontend/src/pages/profile/ProfilePage.jsx`, `ProfilePage.css`
- `frontend/src/App.jsx`
- `docs/api-contracts/AUTH_API.md`
- `docs/api-contracts/API_CONTRACT_INDEX.md`
- `docs/database/DATABASE_SCHEMA.md`
- `README.md`
- `PROJECT_STATUS.md`
- `.env` (gitignored local configuration)

### Tests run and results
- `cd backend; mvn clean package` — passed (`Tests run: 8, Failures: 0, Errors: 0, Skipped: 0` across `AuthIntegrationTest`, `HealthControllerTest`, `HealthServiceTest`, `RouteWiseApplicationTests`).
- Live backend + MySQL verification (`GET /api/v1/health`, `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/users/me`, `SELECT` on `routewise_db.users`) — passed (`database.status: "UP"`, BCrypt hash `$2a$10$...` persisted).
- Browser E2E verification on `http://localhost:5173` at `1366x768` — passed with zero console errors: single-screen homepage fit (`scrollHeight == 768`), live `API UP` / `MySQL: UP` badge, Features/About modal, Register → Login → `/profile` → Logout flow verified (temporary verification user deleted afterward; 4 original rows intact).
- `cd frontend; npm run build` (after final CSS polish on `/register`) — passed (`vite build` in 8.59s).

### Known issues / blockers
- None. Note: the final CSS spacing refinement in `AuthPages.css` was verified via `npm run build` after the browser check, so `/register` vertical fit was improved post-check.

### Exact next task
- Start **Module 3: Route planner input** (define route planner input contract in `docs/api-contracts/`, create planner input form with origin, multi-destination add/remove/reorder, travel mode, objective selector, and voice input fallback, and implement backend request DTOs + validation + tests).
