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
- [x] Phase 4: frontend planner at `/planner` with autocomplete, vehicle/priority selection, interactive Leaflet map, results panel, command bar, stale-result handling and unit tests
- [x] Session 4: OpenStreetMap Nominatim + Overpass providers, Karnataka/Davanagere ranking, full-page scrolling fix, voice `optimize` and `remove last` actions
- [x] Session 5: voice commands apply automatically after speech ends, ambiguity choices are clickable, map markers follow the current form stops, planner visual consistency pass
- [x] Session 6: stop delete and field clear fixed (sticky submit overlap, stale input text), animated real-data demo tour with route draw-in and marker pop
- [x] Session 7: calculation audit (distance, duration, fuel, cost), summary totals taken from validated legs, invalid provider data rejected, fuel assumptions shown with the results

## Session 3 fix (asymmetric 2-opt)
- Failing test: `OptimizationEngineTest.twoOptImprovesAsymmetricPathWithoutSymmetryBug`.
- Cause: the heuristic only tried segment reversals. Reversing any range of the nearest-neighbour order `[0,2,3,4,1]` could not improve cost 50, because the needed move relocates stop `1` from last place to second place. That is a segment relocation, not a reversal.
- Fix: `NearestNeighbourTwoOptOptimizer` now applies Or-opt relocation of 1-3 consecutive stops as well as 2-opt reversals. Both moves are scored by exact sequence cost, so no symmetric delta formula is assumed on directed road matrices. The test was not changed.
- Tests: `cd backend; mvn test` -> 29 tests, 29 passed, 0 failed, 0 errors, 0 skipped.

## Session 5 handoff (voice auto-apply and live map)
### Completed
- `useVoiceCommand` now accepts `onFinal` and `silenceMs`. When the speaker pauses for about 1.8 s after a final transcript, listening stops and the command runs. No typing or Apply click is needed.
- Spoken text still fills the command box, and the Apply button stays available as a manual fallback.
- When a spoken name matches more than one place, the command bar shows clickable choice buttons. Picking one sets the field and optimizes the route. The user does not retype the name.
- Ambiguity notices use an accent style, not the success style.
- `RouteMap` accepts `draftOrigin`, `draftDestinations` and `showDraft`. Until a fresh result exists, the map draws the current form stops with S and 1..n markers, and it refits when stops are added, removed or reordered. It hides the earlier road line while the result is out of date.
- Map state badge shows `Draft stops — optimize to draw the road route` or `Optimized road route`.
- Planner styling: consistent radius scale (18 px outer cards, 12 px inner groups), 42 px fields, 36 px voice controls, token font sizes, dark focus states, hover states on stop cards and voice choices.

### Files changed
- `frontend/src/hooks/useVoiceCommand.js`, `frontend/src/components/planner/VoiceCommandBar.jsx`
- `frontend/src/pages/planner/PlannerPage.jsx`, `PlannerPage.css`
- `frontend/src/components/maps/RouteMap.jsx`, `RouteMap.css`
- `frontend/src/components/planner/PlannerForm.css`

### Verification
- `cd frontend && npm test -- --run` -> 4 files, 29 tests, 29 passed.
- `npm run build` -> passed (1683 modules).
- Live browser at 1440x900 with backend on 8080 and frontend on 5173: typed origin Davanagere and stop Ranebennur bus stand; map showed S and 1 draft markers and refitted. Optimize returned 43.2 km / 35 min, road line and results. Changing the vehicle marked the result stale and the map returned to draft markers.
- Voice auto-apply wiring checked with a stub `SpeechRecognition`: final transcript filled the box, applied without a click, and showed clickable ambiguous choices. Choosing a result set the field and optimized the route. Real microphone audio was not available in the test Chromium; it reported `network` for speech service.
- Temporary check account `voice.visual.check@example.com` exists in `routewise_db`.

