# DevHabit

Tracks developer coding habits — commits (GitHub), time spent (WakaTime), and
self-reported daily logs — and surfaces descriptive stats, correlations,
predictions, data-quality reporting, and a burnout risk score on a dashboard.

Stack: TanStack Start (React) frontend + Convex (backend/DB/auth), GitHub
OAuth login via `@convex-dev/auth`.

For a beginner-friendly exhibition walkthrough, speaker script, slide outline,
and rehearsal checklist, see [the project demonstration guide](docs/DEMONSTRATION_GUIDE.md).

For the separate 24 × 30 inch vinyl banner, edit `poster/copy.ts`, preview `/poster`,
and run `npm run poster:export`. See [poster/README.md](poster/README.md) for exact
PNG sizes, print checks and screenshot provenance.

Daily logs collect sleep and optional coding hours/practice.
The retired habit inputs are removed from forms, analytics,
exports and new seed data. Burnout risk uses four signals: sleep, coding hours,
commit output and late-night activity. Existing deployments need the staged
cleanup in [docs/RETIRED_HABITS.md](docs/RETIRED_HABITS.md) before the final schema
can be deployed; this preserves daily logs and refreshes derived history.

### Landing page content

Edit the landing page sections, team one-liners, repository URL, and
`footerEventName` in `src/components/landing/copy.ts`. The footer event name
defaults to **Project Showcase**. Team portraits load from `/api/team`, with
the five configured profiles in `team.json` available as the local fallback.
The 12-building preview loads near the viewport, renders on demand, and keeps
its height slider usable through an SVG fallback when WebGL or motion is disabled.

The repository QR is a local SVG asset, not an external image-service request.
After changing `repoUrl`, regenerate it with `python scripts/generate_repo_qr.py`
(requires the Python `qrcode` package). The generator reads the URL from `copy.ts`.

## Simple Home and weekly brief

`/dashboard` now opens Home: three GitHub activity totals, a daily commit chart,
and an automatic weekly brief with “What happened”, “What needs attention” and
“Next step”. It uses recorded values and templates; no AI key is required.

Project managers can select their team; other accounts see their own activity.
All active members can choose a team workspace to read and share check-ins.
Team totals cover members' accounts across all repositories, not unique commits
in the linked repository. Missing records stay unknown, migrated self-reported
counts are excluded, and generated records are labelled. Week comparisons need
complete, non-demo coverage for both periods. Supporting numbers show the dates
and coverage behind the brief.

Expand **Advanced analysis** in the sidebar to reach every existing screen:
Personal overview (including the original AI weekly summary), Developer profile,
Analytics, Code City, Sync and Daily log. Existing `?view=overview`, `profile`,
`analytics` and `sync` URLs still work. Existing data was not migrated.

The new read-only backend function is `home:getWeeklyActivity`. Deploy Convex
before publishing the frontend update to production. Local `npx convex dev`
syncs it to the selected development deployment.

To repeat the read-only visual checks, start
`npx vite --config scripts/ui-audit.config.mjs`, then run
`node scripts/simple-home-check.mjs`. Screenshots and the report go to `ui-audit/`;
the fixture adapter is isolated from the app and never writes to Convex.

### Quick team check-ins

Choose a team in Home's **Workspace** selector, then use **Add my check-in** or
**Update my check-in** in Team updates. “Working on”, “Blocked by” and “Need help
with” are optional; at least one must be filled in, with 280 characters per
answer. Leave blockers/help blank when they do not apply. Saving replaces your
one current check-in for that team; **Remove my check-in** removes only yours.

Check-ins are explicitly shared with active teammates and stored separately
from private daily logs in the new `teamCheckIns` table. Members edit only their
own update; inactive members lose access and their updates disappear from the
feed. Regular members' GitHub totals remain personal. Team deletion cleans up
its shared check-ins as part of the existing team overlay deletion.

Home shows names, timestamps and an **Outdated** label at seven days. The brief
counts only current, explicitly reported blockers and help requests, and links
to their source updates. Counts describe each member's latest update, not a
history of issues or a performance score. No AI key is needed.

