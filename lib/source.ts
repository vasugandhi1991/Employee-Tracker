import "server-only";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { connection } from "next/server";
import { scope, viewerFor, type Viewer } from "./access.ts";
import { signedInEmail, testLogin } from "./auth.ts";
import { planChange, Refused, type Change } from "./changes.ts";
import { todayIn, type State } from "./data.ts";
import { applyEdits, type Edit } from "./edits.ts";
import { connect, readTabs, writeTabs } from "./google.ts";
import { emptyTab, fromSheet, type Problem, type Tabs } from "./sheet.ts";

/** Where the data lives: the Google Sheet, or without a key the private copy made by scripts/snapshot.py. */
type Store = { live: boolean; read: () => Promise<Tabs>; write: (tabs: Tabs, edits: Edit[]) => Promise<void> };
const COPY = join(process.cwd(), ".data", "sheet.json");
async function store(): Promise<Store | null> {
  const google = await connect();
  if (google) return { live: true, read: () => readTabs(google), write: (tabs, edits) => writeTabs(google, tabs, edits) };
  try { await readFile(COPY); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; }
  return { live: false, read: async () => ({ "Change Log": [], "Project Goals": emptyTab("Project Goals"), ...JSON.parse(await readFile(COPY, "utf8")) }), write: (tabs, edits) => writeFile(COPY, JSON.stringify(applyEdits(tabs, edits), null, 1)) };
}

// Pages opened within a few seconds share one read, to stay well under Google's limit. Saving always reads afresh.
const FRESH = 5_000;
let recent: { at: number; tabs: Promise<Tabs> } | undefined;
function read(from: Store) {
  if (!recent || Date.now() - recent.at > FRESH) {
    const mine = recent = { at: Date.now(), tabs: from.read() };
    mine.tabs.catch(() => { if (recent === mine) recent = undefined; });
  }
  return recent.tabs;
}

/** Everything the signed-in person's browser may have. */
export type Sheet = { viewer: Viewer; state: State; /** Changes when the data does. */ stamp: string; /** For admins. */ problems: Problem[]; /** Whether this is the Google Sheet, not a copy on this computer. */ live: boolean };
export type Visit = { kind: "sample" } | { kind: "signed-out"; testers: { email: string; label: string }[] } | { kind: "unknown"; email: string } | { kind: "in"; sheet: Sheet };
export type Saved = { ok: true; sheet: Sheet } | { ok: false; error: string; /** The page shows old data and needs a reload. */ conflict?: boolean };

type Made = ReturnType<typeof fromSheet>;
const viewerIn = (made: Made, email: string) => viewerFor(made.people, email, todayIn(made.state.settings.timezone), made.state.settings.managersEdit);
function sheetFor(made: Made, viewer: Viewer, live: boolean): Sheet {
  const state = scope(made.state, viewer), problems = viewer.access === "ADMIN" ? made.problems : [];
  return { viewer, state, problems, live, stamp: createHash("sha256").update(JSON.stringify([viewer, state])).digest("hex").slice(0, 12) };
}

/** Who is asking, and what they get. With change(), the only way data leaves the server. */
export async function visit(): Promise<Visit> {
  await connection();
  const from = await store();
  if (!from) return { kind: "sample" }; // no real data here, as on the live site: the invented sample needs no sign-in
  const made = fromSheet(await read(from)), email = await signedInEmail();
  if (!email) return { kind: "signed-out", testers: testLogin ? made.people.map((p) => ({ email: p.email, label: `${p.name}, ${p.access.toLowerCase()}` })) : [] };
  const viewer = viewerIn(made, email);
  return viewer ? { kind: "in", sheet: sheetFor(made, viewer, from.live) } : { kind: "unknown", email };
}

// One save at a time on this server, so two people saving together each see the other's rows.
let queue: Promise<unknown> = Promise.resolve();
/** Save one change for whoever is signed in. Who they are and what they may do is looked up again each time. */
export async function change(c: Change): Promise<Saved> {
  const email = await signedInEmail();
  if (!email) return { ok: false, error: "You have been signed out. Open Worktrack in a new tab, sign in, then save again here." };
  const work = async (): Promise<Saved> => {
    let from: Store | null, wrote = false;
    try {
      from = await store();
      if (!from) return { ok: false, error: "This is invented sample data, so it can't be saved." };
      const tabs = await from.read(), made = fromSheet(tabs), viewer = viewerIn(made, email);
      if (!viewer) return { ok: false, error: "Your Gmail is no longer in the employee list." };
      const edits = planChange(tabs, made.state, viewer, c, new Date());
      if (edits.length) { recent = undefined; await from.write(tabs, edits); wrote = true; recent = undefined; }
      const after = edits.length ? fromSheet(await from.read()) : made;
      return { ok: true, sheet: sheetFor(after, viewerIn(after, email) ?? viewer, from.live) };
    } catch (e) {
      if (e instanceof Refused) return { ok: false, error: e.message, conflict: e.conflict };
      console.error("Saving failed:", e);
      return wrote ? { ok: false, error: "Saved, but the latest data couldn't be loaded. Reload the page to see it.", conflict: true }
        : { ok: false, error: "Couldn't confirm the save with Google Sheets. What you typed is still here. Wait a moment, then try again." };
    }
  };
  const mine = queue.then(work, work);
  queue = mine;
  return mine;
}