## Session 6 handoff (delete/clear fix and demo tour)
### Completed
- Delete and clear fix. The form submit button was `position: sticky`, so it covered the bottom of the scrolling panel and clicks on the controls under it (Add destination, stop actions) reached Optimize instead. The button now sits in normal flow at the end of the form.
- The stop delete button was disabled while only one stop existed, so it looked broken. It now always works: with two or more stops it removes the stop, and with one stop it clears that stop and keeps the row so the form stays valid. Its label and tooltip change to "Clear stop" in that case.
- Clearing a place from outside (stop delete, parent reset) now also empties the visible input text. Before, the old name stayed in the box and the delete looked ignored. Typing still survives the automatic value clear, because user edits set a guard flag.
- A place set from outside (voice, GPS, demo) now closes the suggestion list instead of leaving it open.
- Demo tour: a "Watch demo" button in the planner header runs a scripted tour with real services. It clears the form, types `Davanagere`, then `Harihar`, `Ranebennur` and `Byadgi`, picks the first real autocomplete result for each, selects Car with Minimum Travel Distance, and runs the real optimization. A card over the map shows the step number, a caption, a progress bar, the final distance and time, and Stop / Play again controls. No recorded or fabricated data is used.
- Map motion: the road line draws itself when a fresh route arrives and markers pop in. Both animations respect `prefers-reduced-motion`.

### Files changed
- `frontend/src/components/planner/LocationAutocomplete.jsx` (typing prop, outside clear, list close, typing guard)
- `frontend/src/components/planner/PlannerForm.jsx`, `DestinationList.jsx`, `PlannerForm.css` (typing props, enabled delete, non-sticky submit)
- `frontend/src/pages/planner/PlannerPage.jsx`, `PlannerPage.css` (demo tour, demo card and button styles, stopped submit)
- `frontend/src/components/maps/RouteMap.jsx`, `RouteMap.css` (route draw-in, marker pop, reduced motion)

### Verification
- `cd frontend && npm test -- --run` -> 4 files, 29 tests, 29 passed.
- `npm run build` -> passed (1683 modules).
- Live browser at 1440x900 with backend on 8080 and MySQL: Watch demo cleared the planner, typed the start, added three stops, ran the real optimization and showed `76.4 km · 1 h 9 min · optimized order` with drawn road line, S and 1..3 markers and the results panel. Screenshot review showed the demo card centered at the top of the map and fully readable.
- Delete check: a stop with a selected place is removed by the trash button; the last remaining stop clears its field and the row stays.
- Clear and typing check: the X button empties the origin; typing one more character after a selection keeps the typed text (`Davanagerea`).
- Not verified: real microphone speech, real device GPS, and the visual look on phone widths for the new demo card.

## Session 7 handoff (calculation audit and guard rails)
### What the numbers mean
- Distance and duration come only from the routing provider road network: Geoapify when its key is set, otherwise the public OSRM demo server. No straight-line or guessed distance is shown.
- Fuel in litres = road kilometres / efficiency (km/L). Fuel cost = litres x fuel price (INR/L). Defaults come from `routewise.fuel` in `application.yml`: car 15 km/L, motorcycle 45 km/L, van 11 km/L, fuel 102 INR/L. Both can be overridden per request and are not live pump prices.
- Walking mode has no fuel or cost, because it uses no fuel.

### Audit result
- The arithmetic was already correct (metres -> km, litres, INR). Checked against the live public OSRM server for Davanagere -> Harihar -> Ranebennur -> Byadgi with real town coordinates: route total 72,282 m and 3,930 s; legs 21,252 + 30,781 + 20,249 m; 72.3 km at 15 km/L = 4.82 L, at 102 INR/L = 492 INR. The app formula gives the same values.
- A different demo figure is caused by the place the geocoder picks for a town name, not by the arithmetic. Confirm the stop point when a distance looks too long.

### Changes
- `RoutePlanningService`: the summary distance and duration are now the sum of the same provider legs that the results list show. A provider matrix or leg with a missing, negative, NaN or infinite value is rejected with `PROVIDER_INVALID_DATA` (502), so a broken provider answer can never become a wrong distance or fuel figure.
- `FuelEstimator`: returns null instead of NaN or Infinity for unusable efficiency, price, fuel or distance inputs.
- `ResultsPanel`: shows the efficiency and fuel price used for the fuel and cost estimate, so the user can check the figures.
- `formatMetrics.formatDistance`: 999.6 m now shows `1.0 km`, not `1000 m`; negative values show a dash.
- Demo card: the final line named a missing field and always said "optimized". It now says `optimal` for Held-Karp and `heuristic` for the larger-stop heuristic.

### Verification
- `cd backend; mvn -q -Dtest=OptimizationEngineTest test` -> passed. New test pins 76.4 km at 15 km/L = 5.0933 L, 102 INR/L = 519.52 INR, and rejects zero efficiency and NaN fuel.
- `cd frontend; npm test -- --run` -> 4 files, 29 tests, 29 passed. `npm run build` -> passed.
- Not checked in the browser after this change: the fuel assumption line and the corrected demo line need a backend restart and one demo run.

