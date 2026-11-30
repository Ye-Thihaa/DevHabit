# DevHabit: a demonstration for first-year students

Use this as speaker notes, a live-demo checklist, and an outline for slides. The main presentation takes about 15 minutes; allow another five minutes for questions. No programming knowledge is required.

## 1. The message to remember

> DevHabit helps a software team see its working habits, understand changes over time, and explore its project as an interactive city.

Use a group assignment as the running example. Your audience already understands dividing work, checking each other's contributions, deadlines, and needing rest. Introduce the software vocabulary only after that example.

Be clear at the beginning: the five builders are real project members; Code City's activity, buildings' metrics, stories, and celebrations use generated demonstration data. The demonstration shows how the system works, rather than proving what each person actually did.

## 2. Meet the five builders

Introduce these names without assigning roles that have not been confirmed:

| Builder           | GitHub account       |
| ----------------- | -------------------- |
| Ye Thihaa         | Ye-Thihaa            |
| Khant Lin Htoo    | Khant919             |
| Thin Thu Win Aung | thinthu              |
| Thuriya Ye Naing  | theYE-8266-viren-Nai |
| May Thu Zar Khin  | M-T-K0               |

The builder roster contains these five people. The generic neighbors and temporary visitors walking in the city are decorative characters; they are not extra project members. There is no demo-member switch.

## 3. Prepare before the audience arrives

### Choose the version you will show

- Use a deployment that contains the latest commit, or run the updated local checkout. Pushing a feature branch does not necessarily update the production website.
- If using Vercel, check that its successful deployment points to the commit you intend to present. Open that deployment's URL and confirm the five names before the show.
- Keep the current working branch for this demonstration: `codex/complete-demo-seeding-wakatime-oauth`.
- Run the rehearsal on the actual laptop and projector. Plug in power, close heavy applications, disable notifications, and enlarge browser text if necessary.

### Local startup for an already configured checkout

Open the project folder in your editor. In one terminal:

```powershell
cd I:\DevHabit
npm ci
npx convex dev
```

Leave Convex running. Open a second terminal:

```powershell
cd I:\DevHabit
npm run dev
```

Open `http://localhost:8080`. If that port is occupied, use the address printed by the frontend terminal. Sign in before the presentation. A new machine still needs the Convex and GitHub login setup documented in the main README; the startup commands do not create all credentials automatically.

### Prepare data and tabs

1. Open **Overview**, **Analytics**, and **Code City** in separate tabs. Their paths are `/dashboard`, `/dashboard?view=analytics`, and `/analytics/code-city`.
2. Check the ordinary dashboard has enough history for charts. On a development Convex deployment, enable sample-data tools with `npx convex env set ALLOW_SEED_DATA true`, then go to **Analytics → Data quality → Generate complete demo** (or **Generate complete demo (90d)**). Use this development workflow before the show; it is separate from Code City's built-in sample data.
3. Code City's generated dataset loads automatically. It does not require pressing the dashboard's seed button or entering a Gemini key.
4. In Code City, choose **City**, enable **Kid-friendly labels**, and leave **Show mode** off while speaking. Keep the activity **Feed** paused until its part of the demonstration.
5. In **Scene settings**, choose **Building height → Lines changed** and **Building color → Bug density**. The color explanation in this guide assumes bug density is selected.
6. Keep the simulation disabled at the beginning. Use **Reset to seeded data** after any rehearsal experiment. Use **Whole team** to clear camera focus.
7. If you want a fresh challenge celebration, use **Challenges → Reset progress** before presenting. Challenge completion is remembered in this browser. Visitor characters disappear on a page reload.
8. Test one camera move, one builder selection, one building selection, and **Follow cam**. Use **Low detail** if the scene feels slow. The app respects the device's reduced-motion preference, which disables walking and several animations.
9. Keep issue creation in demo mode (`DEMO_ISSUES=true` on the local/Vercel server, followed by restart/redeploy). Before submitting anything, the dialog must say **Demo mode: no GitHub issue will be created**. Otherwise, show the form and close it.
10. Take screenshots of a working dashboard and city as a fallback. Keep credentials and environment settings off the projector.

Do not depend on live account setup, fresh third-party syncs, or an AI response during the main talk. Those depend on network access, credentials, and available service capacity.

## 4. The 15-minute live presentation

### 0:00–1:30 — Start with a familiar problem

**Show:** the Overview page, without explaining every card.

**Say:**

