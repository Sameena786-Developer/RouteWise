# System architecture

## High-level flow
React UI -> frontend API client -> Spring Boot REST API -> application services -> MySQL and external provider adapters.

## Main backend domains
- `auth`: registration, login, JWT/session security.
- `user`: profile and account preferences.
- `route`: route planning requests, geocoding/routing provider adapters and optimization engine.
- `journey`: saved/completed journeys and history.
- `assistant`: optional natural-language parsing and route explanations.
- `common`: shared responses, validation and exception handling.

## Frontend domains
- `pages`: route-level screens.
- `components`: reusable visual and domain components.
- `services`: API clients and external-facing frontend adapters.
- `context`: authentication and application state.
- `hooks`, `utils`, `styles`: shared client functionality.

## Vertical-slice rule
A page is not complete until its required backend behavior, persistence (where applicable), loading/error states, validation and tests are implemented.

## External providers
Use interfaces such as `GeocodingProvider` and `RoutingProvider`. Provider URLs, timeouts and configuration belong in backend configuration, not scattered through UI components. Verify official documentation and current terms before use. Public demo endpoints are not guaranteed production services.

## Optimization
The backend owns optimization. Start with a deterministic heuristic (nearest neighbour + 2-opt) and a clearly defined objective. For small destination counts, consider exact/permutation-based comparison only where computationally reasonable. Return the chosen order, leg geometry/data, objective name, assumptions and explanation.

## Metric integrity
- Distance and route geometry: from routing provider.
- Duration: provider estimate or explicitly labelled derived estimate.
- Fuel/cost: estimates based on configurable vehicle assumptions and fuel-price assumptions; disclose assumptions.
- Safety: only use supported, attributable data; otherwise label unavailable and do not fabricate a score.