## Phase 4 handoff (frontend planner and interactive map)
### Completed
- Protected `/planner` page. Requests go only to the existing contracts: `GET /routes/config`, `GET /locations/autocomplete`, `POST /routes/optimize`.
- Planner form: origin, 1-25 destinations with add/remove/reorder, real autocomplete suggestions, `CAR`/`MOTORCYCLE`/`VAN`/`WALKING`, five priorities, optional return to start, client validation, loading and error states.
- Walking mode disables fuel/cost priorities and hides fuel and cost metrics.
- Leaflet 1.9 + react-leaflet 4.2 map with OpenStreetMap tiles and visible attribution from `routes/config.mapAttribution`. The route line uses `data.fullPolyline`. Numbered markers use `data.orderedStops[].visitOrder`.
- Results panel: total distance/duration, fuel and cost estimates with assumptions, stop sequence with leg metrics, saved distance/time/fuel/cost versus entered order, algorithm badge, provider warnings, metric sources, and a clear "no safety score" disclosure. The Phase 5 `explanation` field is still `null`, so the panel shows backend order notes and states that no AI explanation is active.
- Command bar: deterministic client-side parser plus browser speech-to-text when available. It only fills form fields, resolves names through autocomplete, and reports unmatched names. It never changes optimization results.
- Any input change after a result marks the result as out of date and offers "Optimize again". API errors show a code-specific message with no fabricated route.
- Existing homepage, login, registration, profile and visual theme preserved. Home CTA and profile link now open `/planner` for signed-in users; navbar has one extra "Plan route" link.
- Backend code and contracts unchanged in this phase.

### Files created
- `frontend/src/pages/planner/PlannerPage.jsx`, `PlannerPage.css`
- `frontend/src/components/planner/PlannerForm.jsx`, `PlannerForm.css`, `LocationAutocomplete.jsx`, `DestinationList.jsx`, `VehicleSelector.jsx`, `PrioritySelector.jsx`, `ResultsPanel.jsx`, `ResultsPanel.css`, `VoiceCommandBar.jsx`
- `frontend/src/components/maps/RouteMap.jsx`, `RouteMap.css`
- `frontend/src/services/routes/routeService.js`, `frontend/src/services/geocoding/geocodingService.js`
- `frontend/src/hooks/useRouteConfig.js`, `useLocationAutocomplete.js`, `useVoiceCommand.js`
- `frontend/src/utils/plannerValidation.js`, `parsePlannerCommand.js`, `formatMetrics.js`
- `frontend/src/tests/plannerValidation.test.js`, `parsePlannerCommand.test.js`, `routeService.test.js`, `formatMetrics.test.js`

### Files modified
- `frontend/src/App.jsx` (protected `/planner` route)
- `frontend/src/components/navigation/Navbar.jsx` (signed-in "Plan route" link)
- `frontend/src/pages/home/HomePage.jsx` (Start Planning target)
- `frontend/src/pages/profile/ProfilePage.jsx` (Open Route Planner target)
- `frontend/vite.config.js` (Vitest), `frontend/package.json` (Leaflet, react-leaflet, Vitest, `npm test`)
- `README.md`, `docs/api-contracts/API_CONTRACT_INDEX.md`

### Verification
- `cd frontend; npm test` -> 4 files, 23 tests, 23 passed, 0 failed.
- `cd frontend; npm run build` -> passed (`vite build`, 1681 modules).
- Live backend + MySQL: health `UP`.
- Real API optimization with Photon/OSRM fallback: origin `Nadaprabhu Kempegowda Station, Majestic`, entered stops `Davanagere, Mysuru`, priority `MIN_DISTANCE`. Returned `EXACT_HELD_KARP`, order `Mysuru -> Davanagere`, 442,274 m, 21,403.6 s, 29.485 L, INR 3,007.46, 5,357 polyline points, provider `osrm-fallback`.
- Walking request returned 139,063.1 m with `fuelAssumptions.applicable=false` and null fuel/cost.
- Browser check at 1440x1000 and 390x844: autocomplete, command bar fill, optimize, map markers/polyline, walking mode, stale banner. No console errors except the expected unauthenticated `/users/me` 401 before login.
- Temporary verification users were deleted after testing; existing users untouched.

### Known limitations
- OSM public tiles are for light development use. A compliant tile provider is needed before public traffic.
- No safety, traffic or live fuel-price data exists, so none are shown or claimed.
- Voice needs a browser with the Web Speech API (Chromium-based browsers). Typed commands work everywhere.
- `explanation` stays `null` until Phase 5.