> Imagine five friends building a project together. They are working hard, but they still have questions: What changed this week? Which part needs attention? Are people getting enough rest? Is work waiting for someone to check it?
>
> DevHabit brings information about those working habits into one place. Think of it as a project diary with a dashboard and an interactive map.
>
> Some screens can use connected account data. Today's city uses sample activity so we can demonstrate every feature reliably. The people you see are our real five builders.

**Ask:** “When you do a group assignment, what is harder: doing your part, or knowing how everyone's parts fit together?” Take one short answer.

### 1:30–3:00 — Explain the dashboard

**Do:** point to coding hours, commits, average sleep, and days logged. Open **Daily log** briefly, then return without submitting invented personal information.

**Say:**

> This is the summary. A commit is a saved checkpoint in a project's history. Coding time can come from a time-tracking service. Sleep and how a day felt come from what the person enters themselves.
>
> We keep those sources separate. A computer can count saved checkpoints, but it cannot know how rested someone feels unless they tell us.
>
> A bigger number does not automatically mean better work. One small change can solve an important problem.

**Point out:** generated data is labeled. Explain a risk card as a prompt to check working habits, not a diagnosis or a judgment about a person.

### 3:00–4:00 — Show a pattern over time

**Do:** open **Analytics**, use the **90d** range, and show **Trends** and **Data quality**. Pick one visible trend without claiming a specific result before checking it.

**Say:**

> One day is only a snapshot. A chart lets us see a longer story. Data quality tells us whether the story has missing pages and where each number came from.
>
> If two things rise together, that is a clue to investigate. It does not prove one caused the other. For example, a deadline might affect both sleep and working hours.

Skip detailed statistical formulas for this audience.

### 4:00–6:30 — Turn the project into a city

**Do:** open **Code City**. Introduce the five names in the compact **Builders 5** strip. Drag gently to rotate; zoom once. Select a building using **Inspect a project part…** if clicking is awkward.

**Say:**

> A software project has different parts, just as a school has classrooms, a library, and an office. Here, each building stands for one part of DevHabit. For example, the sign-in part helps people enter the app, and the dashboard part shows information.
>
> With our current settings, a wider building represents more files, and a taller building represents more lines changed. The bug-density color scale shows the sample concentration of problems. Read the legend rather than guessing from the color.
>
> Tall does not mean best, and a warm color is not a blame label. They help us decide where to look more closely.

**Do:** hover to show a tooltip, then open a building's details and point to its chart and exact values.

**Say:** “The city gives us an overview. The table gives us the exact numbers, because perspective can make shapes misleading.”

Mention the city represents 24 parts of DevHabit and that these values are generated examples, not measured code-quality findings.

### 6:30–8:30 — Meet the people and bring the streets to life

**Do:** click a builder's name. Show their real profile button and the clearly labeled sample activity panel. Click **Whole team**, then choose **Follow cam**. If useful, use **Citizens → Choose a builder or neighbor** instead of picking a small character.

**Say:**

> These are the five people behind this project. Their names and profiles are real. Their activity in this exhibition is a sample story, not an assessment of their ability.
>
> Each builder has a citizen. Other neighbors make the streets feel alive. A citizen can carry a delivery to a project part, do a buddy check, or visit a little problem creature.

**Do:** scroll to **What's happening** (or **Activity feed**) and select **Feed → Demo**. Wait for a story; events are generated every three to six seconds. Return to the city and follow a named builder if convenient. Do not promise an exact event order or immediate arrival.

**Say:** “These stories connect an event to a place. A delivery means an update arrived; a buddy check means someone reviewed it. The little bugs are theatrical examples, not bugs we detected in the source code.”

Release follow with **Esc** or **Whole team**. Pause the feed if it distracts from the next step.

### 8:30–11:30 — Let the audience make a decision

**Do:** open **What-if playground** and enable **Try a different way of working** (or **Enable simulation**). Keep hypothetical **Team size = 5** for the first comparison. Start with **Buddy checkers = 2**, **Size of each idea = 200**, and **Time spent fixing problems = 0%**.

**Say:**

> Imagine five people sending homework to two people who check it. What do you think happens if the work gets much larger, but the number of checkers stays the same?

**Do:** increase idea size to **800**. Point to the before/after waiting-time comparison. Then reduce idea size to **100** and increase buddy checkers to **4**.

**Say:**

> In this teaching model, smaller batches and more checking capacity shorten the queue. Now let's spend more time fixing existing problems.

**Do:** raise fixing time to **50%**. Explain the change in problem density and delivery capacity. During simulation, building height changes meaning to relative throughput and color shows predicted bug density; point to the on-screen simulation legend.

**Say:**

> There is a tradeoff: time spent improving existing work leaves less time for new deliveries. These sliders are a classroom experiment with simple rules. They do not change our repository or predict exactly what our real team will do.

