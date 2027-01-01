import "server-only";
import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { toRequests, type Edit } from "./edits.ts";
import { TAB_NAMES, type Tabs } from "./sheet.ts";

// The server's own Google account (a service account). Its key is a password: it stays in .data or the host's settings, never in git.
type Key = { client_email: string; private_key: string };
export type Google = { key: Key; id: string };

/** The key and sheet to use, or null when this computer isn't connected to Google. */
export async function connect(): Promise<Google | null> {
  const id = process.env.SHEET_ID;
  if (!id) return null;
  let text = process.env.SHEET_KEY;
  if (!text) {
    try { text = await readFile(join(process.cwd(), ".data", "google-key.json"), "utf8"); }
    catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; }
  }
  return { key: JSON.parse(text), id };
}

let token: { value: string; until: number; for: string } | undefined;
async function accessToken({ client_email, private_key }: Key) {
  if (token && token.for === client_email && Date.now() < token.until) return token.value;
  const now = Math.floor(Date.now() / 1000), part = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64url");
  const body = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: client_email, scope: "https://www.googleapis.com/auth/spreadsheets", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const assertion = `${body}.${createSign("RSA-SHA256").update(body).sign(private_key, "base64url")}`;
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(15_000), body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }) });
  if (!r.ok) throw new Error(`Google refused the server's key (${r.status}).`);
  const made = await r.json() as { access_token: string; expires_in: number };
  token = { value: made.access_token, until: Date.now() + (made.expires_in - 120) * 1000, for: client_email };
  return token.value;
}

/** One call to the Sheets API. A refusal for being too busy is safe to repeat; for a write, other failures are not, as it may have gone through. */
async function call<T>(g: Google, path: string, body?: object): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${g.id}${path}`, {
      method: body ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(20_000),
      headers: { authorization: `Bearer ${await accessToken(g.key)}`, ...(body && { "content-type": "application/json" }) }, body: body && JSON.stringify(body),
    });
    if (r.ok) return await r.json() as T;
    if (attempt < 3 && (r.status === 429 || (!body && r.status >= 500))) { await new Promise((go) => setTimeout(go, 800 * 2 ** attempt + Math.random() * 400)); continue; }
    const why = await r.json().then((x) => x?.error?.message, () => "");
    throw new Error(`Google Sheets answered ${r.status}. ${why ?? ""}`);
  }
}

/** Every tab the app uses, in one request. Dates come as day numbers. */
export async function readTabs(g: Google): Promise<Tabs> {
  const q = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "SERIAL_NUMBER", majorDimension: "ROWS" });
  for (const t of TAB_NAMES) q.append("ranges", `'${t}'`);
  const { valueRanges } = await call<{ valueRanges: { values?: Tabs[string] }[] }>(g, `/values:batchGet?${q}`);
  return Object.fromEntries(TAB_NAMES.map((t, i) => [t, valueRanges[i].values ?? []]));
}

let tabIds: { sheet: string; ids: Record<string, number> } | undefined;
/** All the edits go through together, or none do. */
export async function writeTabs(g: Google, tabs: Tabs, edits: Edit[]) {
  if (tabIds?.sheet !== g.id || edits.some((e) => !(e.tab in tabIds!.ids))) { // also when a tab was added since
    const { sheets } = await call<{ sheets: { properties: { sheetId: number; title: string } }[] }>(g, "?fields=sheets.properties(sheetId,title)");
    tabIds = { sheet: g.id, ids: Object.fromEntries(sheets.map((s) => [s.properties.title, s.properties.sheetId])) };
  }
  await call(g, ":batchUpdate", { requests: toRequests(tabs, edits, tabIds.ids) });
}
