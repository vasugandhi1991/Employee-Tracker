import test from "node:test";
import assert from "node:assert/strict";
import { addDays, addOutput, emptyDay, key, loggedOn, metricTotals, monday, monthDates, monthsFor, monthSummary, outputName, periodStats, planFor, seed, setSchedule, spreadWeek, sum, targetOn, tasksOn, taskSummary, teamOutputs, workDays, outputType, presence, range, shareOf, totals, weekday } from "./data.ts";
const T = "2026-12-30"; // a Wednesday
test("targets match the responsibilities sheet", () => {
  const s = seed(T);
  assert.deepEqual(s.employees.slice(0, 4).map((e) => targetOn(s, e.id, T)), [9.5, 7.5, 7, 6]);
  assert.equal(weekday(T), 2); assert.equal(monday(T), "2026-12-28"); assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});
test("weekly totals equal the sum of days and leave out lunch", () => {
  const s = seed(T), a = "2026-12-21", days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(a, i));
  for (const e of s.employees) assert.equal(periodStats(s, e.id, a, days[6], T).logged, sum(days.map((d) => loggedOn(s, e.id, d))));
  const before = loggedOn(s, "piyush", a); s.days[key("piyush", a)].lunch = 3; assert.equal(loggedOn(s, "piyush", a), before);
});
test("spreading a weekly total always adds back up", () => {
  for (const t of [45, 40, 50.25, 7, 0]) assert.equal(sum(spreadWeek([8, 8, 8, 8, 8, 8, 0], t)), t);
  assert.equal(spreadWeek([8, 8, 8, 8, 8, 0, 0], 40)[5], 0);
  assert.equal(sum(spreadWeek([0, 0, 0, 0, 0, 0, 0], 30)), 30);
});
test("new working hours leave earlier dates alone", () => {
  const s = setSchedule(seed(T), "karan", "2026-12-28", [8, 8, 8, 8, 8, 0, 0]);
  assert.equal(targetOn(s, "karan", "2026-12-26"), 7); assert.equal(targetOn(s, "karan", "2026-12-28"), 8);
  assert.equal(targetOn(s, "piyush", "2026-12-28"), 9.5);
});
test("leave expects no hours, unsubmitted days are missing", () => {
  const s = seed(T); s.days[key("ronit", "2026-12-28")] = { ...emptyDay(), type: "Leave", submitted: true };
  assert.equal(targetOn(s, "ronit", "2026-12-28"), 0);
  assert.deepEqual(periodStats(s, "karan", "2026-12-28", T, T).missing, ["2026-12-29"]);
});
test("output belongs to tasks and adds up by project", () => {
  const s = seed(T), dates = ["2026-12-28", "2026-12-29"];
  for (const k of Object.keys(s.time)) { const o = s.out[k]; assert.ok(o.lines.length, k); }
  const all = metricTotals(s, "ronit", dates)["Calls made"];
  assert.ok(all > 0);
  assert.equal(all, metricTotals(s, "ronit", dates, "pidilite")["Calls made"] + metricTotals(s, "ronit", dates, "sample")["Calls made"]);
});
test("a removed task stays visible only on days that hold its hours", () => {
  const s = seed(T), a = s.activities.find((x) => x.emp === "ronit")!; a.removed = T;
  assert.ok(tasksOn(s, "ronit", "2026-12-29").includes(a)); assert.ok(!tasksOn(s, "ronit", T).includes(a));
});
test("a task removed today can still be filled in for yesterday", () => {
  const s = seed(T), a = s.activities.find((x) => x.emp === "piyush")!; a.removed = T;
  delete s.time[key("piyush", "2026-12-29", a.id)];
  assert.ok(tasksOn(s, "piyush", "2026-12-29").includes(a));
});
test("someone with no working hours is expected to do nothing", () => {
  const s = seed(T); s.employees.push({ id: "new", name: "New", dept: "tech" });
  assert.equal(targetOn(s, "new", T), 0); assert.deepEqual(periodStats(s, "new", "2026-12-01", T, T), { logged: 0, target: 0, missing: [] });
  assert.deepEqual(taskSummary(s, "new", [T], T), []);
});
test("days before a person's first schedule are never missed", () => {
  const s = seed(T); s.days = {}; s.time = {}; s.schedules = s.schedules.map((x) => ({ ...x, from: "2026-12-29" }));
  assert.deepEqual(periodStats(s, "piyush", "2026-12-01", T, T), { logged: 0, target: 9.5, missing: ["2026-12-29"] });
  assert.equal(sum(planFor(s, "piyush", "2026-12-01").week), 57);
});
test("month summary covers the whole month and matches the days", () => {
  const s = seed(T); // December 2026 has 27 days that are not Sundays
  const rows = monthSummary(s, "ronit", "2026-12"), exec = rows.find((r) => r.task.id === "a6")!;
  assert.equal(exec.target, 4.5 * 27);
  assert.equal(sum(rows.map((r) => r.spent)), sum(monthDates("2026-12").map((d) => loggedOn(s, "ronit", d))));
  assert.deepEqual(monthsFor(s, "ronit", T), ["2026-12", "2026-11"]);
  s.days[key("ronit", "2026-12-31")] = { ...emptyDay(), type: "Leave", submitted: true };
  assert.equal(monthSummary(s, "ronit", "2026-12").find((r) => r.task.id === "a6")!.target, 4.5 * 26);
});
test("changing a task target leaves the previous month alone", () => {
  const s = seed(T), before = monthSummary(s, "ronit", "2026-11");
  const t = setSchedule(s, "ronit", "2026-12-01", [8, 8, 8, 8, 8, 4, 0], { a6: 5 });
  assert.deepEqual(monthSummary(t, "ronit", "2026-11"), before);
  assert.equal(monthSummary(t, "ronit", "2026-12").find((r) => r.task.id === "a6")!.target, 5 * 23 + 2.5 * 4);
});
test("several outputs of one kind on a task add together", () => {
  assert.deepEqual(totals([{ metric: "Videos closed", qty: 2, note: "Creator A" }, { metric: "Videos closed", qty: 1, note: "Creator B" },
    { metric: "Calls made", qty: 14, note: "" }, { metric: "", qty: 0, note: "Waiting on brand" }]), { "Videos closed": 3, "Calls made": 14 });
});
test("new output names join the list once", () => {
  let s = seed(T); const n = s.outputs.pidilite.length;
  assert.equal(outputName(s.outputs.pidilite, "  calls   MADE "), "Calls made");
  for (const typed of ["invoices  cleared", "Invoices Cleared"]) s = addOutput(s, "pidilite", outputName(s.outputs.pidilite, typed));
  assert.equal(s.outputs.pidilite.length, n + 1); assert.ok(!s.outputs.design.includes("Invoices cleared")); assert.equal(s.outputs.pidilite.at(-1), "Invoices cleared"); assert.equal(outputName([], "  "), "");
});
test("design weekly hours match their sheet and carry into the month", () => {
  const s = seed(T);
  const week = (e: string) => sum(s.schedules.find((x) => x.emp === e)!.week);
  assert.deepEqual(["nikhil", "nitish", "vansh", "rohan"].map(week), [52, 52, 52, 40]);
  const reels = monthSummary(s, "nikhil", "2026-12").find((r) => r.task.name === "AI reels")!; // 18h a week is 3h a day
  assert.ok(Math.abs(reels.target - 81) <= 0.75, String(reels.target));
});
test("departments keep separate outputs", () => {
  const s = seed(T);
  assert.ok(s.outputs.design.includes("Fevikwik AI reels") && !s.outputs.design.includes("Calls made"));
  assert.ok(s.outputs.pidilite.includes("Calls made") && !s.outputs.pidilite.some((x) => x.includes("Fevikwik")));
  assert.ok(s.outputs.tech.includes("Bugs fixed") && !s.outputs.tech.includes("Calls made"));
});
test("project targets and hours add up to each person's own totals", () => {
  const s = seed(T), dates = range("2026-12-14", T);
  for (const e of s.employees) {
    const rows = taskSummary(s, e.id, dates, T), st = periodStats(s, e.id, dates[0], T, T);
    assert.ok(Math.abs(sum(rows.map((r) => r.target)) - st.target) < 0.05, `${e.id} ${sum(rows.map((r) => r.target))} ${st.target}`);
    assert.equal(sum(rows.map((r) => r.spent)), st.logged);
  }
});
test("team output adds everyone up across brands, spellings and departments", () => {
  const people = [
    { id: "nikhil", rows: [{ qty: { "Feviseal AI reels": 3, "Fevikwik AI reels": 2, "Feviseal carousels": 1 } }] },
    { id: "vansh", rows: [{ qty: { "Araldite AI reels": 7 } }] }, { id: "piyush", rows: [{ qty: { "ai reels": 3 } }] }];
  const kinds = seed(T).outputTypes, [reels, carousels] = teamOutputs(people, kinds);
  assert.equal(reels.name, "AI reels"); assert.equal(reels.total, 15);
  assert.deepEqual(reels.by, { nikhil: 5, vansh: 7, piyush: 3 }); assert.equal(carousels.total, 1);
  assert.equal(outputType("Other posts/designs", kinds), "Posts/designs"); assert.equal(outputType("Other reels", kinds), "Other reels"); assert.equal(outputType("brand new", kinds), "Brand new");
});
test("a half day expects half the hours, shared across tasks as usual", () => {
  const s = seed(T), d = "2026-12-30"; s.days[key("karan", d)] = { ...emptyDay(), submitted: true };
  const full = targetOn(s, "karan", d), task = taskSummary(s, "karan", [d], T).map((r) => r.target);
  s.days[key("karan", d)] = { ...emptyDay(), type: "Half", submitted: true };
  assert.equal(targetOn(s, "karan", d), full / 2); taskSummary(s, "karan", [d], T).filter((r) => r.target > 0).forEach((r, i) => assert.ok(Math.abs(r.target - task.filter((x) => x > 0)[i] / 2) < 1e-9));
  assert.equal(shareOf(s, "karan", d, "Half"), shareOf(s, "karan", d, "Full") / 2); assert.equal(shareOf(s, "karan", d, "Leave"), 0);
});
test("presence follows the punches", () => {
  const s = seed(T), k = key("karan", T), at = (x: string) => presence(s, "karan", T, T + x).is;
  delete s.days[k]; assert.equal(at("T10:00:00"), "offline");
  s.days[k] = { ...emptyDay(), in: T + "T10:00:00" }; assert.equal(at("T12:00:00"), "active"); s.days[k].out = T + "T19:00:00"; assert.equal(at("T20:00:00"), "finished");
  s.days[k] = { ...emptyDay(), type: "Leave", submitted: true }; assert.equal(at("T12:00:00"), "leave");
});
test("days worked count a half day as half, and today only once it is submitted", () => {
  const s = seed(T), all = range("2026-12-21", T); s.days = {}; const put = (d: string, type: "Full" | "Half" | "Leave") => { s.days[key("karan", d)] = { ...emptyDay(), type, submitted: true }; };
  put("2026-12-21", "Full"); put("2026-12-22", "Half"); put("2026-12-23", "Leave");
  assert.deepEqual(workDays(s, "karan", all, T), { worked: 1.5, due: 8, full: 1, half: 1, leave: 1 }); // Monday to Saturday, then Monday and Tuesday
  put(T, "Full"); assert.deepEqual([workDays(s, "karan", all, T).worked, workDays(s, "karan", all, T).due], [2.5, 9]);
  put("2026-12-27", "Full"); assert.deepEqual([workDays(s, "karan", all, T).worked, workDays(s, "karan", all, T).due], [3.5, 9]); // a Sunday worked is extra
});
