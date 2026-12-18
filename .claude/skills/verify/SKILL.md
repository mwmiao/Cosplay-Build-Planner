---
name: verify
description: Check a change in Cosplay Build Planner in a real browser before calling it done. Use after any UI, data or account change.
---

1. `bash scripts/check.sh` must pass. Paste its last lines in the report.
2. Run the app against a throwaway database in a temp folder, never `data/` or `prisma/*.db`: set `DATABASE_URL`, `UPLOAD_DIR`, `BACKUP_DIR` and `EMAIL_OUTBOX_DIR` to that folder, `APP_URL=http://127.0.0.1:3100`, a throwaway `AUTH_SECRET`, `EVENT_SYNC_HOURS=0`, `INSTAGRAM_MONITOR_ENABLED=false`, `SMTP_HOST=""`; then `npx prisma migrate deploy && npx next dev -p 3100` in the background.
3. Register a test user (or use guest mode). For sample data run `npx tsx prisma/seed.ts` and `npx tsx scripts/admin/claim-projects.ts --email <that user>`.
4. Open the changed screen in the built-in browser at 375 px and desktop width, in EN and PT-PT, light and dark.
5. Exercise the change, then one input that should fail (a negative cost, an empty name, a malformed import file) and confirm it fails safely.
6. For money changes: add parts in two currencies, mark one paid, change the exchange rate, and confirm the paid amount didn't change.
7. Report with screenshots and any console errors. Stop the server and delete the temp folder when done.

If a step can't run, say which one and why instead of skipping it silently.
