// Turns the rows of the database sheet into the app's State. Values are as the Sheets API gives them unformatted.
// Nothing private (Gmail, designation) goes into State, because State is sent to the browser. People stays on the server.
import { emailKey, type Access, type Person } from "./access.ts";
import { stampTime } from "./edits.ts";
import { addDays, DEFAULTS, emptyDay, iso, key, monthOf, nameKey, type Activity, type Day, type DayType, type Employee, type Goal, type Project, type Schedule, type Settings, type State } from "./data.ts";

export type Cell = string | number | boolean;
export type Tabs = Record<string, Cell[][]>;
/** Something in the sheet that needs fixing by hand. The row it is on was skipped, or a default was used. */
export type Problem = { tab: string; row?: number; text: string };
type Row = { n: number; get: (column: string) => string; raw: (column: string) => Cell };

export const DAY_COLUMNS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const NEEDED: Record<string, string[]> = {
  Employees: ["Emp Name", "Department", "Gmail ID", "Reports to", "Access Level", "Employee ID", "Manager ID", "Left on"], Departments: ["Department", "Display name", "Removed on"],
  Projects: ["Project ID", "Project name", "Departments", "Removed on"], Outputs: ["Output ID", "Department", "Output name", "Output type", "Removed on"],
  Tasks: ["Task ID", "Employee ID", "Project ID", "Task name", "Removed on"], "Task Outputs": ["Task ID", "Output ID"],
  "Task Targets": ["Task ID", "Starts from", "Hours on a full day"], "Working Hours": ["Employee ID", "Starts from", ...DAY_COLUMNS],
  "Day Status": ["Date", "Employee ID", "Day type", "Lunch hours", "Remarks", "Improvement areas", "Submitted at", "Unlocked", "Punch in", "Punch out"],
  "Time Log": ["Date", "Employee ID", "Task ID", "Hours", "Note"], "Output Log": ["Entry ID", "Date", "Employee ID", "Task ID", "Output ID", "Quantity", "Note"],
  "Project Goals": ["Month", "Project ID", "Project", "Output type", "Goal", "Updated at", "Updated by"],
  "Change Log": ["Changed at", "Changed by", "Employee ID", "For date", "What changed", "Before", "After"], Settings: ["Setting", "Value"],
};
export const TAB_NAMES = Object.keys(NEEDED);
/** For copies made before a tab was added: the tab with only its headings. */
export const emptyTab = (tab: string): Cell[][] => [[...NEEDED[tab]]];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** A sheet date as yyyy-mm-dd: a day number, "2027-01-01" or "01 Jan 2027". Empty when it is not a date. */
export function sheetDate(v: Cell): string {
  if (typeof v === "number") return v >= 1 ? addDays("1899-12-30", Math.floor(v)) : "";
  const t = String(v).trim(), a = /^(\d{4})-(\d\d)-(\d\d)/.exec(t), b = /^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{4})/i.exec(t);
  const [y, m, d] = a ? [+a[1], +a[2] - 1, +a[3]] : b ? [+b[3], MONTHS.indexOf(b[2].toLowerCase()), +b[1]] : [0, -1, 0];
  const made = new Date(y, m, d, 12);
  return m >= 0 && made.getMonth() === m && made.getDate() === d ? iso(made) : "";
}
/** A number, or null when the cell is empty or not a number. "90%" is 0.9. */
export function sheetNumber(v: Cell): number | null {
  if (typeof v === "number") return v;
  const t = String(v).trim(), n = Number(t.replace(/%$/, ""));
  return !t || !Number.isFinite(n) ? null : t.endsWith("%") ? n / 100 : n;
}