## Session 4 handoff (Nominatim/Overpass search, scrolling, voice actions)
### Completed
- Added `NominatimGeocodingProvider` (real OSM search + reverse geocode, India restricted, Karnataka viewbox bias, 1 request/second throttle, service cache) and `OverpassPoiProvider` (named OSM streets/shops/hospitals/colleges/markets/bus stands inside Karnataka).
- Geocoding chain is now Geoapify (when keyed) -> Nominatim -> Photon. When a query names a place or point of interest and returns fewer matches than requested, Overpass results are merged and deduplicated. No invented places; provider failures fall through.
- Nominatim results are ranked Karnataka-first, then exact-name match, then usable locality (city/town/village/road/landmark) before administrative boundary centroids, then place rank and importance. `Davanagere` now returns the city centre first instead of the district centroid.
- Added `NOMINATIM_BASE_URL` and `OVERPASS_BASE_URL` configuration (see `.env.example`). Updated planner notices and map attribution to name OpenStreetMap Nominatim and OSRM.
- Removed the desktop `html, body, #root { height: 100%; overflow: hidden }` layout lock. Home, planner, auth and profile pages now scroll normally; the planner page measured 3741 px tall on desktop and 3892 px on a 390 px viewport with no horizontal overflow.
- Voice/typed commands: added `OPTIMIZE` intent (`optimize my route`, `find the fastest route`, `find the cheapest route`) that applies parsed fields and runs optimization immediately, and `REMOVE_LAST` intent (`remove the last destination`). `add <place>` appends a new stop instead of replacing the list. Landmark names with noise words are preserved.

### Files created
- `backend/src/main/java/com/routewise/route/provider/NominatimGeocodingProvider.java`
- `backend/src/main/java/com/routewise/route/provider/OverpassPoiProvider.java`

### Files modified
- `backend/src/main/java/com/routewise/route/service/LocationSearchService.java`
- `backend/src/main/java/com/routewise/route/service/RoutingGatewayService.java` (notices, provider status, attribution)
- `backend/src/main/java/com/routewise/config/AppProperties.java`, `backend/src/main/resources/application.yml`, `.env.example`
- `backend/src/test/java/com/routewise/route/provider/ProviderParsingAndFallbackTest.java` (5 new provider tests), `backend/src/test/java/com/routewise/route/optimization/OptimizationEngineTest.java` (constructor)
- `frontend/src/styles/global.css` (scrolling), `frontend/src/utils/parsePlannerCommand.js`, `frontend/src/pages/planner/PlannerPage.jsx`, `frontend/src/components/planner/LocationAutocomplete.jsx`, `frontend/src/components/planner/VoiceCommandBar.jsx`, `frontend/src/tests/parsePlannerCommand.test.js`
- `README.md`, `docs/api-contracts/ROUTES_API.md`, `PROJECT_STATUS.md`

### Verification
- `cd backend; mvn test` -> 33 tests, 33 passed, 0 failed.
- `cd frontend; npm test` -> 27 tests, 27 passed; `npm run build` -> passed.
- Live backend (8081) + MySQL: `GET /routes/config` reports geocoding `nominatim` and notices the keyless OSM/OSRM services.
- Real autocomplete: Davangere (city centre first, 14.466/75.921), Ranebennur (14.617/75.634), Harihar, Honnali, Byadgi, and Bapuji College queries returned real Nominatim results.
- Real optimization (CAR, Davanagere -> Harihar -> Ranebennur): `EXACT_HELD_KARP`, 53.1 km, 49 min, 3.54 L, INR 361, 19.8 km and 17 min saved versus entered order, OSRM polyline rendered on OSM tiles.
- Browser at 1440x900 and 390x844: login -> planner, autocomplete selection, typed command `add Ranebennur and Harihar`, optimize, numbered markers and road line, `remove the last destination`, `find the cheapest route` (auto-optimize with MIN_COST), walking mode hides fuel/cost and disables fuel/cost priorities. No console errors other than the expected unauthenticated `/users/me` 401 before login.

### Known limitations
- Public Nominatim/Overpass/OSRM services are shared demo infrastructure. They are cached and throttled here, but production traffic needs a hosted geocoder/router or a Geoapify key.
- Overpass enrichment only covers Karnataka and only runs when the address search returns fewer matches than requested.
- OSM public map tiles remain suitable for light development use only.
- Web Speech API voice input needs a Chromium-based browser; typed commands work everywhere.

