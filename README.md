# Employee-Tracker

SparkupReach Worktrack: employees log hours (input) and work done (output) for each task, and admins compare target and achieved hours and output by employee, project, department and type of work.

**Status: in development, not live.** People sign in with Google, and the server reads and saves to the team's Google Sheet. Without a key or a local copy of the sheet, the app shows invented sample data that can't be saved. The plan and progress are in [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md).

New to the project? Start with [HOURS_HANDOVER.md](HOURS_HANDOVER.md).

## Run it

Needs Node.js 22.18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. To use real data, copy `.env.example` to `.env.local` and follow the notes in it.

## Check it

```bash
npm run build
npx tsc --noEmit
node --test lib/*.test.ts
```
