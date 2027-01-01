import test from "node:test";
import assert from "node:assert/strict";
import { below, can, dayOpen, scope, viewerFor, type Action, type Person } from "./access.ts";
import { key } from "./data.ts";
import { fromSheet } from "./sheet.ts";
import { make } from "./sheet.fixture.ts";

// fay (admin) > asha (manager) > ben > cal, and fay > tia. Entries for asha, ben and tia.
const T = "2027-01-06";
const load = (edit?: (t: ReturnType<typeof make>) => void) => {
  const t = make(); t.Employees.push(["Cal Fox", "SALES", "", "cal.fox@gmail.com", "BEN", "EMPLOYEE", "cal", "ben"]);
  t["Time Log"].push(["t2", 46391, "ben", "", "", "ben-01", "", 4]); t.Outputs.push(["L2", "LAB", "Secret samples", "Samples"]);
  t.Projects.push(["hush", "Hush project", "LAB"]); t.Tasks.push(["tia-01", "tia", "hush", "Lab work"]); t["Time Log"].push(["t3", 46391, "tia", "", "", "tia-01", "", 7]);
  t["Working Hours"].push(["tia", 46388, 7, 7, 7, 7, 7, 0, 0]); t["Day Status"].push(["d3", 46391, "tia", "", "Working", 1, "Lab secret", "", "x"]);
  edit?.(t); return fromSheet(t);
};
const as = (email: string, edit?: Parameters<typeof load>[0], today = T) => { const x = load(edit); return { ...x, v: viewerFor(x.people, email, today, x.state.settings.managersEdit)! }; };
const ALL: Action[] = ["view", "log", "tasks", "correct", "unlock", "hours"];
const allowed = (v: ReturnType<typeof as>["v"], emp: string) => ALL.filter((a) => can(v, a, emp));

test("sign-in matches the Gmail in Employees and nobody else", () => {
  assert.equal(as("ASHA@example.com ").v.id, "asha"); assert.equal(as("calfox@gmail.com").v.id, "cal");
  for (const no of ["stranger@example.com", "", "@", "asha", "asha@example.com.evil.com", "a.sha@example.com"]) assert.equal(as(no).v, null, no);
});
test("someone who has left, or shares a Gmail, is refused", () => {
  assert.ok(as("ben@example.com", undefined, "2027-01-13").v); assert.equal(as("ben@example.com", undefined, "2027-01-14").v, null);
  const twice = (t: ReturnType<typeof make>) => { t.Employees[4][3] = "ASHA@example.com"; };
  assert.equal(as("asha@example.com", twice).v, null); assert.equal(load(twice).problems.filter((p) => p.text.includes("neither can sign in")).length, 2);
});
test("an unknown access level gives the least access", () => {
  const { v, problems } = as("asha@example.com", (t) => { t.Employees[2][5] = "SUPERUSER"; });
  assert.equal(v.access, "EMPLOYEE"); assert.deepEqual(v.team, []); assert.ok(problems.some((p) => p.text.includes("Treated as EMPLOYEE")));
});
test("a team goes all the way down, and a loop in the sheet ends", () => {
  assert.deepEqual(as("asha@example.com").v.team.sort(), ["ben", "cal"]);
  const p = (id: string, manager: string): Person => ({ id, name: id, email: "", access: "MANAGER", manager, logs: true });
  assert.deepEqual(below([p("a", "c"), p("b", "a"), p("c", "b")], "a").sort(), ["b", "c"]);
});
test("a manager who can't be matched is reported and gives nobody access", () => {
  const { v, problems } = as("asha@example.com", (t) => { t.Employees[3][7] = "Check name"; });
  assert.deepEqual(v.team, []); assert.ok(problems.some((p) => p.text === "Reports to ASHA does not match one other employee."));
});
test("each access level can do exactly what the plan's table says", () => {
  const ben = as("ben@example.com").v, asha = as("asha@example.com").v, fay = as("fay@example.com").v;
  assert.deepEqual(["ben", "asha", "tia", "cal"].map((e) => allowed(ben, e)), [["view", "log", "tasks"], [], [], []]); // cal reports to ben, but ben is not a manager
  assert.deepEqual(["asha", "ben", "cal", "tia", "fay"].map((e) => allowed(asha, e)), [["view", "log", "tasks"], ["view"], ["view"], [], []]);
  for (const e of ["asha", "ben", "tia"]) assert.deepEqual(allowed(fay, e), ["view", "correct", "unlock", "hours"]);
  assert.deepEqual(allowed(fay, "fay"), ["view", "correct", "unlock", "hours"]); // founders don't log a day
});
test("managers can correct their team, never themselves, only when Settings says so", () => {
  const { v } = as("asha@example.com", (t) => { t.Settings[6][1] = "Yes"; });
  assert.ok(can(v, "correct", "ben") && can(v, "hours", "cal")); assert.ok(!can(v, "correct", "asha") && !can(v, "hours", "asha") && !can(v, "correct", "tia"));
});
test("an employee is sent only their own data", () => {
  const { v, state } = as("ben@example.com"), s = scope(state, v), text = JSON.stringify(s);
  assert.deepEqual(s.employees.map((e) => e.id), ["ben"]); assert.deepEqual(Object.keys(s.time), [key("ben", "2027-01-04", "ben-01")]);
  assert.deepEqual([s.days, s.out], [{}, {}]); assert.ok(s.activities.every((a) => a.emp === "ben") && s.schedules.every((x) => x.emp === "ben"));
  for (const hidden of ["asha", "tia", '"cal"', "fay", "Busy", "Slow day", "LAB", "Secret", "hush", "secret samples"]) assert.ok(!text.includes(hidden), hidden);
});
test("a manager is sent their team and themselves, not other teams", () => {
  const { v, state } = as("asha@example.com"), s = scope(state, v), text = JSON.stringify(s);
  assert.deepEqual(s.employees.map((e) => e.id).sort(), ["asha", "ben", "cal"]); assert.equal(Object.keys(s.time).length, 2);
  for (const hidden of ["tia", "Lab", "LAB", "hush", "samples"]) assert.ok(!text.includes(hidden), hidden);
});
test("managers get their team's goals, marked when others add to them, and employees get none", () => {
  const goals = (who: string) => { const { v, state } = as(`${who}@example.com`); return scope(state, v).goals.map((g) => [g.type, g.goal, !!g.partial]); };
  assert.deepEqual(goals("fay"), [["Reels", 12, false], ["Calls made", 40, false]]); assert.deepEqual(goals("ben"), []);
  assert.deepEqual(goals("asha").filter(([t]) => t === "Reels"), [["Reels", 12, false]]);
});
test("an admin is sent everyone", () => { const { v, state } = as("fay@example.com"); assert.deepEqual(scope(state, v), state); });
test("only recent or unlocked days are open to the person themselves", () => {
  const { state: s } = load(); // two days back; 4 January is unlocked for asha
  assert.deepEqual(["2027-01-07", "2027-01-06", "2027-01-04", "2027-01-03"].map((d) => dayOpen(s, "ben", d, T)), [false, true, true, false]);
  assert.ok(dayOpen(s, "asha", "2027-01-04", "2027-01-20")); assert.ok(!dayOpen(s, "asha", "2027-01-05", "2027-01-20"));
});