## Session 5 handoff (GPS, drag-and-drop, map controls, turn-by-turn)
### Completed
- Desktop planner is a fixed two-column workspace: the left panel scrolls on its own and the map card stays full height. The map loses the dark empty-state overlay. Compact controls add zoom in, zoom out, today's location and reset view.
- GPS: `useGeolocation` uses the browser Geolocation API for one-off reads and optional `watchPosition` tracking. The planner can set the start from the current location and shows a GPS marker, accuracy circle, accuracy value and last update time. Reverse geocoding uses the existing endpoint; if it fails, the real GPS coordinates are used with a clear note. The map moves only when the user presses the locate control.
- Delivery stops can be reordered by drag and drop or with the existing arrow buttons.
- Turn-by-turn directions: OSRM and Geoapify routing steps are parsed into `steps` on each route leg and shown in collapsible sections per stop and for the return leg.
- Voice commands now ask for a manual choice when the first geocoder result shares no word with the spoken name and other candidates exist, instead of silently selecting it.

### Files changed
- `frontend/src/hooks/useGeolocation.js` (new)
- `frontend/src/components/maps/RouteMap.jsx`, `RouteMap.css`
- `frontend/src/pages/planner/PlannerPage.jsx`, `PlannerPage.css`
- `frontend/src/components/planner/PlannerForm.jsx`, `PlannerForm.css`, `DestinationList.jsx`, `VoiceCommandBar.jsx`, `ResultsPanel.jsx`, `ResultsPanel.css`
- `backend/src/main/java/com/routewise/route/provider/RouteDirectionsResult.java`, `OsrmRoutingProvider.java`, `GeoapifyRoutingProvider.java`
- `backend/src/main/java/com/routewise/route/dto/RouteOptimizeResponse.java`, `backend/src/main/java/com/routewise/route/service/RoutePlanningService.java`
- `backend/src/test/java/com/routewise/route/provider/ProviderParsingAndFallbackTest.java`
- `docs/api-contracts/ROUTES_API.md`

### Verification
- `cd frontend && npm test -- --run` -> 4 files, 29 tests, 29 passed. New test covers an optimization phrase that must not become a stop.
- `npm run build` -> passed (1683 modules).
- `cd backend && mvn -q test` -> 34 tests, 34 passed, 0 failures, including the new OSRM step parsing test.
- Browser at 1440x900, 1366x768 and 390x844: map top equals panel top, panel scrolls on its own, no horizontal overflow, 4 map controls, no dark map overlay.
- Typed command `Start from Harihar. Add Bengaluru. Find the fastest route.` -> real 281 km / 3 h 32 min OSRM route, S and 1 markers, 31 turn-by-turn steps.
- Two-stop Davangere route -> S,1,2 markers, 20.0 km, 23 min, road geometry and directions. Drag-and-drop reorder changed the stop order. The ambiguous `Government First Grade College Shabanur` command asked for a manual choice instead of selecting Jagaluru silently.
- GPS failure path: permission/timeout error is shown and the origin is unchanged; no fabricated location.

### Known limitations
- Real device GPS success and real microphone input cannot be verified in this environment; both need a normal browser with permission.
- The running backend on port 8080 is the earlier build; restart it to serve turn-by-turn `steps`.
- Public OSRM/Nominatim/Overpass services remain shared demo infrastructure.
- Temporary check account `ui.check.s5@example.com` exists in `routewise_db`.

## CORS fix (Idempotency-Key preflight)
- `CorsConfig` now allows the `Idempotency-Key` request header, together with the existing `Authorization`, `Content-Type`, `Accept` and `Origin` headers. Origins, methods, credentials (`true`) and max age (`3600`) are unchanged. OPTIONS preflight stays permitted without auth; trip endpoints still require a JWT.
- Added `CorsIntegrationTest` (3 tests): preflight with `Idempotency-Key` accepted; existing origin/method/credential rules and rejection of bad origin or header unchanged; trip endpoints still return 401 without a JWT.
- Tests: `cd backend; mvn -q -Dtest=CorsIntegrationTest test` passed; `cd backend; mvn test` -> 55 tests, 0 failures, 0 errors, 0 skipped.

