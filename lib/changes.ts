// Everything a person can save. planChange() checks a request against the sheet as it is now and says which rows to write.
// A request comes from a browser, so nothing in it is trusted: not who, not which day, not the numbers.
import { can, dayOpen, setsGoals, type Viewer } from "./access.ts";
import { addDays, clock, h, key, lineText, monthName, monthOf, nameKey, nice, outputName, planFor, punchDay, scheduleFor, sum, tasksOn, taskTarget, todayIn, type Activity, type DayType, type Line, type State } from "./data.ts";
import { stampNumber, stampTime, type Edit, type Value } from "./edits.ts";
import { DAY_COLUMNS, sheetDate, sheetNumber, type Cell, type Tabs } from "./sheet.ts";

/** note is about the output; about is the note beside the hours. */
export type Work = { task: string; hours: number; about?: string; lines: { metric: string; qty: number; note?: string }[]; note: string };
export type Change =
  /** base is dayStamp() of the day as the person saw it. lists holds the usual outputs of tasks whose list was changed. */
  | { kind: "day"; emp: string; date: string; base: string; type: DayType; lunch: number; remarks: string; improve: string; work: Work[]; lists: Record<string, string[]>; /** Full-day targets changed on the form, by task. */ targets?: Record<string, number> }
  /** The time is the server's, never the browser's. */
  | { kind: "punch"; emp: string; out: boolean }
  | { kind: "task"; emp: string; id?: string; project: string; name: string; metrics: string[] }
  | { kind: "remove-task"; emp: string; id: string }
  | { kind: "unlock"; emp: string; date: string; open: boolean }
  | { kind: "hours"; emp: string; from: string; week: number[]; targets: Record<string, number> }
  /** 0 takes a goal away. was is the goal as the person saw it. */
  | { kind: "goals"; goals: { project: string; month: string; type: string; goal: number; was: number }[] };

/** A reason to show the person. Nothing was saved. */
export class Refused extends Error { conflict: boolean; constructor(text: string, conflict = false) { super(text); this.conflict = conflict; } }

/** What is stored for one day, as text to compare. Different text means someone changed the day in between. */
export function dayStamp(s: State, emp: string, date: string) {
  const d = s.days[key(emp, date)], at = key(emp, date) + "|";
  const mine = <T,>(m: Record<string, T>, f: (v: T) => unknown) => Object.entries(m).filter(([k]) => k.startsWith(at)).map(([k, v]) => [k.slice(at.length), f(v)]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1)); // plain order, the same on every computer
  return JSON.stringify([d?.submitted ? [d.type, d.lunch, d.remarks, d.improve] : null, mine(s.time, (v) => v), mine(s.notes, (v) => v), mine(s.out, (o) => o.lines.map((l) => JSON.stringify([l.metric, l.qty, l.note])).sort())]);
}

const text = (v: unknown, max: number) => {
  if (typeof v !== "string") throw new Refused("Something in this request is not valid.");
  const t = v.trim();
  if (t.length > max) throw new Refused(`Keep each text under ${max} characters.`);
  return t;
};
const list = (v: unknown): unknown[] => { if (!Array.isArray(v) || v.length > 200) throw new Refused("Something in this request is not valid."); return v; };
const hoursOf = (v: unknown, what: string) => { if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 24) throw new Refused(`${what} must be a number from 0 to 24.`); return Math.round(v * 100) / 100; };
const dateOf = (v: unknown) => { if (typeof v !== "string" || sheetDate(v) !== v) throw new Refused("That is not a date."); return v; };

type Row = { n: number; get: (c: string) => string; raw: (c: string) => Cell };
function rowsIn(tabs: Tabs, tab: string): Row[] {
  const head = (tabs[tab]?.[0] ?? []).map((x) => nameKey(String(x)));
  return (tabs[tab] ?? []).slice(1).map((cells, i) => { const raw = (c: string): Cell => cells[head.indexOf(nameKey(c))] ?? ""; return { n: i + 2, raw, get: (c: string) => String(raw(c)).trim() }; });
}

