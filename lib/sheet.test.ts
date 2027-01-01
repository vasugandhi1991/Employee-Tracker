import test from "node:test";
import assert from "node:assert/strict";
import { key, monthSummary, outputType, periodStats, planFor, scheduleFor, targetOn, taskTarget, todayIn, tasksOn } from "./data.ts";
import { fromSheet, sheetDate, sheetNumber } from "./sheet.ts";
import { make } from "./sheet.fixture.ts";

test("dates and numbers are read in every form a sheet gives", () => {
  assert.deepEqual([46388, 46388.7, "2027-01-01", "01 Jan 2027", "1 January 2027"].map(sheetDate), Array(5).fill("2027-01-01"));
  assert.deepEqual(["", "31 Feb 2027", "2027-13-01", "soon", 0].map(sheetDate), Array(5).fill(""));
  assert.deepEqual(["90%", 0.9, " 7.5 ", "", "abc"].map(sheetNumber), [0.9, 0.9, 7.5, null, null]);
});
test("people, projects and outputs come across with the sheet's IDs", () => {
  const { state: s, problems } = fromSheet(make());
  assert.deepEqual(s.employees, [{ id: "asha", name: "Asha", dept: "SALES" }, { id: "ben", name: "Ben", dept: "SALES", left: "2027-01-13" }, { id: "tia", name: "Tia", dept: "LAB" }]);
  assert.deepEqual(s.projects.map((p) => [p.id, p.depts, p.removed]), [["acme", ["SALES", "LAB"], undefined], ["old", ["SALES"], "2026-10-05"]]);
  assert.deepEqual(s.outputs, { SALES: ["Calls made", "Acme reels"], LAB: ["Calls made"] });
  assert.equal(outputType("Acme reels", s.outputTypes), "Reels");
  assert.deepEqual(s.activities[0], { id: "asha-01", emp: "asha", project: "acme", name: "Selling", target: 6, metrics: ["Calls made", "Acme reels"] });
  assert.deepEqual(s.settings, { start: "2027-01-01", timezone: "Asia/Kolkata", lunch: 0.5, editDays: 2, behind: 0.8, managersEdit: false });
  assert.deepEqual(problems.map((p) => p.text), ["Tia has no working hours or tasks yet."]);
});
test("no Gmail address reaches the browser's data", () => assert.ok(!JSON.stringify(fromSheet(make()).state).includes("@")));
test("hours and targets that change on different dates are combined", () => {
  const { state: s } = fromSheet(make()), [sell, admin] = s.activities;
  assert.deepEqual(["2027-01-04", "2027-01-15", "2027-02-01"].map((d) => [taskTarget(s, sell, d), taskTarget(s, admin, d)]), [[6, 0], [6, 2], [5, 2]]);
  assert.deepEqual(scheduleFor(s, "asha", "2027-02-01").week, [8, 8, 8, 8, 8, 4, 0]); assert.deepEqual(planFor(s, "asha", "2026-12-31").week, [8, 8, 8, 8, 8, 4, 0]);
});
test("nothing is expected before tracking starts or after someone leaves", () => {
  const t = make(); t["Working Hours"][1][1] = 46357; const { state: s } = fromSheet(t); // hours from 1 December
  assert.equal(targetOn(s, "asha", "2026-12-31"), 0); assert.equal(targetOn(s, "asha", "2027-01-01"), 8);
  assert.equal(targetOn(s, "ben", "2027-01-13"), 8); assert.equal(targetOn(s, "ben", "2027-01-14"), 0);
  assert.deepEqual(periodStats(s, "asha", "2026-12-01", "2027-01-02", "2027-01-02").missing, ["2027-01-01"]);
  assert.ok(tasksOn(s, "ben", "2027-01-07").length && !tasksOn(s, "ben", "2027-01-08").length);
});
test("logs come back, and the latest row for an entry wins", () => {
  const { state: s } = fromSheet(make()), k = key("asha", "2027-01-04", "asha-01");
  assert.equal(s.time[k], 5.5); assert.deepEqual(s.out[k].lines, [{ metric: "Calls made", qty: 7, note: "" }, { metric: "", qty: 0, note: "Slow day" }]);
  const day = s.days[key("asha", "2027-01-04")]; assert.deepEqual([day.type, day.lunch, day.remarks, day.submitted, day.unlocked], ["Full", 1, "Busy", true, true]);
  assert.equal(targetOn(s, "asha", "2027-01-05"), 0); // leave
  assert.equal(monthSummary(s, "asha", "2027-01").find((r) => r.task.id === "asha-01")!.spent, 5.5);
});
test("columns can move, and a bad row is reported and skipped without stopping the rest", () => {
  const moved = make(); moved.Tasks = moved.Tasks.map((r) => [...r].concat(Array(6 - r.length).fill("")).reverse());
  assert.deepEqual(fromSheet(moved), fromSheet(make()));
  const t = make(); t.Tasks.push(["asha-01", "asha", "acme", "Copy"], ["x-1", "nobody", "acme", "X"], ["x-2", "asha", "nowhere", "X"]);
  t["Task Targets"].push(["asha-02", "soon", 2], ["asha-02", 46388, 30]); t["Working Hours"].push(["tia", 46388, "eight", 8, 8, 8, 8, 8, 0]); t.Settings[3][1] = "lots"; delete t["Task Outputs"];
  const { state: s, problems } = fromSheet(t);
  assert.equal(s.activities.length, 3); assert.equal(s.settings.lunch, 0.75);
  assert.deepEqual(problems.map((p) => `${p.tab} ${p.row ?? "-"}`), ["Settings 4", "Tasks 5", "Tasks 6", "Tasks 7", "Task Outputs -", "Task Targets 5", "Task Targets 6", "Working Hours 4", "Employees 5"]);
});
test("people who share a first name are shown in full", () => {
  const t = make(); t.Employees.push(["Asha Das", "LAB", "", "das@example.com", "FAY", "EMPLOYEE", "asha2", "fay"]);
  assert.deepEqual(fromSheet(t).state.employees.map((e) => e.name), ["Asha Rao", "Ben", "Tia", "Asha Das"]);
});
test("today follows the team's timezone", () => assert.equal(todayIn("Asia/Kolkata", new Date("2026-12-31T19:00:00Z")), "2027-01-01"));
test("goals are read by month, the latest row wins, and rows that can't be used are reported", () => {
  const t = make(); t["Project Goals"].push([46392, "acme", "", "reels", 20], [46388, "acme", "", "Calls made", ""], [46388, "gone", "", "Reels", 1], [46388, "acme", "", "Kites", 1], ["soon", "acme", "", "Reels", 1], [46388, "acme", "", "Reels", "many"]);
  const { state, problems } = fromSheet(t); assert.deepEqual(state.goals, [{ project: "acme", month: "2027-01", type: "Reels", goal: 20 }]);
  assert.deepEqual(problems.filter((p) => p.tab === "Project Goals").map((p) => p.row), [6, 7, 8, 9]);
});