export function fromSheet(tabs: Tabs): { state: State; people: Person[]; problems: Problem[] } {
  const problems: Problem[] = [];
  const bad = (tab: string, row: Row | undefined, text: string) => { problems.push({ tab, row: row?.n, text }); };
  /** Rows by column name, so moving a column in the sheet does no harm. */
  const rows = (tab: string): Row[] => {
    const all = tabs[tab], head = (all?.[0] ?? []).map((x) => nameKey(String(x)));
    if (!all) { bad(tab, undefined, "This tab is missing."); return []; }
    const lost = NEEDED[tab].filter((c) => !head.includes(nameKey(c)));
    if (lost.length) bad(tab, undefined, `Missing column: ${lost.join(", ")}.`);
    return all.slice(1).map((cells, i) => {
      const raw = (c: string): Cell => cells[head.indexOf(nameKey(c))] ?? "";
      return { n: i + 2, raw, get: (c: string) => String(raw(c)).trim() };
    }).filter((_, i) => all[i + 1].some((x) => String(x).trim()));
  };
  /** The date in a column. Empty is fine; anything else that is not a date is reported. */
  const dateIn = (tab: string, r: Row, column: string, needed = false) => {
    const d = sheetDate(r.raw(column));
    if (!d && (needed || r.get(column))) bad(tab, r, `${column} is not a date.`);
    return d;
  };
  const hoursIn = (v: Cell) => { const n = sheetNumber(v); return n !== null && n >= 0 && n <= 24 ? n : null; };
  /** Rows with an ID that is filled in and not used before. */
  const unique = (tab: string, column: string) => {
    const seen = new Set<string>();
    return rows(tab).filter((r) => {
      const id = r.get(column);
      if (!id || seen.has(id)) { bad(tab, r, id ? `${column} ${id} is used more than once.` : `${column} is empty.`); return false; }
      return seen.add(id);
    });
  };

  const settings = readSettings(rows("Settings"), bad);
  const depts = unique("Departments", "Department").filter((r) => !dateIn("Departments", r, "Removed on")).map((r) => ({ id: r.get("Department"), name: r.get("Display name") || r.get("Department") }));
  const deptOf = (typed: string) => depts.find((d) => nameKey(d.id) === nameKey(typed))?.id;

  // Founders (department ALL) can sign in but do not log hours, so they are not in the lists and totals.
  const listed = unique("Employees", "Employee ID"), founders = new Set(listed.filter((r) => nameKey(r.get("Department")) === "all").map((r) => r.get("Employee ID")));
  const first = (r: Row) => r.get("Emp Name").split(/\s+/)[0], shared = (n: string) => listed.filter((r) => nameKey(first(r)) === nameKey(n)).length > 1;
  const shown = (r: Row) => (shared(first(r)) ? r.get("Emp Name") : first(r)) || r.get("Employee ID");
  const employees: Employee[] = listed.flatMap((r) => {
    if (founders.has(r.get("Employee ID"))) return [];
    const dept = deptOf(r.get("Department")), left = dateIn("Employees", r, "Left on");
    if (!dept) { bad("Employees", r, `Department ${r.get("Department") || "(empty)"} is not in Departments.`); return []; }
    return [{ id: r.get("Employee ID"), name: shown(r), dept, ...(left && { left }) }];
  }).sort((a, b) => depts.findIndex((d) => d.id === a.dept) - depts.findIndex((d) => d.id === b.dept)); // departments together, otherwise in the sheet's order
  const staff = new Set(employees.map((e) => e.id));
  const people: Person[] = listed.map((r) => {
    const id = r.get("Employee ID"), email = r.get("Gmail ID"), level = r.get("Access Level").toUpperCase(), manager = r.get("Manager ID"), boss = nameKey(r.get("Reports to")), left = sheetDate(r.raw("Left on"));
    const access = (["EMPLOYEE", "MANAGER", "ADMIN"] as Access[]).find((a) => a === level);
    if (!access) bad("Employees", r, `Access Level ${r.get("Access Level") || "(empty)"} is not Admin, MANAGER or EMPLOYEE. Treated as EMPLOYEE.`);
    if (!email.includes("@")) bad("Employees", r, `${shown(r)} has no Gmail, so they can't sign in.`);
    else if (listed.some((x) => x !== r && emailKey(x.get("Gmail ID")) === emailKey(email))) bad("Employees", r, `${shown(r)}'s Gmail is used by someone else too, so neither can sign in.`);
    const known = manager !== id && listed.some((x) => x.get("Employee ID") === manager);
    if (!known && (manager || (boss && boss !== "na"))) bad("Employees", r, `Reports to ${r.get("Reports to") || manager} does not match one other employee.`);
    return { id, name: shown(r), email, access: access ?? "EMPLOYEE", manager: known ? manager : "", logs: staff.has(id), ...(left && { left }) };
  });
  const person = (tab: string, r: Row) => {
    const id = r.get("Employee ID");
    if (!staff.has(id) && !founders.has(id)) bad(tab, r, `Employee ID ${id || "(empty)"} is not in Employees.`);
    return staff.has(id) ? id : "";
  };

  const projects: Project[] = unique("Projects", "Project ID").map((r) => {
    const typed = r.get("Departments").split(",").map((x) => x.trim()).filter(Boolean);
    for (const t of typed) if (!deptOf(t)) bad("Projects", r, `Department ${t} is not in Departments.`);
    const removed = dateIn("Projects", r, "Removed on");
    return { id: r.get("Project ID"), name: r.get("Project name") || r.get("Project ID"), depts: typed.flatMap((t) => deptOf(t) ?? []), ...(removed && { removed }) };
  });

  // The app works with output names; within a department each name must stand for one ID.
  const outputs: State["outputs"] = Object.fromEntries(depts.map((d) => [d.id, []])), outputTypes: State["outputTypes"] = {}, outputNames = new Map<string, string>();
  for (const r of unique("Outputs", "Output ID")) {
    const dept = deptOf(r.get("Department")), name = r.get("Output name");
    if (!dept || !name) { bad("Outputs", r, !name ? "Output name is empty." : `Department ${r.get("Department") || "(empty)"} is not in Departments.`); continue; }
    outputNames.set(r.get("Output ID"), name);
    outputTypes[nameKey(name)] = r.get("Output type") || name;
    if (dateIn("Outputs", r, "Removed on")) continue;
    if (outputs[dept].some((x) => nameKey(x) === nameKey(name))) bad("Outputs", r, `${name} is listed twice for this department.`);
    else outputs[dept].push(name);
  }

  const activities: Activity[] = [];
  for (const r of unique("Tasks", "Task ID")) {
    const emp = person("Tasks", r), project = projects.find((p) => p.id === r.get("Project ID"))?.id, removed = dateIn("Tasks", r, "Removed on");
    if (!project) bad("Tasks", r, `Project ID ${r.get("Project ID") || "(empty)"} is not in Projects.`);
    if (emp && project) activities.push({ id: r.get("Task ID"), emp, project, name: r.get("Task name") || r.get("Task ID"), target: 0, metrics: [], ...(removed && { removed }) });
  }
  const taskIn = (tab: string, r: Row) => {
    const a = activities.find((x) => x.id === r.get("Task ID"));
    if (!a) bad(tab, r, `Task ID ${r.get("Task ID") || "(empty)"} is not in Tasks.`);
    return a;
  };
  for (const r of rows("Task Outputs")) {
    const a = taskIn("Task Outputs", r), name = outputNames.get(r.get("Output ID"));
    if (!name) bad("Task Outputs", r, `Output ID ${r.get("Output ID") || "(empty)"} is not in Outputs.`);
    if (a && name && !a.metrics.includes(name)) a.metrics.push(name);
  }

  const targets = rows("Task Targets").flatMap((r) => {
    const a = taskIn("Task Targets", r), from = dateIn("Task Targets", r, "Starts from", true), hours = hoursIn(r.raw("Hours on a full day"));
    if (hours === null) bad("Task Targets", r, "Hours on a full day must be a number from 0 to 24.");
    return a && from && hours !== null ? [{ a, from, hours }] : [];
  }).sort((x, y) => x.from.localeCompare(y.from));
  for (const a of activities) a.target = targets.find((t) => t.a === a)?.hours ?? 0;
  const weeks = rows("Working Hours").flatMap((r) => {
    const emp = person("Working Hours", r), from = dateIn("Working Hours", r, "Starts from", true), week = DAY_COLUMNS.map((d) => (r.get(d) ? hoursIn(r.raw(d)) : 0));
    if (week.includes(null)) bad("Working Hours", r, "Each day must be a number from 0 to 24.");
    return emp && from && !week.includes(null) ? [{ emp, from, week: week as number[] }] : [];
  }).sort((x, y) => x.from.localeCompare(y.from));
  // The sheet dates hours and targets separately; the app needs both together from each date either one changes.
  const schedules: Schedule[] = employees.flatMap(({ id: emp }) => {
    const mine = weeks.filter((w) => w.emp === emp), tasks = targets.filter((t) => t.a.emp === emp);
    return [...new Set([...mine, ...tasks].map((x) => x.from))].sort().map((from) => ({
      emp, from, week: mine.filter((w) => w.from <= from).pop()?.week ?? [0, 0, 0, 0, 0, 0, 0],
      split: Object.fromEntries(activities.filter((a) => a.emp === emp).map((a) => [a.id, tasks.filter((t) => t.a === a && t.from <= from).pop()?.hours ?? 0])),
    }));
  });

  const time: State["time"] = {}, notes: State["notes"] = {}, out: State["out"] = {}, days: State["days"] = {};
  for (const r of rows("Time Log")) {
    const emp = person("Time Log", r), date = dateIn("Time Log", r, "Date", true), a = taskIn("Time Log", r), hours = hoursIn(r.raw("Hours"));
    if (hours === null) bad("Time Log", r, "Hours must be a number from 0 to 24.");
    if (emp && date && a && hours !== null) { const k = key(emp, date, a.id); const note = r.get("Note"); if (hours) time[k] = hours; else delete time[k]; if (note) notes[k] = note; else delete notes[k]; } // a later row replaces an earlier one
  }
  const latest = new Map(rows("Output Log").map((r) => [r.get("Entry ID") || `row ${r.n}`, r]));
  for (const r of latest.values()) {
    const emp = person("Output Log", r), date = dateIn("Output Log", r, "Date", true), a = taskIn("Output Log", r), id = r.get("Output ID"), metric = id ? outputNames.get(id) : "", qty = sheetNumber(r.raw("Quantity")) ?? 0, note = r.get("Note");
    if (metric === undefined) { bad("Output Log", r, `Output ID ${id} is not in Outputs.`); continue; }
    if (!Number.isInteger(qty) || qty < 0) { bad("Output Log", r, "Quantity must be a whole number."); continue; }
    if (emp && date && a && (qty || note)) (out[key(emp, date, a.id)] ??= { lines: [] }).lines.push({ metric, qty, note });
  }
  for (const r of rows("Day Status")) {
    const emp = person("Day Status", r), date = dateIn("Day Status", r, "Date", true), type = ({ full: "Full", half: "Half", leave: "Leave", working: "Full", holiday: "Leave" } as Record<string, DayType>)[nameKey(r.get("Day type"))]; // the last two are the names used before
    if (!type) bad("Day Status", r, "Day type must be Full, Half or Leave.");
    const at = (c: string) => { const v = r.raw(c); if (typeof v === "number") return stampTime(v); if (r.get(c)) bad("Day Status", r, `${c} is not a date and time.`); return undefined; };
    if (emp && date && type) days[key(emp, date)] = { ...emptyDay(hoursIn(r.raw("Lunch hours")) ?? 0), type, remarks: r.get("Remarks"), improve: r.get("Improvement areas"), submitted: !!r.get("Submitted at"), unlocked: ["yes", "true"].includes(nameKey(r.get("Unlocked"))), in: at("Punch in"), out: at("Punch out") } satisfies Day;
  }

  // Corrections show under the day they were made to, one line for everything changed at the same time.
  for (const r of rows("Change Log")) {
    const day = days[key(r.get("Employee ID"), dateIn("Change Log", r, "For date"))], when = r.raw("Changed at"), at = typeof when === "number" ? stampTime(when) : String(when), who = `${r.get("Changed by")} changed `;
    if (!day) continue;
    const note = `${r.get("What changed")}${r.get("Before") || r.get("After") ? ` (${r.get("Before") || "empty"} to ${r.get("After") || "empty"})` : ""}`, last = day.edits.at(-1);
    if (last?.at === at && last.note.startsWith(who)) last.note += `, ${note}`; else day.edits.push({ at, note: who + note });
  }

  // One goal for each project, month and kind of output; the latest row wins, and an empty one takes the goal away.
  const goals = new Map<string, Goal>(), kinds = new Map(Object.values(outputTypes).map((t) => [nameKey(t), t]));
  for (const r of rows("Project Goals")) {
    const project = r.get("Project ID"), date = dateIn("Project Goals", r, "Month", true), type = kinds.get(nameKey(r.get("Output type"))), goal = r.get("Goal") ? sheetNumber(r.raw("Goal")) : 0;
    if (!projects.some((p) => p.id === project)) { bad("Project Goals", r, `Project ID ${project || "(empty)"} is not in Projects.`); continue; }
    if (!type) { bad("Project Goals", r, `Output type ${r.get("Output type") || "(empty)"} is not in Outputs.`); continue; }
    if (goal === null || !Number.isInteger(goal) || goal < 0) { bad("Project Goals", r, "Goal must be a whole number."); continue; }
    if (!date) continue;
    const month = monthOf(date), k = key(project, month, nameKey(type));
    if (goal) goals.set(k, { project, month, type, goal }); else goals.delete(k);
  }

  for (const e of employees.filter((x) => !x.left)) {
    const lacks = [!weeks.some((w) => w.emp === e.id) && "working hours", !activities.some((a) => a.emp === e.id) && "tasks"].filter(Boolean);
    if (lacks.length) bad("Employees", listed.find((r) => r.get("Employee ID") === e.id), `${e.name} has no ${lacks.join(" or ")} yet.`);
  }
  return { state: { settings, depts, employees, projects, activities, schedules, time, notes, out, days, outputs, outputTypes, goals: [...goals.values()] }, people, problems };
}