Deploy the additive schema and `checkIns` functions to Convex before publishing
the frontend. No existing table or data needs to be dropped or migrated.
For browser verification, run `node scripts/team-checkins-check.mjs` with the
same audit server running. Its mock writes use browser storage only; backend
ownership and persistence are tested separately with `npm test`.

### Automatic GitHub collaborator roster

On the Team page, link a GitHub repository. Collaborator auto-sync starts
automatically and refreshes every 15 minutes in the backend, even with the page
closed. Existing linked teams enable it when a manager next opens Team. Managers
can use **Sync now** or pause the **Auto-sync collaborators** switch. Manual
invitations and existing team features remain available.

The sync reads collaborators (not contributors), skips bots, and supports up to
100 collaborators/roster entries. It fetches every required page before applying
changes. API failures, oversized lists and stale requests preserve the roster.
The team's owner must have a verified GitHub account in that collaborator list;
the shared deployment token alone cannot import an unrelated repository.

GitHub IDs are matched against Convex Auth's verified `authAccounts`, never the
editable GitHub username setting. Existing verified accounts link automatically;
new users appear as **Waiting for sign-in** and link when they next open Home or
Team after GitHub sign-in. Pending claims need a successful sync within the last
30 minutes. No invitation emails or GitHub permission changes are sent.

Only GitHub-managed memberships are removed when collaborators disappear in a
successful sync or the linked repo changes. Manual memberships and the PM are
preserved. Pausing freezes existing memberships and prevents pending claims.
Personal activity/history is never deleted. Members still connect/sync their
own activity and WakaTime; collaborator import alone does not collect it.

