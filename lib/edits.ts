// Row edits to the database sheet, and how to carry them out in Google Sheets or on a copy held in memory.
import { nameKey } from "./data.ts";
import type { Cell, Tabs } from "./sheet.ts";

/** Text is always stored as text, so nothing typed by a person can run as a formula. The app's own formulas are marked. */
export type Value = string | number | { date: string } | { stamp: number } | { hours: number } | { formula: string };
/** With a row number, changes those cells. Without, adds a row at the end. Columns are named, so moving one in the sheet does no harm. */
export type Edit = { tab: string; row?: number; cells: Record<string, Value> };

/** yyyy-mm-dd as the day number Sheets uses. */
export const dayNumber = (date: string) => Math.round((Date.parse(date + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 864e5);
/** A moment as Sheets shows it on a clock in the team's timezone, to the second. */
export function stampNumber(now: Date, timeZone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(now).map((x) => [x.type, x.value]));
  return dayNumber(`${p.year}-${p.month}-${p.day}`) + (+p.hour * 3600 + +p.minute * 60 + +p.second) / 86400;
}
/** The other way: the clock time, without a timezone, so it reads the same everywhere. */
export const stampTime = (n: number) => new Date(Date.UTC(1899, 11, 30) + Math.round(n * 86400) * 1000).toISOString().slice(0, 19);

const columnOf = (tabs: Tabs, tab: string, name: string) => {
  const i = (tabs[tab]?.[0] ?? []).findIndex((x) => nameKey(String(x)) === nameKey(name));
  if (i < 0) throw new Error(`The ${tab} tab has no ${name} column.`);
  return i;
};
const plain = (v: Value): Cell => (typeof v !== "object" ? v : "date" in v ? dayNumber(v.date) : "stamp" in v ? v.stamp : "hours" in v ? v.hours : "");

/** The same edits on a copy. Formulas are left empty there: the app never reads them. */
export function applyEdits(tabs: Tabs, edits: Edit[]): Tabs {
  const next = Object.fromEntries(Object.entries(tabs).map(([k, rows]) => [k, rows.map((r) => [...r])]));
  for (const e of edits) {
    const at = e.row ? e.row - 1 : next[e.tab].length, row = (next[e.tab][at] ??= []);
    for (const [name, v] of Object.entries(e.cells)) { const c = columnOf(tabs, e.tab, name); while (row.length < c) row.push(""); row[c] = plain(v); }
  }
  return next;
}

const FORMAT = { date: { type: "DATE", pattern: "dd mmm yyyy" }, stamp: { type: "DATE_TIME", pattern: "dd mmm yyyy hh:mm" }, hours: { type: "NUMBER", pattern: "0.00" } };
function cell(v: Value | undefined) {
  if (v === undefined || v === "") return {};
  if (typeof v === "string") return { userEnteredValue: { stringValue: v } };
  if (typeof v === "number") return { userEnteredValue: { numberValue: v } };
  if ("formula" in v) return { userEnteredValue: { formulaValue: v.formula } };
  const kind = "date" in v ? "date" : "stamp" in v ? "stamp" : "hours";
  return { userEnteredValue: { numberValue: plain(v) as number }, userEnteredFormat: { numberFormat: FORMAT[kind] } };
}
/** The edits as one Google Sheets batchUpdate. New rows go after the last filled one, wherever that is by then. */
export function toRequests(tabs: Tabs, edits: Edit[], ids: Record<string, number>): object[] {
  const requests: object[] = [], added = new Map<string, object[]>();
  for (const e of edits) {
    const sheetId = ids[e.tab];
    if (sheetId === undefined) throw new Error(`The ${e.tab} tab is missing.`);
    const cells = Object.entries(e.cells).map(([name, v]) => [columnOf(tabs, e.tab, name), cell(v)] as const);
    if (e.row) for (const [columnIndex, c] of cells) requests.push({ updateCells: { start: { sheetId, rowIndex: e.row - 1, columnIndex }, rows: [{ values: [c] }], fields: "userEnteredFormat" in c ? "userEnteredValue,userEnteredFormat.numberFormat" : "userEnteredValue" } });
    else {
      const values: object[] = Array.from({ length: tabs[e.tab][0].length }, () => ({}));
      for (const [i, c] of cells) values[i] = c;
      added.set(e.tab, [...(added.get(e.tab) ?? []), { values }]);
    }
  }
  for (const [tab, rows] of added) requests.push({ appendCells: { sheetId: ids[tab], rows, fields: "userEnteredValue,userEnteredFormat.numberFormat" } });
  return requests;
}