function readSettings(rows: Row[], bad: (tab: string, row: Row | undefined, text: string) => void): Settings {
  const take = <T,>(name: string, fallback: T, read: (v: Cell) => T | null): T => {
    const r = rows.find((x) => nameKey(x.get("Setting")) === nameKey(name)), v = r ? read(r.raw("Value")) : null;
    if (v === null) bad("Settings", r, `${name} is ${r ? "not valid" : "missing"}. Using ${fallback === "" ? "no start date" : fallback === false ? "No" : fallback}.`);
    return v ?? fallback;
  };
  const within = (min: number, max: number, whole = false) => (v: Cell) => { const n = sheetNumber(v); return n !== null && n >= min && n <= max && (!whole || Number.isInteger(n)) ? n : null; };
  return {
    start: take("First day tracked", DEFAULTS.start, (v) => sheetDate(v) || null),
    timezone: take("Timezone", DEFAULTS.timezone, (v) => { try { new Intl.DateTimeFormat("en", { timeZone: String(v) }); return String(v) || null; } catch { return null; } }),
    lunch: take("Default lunch hours", DEFAULTS.lunch, within(0, 24)),
    editDays: take("Days back an employee can edit", DEFAULTS.editDays, within(0, 366, true)),
    behind: take("Behind target below", DEFAULTS.behind, within(0, 1)),
    managersEdit: take("Managers can edit team hours", DEFAULTS.managersEdit, (v) => (v === true || nameKey(String(v)) === "yes" ? true : v === false || nameKey(String(v)) === "no" ? false : null)),
  };
}
