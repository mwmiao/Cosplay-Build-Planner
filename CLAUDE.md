# Cosplay Build Planner

A mobile-first, self-hosted web app for planning cosplay builds: projects, parts, budget, deadlines and photos,
with guest mode, opt-in community publishing and cosplay events in Portugal. EN and PT-PT.
Next.js + Prisma (SQLite). Next.js here is newer than your training data: read `node_modules/next/dist/docs/`
before using its APIs. Dev server: `npm run dev` (port 1337).

A push to `main` runs CI and publishes the image to `ghcr.io/mwmiao/cosplay-build-planner` and
`eazyeight/cosplay-build-planner`; the NAS installs it from there. Version tags (`v1.2.3`) must match
`package.json` and create a GitHub release. So work on a branch and open a PR.

## Done
`bash scripts/check.sh` passes (typecheck, lint, unit tests; the Stop hook runs it too). Playwright runs in CI;
run `npx playwright test` locally when you change a user flow. For UI changes, follow `.claude/skills/verify/SKILL.md`.

## Rules that the code doesn't show
- Other people self-host this app with their own data, so migrations are additive and backwards-compatible,
  and existing IDs, dates and user records are preserved.
- Money: each part keeps its own currency, amount, date, exchange rate and converted base amount. Past payments
  are never recalculated, because they record what was actually paid.
- Projects are private until the owner publishes one, and publishing exposes only the fields they chose.
- Uploaded photos have location data removed. Account deletion removes all of that user's data, and the data
  export includes all of it.
- The auth secret is generated once into the data folder and reused; regenerating it signs everyone out.
- No analytics, AI or tracking features unless the owner asks.