Clarify that the **Team size** slider changes a hypothetical scenario; it does not add actual builders to the five-person roster. Use **Reset to seeded data** afterward.

### 11:30–13:00 — Try a shared challenge or visitor

Choose one activity so the demo stays on time.

**Option A: shared challenge.** Open **Challenges**, choose the waiting-room/review-wait challenge, and ask the audience to suggest smaller ideas or more buddy checkers. Try **Team size = 5**, **Buddy checkers = 8**, **Idea size = 50**. Read the actual progress rather than guaranteeing a particular timing. A completion celebrates the whole team; it does not rank individuals.

**Option B: visitor.** Open **Citizens** below the replay slider, enter a short visitor name, choose a color and hat, and add the character. Say: “This visitor stays in this tab for our session. They are not added to the real project team.” You can add up to ten temporary visitors; reloading clears them.

### 13:00–14:00 — Show time travel and a second view

**Do:** disable the simulation, return to **Whole team**, and move **Replay week** to an earlier week. In **Scene settings**, press **Play** at **1×**, then pause. Switch briefly to **Galaxy**, then back to **City**.

**Say:**

> Replay lets us see changes across weeks instead of only the latest picture. In the galaxy, planets represent teammates and trails connect shared project parts. It is another way of showing connections, not a leaderboard.

### 14:00–15:00 — Close with the purpose

**Say:**

> DevHabit makes a complicated project easier to discuss. The dashboard explains habits, the city shows project parts, and the playground helps us ask better questions about teamwork.
>
> The goal is to help a team understand its work and support each other. It is not to decide who is the best programmer.
>
> If you built a city for your own group assignment, what would its buildings represent?

Take questions. If the audience stays at the booth, enable **Show mode** after your explanation; its tour begins after about twenty seconds without interaction. Moving the mouse, touching, scrolling, or pressing a key pauses the tour. The experience currently has no installed sound effects.

## 5. Optional features for a longer session

| Feature              | What to do                                                                                                                             | Plain-language explanation                                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Help note / issue    | Select a building and open **Send a help note** or **Create issue**. Show the preview; submit only when the dialog confirms demo mode. | A shared to-do note describing something that needs attention. A demo submission does not repair software or create a real GitHub issue. |
| Weekly AI summary    | Open **Overview → Weekly AI summary**. Use a rehearsed, working result if available.                                                   | An assistant turns existing information into a readable summary. Its text can be wrong and needs human review.                           |
| Commit message coach | Show its card under **Sync** only if pretested.                                                                                        | It helps explain saved changes more clearly; it is not inspecting the actual code to grade its quality.                                  |
| Share view           | Press **Share view** and open the copied link.                                                                                         | Shares camera-related focus and filter selections. It does not transfer visitor characters, completed challenges, or playground inputs.  |
| Find an action       | Press **Ctrl+K** on Windows or **Cmd+K** on macOS.                                                                                     | A quick way to find a project part or command without hunting through controls.                                                          |

Do not select **Feed → Live** as a live-event demonstration: the current webhook feed is not connected, and the app says so. The ordinary GitHub data-sync features are separate from that feed.

## 6. Eight-slide outline

Keep each slide to one image and two or three short lines. Put the longer script in speaker notes.

| Slide                           | Text on screen                                                                        | Suggested visual / action                               |
| ------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1. DevHabit                     | Understand our work. Explore our project. Learn together.                             | A clean screenshot of Code City.                        |
| 2. The group-project problem    | What changed? What needs attention? Are our habits sustainable?                       | A simple five-person group-assignment sketch.           |
| 3. Our five builders            | Ye Thihaa; Khant Lin Htoo; Thin Thu Win Aung; Thuriya Ye Naing; May Thu Zar Khin.     | The app's five-builder strip; use confirmed roles only. |
| 4. A diary and a dashboard      | Saved changes + tracked time + daily logs. Sources stay visible.                      | Overview screenshot with three areas highlighted.       |
| 5. A project becomes a city     | Buildings = project parts. Size and color = selected metrics. Tables = exact numbers. | City screenshot with legend visible.                    |
| 6. Teamwork comes alive         | Real builder identities. Sample stories. Citizens show events.                        | A followed citizen and its destination card.            |
| 7. What if we work differently? | Smaller batches? More buddy checks? More time fixing problems?                        | Playground before/after comparison.                     |
| 8. What we learned              | Patterns start conversations. Sample data is labeled. People are not scores.          | Whole-team view and a question for the audience.        |

## 7. A small vocabulary card

