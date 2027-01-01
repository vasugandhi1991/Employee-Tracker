import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, emptyDay, key, seed, type State } from "./data.ts";
import { briefing, goalsIn, longDays, movers, outlook, realSplit, share, silentDays, silentTasks, timeEach, unlogged, weeksUpTo, withoutHours } from "./insight.ts";
import { taskSummary } from "./data.ts";

const MON = "2026-12-07", TODAY = "2026-12-16"; // a Wednesday
/** Two people due 6h Monday to Saturday since 7 December, with nothing logged. */
function team(): State {
  const s = seed(TODAY), employees = [{ id: "a", name: "Asha", dept: "tech" }, { id: "b", name: "Bina", dept: "tech" }];
  return { ...s, employees, time: {}, notes: {}, out: {}, days: {}, schedules: employees.map((e) => ({ emp: e.id, from: MON, week: [6, 6, 6, 6, 6, 6, 0] })),
    activities: employees.map((e) => ({ id: e.id + "1", emp: e.id, project: "product", name: "Work", target: 6, metrics: [] })) };
}
const log = (s: State, emp: string, date: string, hours: number, qty = 1) => { s.days[key(emp, date)] = { ...emptyDay(), submitted: true }; s.time[key(emp, date, emp + "1")] = hours; if (qty) s.out[key(emp, date, emp + "1")] = { lines: [{ metric: "Tests", qty, note: "" }] }; };
const week = (s: State, emp: string, from: string, days: number, hours: number) => { for (let i = 0; i < days; i++) log(s, emp, addDays(from, i), hours); };

