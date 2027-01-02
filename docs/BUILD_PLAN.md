# Worktrack: build plan

Approved 31 December 2026. **Phases 1 and 2 are built, and the refreshed design was approved on 31 December 2026; Phase 3 is built and works on a local copy; it still has to be tried on the Google Sheet. Google login works locally, tried by Dhairya on 31 December 2026.** All work stays on a local computer until Phase 6.

## The goal

Each employee signs in with Google and logs their hours and output. Managers see their team, admins see everyone, and everything is stored in the Employee Database-SR Google Sheet. The approved Flame Pro design and all current features stay as they are.

## How it will work

```
Browser  ->  Next.js server  ->  Google Sheet
             1. Who is this? (Google sign-in, matched to Employees by Gmail)
             2. Are they allowed to do this? (access level and "Reports to")
             3. Read or write, then add a line to the Change Log
```

The browser never talks to the sheet, and never receives data about people the user may not see.

| Choice | Decision | Why |
|---|---|---|
| Database | Google Sheet, as agreed | The team knows Sheets, and 13 people is a small load |
| Sheet access | One service account, used only by the server | The sheet can stay private to its owners |
| Sign-in | Google through Better Auth, session kept in a secure cookie | Needs no second database. Proven in Phase 2 with a production build. One person cannot be signed out remotely, but access is looked up in the sheet on every page load, so "Left on" or a changed access level applies at the next load |
| IDs | The app switches to the sheet's IDs | A permanent translation table would be one more thing to break |
| Calculations | Keep `lib/data.ts` and its tests | They work, and only where the data comes from changes |

## Who can do what

| | Employee | Manager | Admin |
|---|---|---|---|
| Log and edit own day (today and yesterday) | Yes | Yes | Yes |
| Add or edit own tasks | Yes | Yes | Yes |
| See other people | No | Everyone below them | Everyone |
| Correct someone's day, unlock old days | No | No* | Yes |
| Set working hours and targets | No | No* | Yes |

*Follows "Managers can edit team hours: No" in Settings.

"Everyone below" follows "Reports to" all the way down. For example, Ashu's chain includes Mukul, and Aman through Mukul.

## Phases

Each phase ends with something to try locally, and the next starts only after approval.

### Phase 0. Stop the crashes: done
- People without working hours, empty departments and founders no longer crash the app.
- Days before a person's first schedule no longer count as missed.
- A task removed today can still be filled in for yesterday.

### Phase 1. Show the real team: built
- Turn sheet rows into the app's data, covering all 15 tabs' formats, dates and IDs.
- Read rules from Settings (lunch, edit window, behind-target share, first day tracked) instead of fixed values.
- Use the sheet's Output type and Brand columns instead of the brand list in the code.
- Report bad rows clearly instead of crashing.
- Output names stay on screen and are matched to Output IDs on the server. Change Log rows are read in Phase 3, when their format is settled.
- Build against a private local copy of the data, kept out of git, so this can start before Google Cloud is ready.

**Done when:** the local app shows the real people, tasks and targets, and weekly hours match the sheet for all 8 people who have them.

### Phase 2. Sign-in and permissions
- Google sign-in. A Gmail not in Employees, or with "Left on" filled in, is refused.
- One permission check on the server, used by every read and write.
- Replace the Admin/Employee switch with what the person's access level allows.
- Automatic tests for each access level, including attempts to reach someone else's data.

**Done when:** test logins for an employee, manager and admin each see only what the table above allows.

**Built:** rules in `lib/access.ts`, sign-in in `lib/auth.ts`, and `visit()` in `lib/source.ts` is the only way data leaves the server. Phase 3 actions must call `can()` and `dayOpen()` before writing. `TEST_LOGIN=yes` in `.env.local` lists everyone for testing. On a host it also needs `TEST_CODE`, which testers type before the list appears.

### Phase 3. Saving to the sheet
- One server action for each thing a person can do: save day, add or edit task, add output, set hours, unlock day.
- Check every value again on the server, including the lock on older days.
- Match rows by Entry ID and Day ID. Never delete rows.
- If the same day was changed elsewhere, ask the person to reload instead of overwriting.
- Record every correction in the Change Log with the real name, including an employee changing a day already submitted.
- If a save fails, keep what was typed and offer to try again.
- Fix two known bugs: outputs saved before the day is submitted, and "today" going stale after midnight.