Set `GITHUB_TOKEN` on the Convex deployment with access to the linked repository.
GitHub documents the [collaborator endpoint and required permissions](https://docs.github.com/en/rest/collaborators/collaborators#list-repository-collaborators):
fine-grained tokens need repository Metadata read permission; classic tokens need
`repo` and `read:org`, with the relevant repository/organization access.
The Team card shows the last successful sync and any access error.

Deploy the additive schema/indexes and backend before the frontend. To repeat
the isolated UI checks, start the audit Vite server and run
`node scripts/collaborator-sync-check.mjs`. Screenshots and results go to `ui-audit/`.

### Connection health and Team sections

Settings now shows current health for GitHub, WakaTime and LeetCode. The same
state appears next to each activity sync control. **Token/Username saved** only
means the details were stored. **Last sync successful**, **No activity received**,
**Partial data received** and **Action needed** come from actual activity sync
outcomes. Expand **Sync details** to see the successful range and received values.
These checks do not prove that an editor plugin is running; WakaTime includes
separate tracking setup instructions and keeps the API-key/OAuth distinction clear.

One `connectionHealth` row per user/provider stores current state, not a history
log. Failures keep the last successful range/data; credential changes invalidate
old verification. Stale results cannot verify replacement credentials or overwrite
a newer attempt. Credentials and raw provider errors are excluded from health
responses, and only the signed-in user can read their health. Existing activity
tables, log suppression, sync actions and automatic refreshes remain in place.
The monitored paths are GitHub contribution/detail syncs, WakaTime imports and
LeetCode profile snapshots. Existing records need one new activity sync to establish
health; old/seeded data alone does not establish a working connection.

Team defaults to **People** (roster and shared check-ins). **Activity** contains
the existing manager-only member overview. **Manage** contains repository linking,
collaborator auto-sync, manual invitations and expandable create/delete controls.
Regular members retain their check-ins and personal analytics, and can create
another team, while existing manager permissions stay enforced on the backend.
Tabs support keyboard navigation, browser history and `/team?tab=people|activity|manage`.
Collaborator auto-sync still initializes when a manager opens Team, even while
Manage is hidden. With no teams, the create-team form stays immediately available.

Run `node scripts/health-team-check.mjs` with the audit Vite server for isolated
desktop/mobile checks. Mock writes stay in browser storage. Screenshots and a
report are saved in `ui-audit/`. Deploy the additive Convex schema/functions before
publishing the frontend update; no existing records need to be migrated or deleted.

## CI/CD Pipeline

Every push to `dev` or `main` triggers a GitLab pipeline with two stages:

- **build** — `npm ci && npm run build` (also type-checks the whole project)
- **test** — `npm ci && npm test` (runs the Vitest suite)

`main` and `dev` are both protected branches — no force-pushes, no silent
history rewrites. See [CHANGELOG.md](./CHANGELOG.md) for tagged releases.

## Prerequisites

- Node.js 20+
- A [Convex](https://convex.dev) account (free tier is fine)
- A GitHub account to create an OAuth App and a personal access token

## 1. Install dependencies

```bash
npm install
```

## 2. Set up Convex

This project uses Convex for the database, server functions, and auth. Log
in and create/link a deployment:

```bash
npx convex dev
```

The first run will prompt you to log in and either create a new Convex
project or link to an existing one. Leave this command running in a terminal
— it watches `convex/` and pushes your functions/schema live, and it writes
`.env.local` with `CONVEX_URL`/`CONVEX_DEPLOYMENT` for the frontend to use.

## 3. Configure GitHub OAuth login

Auth is handled by `@convex-dev/auth` with GitHub as the only provider
([convex/auth.ts](convex/auth.ts)).

1. Create a GitHub OAuth App: https://github.com/settings/developers →
   "New OAuth App".
   - Homepage URL: `http://localhost:8080`
   - Authorization callback URL: use the URL Convex prints when you run
     `npx convex dev` (or check `npx convex env get CONVEX_SITE_URL`), e.g.
     `https://<your-deployment>.convex.site/api/auth/callback/github`
2. Set the resulting client ID/secret on your Convex deployment:

```bash
npx convex env set AUTH_GITHUB_ID <client-id>
npx convex env set AUTH_GITHUB_SECRET <client-secret>
npx convex env set SITE_URL http://localhost:8080
```

Set `SITE_URL` to the exact frontend origin on each deployment. It controls
GitHub sign-in returns and team email links. Production should use the public
HTTPS origin. For embedded preview builds only, set `AUTH_PREVIEW_ORIGINS`
on Convex to a comma-separated list of trusted HTTPS origins you control.
Only the `/auth/callback` popup route is allowed on those origins.

Creating repositories in Team requires both a project manager role and a
verified GitHub account matching the owner of the deployment's GitHub token.
Other managers can create a repository on GitHub and use **Link existing**.
When rolling out these changes, update Convex before publishing the frontend
so the profile, invite, and daily log APIs are ready.

## 4. Configure GitHub data sync

Commit/PR/review history is pulled server-side using a personal access
token, separate from OAuth login ([convex/github.js](convex/github.js)).

1. Create a classic PAT at https://github.com/settings/tokens with
   `public_repo` and `read:user` scopes.
2. Set it on Convex:

```bash
npx convex env set GITHUB_TOKEN <token>
```

## 5. Optional: AI text (weekly summaries, burnout assessment)

Two features generate text with an LLM: the weekly summary
([convex/weeklySummary.js](convex/weeklySummary.js)) and the plain-language
burnout assessment ([convex/burnout.js](convex/burnout.js)). Both go through
one provider chain in [convex/lib/llm.js](convex/lib/llm.js):

**Gemini → Anthropic → Groq → mock text.**

Gemini is used exclusively whenever `GEMINI_API_KEY` is configured:

```powershell
npx convex env set GEMINI_API_KEY <key>
npx convex env set --prod GEMINI_API_KEY <key>
```

Optionally choose a Gemini model with `GEMINI_MODEL`; the default is
`gemini-3.5-flash-lite`.

For the legacy Anthropic/Groq fallback chain, set:

```powershell
npx convex env set ANTHROPIC_API_KEY <key>
npx convex env set GROQ_API_KEY <key>
```

- Without a Gemini key, both set: Anthropic is used, and Groq covers it automatically if Anthropic
  is out of credit, rate-limited, or unreachable (401/402/429/5xx or a failed
  request). A refusal or an unparseable reply is a real answer, so it stops
  there rather than retrying elsewhere.
- Without a Gemini key, only `GROQ_API_KEY`: Groq is used directly. Get a free key at
  https://console.groq.com/keys. Defaults to `llama-3.3-70b-versatile`;
  override with `npx convex env set GROQ_MODEL <model>`.
- Neither: both features return clearly-labelled mock text instead of
  failing. The burnout **score** is rule-based and never depends on an LLM —
  only its narration does.

## 6. Code City visualization

The `/analytics/code-city` route currently uses a deterministic mock dataset
from [src/components/code-city/mockData.ts](src/components/code-city/mockData.ts).
To connect it to the real analytics API, keep the `CodeCityData` shape from
[types.ts](src/components/code-city/types.ts), replace the `useMemo` call to
`generateMockCodeCityData()` in `CodeCityPage.tsx` with a typed Convex query,
and pass the returned `CodeCityData` into `useCityLayout`. The visualization
is module-level by design: contributor names are context, not a developer
ranking.

### Code City team explorer

This project uses TanStack Start. Its server route `src/routes/api/team.ts` exposes
`GET /api/team`; it is deployed with the existing Vercel server, without a separate backend.
Set these **server-side** environment variables in `.env.local` for local development
and in Vercel Project Settings → Environment Variables for production, then redeploy:

```dotenv
GITHUB_REPO=Ye-Thihaa/DevHabit
# Optional: needed for private repositories or collaborator access
GITHUB_TOKEN=your_server_side_token
```

Never prefix the token with `VITE_`. A Convex environment variable alone does not
configure this Vercel endpoint. The five project builders are defined in
`src/components/code-city/team.json`; GitHub enriches only those configured identities
with collaborator/contributor metadata. Extra contributors and alternate accounts
cannot expand the builder roster. The server caches results for ten minutes;
GitHub rate limits, network errors, empty results, or an unset repo use
`src/components/code-city/team.json`. Edit that array with your real members'
`login`, `displayName`, `avatarUrl`, `profileUrl`, and `contributions`. The five
accounts were checked against the repository's collaborators on December 1, 2026.
Contribution counts there are snapshots, not live totals. Keep this
file limited to public information you want to show at the exhibition.

Member activity, shared-module trails, and celebrations are deterministic **Demo
data**, seeded by GitHub login. `TeamDataProvider` in `teamTypes.ts` is the swap
point: replace `seededTeamProvider` in `useTeam.ts`, keeping `loadMembers` and
`activityFor` typed. A production metrics endpoint can return each member's
`MemberWeek[]`; adapt those into `MemberActivity` instead of calling
`seededActivity`. Module IDs must match the city dataset. Remove the Demo data
labels only after all simulated metrics, links, and badge inputs are replaced.
Module sizes, coverage, and complexity still originate in the city's mock provider.

The exhibition starts with a compact horizontal builder strip above the scene.
It contains exactly five real builders: **Ye Thihaa** (`Ye-Thihaa`),
**Khant Lin Htoo** (`Khant919`), **Thin Thu Win Aung** (`thinthu`),
**Thuriya Ye Naing** (`theYE-8266-viren-Nai`), and **May Thu Zar Khin** (`M-T-K0`).
There is no demo-member provider or toggle. Activity is still seeded and clearly
marked Demo data. The seeded city represents 24 areas of **DevHabit**, including
its Convex services, routes, dashboard, and shared components. All activity remains
simulated; it is not an analysis of source-code quality.

Choose City, Galaxy, or Both worlds; select a roster name or 3D character to
highlight project parts. Drag to orbit and scroll or pinch to zoom, or use the
visible zoom/rotate buttons. The module picker provides keyboard access to every
building. Clicking a building takes camera priority even when a member is selected;
**Whole team** clears focus and restores the wide view. The table includes all weekly metrics. Project Explorer
celebrates touching four parts; Review Hero celebrates twelve reviews; Streak
Master celebrates a seven-day week. Badges appear only when their threshold is
crossed in forward playback, and do not imply quality or developer ranking.
Show mode starts a looping tour after twenty idle seconds; touch, mouse movement,
scroll, or keyboard input pauses it for another twenty seconds. Reduced motion
disables the tour, bobbing, pulsing, sparks, and confetti. Sound is disabled until
audio assets are deliberately integrated.

The lazy scene renders at most 24 members alphabetically (all remain available in
the roster), caps instanced streams at 384 particles per layer (96 in low detail),
and caps celebration bursts at 96 (24 in low detail). Force layout is computed in
bounded synchronous ticks and stops immediately; textures are disposed on unmount,
and declarative Three.js resources use R3F disposal. Low detail disables shadows
and lowers pixel ratio. For the school show, test at 1920×1080 on the actual laptop
and projector, check frame timing in browser performance tools during replay/tour,
and use low detail if needed. Hardware 60fps performance is not guaranteed by a build.

### Interactive playground, challenges, issues, and feed

Open **What-if playground** to vary reviewers (1–8), PR size (50–800 lines),
team size (1–24), and bug-fix focus. `simulation.ts` is a pure, typed educational
model: review wait varies with squared work per reviewer, larger PRs increase
cycle time and risk, and fix-focused time reduces risk while reserving delivery
capacity. Baseline cycle time and wait are derived from seeded complexity and
throughput from seeded weekly activity. These are **Simulation, not real
measurement**. The neutral settings reproduce the seeded baseline. In simulation,
building height shows relative throughput and color shows predicted bug density;
the comparison strip reports baseline and simulated averages. Reset restores the
seeded city. All values are bounded, but the formulas are not validated forecasts.

**Challenges** are team goals, not personal scores. Add a typed entry to
`challenges.ts` with a unique ID, adult/kid labels, hint, metric, direction, target,
and optional module name. `challengeProgress()` computes completion; add a test
showing the goal can be reached with available sliders. Completion IDs are stored
in `devhabit:city-challenges:v1` in localStorage after hydration; **Reset progress**
clears this browser's progress. Storage failures do not block play.

**Issue creation defaults to demo mode**. Select a building, read its deterministic
explanation, and choose Create issue (or Send a help note). Demo submits return a
fake issue number and do not contact GitHub. Only real team identities appear in
the assignee list; GitHub may still reject an unassignable contributor, in which
case use Unassigned. The form explicitly says the observations are simulated.

```dotenv
GITHUB_REPO=Ye-Thihaa/DevHabit
GITHUB_TOKEN=your_server_side_token
DEMO_ISSUES=true
```

For deliberately enabled live writes, set `DEMO_ISSUES=false`, provide a GitHub
token with Issues write permission, and set `ISSUE_WRITER_IDS` to a comma-separated
allowlist of **Convex user document IDs**. `VITE_CONVEX_URL` must identify the
deployment that owns those users. Obtain user IDs in the Convex dashboard; these
are not editable GitHub usernames. The app verifies the signed-in session with
that backend and checks the allowlist before using its GitHub token. Local demo
sign-ins do not authorize real writes. The form requires a separate checkbox
confirming the exact title/body/assignment before the live submit is enabled.
Keep the GitHub token, writer allowlist and issue-mode flag on the Vercel server,
not in client-prefixed variables. Restart locally or redeploy after changing them.
The server requires same-origin JSON, validates with Zod, restricts assignees,
and handles GitHub errors without returning the token. Live-write throttling and
request-ID deduplication are per warm server instance; for a public deployment,
use a shared rate-limit/idempotency store for cross-instance guarantees. A network
timeout can have an unknown outcome: check GitHub before retrying.

The **Activity feed** starts Paused. Demo mode emits seeded fictional activity
every 3–6 seconds using real team names and current module IDs. Live mode explicitly
reports that webhooks are not connected. `events.ts` defines the `EventSource`
interface; implement `GitHubWebhookEventSource.subscribe()` using same-origin SSE
or WebSockets backed by server-verified GitHub webhooks. Validate the webhook
signature, reject replayed delivery IDs, normalize to `CityEvent`, then remove the
simulated-event label for that source. Never put a GitHub token in a browser feed.
Subscriptions return cleanup functions; the feed retains twelve entries, renders
six, and the scene caps concurrent event effects at four (32 instanced particles,
or eight in low detail). Reduced motion disables particles, pulses, bounce,
confetti, tours, and animated camera travel while keeping textual feedback.

Use **Find an action** or Ctrl/Cmd+K to find modules, views, challenges, feed and
camera actions. Metric, date-range, timeline-week, speed, view, kid-label, detail,
selected member, and selected module live in the URL; **Share view** copies it. Simulation inputs,
live-writing confirmation, and completed goals are not shared in the URL. With
Show mode enabled, twenty idle seconds resume the tour and disable the playground
controls until mouse, touch, scroll or keyboard input returns control. Opening the
issue dialog suspends the tour.

### Walking citizens

The city starts with 28 generic neighbors plus one citizen for each displayed
team identity: the five configured project builders. They keep their
existing avatar color and a white chest badge. Citizens are stories and decoration, not performance
scores. Use **Citizens** in the scene toolbar to switch the crowd off, and
**Scene settings → Townspeople** to request 20–40 neighbors. More simulated
reviewers add buddy-check errands and busier simulated throughput raises crowd
density, capped at 40 generic neighbors. Low detail uses eight generic neighbors,
disables citizen shadows and name tags, and reduces celebration particles.

`pathfinding.ts` derives a street graph from the gaps between the existing grid's
rows and columns, adds checked door connections, a plaza, and four benches, and
uses deterministic A* routing. Every segment is tested against footprints
expanded by 0.18 world units. Door centers sit 0.26 units beyond the facade.
Visual sway stays within 0.012 units. Turns ease in place rather than cutting
corners. The current algorithm targets this grid layout; a future irregular
layout must still pass the door-connectivity and clearance tests.

`useCitizenSim.ts` holds positions, routes, queues, pauses, and bugs in refs.
`Citizens.tsx` advances the whole crowd in one `useFrame` loop, clamping large
frame gaps, and writes shared instances through `CitizenMesh`. Idle citizens
visit project parts, the plaza, and benches; nearby neighbors pause to chat.
The walk cycle follows distance traveled. Distant citizens keep a simplified
pose, and very distant body parts are hidden. React updates selected story text
at most twice per second when it changes, rather than updating walking positions.

Feed merge events send the matching member carrying a box to that module;
review events send them on buddy checks; fix events send them to help a demo bug.
At arrival the building pulses and the citizen hops. Up to four pink demo bugs
appear at current hotspot doors; nearby citizens pause and look, and real team
citizens receive repair errands. A bug disappears only when a repair reaches its
door. These are theatrical bugs, not detected or verified source defects.
Task queues retain at most three pending errands per citizen, prioritizing fixes;
event IDs are deduplicated in a bounded 128-entry set. Shared challenges and
earned badges make the crowd cheer with one capped confetti pool. Issues remain
requests, not proof of a successful fix.

Tap a citizen, use **Citizens → Choose a builder or neighbor**, or select a member
in the existing roster to follow them and read their destination card. Tap again,
press Esc, drag the camera, or choose Whole team to release the follow camera.
**Follow cam** gives a 5.5-second neighbor ride; **Scene settings → Follow cam
during Show Mode** includes rides in the idle tour. Galaxy view retains the team
planets; walking citizens render in City and Both worlds views.

The expandable **Citizens** section below the timeline lets visitors add up to ten
temporary names with a color and optional hat. Names are normalized, stripped of
markup delimiters/control characters, limited to 24 characters, and rendered as
plain text. Visitor data stays in this tab's memory: no API, storage, or external
avatar lookup is used. Reloading clears the visitors.

To add visual variants, extend `CITIZEN_COLORS` and the color choices in
`CitizenCard.tsx`, or adjust the primitive transforms in `Citizens.tsx`; reuse the
shared geometries/materials in `CitizenMesh.tsx`. Definitions live in
`citizenBehaviors.ts`. Keep `MAX_CITIZENS` at 80 or lower unless profiling shows
headroom. Pools allocate fixed slots (80 citizens, four bugs, 128 confetti pieces;
32 confetti pieces in low detail), and dispose shared resources on unmount.
Reduced motion keeps citizens still and suppresses walk cycles, bobbing, blinks,
waves, hops and confetti; follow selections jump instantly, and automatic rides
are disabled. The story card and event feed remain readable. Verify frame timing
on the actual exhibition laptop/projector; automated checks do not guarantee
hardware-specific 60fps.

## 7. WakaTime sync (per-user, no setup needed here)

WakaTime time-tracking is opt-in per user, not an env var: once signed in,
each user pastes a personal OAuth access token (from
https://wakatime.com/oauth) into the "WakaTime ingestion" card on the
dashboard. WakaTime editor API keys are write-only and are not valid for this
app integration.

## 8. Load a complete demo dataset (development only)

To populate every dashboard area without connecting real GitHub, WakaTime, or
LeetCode accounts, enable seeding on the dev deployment:

```bash
npx convex env set ALLOW_SEED_DATA true
```

Start the app, sign in, open the dashboard, and click **Generate complete demo
(90d)** in the Data quality card. This creates clearly-labelled generated
daily logs, GitHub activity, WakaTime activity, LeetCode snapshots, repository
profile data, burnout history, ingestion history, and a demo team. Real rows
are never overwritten.

The generated data is for demonstrations and testing only. Do not enable
`ALLOW_SEED_DATA` on a production deployment.

## 9. Run the app

With `npx convex dev` still running in one terminal, start the frontend in
another:

```bash
npm run dev
```

The app runs at http://localhost:8080. Sign in with GitHub, then use the
dashboard cards to sync GitHub/WakaTime data and log daily entries.

## Other scripts

```bash
npm run build     # production build
npm run lint       # eslint
npm run format     # prettier --write .
```

## Deploying to Vercel

The app is SSR, not a static SPA — Nitro builds a server function and Vercel
runs it. `npm run build` emits `.vercel/output` (Build Output API v3), which
Vercel deploys directly.

### Why there are no rewrites in `vercel.json`

The usual `{"rewrites": [{"source": "/(.*)", "destination": "/index.html"}]}`
is the fix for a **static SPA**, where refreshing `/dashboard` asks the CDN
for a file that doesn't exist and gets a 404. That does not apply here.
Nitro already generates this catch-all in `.vercel/output/config.json`:

```json
{ "src": "/(.*)", "dest": "/__server" }
```

Every URL — including a hard refresh on `/dashboard?view=analytics` — is
handled by the server function. Adding SPA rewrites on top would shadow that
route and break SSR, so [vercel.json](vercel.json) only pins the build and
install commands.

### 1. Point Convex at production

Deploy your Convex functions to a production deployment and note its URL:

```bash
npx convex deploy
```

Set the server-side secrets on that **production** deployment (they are per
deployment, so the dev ones do not carry over):

```bash
npx convex env set --prod AUTH_GITHUB_ID <client-id>
```

Repeat for `AUTH_GITHUB_SECRET`, `GITHUB_TOKEN`, and whichever of
`ANTHROPIC_API_KEY` / `GROQ_API_KEY` you use.

### 2. Create the Vercel project

```bash
npx vercel link
```

Vercel reads `vercel.json`, so the build and install commands are already
set. Leave the output directory blank — the Build Output API takes over.

### 3. Set the frontend environment variable

The browser bundle needs your **production** Convex URL. In the Vercel
dashboard (Settings → Environment Variables) or via the CLI:

```bash
npx vercel env add VITE_CONVEX_URL production
```

Paste the `https://<your-prod-deployment>.convex.cloud` URL that
`npx convex deploy` printed.

### 4. Update the OAuth callback and site URL

GitHub OAuth is registered against a specific callback. After the first
deploy gives you a domain:

1. In your GitHub OAuth App, set the Homepage URL to your Vercel domain and
   the callback URL to
   `https://<your-prod-deployment>.convex.site/api/auth/callback/github`.
2. Point Convex at the deployed frontend so post-login redirects land there:

```bash
npx convex env set --prod SITE_URL https://<your-app>.vercel.app
```

Skipping this step is the usual cause of a login that succeeds and then
bounces back to `localhost:8080`.

### 5. Deploy

```bash
npx vercel --prod
```

Pushing to the branch connected in the Vercel dashboard deploys
automatically after that.

### Deploying somewhere else

The Nitro preset is read from `NITRO_PRESET` and falls back to `vercel`
([vite.config.ts](vite.config.ts)). To build for another host, set it —
`NITRO_PRESET=cloudflare npm run build`, `netlify`, `node-server`, etc.

## Project structure

- `convex/` — schema, queries/mutations/actions, split by data provenance
  (self-reported vs. measured vs. sync audit — see the comment atop
  [convex/schema.js](convex/schema.js))
- `src/routes/` — TanStack Router pages (`login`, `dashboard`, `log`)
- `src/components/dashboard/` — one card per dashboard feature

See [CLAUDE.md](CLAUDE.md) for branching rules and
[PROGRESS_REPORT.md](PROGRESS_REPORT.md) for current project status.