export function planChange(tabs: Tabs, s: State, v: Viewer, c: Change, now: Date): Edit[] {
  const today = todayIn(s.settings.timezone, now), stamp: Value = { stamp: stampNumber(now, s.settings.timezone) }, edits: Edit[] = [];

  if (c.kind === "goals") {
    if (!setsGoals(v)) throw new Refused("Only an admin can set project goals.");
    const asked = new Set<string>(), there = rowsIn(tabs, "Project Goals"), number = (n: number) => (n ? String(n) : "");
    for (const g of list(c.goals) as typeof c.goals) {
      const project = s.projects.find((p) => p.id === g?.project), typed = nameKey(text(g?.type, 50)), type = Object.values(s.outputTypes).find((t) => nameKey(t) === typed), month = monthOf(dateOf(`${g?.month}-01`));
      if (!project || !type) throw new Refused("This project or output no longer exists. Reload to see the latest.", true);
      if (month < monthOf(addDays(today, -366)) || month > monthOf(addDays(today, 366))) throw new Refused("Choose a month within a year of today.");
      if (!Number.isInteger(g.goal) || g.goal < 0 || g.goal > 1e6) throw new Refused(`The goal for ${type} must be a whole number.`);
      const k = key(project.id, month, typed);
      if (asked.has(k)) throw new Refused(`${type} is listed twice.`);
      asked.add(k);
      const is = s.goals.find((x) => x.project === project.id && x.month === month && nameKey(x.type) === typed)?.goal ?? 0;
      if (is === g.goal) continue;
      if (is !== g.was) throw new Refused(`The goal for ${type} was changed somewhere else after you opened it. Nothing was saved. Reload to see the latest, then try again.`, true);
      if (project.removed && g.goal) throw new Refused(`${project.name} was removed, so it can't get a goal.`);
      // The latest row is the one that counts, so that is the one to change.
      const row = there.filter((r) => r.get("Project ID") === project.id && monthOf(sheetDate(r.raw("Month"))) === month && nameKey(r.get("Output type")) === typed).pop(), cells = { Goal: g.goal || "", "Updated at": stamp, "Updated by": v.name };
      if (row) edits.push({ tab: "Project Goals", row: row.n, cells }); else edits.push({ tab: "Project Goals", cells: { Month: { date: `${month}-01` }, "Project ID": project.id, Project: project.name, "Output type": type, ...cells } });
      edits.push({ tab: "Change Log", cells: { "Changed at": stamp, "Changed by": v.name, "What changed": `Goal, ${project.name}, ${monthName(month)}, ${type}`, Before: number(is), After: number(g.goal) } });
    }
    return edits;
  }

  const person = s.employees.find((e) => e.id === c.emp);
  if (!person || !can(v, "view", c.emp)) throw new Refused("You can't change this person's entries.");

  const rows = (tab: string) => rowsIn(tabs, tab);
  const add = (tab: string, cells: Edit["cells"]) => edits.push({ tab, cells });
  const set = (tab: string, row: number, cells: Edit["cells"]) => edits.push({ tab, row, cells });
  const by = { "Updated at": stamp, "Updated by": v.name };
  const logged = (what: string, before: string, after: string, date?: string) => add("Change Log", { "Changed at": stamp, "Changed by": v.name, "Employee ID": c.emp, ...(date && { "For date": { date } }), "What changed": what, Before: before, After: after });
  const mine = s.activities.filter((a) => a.emp === c.emp);

  // Output names on screen, IDs in the sheet. A new name joins the department's list once, however often it is used here.
  const known = rows("Outputs").map((r) => ({ id: r.get("Output ID"), dept: nameKey(r.get("Department")), name: r.get("Output name"), gone: !!r.get("Removed on") }));
  const outputId = (typed: string, near: string[] = []) => {
    const name = outputName(s.outputs[person.dept] ?? [], typed), same = known.filter((o) => o.id && nameKey(o.name) === nameKey(name)), dept = nameKey(person.dept);
    const found = same.find((o) => near.includes(o.id)) ?? same.find((o) => o.dept === dept && !o.gone) ?? same.find((o) => o.dept === dept);
    if (found) return found.id;
    if (!name || name.length > 50) throw new Refused("An output name must have 1 to 50 characters.");
    const usual = known.filter((o) => o.dept === dept).map((o) => /^([A-Za-z]+)\d+$/.exec(o.id)?.[1]).filter(Boolean).pop() ?? person.dept.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase();
    const last = Math.max(0, ...known.map((o) => (o.id.startsWith(usual) ? Number(o.id.slice(usual.length)) || 0 : 0))), id = usual + String(last + 1).padStart(2, "0");
    known.push({ id, dept, name, gone: false });
    add("Outputs", { "Output ID": id, Department: person.dept, "Output name": name, "Output type": name, "Added by": v.name });
    return id;
  };
  /** Makes a task's usual outputs match the list. An output taken off leaves an empty row, as rows are never deleted. */
  const setList = (task: string, names: unknown[]) => {
    const links = rows("Task Outputs").filter((r) => r.get("Task ID") === task), want = [...new Set(names.map((m) => outputId(text(m, 50), links.map((r) => r.get("Output ID")))))];
    for (const r of links) if (!want.includes(r.get("Output ID"))) set("Task Outputs", r.n, { "Task ID": "", "Output ID": "", "Task name": "", "Output name": "" });
    const look = (tab: string, col: string, own: string): Value => ({ formula: `=IFERROR(INDEX(${tab}!${col}:${col},MATCH(INDEX(${own}:${own},ROW()),${tab}!A:A,0)),"Not found")` });
    for (const id of want) if (!links.some((r) => r.get("Output ID") === id)) add("Task Outputs", { "Task ID": task, "Output ID": id, "Task name": look("Tasks", "D", "A"), "Output name": look("Outputs", "C", "B") });
  };

  if (c.kind === "day") {
    const date = dateOf(c.date), self = can(v, "log", c.emp) && dayOpen(s, c.emp, date, today);
    if (date > today) throw new Refused("You can't fill in a day that hasn't come yet.");
    if (!self && !can(v, "correct", c.emp)) throw new Refused(can(v, "log", c.emp) ? "This day is locked. Ask your admin to unlock it." : "You can't change this person's entries.");
    if (c.base !== dayStamp(s, c.emp, date)) throw new Refused("This day was changed somewhere else after you opened it. Nothing was saved. Reload to see the latest, then add your changes again.", true);
    const type = (["Full", "Half", "Leave"] as const).find((t) => t === c.type), working = type !== "Leave";
    if (!type) throw new Refused("Choose Full, Half or Leave.");
    const open = tasksOn(s, c.emp, date), name = (id: string) => mine.find((a) => a.id === id)!.name, project = (a: Activity) => s.projects.find((p) => p.id === a.project)!.name;
    const lunch = working ? hoursOf(c.lunch, "Lunch") : 0, work = new Map<string, { hours: number; lines: Line[] }>(), about = new Map<string, string>();
    for (const w of (working ? list(c.work) : []) as Work[]) {
      const a = open.find((x) => x.id === w?.task);
      if (!a || about.has(a.id)) throw new Refused("One of these tasks is no longer yours. Reload to see the latest tasks.", true);
      const hours = hoursOf(w.hours, `Hours for ${a.name}`), note = text(w.note, 1000);
      about.set(a.id, text(w.about ?? "", 1000));
      if (!hours) continue;
      const qty = new Map<string, Line>();
      for (const l of list(w.lines) as Work["lines"]) {
        const metric = text(l?.metric, 50), said = text(l?.note ?? "", 1000);
        if (!Number.isInteger(l.qty) || l.qty < 0 || l.qty > 1e6) throw new Refused(`Quantities for ${a.name} must be whole numbers.`);
        if (qty.has(nameKey(metric))) throw new Refused(`${metric} is listed twice for ${a.name}.`);
        if (metric && (l.qty || said)) qty.set(nameKey(metric), { metric, qty: l.qty, note: said });
      }
      const lines = [...qty.values(), ...(note ? [{ metric: "", qty: 0, note }] : [])];
      if (!lines.length) throw new Refused(`Add output for ${a.name}. If there was none, say why in the note.`);
      work.set(a.id, { hours, lines });
    }
    const total = sum([...work.values()].map((w) => w.hours));
    if (working && !total) throw new Refused("Enter hours for at least one task, or choose Leave.");
    if (total + lunch > 24) throw new Refused("Work and lunch can't add up to more than 24 hours.");

    const old = s.days[key(c.emp, date)], remarks = text(c.remarks, 2000), improve = self && !can(v, "correct", c.emp) ? old?.improve ?? "" : text(c.improve, 2000);
    const forDay = (tab: string) => rows(tab).filter((r) => r.get("Employee ID") === c.emp && sheetDate(r.raw("Date")) === date), has = (r: Row, col: string) => (sheetNumber(r.raw(col)) ?? 0) !== 0;
    const at = (a: Activity) => ({ Date: { date }, "Employee ID": c.emp, Employee: person.name, Project: project(a), "Task ID": a.id, Task: a.name });

    for (const [id, names] of Object.entries(c.lists ?? {})) { if (!open.some((a) => a.id === id)) throw new Refused("One of these tasks is no longer yours."); setList(id, list(names)); }
    const times = forDay("Time Log"), outs = forDay("Output Log"), kept = new Set<number>();
    for (const a of open) {
      const w = work.get(a.id), said = about.get(a.id) ?? "", row = times.filter((r) => r.get("Task ID") === a.id).pop();
      if (row) { kept.add(row.n); if ((sheetNumber(row.raw("Hours")) ?? 0) !== (w?.hours ?? 0) || row.get("Note") !== said) set("Time Log", row.n, { Hours: { hours: w?.hours ?? 0 }, Note: said, ...by }); }
      else if (w || said) add("Time Log", { "Entry ID": `${date}_${a.id}`, ...at(a), Hours: { hours: w?.hours ?? 0 }, Note: said, ...by });
      const there = outs.filter((r) => r.get("Task ID") === a.id), used = new Set<number>();
      for (const l of w?.lines ?? []) {
        const id = l.metric ? outputId(l.metric, there.map((r) => r.get("Output ID"))) : "", r = there.filter((x) => x.get("Output ID") === id).pop();
        if (r) { used.add(r.n); if ((sheetNumber(r.raw("Quantity")) ?? 0) !== l.qty || r.get("Note") !== l.note) set("Output Log", r.n, { Quantity: l.qty || "", Note: l.note, ...by }); }
        else add("Output Log", { "Entry ID": `${date}_${a.id}_${id || "note"}`, ...at(a), "Output ID": id, Output: l.metric, Quantity: l.qty || "", Note: l.note, ...by });
      }
      for (const r of there) if (!used.has(r.n) && (has(r, "Quantity") || r.get("Note"))) set("Output Log", r.n, { Quantity: "", Note: "", ...by });
    }
    for (const r of times) if (!kept.has(r.n) && (has(r, "Hours") || r.get("Note")) && !open.some((a) => a.id === r.get("Task ID"))) set("Time Log", r.n, { Hours: { hours: 0 }, Note: "", ...by });

    // A target changed on the form holds from this day until the next one already set.
    for (const [id, given] of working ? Object.entries(c.targets ?? {}) : []) {
      const a = open.find((x) => x.id === id);
      if (!a) throw new Refused("One of these tasks is no longer yours. Reload to see the latest tasks.", true);
      const hours = hoursOf(given, `The target for ${a.name}`), was = taskTarget(s, a, date);
      if (was === hours) continue;
      const same = rows("Task Targets").filter((r) => r.get("Task ID") === id && sheetDate(r.raw("Starts from")) === date), cells = { "Hours on a full day": { hours }, "Based on": "Worktrack", "Updated by": v.name };
      if (same.length) for (const r of same) set("Task Targets", r.n, cells); else add("Task Targets", { "Task ID": id, "Starts from": { date }, ...cells });
      logged(`Target, ${a.name}`, h(was), h(hours), date);
    }

    const row = forDay("Day Status").pop(), cells = { "Day type": type, "Lunch hours": lunch, Remarks: remarks, "Improvement areas": improve, Unlocked: !self && old?.unlocked ? "Yes" : "No", ...by };
    if (row) set("Day Status", row.n, { ...cells, ...(!row.get("Submitted at") && { "Submitted at": stamp }) });
    else add("Day Status", { "Day ID": `${date}_${c.emp}`, Date: { date }, "Employee ID": c.emp, Employee: person.name, ...cells, "Submitted at": stamp });

    // The first time someone fills in their own day is not a correction. Everything after that is.
    if (old?.submitted) {
      const diff = (what: string, before: string, after: string) => { if (before !== after) logged(what, before, after, date); };
      diff("Day type", old.type, type); diff("Lunch", h(old.lunch), h(lunch));
      const say = (lines: Line[]) => lines.map(lineText).sort().join("; ");
      for (const a of open) {
        const k = key(c.emp, date, a.id), w = work.get(a.id);
        diff(`Hours, ${name(a.id)}`, h(s.time[k] ?? 0), h(w?.hours ?? 0)); diff(`Note, ${name(a.id)}`, s.notes[k] ?? "", about.get(a.id) ?? ""); diff(`Output, ${name(a.id)}`, say(s.out[k]?.lines ?? []), say(w?.lines ?? []));
      }
      diff("Remarks", old.remarks, remarks); diff("Improvement areas", old.improve, improve);
    } else if (!self) logged("Day filled in", "", working ? h(total) : type, date);
    return edits;
  }

  if (c.kind === "punch") {
    if (!can(v, "log", c.emp)) throw new Refused("You can only punch in and out for yourself.");
    const at = stampTime(stampNumber(now, s.settings.timezone)), date = c.out === true ? punchDay(s, c.emp, today, at) : today, day = s.days[key(c.emp, date)];
    if (!date) throw new Refused("Punch in first.");
    if (c.out !== true && day?.in) throw new Refused(`You already punched in at ${clock(day.in)}.`, true);
    const row = rows("Day Status").filter((r) => r.get("Employee ID") === c.emp && sheetDate(r.raw("Date")) === date).pop(), cells = { [c.out === true ? "Punch out" : "Punch in"]: stamp, ...by };
    if (row) set("Day Status", row.n, cells);
    else add("Day Status", { "Day ID": `${date}_${c.emp}`, Date: { date }, "Employee ID": c.emp, Employee: person.name, "Day type": "Full", "Lunch hours": s.settings.lunch, Unlocked: "No", ...cells });
    if (c.out === true && day?.out) logged("Punch out", clock(day.out), clock(at), date); // pressed by mistake earlier, so both times are kept
    return edits;
  }

  if (c.kind === "unlock") {
    const date = dateOf(c.date), open = c.open === true;
    if (!can(v, "unlock", c.emp)) throw new Refused("Only an admin can unlock a day.");
    if (date > today) throw new Refused("That day hasn't come yet.");
    const row = rows("Day Status").filter((r) => r.get("Employee ID") === c.emp && sheetDate(r.raw("Date")) === date).pop(), was = !!s.days[key(c.emp, date)]?.unlocked;
    if (was === open) return [];
    if (row) set("Day Status", row.n, { Unlocked: open ? "Yes" : "No", ...by });
    else add("Day Status", { "Day ID": `${date}_${c.emp}`, Date: { date }, "Employee ID": c.emp, Employee: person.name, "Day type": "Full", "Lunch hours": s.settings.lunch, Unlocked: open ? "Yes" : "No", ...by });
    logged("Unlocked", was ? "Yes" : "No", open ? "Yes" : "No", date);
    return edits;
  }

  if (c.kind === "hours") {
    const from = dateOf(c.from), week = list(c.week).map((x) => hoursOf(x, "Each day"));
    if (!can(v, "hours", c.emp)) throw new Refused("Only an admin can set working hours.");
    if (week.length !== 7) throw new Refused("Enter hours for all seven days.");
    if (from < addDays(today, -366) || from > addDays(today, 366)) throw new Refused("Choose a start date within a year of today.");
    const before = scheduleFor(s, c.emp, from), total = (w: number[]) => `${h(sum(w))} a week`, same = (a: number[], b: number[]) => a.every((x, i) => x === b[i]);
    // Rows dated later would bring the old numbers back, so they get the new ones too.
    const days = Object.fromEntries(DAY_COLUMNS.map((d, i) => [d, { hours: week[i] }])), later = rows("Working Hours").filter((r) => r.get("Employee ID") === c.emp && sheetDate(r.raw("Starts from")) >= from);
    for (const r of later) if (!same(DAY_COLUMNS.map((d) => sheetNumber(r.raw(d)) ?? 0), week)) set("Working Hours", r.n, { ...days, "Updated by": v.name });
    if (!same(before.week, week) && !later.some((r) => sheetDate(r.raw("Starts from")) === from)) add("Working Hours", { "Employee ID": c.emp, "Starts from": { date: from }, ...days, "Week total": { formula: "=SUM(INDEX(C:C,ROW()):INDEX(I:I,ROW()))" }, "Updated by": v.name });
    if (!same(planFor(s, c.emp, from).week, week)) logged(`Working hours from ${nice(from)} ${from.slice(0, 4)}`, total(planFor(s, c.emp, from).week), total(week));
    for (const [id, given] of Object.entries(c.targets ?? {})) {
      const a = mine.find((x) => x.id === id && !x.removed);
      if (!a) throw new Refused("One of these tasks no longer exists. Reload to see the latest tasks.", true);
      const hours = hoursOf(given, `The target for ${a.name}`), was = before.split?.[id] ?? 0, then = rows("Task Targets").filter((r) => r.get("Task ID") === id && sheetDate(r.raw("Starts from")) >= from);
      for (const r of then) if (sheetNumber(r.raw("Hours on a full day")) !== hours) set("Task Targets", r.n, { "Hours on a full day": { hours }, "Based on": "Worktrack", "Updated by": v.name });
      if (was !== hours && !then.some((r) => sheetDate(r.raw("Starts from")) === from)) add("Task Targets", { "Task ID": id, "Starts from": { date: from }, "Hours on a full day": { hours }, "Based on": "Worktrack", "Updated by": v.name });
      const shown = planFor(s, c.emp, from).split?.[id] ?? 0;
      if (shown !== hours) logged(`Target from ${nice(from)} ${from.slice(0, 4)}, ${a.name}`, h(shown), h(hours));
    }
    return edits;
  }

  if (c.kind !== "task" && c.kind !== "remove-task") throw new Refused("Something in this request is not valid.");
  if (!can(v, "tasks", c.emp)) throw new Refused("You can only change your own tasks.");
  const task = c.id === undefined ? undefined : mine.find((a) => a.id === c.id && !a.removed), row = task && rows("Tasks").find((r) => r.get("Task ID") === task.id);
  if ((c.id !== undefined || c.kind === "remove-task") && !row) throw new Refused("This task no longer exists. Reload to see the latest tasks.", true);
  if (c.kind === "remove-task") { set("Tasks", row!.n, { "Removed on": { date: today } }); return edits; }

  const name = text(c.name, 80).replace(/\s+/g, " "), project = s.projects.find((p) => p.id === c.project);
  if (!name) throw new Refused("Enter a task name.");
  if (!project || (project.id !== task?.project && (project.removed || !project.depts.includes(person.dept)))) throw new Refused("Choose one of your department's projects.");
  if (task && project.id !== task.project && Object.keys(s.time).some((k) => k.endsWith(`|${task.id}`))) throw new Refused("Hours are already logged to this project. For another project, add a new task.");
  if (mine.some((a) => !a.removed && a.id !== task?.id && a.project === project.id && nameKey(a.name) === nameKey(name))) throw new Refused("You already have this task in that project.");
  let id = task?.id;
  if (row) { if (task!.name !== name || task!.project !== project.id) set("Tasks", row.n, { "Task name": name, "Project ID": project.id }); }
  else {
    const taken = new Set(rows("Tasks").map((r) => r.get("Task ID")));
    let n = 1; while (taken.has(id = `${c.emp}-${String(n).padStart(2, "0")}`)) n++;
    add("Tasks", { "Task ID": id, "Employee ID": c.emp, "Project ID": project.id, "Task name": name, "Added by": v.name });
  }
  setList(id!, list(c.metrics));
  return edits;
}
