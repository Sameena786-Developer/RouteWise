# Permanent instructions for coding agents

## Mission
Build RouteWise as a reliable, modular, full-stack route optimization product. Work in this repository; do not create a parallel project elsewhere.

## Mandatory workflow
1. Read `PROJECT_STATUS.md`, `docs/modules/MODULE_PLAN.md`, and the relevant architecture/API documents before every session.
2. Inspect the actual files before editing. Preserve completed and tested work.
3. Implement one vertical slice at a time: frontend page/components + matching backend endpoint/service/DTO/entity/repository + database mapping + tests.
4. Keep frontend request/response types exactly aligned with backend DTOs and `docs/api-contracts`.
5. Do not implement fake API success, fake map geometry, fabricated distances, or invented live traffic/safety data.
6. Do not claim tests passed unless they were run and passed.
7. After each module, update `PROJECT_STATUS.md`, API docs, database docs and README instructions when affected.
8. Prefer targeted edits. Never regenerate the entire project for a small change.
9. Avoid unnecessary subagents, repeated planning, duplicate research and broad rewrites. Use one primary implementation agent.
10. If a session or quota ends, leave a clear continuation note in `PROJECT_STATUS.md`.

## Product rules
- User inputs: origin, one or more destinations, travel mode, and optimization objective.
- System obtains route data and estimates metrics; users should not be required to manually enter distance/time/fuel/cost.
- Support bike, car and walking. Walking must not show fuel or fuel cost.
- Optimize destination visiting order using a documented deterministic algorithm. A reasonable baseline is nearest-neighbour initialization plus 2-opt improvement, with a clear objective function.
- Distinguish measured/provider-returned values from estimates.
- Safety-aware recommendations must disclose data limitations. Never imply a route is verified safe without reliable data.
- AI/LLM assistance may interpret natural language and explain results; deterministic backend logic owns route calculation and optimization.
- Basic planning must remain functional without a paid LLM key.

## Engineering rules
- Java 21, Spring Boot, Maven, React, Vite and MySQL unless a documented decision changes this.
- Keep secrets in environment variables. Commit only `.env.example` and safe placeholders.
- Validate inputs on both client and server.
- Use authentication and ownership checks for private user journeys.
- Add timeouts, rate-limit handling, caching where appropriate, provider attribution and graceful provider failure handling.
- Treat public API endpoints as rate-limited services, not unlimited production infrastructure.
- Do not automatically use public Nominatim as a bulk/autocomplete backend; verify its current policy before any use.
- Keep providers replaceable behind interfaces/adapters.
- Add tests for business logic and API contracts.

## UI direction
Warm orange, cream/ivory, terracotta, muted sage and deep navy. Professional logistics/SaaS aesthetic; accessible contrast, responsive layouts, restrained gradients, meaningful visuals and subtle purposeful animations. Avoid excessive motion and oversized typography.

## Session efficiency
Do not spend tokens restating the whole plan. Read the status file, identify the next task, implement it, test it and record the outcome.