| Term              | Explain it this way                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------- |
| Repository / repo | The shared project folder with a history of changes.                                      |
| Module            | One project part with a particular job, such as signing in.                               |
| File              | One document containing instructions or information for the app.                          |
| Commit            | A saved checkpoint in the project's history, not every press of Save.                     |
| Pull request / PR | A proposed change that teammates can inspect before combining it with the shared project. |
| Review            | A buddy check before a change is accepted.                                                |
| Bug               | A problem that makes software behave differently from what was intended.                  |
| Test coverage     | How much of the code is exercised by automated checks. It does not guarantee correctness. |
| Complexity        | A measure of how complicated a project part is to follow; not a score for its author.     |
| Throughput        | How much work is completed in a period of time.                                           |
| Cycle time        | How long a piece of work takes to move through the process.                               |
| API               | A way for two software services to exchange information.                                  |
| Seeded data       | Prepared sample records that help us demonstrate and test the system.                     |
| Simulation        | A what-if experiment that follows simplified rules.                                       |

## 8. Likely questions and honest answers

**Is all of this real data?**
The five identities are real. Code City's metrics, stories, badges, and playground are generated or simulated. The ordinary dashboard can combine connected-service records, personal logs, and labeled seed records. Point to the source labels for the screen being shown.

**Does the tallest building belong to the best programmer?**
No. Buildings represent project parts. Height follows the selected metric, not a person's ability. More changed lines can mean many different things.

**Can the app tell whether someone is burned out?**
It shows a rule-based risk indicator from available habits and activity. That is a reason to check in, not a medical diagnosis.

**Does moving a slider change our real project?**
No. It changes the educational simulation. It does not edit code, add real employees, or create real activity.

**Do the little citizens actually fix bugs?**
No. Their deliveries and repairs are visual stories. Real fixes require people to investigate, change, and test the software.

**Why use 3D when a table is simpler?**
The city helps visitors notice patterns and connections. The chart and table remain available for precise reading and accessibility.

**Where does the information come from?**
GitHub provides project history, WakaTime can provide tracked coding time, and people enter their daily habits. Code City currently uses its separate sample-data provider.

**How was it built?**
React with TanStack Start provides the interface, Convex handles backend data and sign-in, Three.js/React Three Fiber draw the city, and Vercel hosts the web application. It is not a Next.js application. Explain these names only if someone asks.

## 9. Recovery plan and a five-minute version

| If this happens                 | Keep the presentation moving                                                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Production still shows old UI   | Check the deployed branch and commit before the show; use the verified deployment or updated local app. A refresh cannot deploy missing code. |
| Dashboard has no history        | Use the prepared development dataset or screenshots. Code City's sample dataset is separate.                                                  |
| GitHub login or sync fails      | Use the already signed-in rehearsal session. Avoid debugging credentials on the projector; move to the city or prepared screenshots.          |
| AI request fails                | Skip it. The city, playground, and core explanation do not require AI generation.                                                             |
| City feels slow                 | Enable **Low detail**, reduce extra tabs, or turn **Citizens** off. Keep charts and exact tables available.                                   |
| Citizens stand still            | Check whether reduced motion is enabled. Explain the accessibility option; use the story card and feed.                                       |
| Camera gets awkward             | Press **Esc**, then **Whole team** or **Reset camera**. Use the module picker instead of clicking tiny targets.                               |
| Playground controls pause       | Turn **Show mode** off or interact to pause the idle tour.                                                                                    |
| No live stories appear          | Choose **Feed → Demo** and wait a few seconds. Live webhooks are not connected.                                                               |
| A challenge is already complete | Use **Reset progress** before restarting it.                                                                                                  |

If time is cut to five minutes: spend one minute on the group-project problem, one on the dashboard, two on the city and a citizen, and one on a single playground change. Skip AI, issue creation, advanced statistics, and the galaxy. End with: “What would your group assignment look like as a city?”

## 10. Pocket checklist

- [ ] Correct deployment/commit or updated local app; all five builder names verified.
- [ ] Signed in; dashboard sample history ready; no credential dialogs on screen.
- [ ] City view; kid-friendly labels on; height = lines changed; color = bug density.
- [ ] Whole-team camera; simulation reset; feed paused; Show mode off.
- [ ] Low detail tested on the projector; screenshots available.
- [ ] Challenge progress reset if demonstrating a first-time celebration.
- [ ] Issue dialog confirmed as demo before any sample submission.
- [ ] Explain real identities versus generated activity at the start.
- [ ] Ask the audience to predict one slider result.
- [ ] Finish with understanding and teamwork, without ranking people.