## Assistant backend (Phase 5 first slice)
- Added `POST /api/v1/assistant/chat` with a deterministic rule-based path that works without an LLM key (no `GEMINI_API_KEY` is set). Contract: `docs/api-contracts/ASSISTANT_API.md`.
- Intents: `ACTIVE_TRIP_PROGRESS`, `NEXT_STOP`, `STOP_STATUS`, `TRIP_SUMMARY`, `TRIP_HISTORY`, `UNKNOWN`.
- Answers come only from saved trips through `TripService` (same data as `/api/v1/trips`). The assistant never calls the routing engine and never changes a stop. No active trip and empty history return fixed messages with no invented data.
- New files: `backend/src/main/java/com/routewise/assistant/controller/AssistantController.java`, `assistant/service/AssistantService.java`, `assistant/dto/AssistantChatRequest.java`, `AssistantChatResponse.java`, `AssistantIntent.java`, `AssistantAnswerSource.java`, `backend/src/test/java/com/routewise/assistant/AssistantIntegrationTest.java`.
- Docs updated: `docs/api-contracts/ASSISTANT_API.md`, `docs/api-contracts/API_CONTRACT_INDEX.md`.
- Tests: `cd backend; mvn test` -> 63 tests, 0 failures, 0 errors, 0 skipped (8 new assistant tests).
- Not done yet: Gemini classification/rewrite (blocked on API key and confirmation), frontend chat UI, route `explanation` field (still `null`).

## Session 8 handoff (review fixes, Gemini assistant, chat UI)
### Phase 1 review
- Reviewed all backend tests and the uncommitted trip/CORS/assistant changes.
- Trip save and delivery lock order stays user -> trip -> stop; assistant reads use `TripService` and have no outer transaction, so a caught `NO_ACTIVE_TRIP` cannot mark a transaction rollback-only.
- JWT filter supports the HttpOnly cookie and Bearer token. All trip and assistant queries filter by the authenticated user id.
- Fixed validation gaps found in review: null stop entries returned 500 before and now return 400 `VALIDATION_ERROR`; `inputOrder` is bounded to `1..n`; totals now also check that `totalDurationSeconds` matches the sum of stop leg durations (or includes the return leg when `roundTrip` is true); non-finite numbers are rejected.
- Residual notes not changed: `csrf` is disabled with `SameSite=Lax` cookies, cookie is checked before Bearer token, and `ddl-auto=update` on MySQL is unverified here. H2 tests still do not prove MySQL InnoDB snapshot behavior.

### Phase 2 route explanation and consistency
- Cause of null `explanation`: `RoutePlanningService` always passed `null` and ignored `includeExplanation`.
- Now `POST /api/v1/routes/optimize` builds `explanation` (`DETERMINISTIC_TEMPLATE`) when `includeExplanation: true`, from the same totals, order, baseline savings, algorithm metadata and limitations in the response. The frontend sends `includeExplanation: true` and shows the explanation in `ResultsPanel`.
- Verified next-stop (first `PENDING` stop by saved sequence), stop-status matching, history scoping and saved trip totals in the assistant and trip tests.

### Phase 3 Gemini integration
- New `GeminiAssistantClient` (backend only) reads `routewise.llm.*` (`GEMINI_API_KEY`, `GEMINI_MODEL`, `LLM_TIMEOUT_MS`). No key means the client is unavailable and the rule-based path runs.
- When available, Gemini chooses one intent name. Unknown, failed or slow replies keep the rule-based intent.
- Gemini rewrites the backend-built answer only. A reword is accepted only when it is non-empty, max 800 chars, and keeps exactly the same numbers as the factual answer. Any added, dropped or changed number rejects it and returns `RULE_BASED`.
- `AssistantAnswerSource` now has `GEMINI` beside `RULE_BASED`. Gemini never changes stops and never calls the routing engine.
- Tests use a mocked `GeminiAssistantClient`. No real `GEMINI_API_KEY` is set, so live Gemini calls were not tested.

### Phase 4 frontend chat UI
- New protected `/assistant` page (`AssistantPage.jsx` / `AssistantPage.css`), service `assistantService.js`, navbar links (desktop and mobile) and route in `App.jsx`.
- Shows suggested questions, message bubbles, loading state, error banner with Retry, empty-trip callout with planner link, delivery snapshot (trip id, status, total/delivered/pending counts, progress bar) and matched stop reference.
- Uses existing RouteWise tokens, fonts, radii and button styles.

