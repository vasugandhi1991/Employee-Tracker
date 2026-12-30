# SparkupReach Worktrack: handover

Written 30 December 2026. This describes the project as it stood that day.

## Read this first

- The app is a **working prototype**. It has no login and no server, and it saves only to the browser's localStorage. All hours and outputs on screen are invented.
- The **Google Sheet database is built, but the app does not read or write it yet**. Connecting the two is the main work left.
- **Repo access is not enough to deploy.** Vercel blocks a deployment when the commit author is not allowed to deploy the project. Ask the owner to add you to the Vercel team.
- When last checked, **anyone with the link could edit the database sheet**, including access levels. It must be restricted before login or real data goes in.

## What it does

SparkupReach's directors want to see what each employee puts in and what comes out:

- **Input** is hours spent on each task.
- **Output** is tangible work done, such as "Creators hunted: 6" or "AI reels: 2".

Both are recorded per employee, project and task, and compared with targets.

**Employee view**
- **Log my day**, in two steps. Input: hours per task, lunch and day type (Working, Leave, Holiday). Output: a quantity box for each usual output, a dropdown to add another, and a note.
- A new output name joins the department's shared list.
- Employees can add, edit and remove their own tasks, but not set targets.
- Today and yesterday can be edited. Older days are locked until an admin unlocks them.
- **Monthly summary**: target and spent hours, and output, for each task.

**Admin view**
- **Performance**: filters for department, period, project, work and output; target against achieved; team totals; a day-by-day grid; CSV download.
- **Daily**: everyone's entry for one date, with editing and unlocking.
- **Working hours**: expected hours for each weekday and target hours per task, from a start date. Earlier dates keep their old targets.

The departments are Pidilite, Design and Tech. Each sees only its own projects and outputs.

## Architecture

### Today

Next.js 16.5.3 (App Router, Turbopack), React 19.3.1, TypeScript and Tailwind 4.3.3. There is one static page, with everything running in the browser. There are no API routes, server code or environment variables in use.

```
app/page.tsx -> components/App.tsx   state, localStorage, Admin/Employee switch
                 |- Director.tsx      admin tabs, Daily, edit-day dialog
                 |   |- Performance.tsx    filters, person detail, CSV
                 |   |   `- TeamOverview.tsx    team totals, cards, day grid
                 |   `- WorkingHours.tsx   schedules and task targets
                 `- EmployeeView.tsx
                     |- EntryForm.tsx      input and output steps (admin dialog uses it too)
                     |   `- TaskDialog.tsx
                     `- MonthSummary.tsx
