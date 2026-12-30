# Employee-Tracker

SparkupReach Worktrack: employees log hours (input) and work done (output) for each task, and admins compare target and achieved hours and output by employee, project, department and type of work.

**Status: prototype.** All hours and output are invented sample data. Changes are saved only in the browser that made them. There is no sign-in yet, and Google Sheets storage is not connected.

New to the project? Start with [HOURS_HANDOVER.md](HOURS_HANDOVER.md).

## Run it

Needs Node.js 22.18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Check it

```bash
npm run build
npx tsc --noEmit
node --test lib/data.test.ts
```