### Verification
- `cd backend; mvn test` -> 73 tests, 0 failures, 0 errors, 0 skipped (new: `AssistantGeminiIntegrationTest` 6, `RouteExplanationContractTest` 1, `TripValidationEdgeCaseTest` 3).
- `cd frontend; npm test` -> 5 files, 32 tests, 32 passed (new `assistantService.test.js` 3; route payload test updated to `includeExplanation: true`).
- `cd frontend; npm run build` -> passed (1686 modules).
- Live browser check at `http://localhost:5173/assistant` with a temporary signed-in user and saved trip: suggested questions, progress reply with Trip #1 snapshot, and next-stop reply with matched stop reference all showed correctly, with no console errors after login. The temporary user and trip were deleted after the check.
- Live backend check: `POST /api/v1/routes/optimize` with `includeExplanation: true` returned a non-null `DETERMINISTIC_TEMPLATE` explanation from a real OSRM route (26.1 km, 25 min). The results panel explanation block was not viewed with a live optimized route.
- Not verified: live Gemini call (no key). Browser check used a narrow panel width; desktop layout and phone width were not both checked.
- Edge note found during the browser check: open the frontend at `http://localhost:5173` (not `127.0.0.1`) with the default API URL `http://localhost:8080`; the `SameSite=Lax` auth cookie is not sent when the page host and API host differ.

## Map and GPS consistency fix
- Cause 1: when reverse geocoding succeeded, the planner used the reverse-geocoded coordinates for the start instead of the raw GPS reading. The S marker and the GPS marker could sit at different points. The start now always keeps the exact GPS coordinates (`pinLocationToReading`); reverse geocoding supplies only the label and address.
- Cause 2: the map focus effect tracked the live GPS position, so repeated tracking updates moved the map after the first locate request. It now moves only when the focus token changes (one move per user request).
- Map markers and the GPS marker now reject any point with a missing or non-finite latitude or longitude.
- Files: `frontend/src/utils/geoCoordinates.js`, `frontend/src/tests/geoCoordinates.test.js`, `frontend/src/components/maps/RouteMap.jsx`, `frontend/src/pages/planner/PlannerPage.jsx`.
- Checks: `cd frontend; npm test` -> 6 files, 35 tests passed; `npm run build` -> passed. Not checked with real device GPS.

### GPS accuracy and focus follow-up
- Cause 3: one-off location reads allowed cached positions (`maximumAge: 5000`) and accepted the first coarse Wi-Fi/network estimate. `useGeolocation.locate` now uses `maximumAge: 0`. When the first fix is coarser than 60 m, it watches for up to 5 s for a more accurate device GPS fix and returns the best reading. The planner shows a low-accuracy note when the error is above 100 m.
- Cause 4: the map focus used the shared GPS state, so a slow state update could move the map to the older reading. The focus now stores the exact reading coordinates with the focus token (`gpsFocus`), so the map always moves to the point the user just located.
- Files: `frontend/src/hooks/useGeolocation.js`, `frontend/src/components/maps/RouteMap.jsx`, `frontend/src/pages/planner/PlannerPage.jsx`.
- Checks: `cd frontend && npm test -- --run && npm run build` -> 35 tests passed, build passed. Not checked with real device GPS.

### Current-location acquisition rewrite
- Cause 5: the one-off read used `getCurrentPosition` and then a separate 5 s watch. A phone with a cold GPS lock could return only a coarse network fix in that window, and an insecure page (HTTP on a LAN address) failed late with a generic error.
- `useGeolocation.locate` now uses one fresh `watchPosition` (`enableHighAccuracy: true`, `maximumAge: 0`). It keeps the most accurate reading, finishes at once when accuracy is 20 m or better, waits 1.5 s for improvement after a 60 m-or-better fix, and waits up to 15 s when the first fix is a coarse network estimate so a device GPS fix can arrive. A second locate click reuses the pending request. A pending locate is cancelled on unmount.
- Permission denial and missing location service fail at once with a clear message. Timeouts wait for the hard timer, then return the best fix if one exists.
- `useGeolocation` marks location as unsupported on an insecure page (not HTTPS or localhost) and the planner explains this.
- The planner GPS note now shows the exact GPS point (5 decimal places). Above 100 m it says the point may be a network estimate, not device GPS.
- Files: `frontend/src/hooks/useGeolocation.js`, `frontend/src/pages/planner/PlannerPage.jsx`, `frontend/src/components/planner/PlannerForm.jsx`.
- Checks: `cd frontend && npm test -- --run && npm run build` -> 6 files, 35 tests passed; build passed (1687 modules). Not checked with real device GPS.

