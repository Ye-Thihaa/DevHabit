# Retired daily-log inputs

Coffee intake, AI tool usage, task difficulty, experience level and programming
score no longer belong to the daily
log, analytics, CSV exports, predictions, seed data or summary prompts. Only
the internal cleanup and its regression tests retain the old field names.

Burnout uses sleep, coding hours, commit output and late-night share. Available
signals still have equal weight; missing inputs remain unavailable. Existing
history must be recalculated at each original snapshot date with these four
signals. A derived score without enough source logs is removed rather than
represented as a valid measurement. Original daily logs, dates, identifiers,
seed markers and all other inputs are preserved.

## Updating an existing deployment

The final schema rejects retired fields. Deploying it directly to a database
with old documents fails schema validation. Use two stages, with the Convex
watcher stopped during the migration:

1. Temporarily add these compatibility fields to `dailyLogs` in `convex/schema.js`:

   ```js
   coffeeIntake: v.optional(v.number()),
   aiToolUsageMinutes: v.optional(v.number()),
   taskDifficulty: v.optional(v.number()),
   experienceLevel: v.optional(v.number()),
   programmingScore: v.optional(v.number()),
   ```

2. Deploy the backend with that temporary schema and all the new application
   code. For development use `npx convex dev --once --tail-logs disable`.
   Use the normal production deployment workflow when updating production.
3. Run `npx convex run retiredHabits:run '{}'` against development, or explicitly
   add `--prod` for the production deployment. This internal action removes
   the five properties in batches of 100 logs and refreshes history in
   batches of 10 snapshots. It is resumable by running it again after any
   failure. Its result contains aggregate counts, without private log values.
4. Remove the temporary compatibility fields, restoring the final schema in
   this repository. Deploy again. Successful schema validation confirms no
   document still contains the retired fields.
5. Publish/reload the updated frontend. Old open tabs may need a refresh:
   submissions carrying retired inputs are intentionally rejected.

Production is a separate deployment. Cleaning development does not alter it.
The cleanup is internal and cannot be invoked by a browser session.
When only removing the two rating fields after the earlier three-field cleanup,
pass `'{"refreshHistory":false}'` to `retiredHabits:run`: the ratings never fed
the burnout calculation, so its already-refreshed history does not need changing.

Verification: `npm test`, `npx tsc --noEmit`, `npx tsc --noEmit -p convex/tsconfig.json`,
`npm run lint`, `npm run build`. For the isolated browser checks, start
`npx vite --config scripts/ui-audit.config.mjs`, then run
`node scripts/retired-habits-check.mjs`.
