import test from "node:test";
import assert from "node:assert/strict";
import { viewerFor } from "./access.ts";
import { dayStamp, planChange, Refused, type Change } from "./changes.ts";
import { key, scheduleFor, spreadWeek } from "./data.ts";
import { applyEdits, dayNumber, stampNumber, stampTime, toRequests } from "./edits.ts";
import { make } from "./sheet.fixture.ts";
import { fromSheet, type Tabs } from "./sheet.ts";

// Invented people. fay (admin) > asha (manager) > ben. tia is in another team. Today is Wednesday 6 January 2027 in India.
const NOW = new Date("2027-01-06T06:30:00Z"), T = "2027-01-06";
type Day = Extract<Change, { kind: "day" }>;
function book(edit?: (t: Tabs) => void) {
  const start = make(); edit?.(start);
  const b = {
    tabs: start, get state() { return fromSheet(b.tabs).state; },
    plan(who: string, c: Change, now = NOW) { const m = fromSheet(b.tabs); return planChange(b.tabs, m.state, viewerFor(m.people, `${who}@example.com`, T, m.state.settings.managersEdit)!, c, now); },
    save(who: string, c: Change, now = NOW) { const e = b.plan(who, c, now); b.tabs = applyEdits(b.tabs, e); return e; },
    day(emp: string, date = T, more: Partial<Day> = {}): Day {
      return { kind: "day", emp, date, base: dayStamp(b.state, emp, date), type: "Full", lunch: 0.5, remarks: "", improve: "", lists: {}, work: [{ task: `${emp}-01`, hours: 5, lines: [{ metric: "Calls made", qty: 3 }], note: "" }], ...more };
    },
    rows: (tab: string) => b.tabs[tab].slice(1),
  };
  return b;
}
const refuses = (f: () => unknown, about: RegExp) => assert.throws(f, (e) => e instanceof Refused && about.test(e.message));