test("weeks leave out those before tracking and mark the one under way", () => {
  const s = team(); week(s, "a", MON, 6, 6); week(s, "b", MON, 6, 3);
  const w = weeksUpTo(s, ["a", "b"], TODAY, TODAY);
  assert.deepEqual(w.map((x) => [x.from, x.to, x.now]), [["2026-12-07", "2026-12-13", false], ["2026-12-14", "2026-12-16", true]]);
  assert.equal(share(w[0]), 75);
  assert.equal(w[1].missing, 4);
  assert.equal(w[1].target, 24); // Monday and Tuesday for two people; today isn't in yet
});
test("movers names who gained and who slipped, only past 10 points", () => {
  const s = team(); week(s, "a", MON, 6, 3); week(s, "b", MON, 6, 6); week(s, "a", "2026-12-14", 2, 6); week(s, "b", "2026-12-14", 2, 3);
  const before = { from: MON, to: "2026-12-13" }, now = { from: "2026-12-14", to: TODAY }, m = movers(s, s.employees, before, now, TODAY);
  assert.deepEqual([m.up?.e.id, m.up?.was, m.up?.is, m.down?.e.id, m.down?.was, m.down?.is], ["a", 50, 100, "b", 100, 50]);
  assert.deepEqual(movers(s, s.employees, before, before, TODAY), { up: undefined, down: undefined });
});
test("hours without output are found with their days", () => {
  const s = team(); log(s, "a", "2026-12-14", 6, 0); log(s, "b", "2026-12-14", 6);
  const dates = ["2026-12-14", "2026-12-15"];
  assert.deepEqual(silentDays(s, "a", taskSummary(s, "a", dates, TODAY), dates), ["2026-12-14"]);
  assert.equal(silentTasks(taskSummary(s, "b", dates, TODAY)).length, 0);
});
test("the briefing covers the last working day, the week and what needs a decision", () => {
  const s = team(); log(s, "a", "2026-12-14", 6); log(s, "a", "2026-12-15", 6, 0); s.employees = [...s.employees, { id: "c", name: "Chirag", dept: "tech" }];
  assert.equal(withoutHours(s, s.employees[2], TODAY), true);
  const t = briefing(s, TODAY);
  assert.match(t, /15 Dec: 1 of 2 submitted\. Waiting for Bina\./);
  assert.match(t, /This week: 12h of 24h \(50%\)\. Behind: Bina \(12h short\)\./);
  assert.match(t, /- Set working hours for Chirag\./); assert.doesNotMatch(briefing(s, TODAY, false), /Set working hours/);
  assert.doesNotMatch(t, /missing output/); // the task has output on another day
});
test("on a Monday the briefing looks back at last week", () => {
  const s = team(); week(s, "a", MON, 6, 6); week(s, "b", MON, 6, 6);
  const t = briefing(s, "2026-12-14");
  assert.match(t, /12 Dec: all 2 submitted\./); assert.match(t, /Last week: 72h of 72h \(100%\)\. No one is behind\./); assert.doesNotMatch(t, /Needs you/);
});
test("a real split adds up to the day, and is only offered with enough days and a real difference", () => {
  const s = team(); s.activities = [...s.activities, { id: "a2", emp: "a", project: "product", name: "Calls", target: 0, metrics: [] }, { id: "a3", emp: "a", project: "product", name: "Sheets", target: 0, metrics: [] }];
  const fill = (n: number) => { for (let i = 0; i < n; i++) { const d = addDays(MON, i); log(s, "a", d, 2); s.time[key("a", d, "a2")] = 2; s.time[key("a", d, "a3")] = 3; } };
  fill(4); assert.equal(realSplit(s, "a", TODAY, 6), null);
  fill(6); const r = realSplit(s, "a", TODAY, 6)!;
  assert.equal(r.days, 6); assert.equal(Object.values(r.split).reduce((x, y) => x + y, 0), 6); assert.equal(r.split.a3, 2.5);
  const t = team(); week(t, "b", MON, 6, 5); assert.equal(realSplit(t, "b", TODAY, 6), null); // one task, already right
});
test("unlogged time is what punches show beyond tasks and lunch", () => {
  const d = { in: "2026-12-16T10:00:00", out: "2026-12-16T18:45:00" };
  assert.equal(unlogged(d, 0.75, 5), 3); assert.equal(unlogged(d, 0.75, 7.75), 0); assert.equal(unlogged(d, 0.75, 10), 0); assert.equal(unlogged({ in: d.in }, 0.75, 1), 0);
});
test("the outlook ends at the usual pace, and at best with full hours from here", () => {
  const s = team(); week(s, "a", MON, 6, 3); week(s, "b", MON, 6, 3); for (const e of ["a", "b"]) for (const d of ["2026-12-14", "2026-12-15"]) log(s, e, d, 3);
  // Half pace throughout: 12h done of 72h this week, 48h left from today.
  assert.deepEqual(outlook(s, ["a", "b"], "2026-12-14", "2026-12-20", TODAY), { pace: 50, likely: 50, best: 83 });
  s.time[key("a", TODAY, "a1")] = 6; // typed in but not submitted: counted once
  assert.deepEqual(outlook(s, ["a", "b"], "2026-12-14", "2026-12-20", TODAY), { pace: 50, likely: 54, best: 83 });
  assert.equal(outlook(s, ["a", "b"], MON, "2026-12-13", TODAY), null);
  const n = team(); assert.equal(outlook({ ...n, settings: { ...n.settings, start: "2026-12-15" } }, ["a"], "2026-12-14", "2026-12-20", TODAY), null);
});
test("long days count from ten hours, and a single one is left out", () => {
  const s = team(); log(s, "a", MON, 10); log(s, "a", addDays(MON, 1), 9.75); log(s, "b", MON, 12); log(s, "b", addDays(MON, 1), 10);
  const d = [MON, addDays(MON, 1)];
  assert.deepEqual([longDays(s, "a", d), longDays(s, "b", d)], [[], d]);
});
test("time each uses only days with a result, and says when hours are shared", () => {
  const s = team(), d = [MON, addDays(MON, 1), addDays(MON, 2)], rows = () => s.employees.map((e) => ({ e, rows: taskSummary(s, e.id, d, TODAY) }));
  log(s, "a", d[0], 2, 4); log(s, "a", d[1], 5, 0); log(s, "b", d[0], 1, 2);
  assert.deepEqual(timeEach(s, rows(), d), { tests: { each: 30, shared: false } });
  s.out[key("a", d[0], "a1")].lines.push({ metric: "Bugs", qty: 2, note: "" });
  assert.deepEqual(timeEach(s, rows(), d), { tests: { each: 30, shared: true } }); // two bugs are too few to judge
});
test("a goal counts the project's output in its month and ends at the usual pace", () => {
  const s = team(); s.goals = [{ project: s.activities[0].project, month: "2026-12", type: "Tests", goal: 20 }];
  for (let i = 0; i < 6; i++) log(s, "a", addDays(MON, i), 6, 2);
  const [g] = goalsIn(s, "2026-12", TODAY); assert.equal(g.made, 12); assert.ok(g.likely !== null && g.likely > 12);
  assert.equal(goalsIn({ ...s, goals: [{ ...s.goals[0], goal: 12 }] }, "2026-12", TODAY)[0].likely, null); // reached
  assert.equal(goalsIn({ ...s, goals: [{ ...s.goals[0], partial: true }] }, "2026-12", TODAY)[0].likely, null);
  assert.deepEqual([goalsIn(s, "2026-12", "2027-01-05")[0].made, goalsIn(s, "2026-12", "2027-01-05")[0].likely, goalsIn(s, "2026-11", TODAY).length], [12, null, 0]);
  assert.match(briefing(s, TODAY), /Goals for December: 0 of 1 reached/);
});
