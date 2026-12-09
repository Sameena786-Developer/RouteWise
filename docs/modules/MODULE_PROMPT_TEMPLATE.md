# Reusable module prompt

Implement the next unfinished module in `docs/modules/MODULE_PLAN.md`.

Before coding:
1. Read `AGENTS.md`, `PROJECT_STATUS.md`, architecture and relevant API/database documents.
2. Inspect existing code and preserve completed modules.
3. Identify the exact frontend, backend, database and external-provider scope for this module.
4. Update/confirm the API contract before implementing both sides.

Implementation:
- Build the frontend and required backend as one vertical slice.
- Do not create unnecessary backend endpoints for purely static UI.
- Use actual MySQL persistence when the feature requires user/account/history data.
- Use real provider responses where available; do not fabricate data.
- Include loading, empty, validation, error and fallback states.
- Add tests and run the relevant builds.

Finish:
- Fix failures that are within the module scope.
- Update API and database documentation.
- Update `PROJECT_STATUS.md` with files changed, tests, blockers and the exact next task.
- Do not regenerate previously completed modules.