lib/data.ts        types, all calculations, invented seed data
lib/data.test.ts   15 tests for the calculations
components/ui.tsx  shared pieces: Banner, Nav, Chip, ProjectTag, Avatar
app/globals.css    the Flame Pro design: colours and component classes
scripts/walk.mjs   screenshots every screen and reports page errors
docs/design-options/   screenshots of the designs that were considered
```

State is one `State` object, stored under the localStorage key `worktrack-prototype-v8`. Change the key when the shape changes. Its maps use joined keys: `time` and `out` use `employee|date|task`, and `days` uses `employee|date`.

`?view=employee` opens the employee view directly.

### The database

[Employee Database-SR](https://docs.google.com/spreadsheets/d/1cHMv81WMZDXy4j3qXKc_VjJPEJ5VRpUlZyCEsvZANrI/edit) has 15 tabs. Its Guide tab explains each one.

| Tab | Holds | In the app's `State` |
|---|---|---|
| Employees | People, Gmail, manager, access level | `employees` (the app has no Gmail, manager or access level) |
| Departments, Projects | 3 departments, 7 projects | `depts`, `projects` |
| Outputs | 79 outputs with type and brand | `outputs` (names only) |
| Tasks, Task Outputs | 51 tasks, 129 task-output links | `activities` and their `metrics` |
| Task Targets | Hours on a full day, from a start date | `activities.target`, `schedules.split` |
| Working Hours | Mon to Sun hours, from a start date | `schedules.week` |
| Day Status | One row per person and day | `days` |
| Time Log, Output Log | Input and output entries | `time`, `out` |
| Change Log | Corrections, with before and after | `days.edits` |
| Settings | Lunch, edit window, behind-target share and more | Hardcoded in the app |
| Checks | Formulas that find gaps and wrong IDs | None |

Day Status, Time Log, Output Log and Change Log contain headers only.

The app and the sheet do not use the same IDs, so a mapping or a switch to the sheet's IDs is needed:

- **Tasks:** `a1` in the app, `piyush-01` in the sheet.
- **Departments:** `pidilite` in the app, `PIDILITE` in the sheet.
- **Outputs:** stored by name in the app, by ID (`P01`, `D01`) in the sheet.
- **Targets:** one schedule holds both week and split in the app; the sheet has two tabs, each with its own start dates.

### Planned

Browser -> Next.js server on Vercel -> Google Sheets API through a service account. Google sign-in identifies the person by Gmail, the server finds them in Employees, and every read and write is checked against their place in the hierarchy. The browser should never talk to the sheet directly.

## Run it

Needs Node.js 22.18 or newer.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. No environment variables are needed today. "Reset sample data" in the top strip restores the invented data.

## Test it

```bash
npm run build
npx tsc --noEmit
node --test lib/data.test.ts
```

Run the build first in a new clone: it generates `next-env.d.ts`, which is not in git.

To check every screen, start the app, then run this in another terminal. It needs macOS with Google Chrome:

```bash
node scripts/walk.mjs http://localhost:3000 /tmp/worktrack-shots
```

It prints page errors and sideways overflow, and tries to save an entry. The browser it opens is separate from yours.

There is no linting setup, no component test and no CI.

## Deploy it

- Live site: https://employee-tracker-rust.vercel.app (public address, by choice)
- Vercel team `sparkupreach`, project `employee-tracker`, Node.js 26.x
- GitHub is **not** connected to Vercel. Pushing does not deploy.

```bash
npm i -g vercel
vercel login
vercel link --scope sparkupreach --project employee-tracker
vercel deploy --prod --scope sparkupreach
```

If a deployment shows **Blocked**, the commit author does not have permission to deploy. This happened once. You need Vercel access and commits made with an email linked to your account.

To roll back, use `vercel rollback <deployment-url> --scope sparkupreach`. The deployment before the current one is `employee-tracker-20g5msy7n-sparkupreach.vercel.app`.

## Current status

| Part | State |
|---|---|
| Employee and admin screens | Done as a prototype |
| Flame Pro design | Done and live |
| Database sheet | Built; Pidilite and Design filled in |
| Login and access levels | Not started |
| App connected to the sheet | Not started |
| Pilot with real people | Not started |
| Phone layout | Not checked; set aside on purpose |

On 30 December 2026 the type check, build and all 15 tests passed, and the live site responded. The app code has not changed since that live deployment.

## Unfinished work

The agreed order is:

1. **Login by hierarchy.** Google sign-in; managers see everyone below them; checks done on the server.
2. **Move the app's data into the sheet.** Replace localStorage and the seed data.
3. **Pilot with 3 to 5 employees.**

**Needed from the owner before login**
- Restrict the sheet's sharing.
- Create a Google Cloud project with the Sheets API, a sign-in client and a service account, and share the sheet with the service account as an editor.

**Gaps in the database**
- Nitish: Gmail, full name and designation. Login cannot work for them without the Gmail.
- Tech (Mukul, Aman, Nadish): projects, tasks, working hours and usual outputs. The Checks tab flags these.

**Questions the owner has not answered**
- Can managers edit their team's hours and targets? Settings says No for now; that is an assumption.
- Do managers and founders log their own hours?
- Should Karan's Tech work, about 2 hours a day, have a target?
- Is Nikhil's Vylo target 2 or 18 hours a week? 2 is used.
- Should Nitish's MS work have a target? The design sheet lists 11 hours, but its 52-hour total leaves them out. None is set.
- The design sheet's Work Bifurcation tab gives different daily hours from the individual worktracks. The worktracks are used.
- Nikhil's shoot and travel, and Rohan's carousels and miscellaneous, have no target.
- Tracking is assumed to start on 1 January 2027.

**Useful, not agreed:** connecting GitHub to Vercel for automatic deployments.

## Key decisions and why

| Decision | Why |
|---|---|
| Google Sheets as the database | The owner asked for it. The team already works in Sheets. |
| Custom web app | The owner chose it over other tools, for a team of 11 to 30. |
| Google sign-in | Every employee has a Gmail. |
| Hours and quantities, not only a written summary | Output can then be added up and compared with hours. |
| Outputs shown as a list of boxes, with a dropdown to add more | The owner tried other versions and asked for this one back. |
| Lunch is never counted as work | It is recorded apart, 0.75 hours by default. |
| Targets have a start date | Changing one does not rewrite past months. |
| Tasks and people are marked removed, not deleted | Past entries point to them. |
| A task's project is fixed once it has hours | Moving it would move past hours too. |
| "Behind" means under 90% of target | Small differences are not flagged. |
| Flame Pro is the only design | The owner chose it after comparing options. The others are in commit `6285dda` and `docs/design-options/`. |
| Laptop first | The owner asked to skip phones for now. |
| Logs in the sheet copy names as well as IDs | People can read them; the app should rely on the IDs. |

## Known bugs and limits

**Limits of the prototype**
- Anyone can switch between Admin and Employee. Locks and department limits exist only in the browser.
- Each browser has its own data. Clearing it loses everything.
- The Tech person, "Sample Client" and "Sample Product" are placeholders and are not in the database. The Pidilite targets in the app are split using Sample Client; the database has the real totals.

**Bugs, found by reading the code and not yet reproduced**
- Adding or removing an output on the Output step is saved at once, even if the person leaves without saving the day.
- A department with no employees will probably crash the employee view and Working hours, which assume a first person exists. This matters once real data is loaded.
- "Today" is set when the page loads. A page left open past midnight keeps the old date until it is refreshed.
- Correction notes say "Admin", not which admin. They need the real name once login exists.
- Brand names are hardcoded in `BRANDS` in `lib/data.ts`. A new brand's outputs will not group by type. The sheet has Type and Brand columns that should replace this.

**To plan for when using Sheets**
- Two people saving at once can overwrite each other. Write by Entry ID and Day ID, not by row number.
- The Sheets API has usage limits, so read in batches and cache.

## External services

| Service | Used for | Now |
|---|---|---|
| GitHub, `vasugandhi1991/Employee-Tracker` (private) | Code | In use |
| Vercel, team `sparkupreach` | Hosting | In use |
| Google Sheets | Database | Built, not connected |
| Google Fonts (Outfit) | Font, downloaded during the build | In use |
| Google Cloud: Sheets API, sign-in client, service account | Login and data | Not set up |

## Environment variables

**The code reads none today, and none are set in Vercel.** `vercel link` or `vercel env pull` may create a local `.env.local` containing `VERCEL_OIDC_TOKEN`. It is personal and temporary, and is ignored by git.

These names are **suggestions** for the next phase. Adjust them to the login library you choose; no library has been chosen.

| Suggested name | For |
|---|---|
| `AUTH_SECRET` | Signing login sessions |
| `AUTH_GOOGLE_ID` | Google sign-in client ID |
| `AUTH_GOOGLE_SECRET` | Google sign-in client secret |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | The account that reads and writes the sheet |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Its key |
| `GOOGLE_SHEET_ID` | The database sheet's ID |

Put values in Vercel's environment settings and a local `.env.local`. Never put them in git, the sheet or a chat.

## Notes carried over from Claude

Claude's saved memory for this project was empty. These notes come from the working session instead.

**How the owner likes to work**
- Build it together, in phases, checking in before each one.
- Do not overwrite an approved design. Make a separate version to compare.
- Keep existing features when changing a screen: every Performance filter, team totals, editing of target and logged hours, and custom outputs.
- Interface: neat and easy to read, light orange from the logo and no pink in the admin view, a little more colour in the employee view.

**Source sheets for the tasks and targets. Read them, do not edit them.**
- [Pidilite team worktrack](https://docs.google.com/spreadsheets/d/1KIcGNI_6DVIrdcX8J74l6Mck0_bf1cyaBLsz2y6cUBc/edit): the "Team Responsibility" tab has daily hours.
- [Design team worktracks](https://docs.google.com/spreadsheets/d/1xL0S9eDw7elpjfKn6Vx1PKXQ5ZZFOfprUACBs7qmk8A/edit): weekly hours, divided by a 6-day week to get daily targets.

**Database details**
- "Reports to" holds a first name. Manager ID is a formula that finds the one employee whose name starts with it, and shows "Check name" if none or several match.
- That formula is filled down to row 60 of Employees. Copy it further if the list grows.
- Access levels are spelled `Admin`, `MANAGER` and `EMPLOYEE`. Compare them without regard to capitals.
- Founders have department `ALL`, which is not a row in Departments.
- Nadish's Gmail is spelled with a double "a". The owner confirmed it is correct.
- Log tabs and Checks show a warning before a hand edit. It does not stop anyone.

**Technical traps**
- This Next.js version is new. Read the guides in `node_modules/next/dist/docs/` before changing framework code.
- Keep `cacheComponents`, `partialPrefetching` and the `*.css` loader rule in `next.config.ts`. Tailwind is loaded through that rule.
- The Vercel framework setting must stay on Next.js. When it was "Other", the site returned 404.