## Session: Final Map UI and GPS Improvements
- Removed the dev-only GPS diagnostics panel and its rendering from the Planner page; underlying GPS functionality remains.
- Current location now shows as a blue marker with a popup containing "Your Current Location" and the detected address; map centers on the user's location.
- Reverse geocoding results are cached; addresses are used for the start field and marker popups.
- Optimized stop numbering, route line, and map bounds continue to use backend orderedStops.visitOrder.
- Origin marker restyled green; destination markers remain orange; current location remains blue.
- Checks: `cd frontend && npm test -- --run` -> 6 files, 35 tests passed; `npm run build` -> 1687 modules passed; "GPS diagnostics" absent from production dist.

## Session: Assistant enhancement
- Enhanced Assistant answers with delivery progress lists (completed/remaining), completion percentage, next-stop address, optimized stop sequence, remaining stops, and trip history distance.
- Improved intent detection for more natural-language phrasings.
- Updated assistant integration tests to match new answer formats.
- Checks: backend `mvn test` -> 73 tests passed; frontend `npm test` -> 35 tests passed; `npm run build` passed.

## Session: Save Trip and My Trips workflow
- Added frontend trip service (`frontend/src/services/trips/tripService.js`) reusing existing `/api/v1/trips` APIs: save, list, get, mark delivered, plus payload builder from an optimized route.
- Added a clearly visible Save Trip button below optimized route results in `PlannerPage.jsx`, disabled until a valid non-stale route is optimized. It prevents duplicate submissions with an idempotency key and saving state, then shows a success notification with links to the saved trip and My Trips.
- Added My Trips page (`/trips`) and trip detail page (`/trips/:tripId`) with optimized stop order on the map, delivery progress and per-stop Mark delivered actions.
- Added navbar links (desktop and mobile) to My trips and protected routes in `App.jsx`.
- Assistant already reads saved trips through `TripService`; no backend changes were needed.
- Checks: backend `mvn test` -> 73 tests passed; frontend `npm test -- --run` -> 35 tests passed; frontend `npm run build` -> 1692 modules passed.
- Not verified: live browser GPS, live backend integration with a real optimized route, and real device delivery flow.

## Session: Priority optimization, live navigation panel and traffic fallback
- Added `DeliveryPriority` (HIGH/MEDIUM/LOW) and `PriorityMode` (STRICT/BALANCED).
- `RouteOptimizeRequest` now accepts `destinationPriorities` and `priorityMode` (backward-compatible constructor retained).
- `RouteOptimizeResponse.OptimizedStop` now carries `deliveryPriority`; `OptimizationInfo` carries `priorityMode`.
- `CostMatrixBuilder` applies a priority bias in balanced mode; `RouteOptimizationEngine` adds strict priority grouping via nearest-neighbour within priority groups.
- Frontend planner supports per-destination priority selectors, a delivery-priority mode selector, priority badges in results, and a live navigation panel with voice guidance, deviation warning and pause/resume/stop controls.
- Traffic is explicitly reported as unavailable with a labelled fallback; no fake traffic data is generated.
- Checks: backend `mvn test` -> 73 tests passed; frontend `npm test -- --run` -> 35 tests passed; frontend `npm run build` passed.

## Session: TomTom live traffic integration
- Added `TomTomRoutingProvider` (TomTom Matrix + Calculate Route APIs) as the primary routing provider when `TOMTOM_API_KEY` is set; Geoapify and OSRM remain fallbacks.
- Routing now returns traffic-aware duration, traffic delay, congestion status (GREEN/YELLOW/RED), last-updated timestamp, and turn-by-turn steps from TomTom.
- Added `TrafficInfo` to `RouteOptimizeResponse` and `liveTrafficAvailable` to route config; frontend ResultsPanel shows traffic status, delay, message and last updated time.
- Configured the provided TomTom key locally in `.env`; `.env.example` keeps a placeholder only.
- Verified authentication, routing, traffic delay, and alternative routes with real Bengaluru → Davanagere → Ranebennur requests (provider `tomtom`, fallback false, MODERATE traffic, 2-minute delay).
- Checks: backend `mvn test` -> 73 passed; frontend `npm test -- --run` -> 35 passed; frontend `npm run build` passed.

## NEXT
Test live device GPS/navigation on Android Chrome, add journeys/history persistence (`/api/v1/journeys/**`) for the dashboard, and set `GEMINI_API_KEY` locally to try real Gemini classification and rewording. Do not change the Phase 4 contract fields without a documented decision.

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
