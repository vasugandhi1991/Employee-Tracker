import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { connection } from "next/server";
import { scope, viewerFor, type Viewer } from "./access.ts";
import { signedInEmail, testLogin } from "./auth.ts";
import { todayIn, type State } from "./data.ts";
import { fromSheet, type Problem } from "./sheet.ts";

/** The database, read on each visit. For now this is the private copy made by scripts/snapshot.py. */
async function loadSheet() {
  let text: string;
  try { text = await readFile(join(process.cwd(), ".data", "sheet.json"), "utf8"); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; }
  return fromSheet(JSON.parse(text));
}

/** Everything the signed-in person's browser may have. */
export type Sheet = { viewer: Viewer; state: State; /** Changes when the data does. */ stamp: string; /** For admins. */ problems: Problem[] };
export type Visit = { kind: "sample" } | { kind: "signed-out"; testers: { email: string; label: string }[] } | { kind: "unknown"; email: string } | { kind: "in"; sheet: Sheet };

/** Who is asking, and what they get. The only way data leaves the server. */
export async function visit(): Promise<Visit> {
  await connection();
  const made = await loadSheet();
  if (!made) return { kind: "sample" }; // no real data here, as on the live site: the invented sample needs no sign-in
  const email = await signedInEmail();
  if (!email) return { kind: "signed-out", testers: testLogin ? made.people.map((p) => ({ email: p.email, label: `${p.name}, ${p.access.toLowerCase()}` })) : [] };
  const viewer = viewerFor(made.people, email, todayIn(made.state.settings.timezone), made.state.settings.managersEdit);
  if (!viewer) return { kind: "unknown", email };
  const state = scope(made.state, viewer), problems = viewer.access === "ADMIN" ? made.problems : [];
  return { kind: "in", sheet: { viewer, state, problems, stamp: createHash("sha256").update(JSON.stringify([viewer, state])).digest("hex").slice(0, 12) } };
}