test("a saved day reads back exactly, and saving it again changes nothing in the logs", () => {
  const b = book(), k = key("asha", T, "asha-01");
  b.save("asha", b.day("asha", T, { remarks: " Good day ", work: [{ task: "asha-01", hours: 5.25, lines: [{ metric: "Calls made", qty: 3 }, { metric: "Acme reels", qty: 0 }], note: "Two clients" }] }));
  assert.equal(b.state.time[k], 5.25); assert.deepEqual(b.state.out[k].lines, [{ metric: "Calls made", qty: 3, note: "" }, { metric: "", qty: 0, note: "Two clients" }]);
  const d = b.state.days[key("asha", T)]; assert.deepEqual([d.type, d.lunch, d.remarks, d.submitted, d.unlocked, d.edits], ["Full", 0.5, "Good day", true, false, []]);
  assert.equal(b.rows("Change Log").length, 0); // first time is not a correction
  const count = ["Time Log", "Output Log", "Day Status"].map((t) => b.rows(t).length), again = b.save("asha", b.day("asha", T, { remarks: "Good day", work: [{ task: "asha-01", hours: 5.25, lines: [{ metric: "Calls made", qty: 3 }], note: "Two clients" }] }));
  assert.deepEqual(["Time Log", "Output Log", "Day Status"].map((t) => b.rows(t).length), count); assert.deepEqual(again.map((e) => e.tab), ["Day Status"]);
  assert.deepEqual(fromSheet(b.tabs).problems, fromSheet(make()).problems);
});
test("changing a submitted day updates its rows and records before and after", () => {
  const b = book(); b.save("asha", b.day("asha"));
  const n = b.rows("Time Log").length; b.save("asha", b.day("asha", T, { work: [{ task: "asha-01", hours: 6, lines: [{ metric: "Acme reels", qty: 2 }], note: "" }] }));
  assert.equal(b.rows("Time Log").length, n); assert.equal(b.state.time[key("asha", T, "asha-01")], 6); assert.deepEqual(b.state.out[key("asha", T, "asha-01")].lines, [{ metric: "Acme reels", qty: 2, note: "" }]);
  assert.deepEqual(b.rows("Change Log").map((r) => r.slice(1)), [["Asha", "asha", dayNumber(T), "Hours, Selling", "5h", "6h"], ["Asha", "asha", dayNumber(T), "Output, Selling", "Calls made: 3", "Acme reels: 2"]]);
  assert.deepEqual(b.state.days[key("asha", T)].edits, [{ at: "2027-01-06T12:00:00", note: "Asha changed Hours, Selling (5h to 6h), Output, Selling (Calls made: 3 to Acme reels: 2)" }]);
});
test("leave clears the day's hours and output without deleting rows", () => {
  const b = book(); b.save("asha", b.day("asha")); const n = b.rows("Output Log").length;
  b.save("asha", b.day("asha", T, { type: "Leave" }));
  assert.equal(b.state.time[key("asha", T, "asha-01")], undefined); assert.equal(b.state.out[key("asha", T, "asha-01")], undefined); assert.equal(b.state.days[key("asha", T)].lunch, 0); assert.equal(b.rows("Output Log").length, n);
});
test("a day changed elsewhere is not overwritten", () => {
  const b = book(), stale = b.day("asha"); b.save("asha", b.day("asha"));
  const before = JSON.stringify(b.tabs);
  assert.throws(() => b.save("asha", stale), (e) => e instanceof Refused && e.conflict); assert.equal(JSON.stringify(b.tabs), before);
});
test("two people saving, each on what the other left, lose nothing", () => {
  const b = book(); const one = b.day("asha"), two = b.day("ben"); b.save("asha", one); b.save("ben", two);
  assert.deepEqual([b.state.time[key("asha", T, "asha-01")], b.state.time[key("ben", T, "ben-01")]], [5, 5]);
});
test("nobody can write to someone else's day, whatever they send", () => {
  const b = book();
  refuses(() => b.save("ben", b.day("asha")), /can't change/); refuses(() => b.save("asha", b.day("ben")), /can't change/); refuses(() => b.save("tia", b.day("ben")), /can't change/);
  for (const c of [{ kind: "unlock", emp: "ben", date: T, open: true }, { kind: "hours", emp: "ben", from: T, week: [0, 0, 0, 0, 0, 0, 0], targets: {} }] as Change[]) for (const who of ["ben", "asha", "tia"]) refuses(() => b.save(who, c), /admin|can't change/);
  for (const c of [{ kind: "task", emp: "ben", project: "acme", name: "X", metrics: [] }, { kind: "remove-task", emp: "ben", id: "ben-01" }] as Change[]) for (const who of ["asha", "tia", "fay"]) refuses(() => b.save(who, c), /own tasks|can't change/);
  refuses(() => b.save("ben", b.day("ben", T, { work: [{ task: "asha-01", hours: 1, lines: [], note: "x" }] })), /no longer yours/);
  refuses(() => b.save("fay", { ...b.day("ben"), emp: "nobody" }), /can't change/); refuses(() => b.save("ben", { kind: "drop", emp: "ben" } as unknown as Change), /not valid/);
  assert.deepEqual(b.tabs, make());
});
test("old days are locked until an admin unlocks them, and lock again once saved", () => {
  const b = book(), old = "2027-01-02";
  refuses(() => b.save("ben", b.day("ben", old)), /locked/); refuses(() => b.save("ben", b.day("ben", "2027-01-07")), /hasn't come/); refuses(() => b.save("fay", b.day("ben", "2027-01-07")), /hasn't come/);
  b.save("fay", { kind: "unlock", emp: "ben", date: old, open: true }); const d = b.state.days[key("ben", old)]; assert.ok(d.unlocked && !d.submitted);
  b.save("ben", b.day("ben", old)); assert.equal(b.state.days[key("ben", old)].unlocked, false); assert.equal(b.rows("Day Status").filter((r) => r[2] === "ben").length, 1);
  refuses(() => b.save("ben", b.day("ben", old)), /locked/);
});
test("an admin's correction is recorded and their feedback can't be changed by the employee", () => {
  const b = book(); b.save("ben", b.day("ben")); b.save("fay", b.day("ben", T, { improve: "Log sooner" }));
  assert.equal(b.state.days[key("ben", T)].improve, "Log sooner"); assert.equal(b.rows("Change Log")[0][1], "Fay");
  b.save("ben", b.day("ben", T, { improve: "Praise me", remarks: "ok" })); assert.equal(b.state.days[key("ben", T)].improve, "Log sooner");
  const c = book(); c.save("fay", c.day("ben")); assert.equal(c.rows("Change Log")[0][4], "Day filled in");
});
test("bad numbers and text are refused", () => {
  const b = book(), w = (x: object) => b.day("asha", T, { work: [{ task: "asha-01", hours: 5, lines: [], note: "n", ...x }] });
  for (const hours of [25, -1, NaN, Infinity, "5", null]) refuses(() => b.save("asha", w({ hours })), /0 to 24/);
  refuses(() => b.save("asha", w({ note: "" })), /Add output/); refuses(() => b.save("asha", w({ hours: 0 })), /at least one task/); refuses(() => b.save("asha", { ...w({ hours: 20 }), lunch: 5 }), /24 hours/);
  for (const qty of [1.5, -2, 1e7, "3"]) refuses(() => b.save("asha", w({ lines: [{ metric: "Calls made", qty }] })), /whole numbers/);
  refuses(() => b.save("asha", { ...w({}), date: "2027-02-30" }), /not a date/); refuses(() => b.save("asha", { ...w({}), type: "Party" as never }), /Choose Full/); refuses(() => b.save("asha", { ...w({}), remarks: "x".repeat(2001) }), /under 2000/);
  assert.deepEqual(b.tabs, make());
});
test("a new output is saved with the day, once, and joins the task's list", () => {
  const b = book(), lines = [{ metric: "invoices  cleared", qty: 2 }];
  b.save("asha", b.day("asha", T, { lists: { "asha-01": ["Calls made", "Invoices cleared"], "asha-02": ["Invoices cleared"] }, work: [{ task: "asha-01", hours: 5, lines, note: "" }] }));
  assert.deepEqual(b.rows("Outputs").filter((r) => /invoices/i.test(String(r[2]))), [["S04", "SALES", "Invoices cleared", "Invoices cleared", "", "Asha"]]);
  assert.deepEqual(b.state.activities.slice(0, 2).map((a) => a.metrics), [["Calls made", "Invoices cleared"], ["Invoices cleared"]]); assert.deepEqual(b.state.out[key("asha", T, "asha-01")].lines[0], { metric: "Invoices cleared", qty: 2, note: "" });
  assert.deepEqual(fromSheet(b.tabs).problems, fromSheet(make()).problems); // the emptied row is not reported
});
test("tasks can be added, renamed and removed, with IDs never reused", () => {
  const b = book(); b.save("asha", { kind: "task", emp: "asha", project: "acme", name: " Filing ", metrics: ["Calls made"] });
  assert.deepEqual(b.state.activities.find((a) => a.id === "asha-03"), { id: "asha-03", emp: "asha", project: "acme", name: "Filing", target: 0, metrics: ["Calls made"] });
  b.save("asha", { kind: "remove-task", emp: "asha", id: "asha-03" }); assert.equal(b.state.activities.find((a) => a.id === "asha-03")!.removed, T);
  b.save("asha", { kind: "task", emp: "asha", project: "acme", name: "Filing", metrics: [] }); assert.ok(b.state.activities.some((a) => a.id === "asha-04"));
  b.save("asha", { kind: "task", emp: "asha", id: "asha-04", project: "acme", name: "Filing more", metrics: [] }); assert.equal(b.state.activities.find((a) => a.id === "asha-04")!.name, "Filing more");
  const t = (x: object) => ({ kind: "task", emp: "asha", project: "acme", name: "Y", metrics: [], ...x }) as Change;
  refuses(() => b.save("asha", t({ name: "selling" })), /already have/); refuses(() => b.save("asha", t({ project: "old" })), /department's projects/); refuses(() => b.save("asha", t({ id: "ben-01" })), /no longer exists/); refuses(() => b.save("asha", t({ name: " " })), /task name/);
});
test("new hours start on their date, replace later ones and leave the past alone", () => {
  const b = book(), week = [7, 7, 7, 7, 7, 0, 0];
  b.save("fay", { kind: "hours", emp: "asha", from: "2027-01-11", week, targets: { "asha-01": 4, "asha-02": 3 } });
  const at = (d: string) => { const x = b.state.schedules.filter((s) => s.emp === "asha" && s.from <= d).pop()!; return [x.week.slice(0, 6), x.split]; };
  assert.deepEqual(at("2027-01-08"), [[8, 8, 8, 8, 8, 4], { "asha-01": 6, "asha-02": 0 }]);
  for (const d of ["2027-01-11", "2027-01-31", "2027-03-01"]) assert.deepEqual(at(d), [[7, 7, 7, 7, 7, 0], { "asha-01": 4, "asha-02": 3 }]); // the fixture had later targets
  assert.deepEqual(b.save("fay", { kind: "hours", emp: "asha", from: "2027-01-11", week, targets: { "asha-01": 4, "asha-02": 3 } }), []);
  refuses(() => b.save("fay", { kind: "hours", emp: "asha", from: "2027-01-11", week: [1, 2], targets: {} }), /seven/); refuses(() => b.save("fay", { kind: "hours", emp: "asha", from: "2031-01-11", week, targets: {} }), /within a year/);
});
test("what people type reaches Google as text, never as a formula", () => {
  const b = book(), ids = Object.fromEntries(Object.keys(b.tabs).map((t, i) => [t, i])), evil = '=IMPORTXML("http://x")';
  const sent = JSON.stringify(toRequests(b.tabs, b.plan("asha", b.day("asha", T, { remarks: evil, work: [{ task: "asha-01", hours: 1, lines: [], note: evil }] })), ids));
  assert.equal(sent.split(`{"stringValue":${JSON.stringify(evil)}}`).length, 3); assert.ok(!sent.includes("formulaValue"));
});
test("requests to Google point at the right cells", () => {
  const b = book(), r = toRequests(b.tabs, [{ tab: "Time Log", row: 3, cells: { Hours: { hours: 2 } } }, { tab: "Time Log", cells: { "Entry ID": "x", Date: { date: "2027-01-01" } } }], { "Time Log": 110 }) as any[];
  assert.deepEqual(r[0].updateCells.start, { sheetId: 110, rowIndex: 2, columnIndex: 7 }); assert.equal(r[1].appendCells.rows[0].values[1].userEnteredValue.numberValue, 46388);
});
test("times are kept on the team's clock", () => {
  assert.equal(stampTime(stampNumber(new Date("2026-12-31T20:00:05Z"), "Asia/Kolkata")), "2027-01-01T01:30:05");
});
test("notes beside hours and beside each output are kept, and changes to them recorded", () => {
  const b = book(), k = key("asha", T, "asha-01"), work = [{ task: "asha-01", hours: 5, about: " Two calls dropped ", lines: [{ metric: "Calls made", qty: 3, note: "Hindi only" }, { metric: "Acme reels", qty: 0, note: "Waiting for client" }], note: "" }, { task: "asha-02", hours: 0, about: "No time today", lines: [], note: "" }];
  b.save("asha", b.day("asha", T, { work }));
  assert.equal(b.state.notes[k], "Two calls dropped"); assert.equal(b.state.notes[key("asha", T, "asha-02")], "No time today"); assert.equal(b.state.time[key("asha", T, "asha-02")], undefined);
  assert.deepEqual(b.state.out[k].lines, [{ metric: "Calls made", qty: 3, note: "Hindi only" }, { metric: "Acme reels", qty: 0, note: "Waiting for client" }]);
  const stale = b.day("asha"); b.save("asha", b.day("asha", T, { work: [{ ...work[0], about: "One call dropped" }] }));
  assert.deepEqual(b.rows("Change Log").map((r) => r.slice(4)), [["Note, Selling", "Two calls dropped", "One call dropped"], ["Note, Admin", "No time today", ""]]);
  assert.throws(() => b.save("asha", stale), (e) => e instanceof Refused && e.conflict); refuses(() => b.save("asha", b.day("asha", T, { work: [{ ...work[0], about: "x".repeat(1001) }] })), /under 1000/);
});
test("employees can set their own targets from a day on, and the change is recorded", () => {
  const b = book(), at = (d: string) => b.state.schedules.filter((s) => s.emp === "asha" && s.from <= d).pop()!.split!["asha-01"];
  b.save("asha", b.day("asha", T, { targets: { "asha-01": 4.5, "asha-02": 0 } }));
  assert.deepEqual([at("2027-01-05"), at(T), at("2027-01-31"), at("2027-02-01")], [6, 4.5, 4.5, 5]); // a later target already set still starts on its date
  assert.deepEqual(b.rows("Change Log").map((r) => r.slice(1)), [["Asha", "asha", dayNumber(T), "Target, Selling", "6h", "4.5h"]]);
  const n = b.rows("Task Targets").length; b.save("asha", b.day("asha", T, { targets: { "asha-01": 4 } })); assert.equal(b.rows("Task Targets").length, n); assert.equal(at(T), 4);
  refuses(() => b.save("asha", b.day("asha", T, { targets: { "ben-01": 1 } })), /no longer yours/); refuses(() => b.save("asha", b.day("asha", T, { targets: { "asha-01": 25 } })), /0 to 24/);
  refuses(() => b.save("ben", { ...b.day("asha"), targets: { "asha-01": 1 } }), /can't change/);
});
test("punching in and out records the server's time once each, for oneself only", () => {
  const b = book(), punch = (emp: string, out: boolean) => ({ kind: "punch", emp, out }) as Change, day = (d = T) => b.state.days[key("asha", d)];
  refuses(() => b.save("asha", punch("asha", true)), /Punch in first/); for (const who of ["ben", "fay"]) refuses(() => b.save(who, punch("asha", false)), /yourself|can't change/);
  b.save("asha", punch("asha", false)); assert.deepEqual([day().in, day().out, day().submitted], ["2027-01-06T12:00:00", undefined, false]); refuses(() => b.save("asha", punch("asha", false)), /already punched in at 12:00/);
  b.save("asha", b.day("asha")); assert.equal(day().in, "2027-01-06T12:00:00"); assert.equal(b.rows("Day Status").filter((r) => r[1] === dayNumber(T) && r[2] === "asha").length, 1);
  b.save("asha", punch("asha", true), new Date("2027-01-06T12:30:00Z")); assert.equal(day().out, "2027-01-06T18:00:00"); assert.equal(b.rows("Change Log").length, 0);
  b.save("asha", punch("asha", true), new Date("2027-01-06T13:30:00Z")); assert.equal(day().out, "2027-01-06T19:00:00"); assert.equal(b.rows("Change Log")[0][4], "Punch out");
  assert.deepEqual(fromSheet(b.tabs).problems, fromSheet(make()).problems);
});
test("punching out after midnight belongs to the day it started", () => {
  const b = book(); b.save("asha", { kind: "punch", emp: "asha", out: false }, new Date("2027-01-06T12:30:00Z")); b.save("asha", { kind: "punch", emp: "asha", out: true }, new Date("2027-01-06T19:30:00Z"));
  assert.equal(b.state.days[key("asha", T)].out, "2027-01-07T01:00:00"); assert.equal(b.state.days[key("asha", "2027-01-07")], undefined);
  const c = book(); c.save("asha", { kind: "punch", emp: "asha", out: false }); refuses(() => c.save("asha", { kind: "punch", emp: "asha", out: true }, new Date("2027-01-07T04:30:00Z")), /Punch in first/); // forgotten the evening before
});
test("days marked as leave one after another, and a first weekly total, save as sent from Needs attention", () => {
  const b = book(), before = ["Time Log", "Output Log"].map((t) => b.rows(t).length);
  const leave = (date: string): Day => ({ kind: "day", emp: "ben", date, base: dayStamp(b.state, "ben", date), type: "Leave", lunch: 0, remarks: "", improve: "", work: [], lists: {} });
  for (const d of ["2027-01-04", "2027-01-05"]) b.save("fay", leave(d));
  for (const d of ["2027-01-04", "2027-01-05"]) { const day = b.state.days[key("ben", d)]; assert.deepEqual([day.type, day.submitted, day.edits.length > 0], ["Leave", true, true]); } // and ben can see who did it
  assert.deepEqual(["Time Log", "Output Log"].map((t) => b.rows(t).length), before);
  refuses(() => b.plan("tia", leave("2027-01-05")), /can't change/);
  b.save("fay", { kind: "hours", emp: "ben", from: T, week: spreadWeek([0, 0, 0, 0, 0, 0, 0], 45), targets: {} });
  assert.deepEqual(scheduleFor(b.state, "ben", T).week, [7.5, 7.5, 7.5, 7.5, 7.5, 7.5, 0]);
});
test("admins set, change and take away goals; each is one row, recorded, and never overwritten blindly", () => {
  const b = book(), ask = (...goals: [string, number, number, string?][]) => ({ kind: "goals", goals: goals.map(([type, goal, was, month = "2027-02"]) => ({ project: "acme", month, type, goal, was })) }) as Change, n = b.rows("Project Goals").length;
  b.save("fay", ask(["reels", 30, 0], ["Calls made", 50, 40, "2027-01"]));
  assert.deepEqual(b.state.goals.map((g) => [g.month, g.type, g.goal]), [["2027-01", "Reels", 12], ["2027-01", "Calls made", 50], ["2027-02", "Reels", 30]]);
  assert.equal(b.rows("Project Goals").length, n + 1); assert.deepEqual(b.rows("Project Goals")[n].slice(0, 5), [dayNumber("2027-02-01"), "acme", "Acme", "Reels", 30]);
  assert.deepEqual(b.rows("Change Log").map((r) => r.slice(1)), [["Fay", "", "", "Goal, Acme, February 2027, Reels", "", "30"], ["Fay", "", "", "Goal, Acme, January 2027, Calls made", "40", "50"]]);
  assert.deepEqual(b.plan("fay", ask(["Reels", 30, 0])), []); // the same goal twice is not a change
  assert.throws(() => b.save("fay", ask(["Reels", 31, 0])), (e) => e instanceof Refused && e.conflict);
  b.save("fay", ask(["Reels", 0, 30])); assert.equal(b.state.goals.length, 2); b.save("fay", ask(["Reels", 5, 0])); assert.equal(b.rows("Project Goals").length, n + 1); assert.equal(b.state.goals.length, 3);
  assert.deepEqual(fromSheet(b.tabs).problems, fromSheet(make()).problems);
});
test("goals from anyone else, or that make no sense, are refused", () => {
  const b = book((t) => { t.Settings[6][1] = "Yes"; }), one = (x: object) => ({ kind: "goals", goals: [{ project: "acme", month: "2027-01", type: "Reels", goal: 5, was: 12, ...x }] }) as Change;
  for (const who of ["asha", "ben"]) refuses(() => b.save(who, one({})), /Only an admin/);
  for (const goal of [-1, 1.5, "5", NaN, 2e6]) refuses(() => b.save("fay", one({ goal })), /whole number/);
  refuses(() => b.save("fay", one({ project: "nope" })), /no longer exists/); refuses(() => b.save("fay", one({ type: "Nonsense" })), /no longer exists/); refuses(() => b.save("fay", one({ month: "2027-13" })), /not a date/); refuses(() => b.save("fay", one({ month: "2029-01" })), /within a year/);
  refuses(() => b.save("fay", one({ project: "old", was: 0 })), /was removed/); refuses(() => b.save("fay", { kind: "goals", goals: null } as unknown as Change), /not valid/);
});