**Done when:** two people saving at once lose nothing, and every row in the test sheet matches the screen.

**Built:** `lib/changes.ts` checks every request and decides which rows to write, `lib/edits.ts` carries the edits out, `lib/google.ts` talks to Google, and `change()` in `lib/source.ts` is the only way anything is saved. Saves run one at a time on each server. With several servers (Phase 6), two people saving at the same moment is still safe, but one person saving the same new day twice at the same moment could add a repeated row, which Checks reports. Sorting or inserting rows in the logs by hand while someone saves could change the wrong row.

### Requests of 1 January 2027: built, tried on a local copy
- **Dark mode** on every screen. It follows the computer's setting until someone presses the sun or moon; the choice is remembered in that browser. Colours are tokens in `app/globals.css`.
- **Target hours** can be changed by employees in Input. A change writes a Task Targets row from that date and a Change Log row. The day's own target still comes from Working Hours.
- **Notes** beside hours (Time Log, Note) and beside each output (Output Log, Note).
- **Punch in and out** (Day Status, Punch in and Punch out), always the server's time. "Right now" on the team overview shows who is active, finished, on leave or offline.
- **Day types** are Full, Half and Leave. Half expects half the usual hours; company holidays are marked Leave.
- **What my day looks like**: target and actual pies on the day form (`components/DayPies.tsx`).
- **My summary** with bar graphs, in place of the monthly summary (`components/EmployeeSummary.tsx`).
- **Admin overview:** "Who worked when", "By project" and "Output by project" open and close from their headings, and each browser remembers the choice (`components/Fold.tsx`).
- **Output by project** (`components/ProjectOutputs.tsx`): pick a project for its top outputs, who made them, hours with no output, and notes. It follows the filters above.
- **Days worked**, for the team and each person: a full day is 1, a half day 0.5, leave 0, out of the working days due so far. Today counts once it is submitted; a day off that someone works is extra.

### Phase 4. Manager view and finishing
- Manager view of their own team.
- Loading, empty and error messages on every screen.
- Remove the invented data, sample people and prototype banner.
- Make the screenshot script run on Windows.

### Phase 5. Full check
- Go through every screen as each access level.
- Compare totals with hand calculations for one real week.
- Test with a year of made-up entries, to check speed and Google's usage limits.

### Phase 6. Go live and pilot (each step needs approval)
- Push, then deploy to a preview address, then the live site.
- Pilot with 3 to 5 people, covering an employee, a manager and an admin.
- Fix what they find, then invite everyone.
- Set "First day tracked" to the pilot's start date.

## What is needed, and from whom

| Needed | From | Blocks |
|---|---|---|
| Make the GitHub repo private | Vasu | Should happen now |
| Review sharing on the source sheets | Their owners | Should happen now |
| Google Cloud project: Sheets API, sign-in client, service account | Dhairya's account for now, handed to Vasu later | Phase 2 |
| A service account key, and the sheet shared with that account | Dhairya | Finishing Phase 3 |
| Confirm the Gmail Nikhil signs in with | Nikhil | Phase 6 |
| Working hours, tasks and projects for Mukul, Aman and Nadish | Mukul | Tech joining the pilot |
| Access to the Vercel team | Vasu | Phase 6 |

On 31 December 2026 Dhairya, as project lead, approved testing on the main sheet instead of a copy. Automatic tests never write to it.

## Decisions, with the default used if nobody objects

| Question | Default |
|---|---|
| Can managers edit their team's hours or targets? | No, view only |
| Do managers log their own hours? | Yes. Nikhil, Ronit and Piyush already have targets |
| Do founders log hours? | No. They are left out of totals and missed days |
| When does tracking start? | On the pilot's first day, not 1 January 2027 |
| Who fills in Tech's setup? | Mukul. Tech joins after the first pilot if it is not ready |
| Tasks with no target (Karan's Tech, Nitish's MS and others) | Stay "Not set"; hours still count |

## Main risks

| Risk | Plan |
|---|---|
| Someone sorts or deletes rows in the sheet by hand | Match by ID, check the row before writing, and protect the log tabs |
| The logs grow (about 1,300 time rows a month) | Read in batches and keep a short cache; archive each year |
| Google's limit on requests per minute | One batched read for each screen, and retry with a delay |
| A permission mistake exposes someone's data | One shared check, tested for every access level |
| Sheets stops being enough | All storage code sits in one place, so it can be replaced |
