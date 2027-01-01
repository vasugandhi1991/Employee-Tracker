// Prototype data layer. Everything lives in the browser; Phase 2 swaps this for Google Sheets.
// The maps below mirror the planned tabs: time = Time Log, out = Output Log, days = Day Status.
export type Dept = { id: string; name: string };
export type Employee = { id: string; name: string; dept: string; /** Last day at work. */ left?: string };
/** A project is offered only to the departments that work on it. */
export type Project = { id: string; name: string; depts: string[]; /** Date it was removed. */ removed?: string };
/** A task given to one person. Admins set the target; metrics are the results counted for it. */
export type Activity = { id: string; emp: string; project: string; name: string; target: number; metrics: string[]; /** Date it was removed. */ removed?: string };
/** Working hours Mon..Sun, in force from a date until the next schedule for that person. */
export type Schedule = { emp: string; from: string; week: number[]; /** Target per task on a full day; falls back to the task's first target. */ split?: Record<string, number> };
export type DayType = "Full" | "Half" | "Leave";
/** How much of the usual hours each kind of day expects. */
export const SHARE: Record<DayType, number> = { Full: 1, Half: 0.5, Leave: 0 };
export type Edit = { at: string; note: string };
export type Day = { type: DayType; lunch: number; remarks: string; improve: string; unlocked?: boolean; submitted: boolean; edits: Edit[]; /** Clock times in the team's timezone, like 2027-01-01T10:02:00. */ in?: string; out?: string };
/** One result. An empty metric is a note only, with no quantity. */
export type Line = { metric: string; qty: number; note: string };
export type Output = { lines: Line[] };
/** Rules from the sheet's Settings tab. */
/** Whether someone's tasks or entries add to a goal. */
export const addsTo = (s: State, emp: string, g: Pick<Goal, "project" | "type">) => s.activities.some((a) => a.emp === emp && a.project === g.project
  && (a.metrics.some((m) => nameKey(outputType(m, s.outputTypes)) === nameKey(g.type)) || Object.entries(s.out).some(([k, o]) => k.startsWith(`${emp}|`) && k.endsWith(`|${a.id}`) && o.lines.some((l) => l.metric && nameKey(outputType(l.metric, s.outputTypes)) === nameKey(g.type)))));
export type Settings = { /** First day tracked, or empty for no limit. */ start: string; timezone: string; lunch: number; /** Days back an employee can edit. */ editDays: number; /** Behind means under this share of target. */ behind: number; /** Whether managers can correct their team, not only view it. */ managersEdit: boolean };
export const DEFAULTS: Settings = { start: "", timezone: "Asia/Kolkata", lunch: 0.75, editDays: 1, behind: 0.9, managersEdit: false };
/** How many of one kind of output a whole project should produce in a month. */
export type Goal = { project: string; /** yyyy-mm */ month: string; /** As in outputTypes. */ type: string; goal: number; /** Set for a manager when people outside their team add to it too, so what they can see is not the whole count. */ partial?: boolean };
export type State = {
  settings: Settings;
  depts: Dept[];
  employees: Employee[]; projects: Project[]; activities: Activity[]; schedules: Schedule[];
  time: Record<string, number>; /** What someone wrote beside their hours for a task. */ notes: Record<string, string>; out: Record<string, Output>; days: Record<string, Day>;
  /** Reference list of output names for each department. Employees can add to their own. */
  outputs: Record<string, string[]>;
  /** The kind of each output without its brand, by nameKey, so "Feviseal AI reels" and "AI reels" count together. */
  outputTypes: Record<string, string>;
  goals: Goal[];
};

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const key = (...p: string[]) => p.join("|");
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parse = (s: string) => new Date(s + "T12:00:00");
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const weekday = (s: string) => (parse(s).getDay() + 6) % 7;
export const monday = (s: string) => addDays(s, -weekday(s));
export const range = (a: string, b: string) => { const r: string[] = []; for (let d = a; d <= b; d = addDays(d, 1)) r.push(d); return r; };
export const nice = (s: string) => parse(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
export const sum = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) * 100) / 100;
export const h = (n: number) => `${Math.round(n * 100) / 100}h`;

/** Today's date in the team's timezone, whatever the computer is set to. */
export const todayIn = (timeZone: string, now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export const gone = (e: Pick<Employee, "left">, date: string) => !!e.left && date > e.left;

export const emptyDay = (lunch = DEFAULTS.lunch): Day => ({ type: "Full", lunch, remarks: "", improve: "", submitted: false, edits: [] });

const schedulesOf = (s: State, emp: string) => s.schedules.filter((x) => x.emp === emp).sort((a, b) => a.from.localeCompare(b.from));
/** Hours in force on a date. Before a person's first schedule, or with none set, nothing is expected of them. */
export function scheduleFor(s: State, emp: string, date: string): Schedule {
  return schedulesOf(s, emp).filter((x) => x.from <= date).pop() ?? { emp, from: date, week: [0, 0, 0, 0, 0, 0, 0] };
}
/** Minutes from one clock time to another. */
export const minutesBetween = (from: string, to: string) => Math.max(0, Math.floor((Date.parse(to + "Z") - Date.parse(from + "Z")) / 6e4));
/** The day a punch out belongs to: today, or yesterday when someone is still working after midnight. */
export function punchDay(s: State, emp: string, today: string, now: string) {
  if (s.days[key(emp, today)]?.in) return today;
  const last = addDays(today, -1), d = s.days[key(emp, last)];
  return d?.in && !d.out && minutesBetween(d.in, now) < 14 * 60 ? last : "";
}
/** Where someone is in their day, from their punches. */
export function presence(s: State, emp: string, today: string, now: string): { is: "active" | "finished" | "leave" | "offline"; in?: string; out?: string } {
  const d = punchDay(s, emp, today, now), day = d ? s.days[key(emp, d)] : undefined, own = s.days[key(emp, today)];
  if (day?.in) return { is: day.out ? "finished" : "active", in: day.in, out: day.out };
  return { is: own?.submitted && own.type === "Leave" ? "leave" : "offline" };
}
/** 10:02 am */
export const clock = (t: string) => new Date(t + "Z").toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" });
export const span = (min: number) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
/** The hours to show when setting them: those in force, or the first ones to come. */
export function planFor(s: State, emp: string, date: string): Schedule {
  const mine = schedulesOf(s, emp);
  return mine.length && mine[0].from > date ? mine[0] : scheduleFor(s, emp, date);
}
/** Founders belong to no single department. */
export const deptName = (s: State, id: string) => s.depts.find((d) => d.id === id)?.name ?? "All departments";
/** Expected hours on a date. A half day expects half. Leave, days before tracking began and days after someone left expect nothing. */
export function targetOn(s: State, emp: string, date: string) {
  if (date < s.settings.start || s.employees.some((e) => e.id === emp && gone(e, date))) return 0;
  const day = s.days[key(emp, date)];
  return scheduleFor(s, emp, date).week[weekday(date)] * (day?.submitted ? SHARE[day.type] : 1);
}
export type WorkDays = { worked: number; due: number; full: number; half: number; leave: number };
/** Days worked over some dates, a half day counting as half, out of the working days due so far (today counts once submitted). */
export function workDays(s: State, emp: string, dates: string[], today: string): WorkDays {
  const n = { worked: 0, due: 0, full: 0, half: 0, leave: 0 }, person = s.employees.find((e) => e.id === emp)!;
  for (const d of dates) {
    const day = s.days[key(emp, d)], sent = !!day?.submitted;
    if (d > today) break;
    if ((d < today || sent) && d >= s.settings.start && !gone(person, d) && scheduleFor(s, emp, d).week[weekday(d)] > 0) n.due++;
    if (sent) { n.worked += SHARE[day.type]; n[day.type === "Full" ? "full" : day.type === "Half" ? "half" : "leave"]++; }
  }
  return n;
}
/** Hours logged, never including lunch. */
export function loggedOn(s: State, emp: string, date: string, project = "") {
  return sum(s.activities.filter((a) => a.emp === emp && (!project || a.project === project)).map((a) => s.time[key(emp, date, a.id)] ?? 0));
}
export function periodStats(s: State, emp: string, from: string, to: string, today: string) {
  let logged = 0, target = 0; const missing: string[] = [];
  for (const d of range(from, to)) {
    if (d > today) break;
    const sub = !!s.days[key(emp, d)]?.submitted, t = targetOn(s, emp, d);
    logged += loggedOn(s, emp, d);
    if (d < today || sub) target += t; // today only counts once it has been submitted
    if (d < today && !sub && t > 0) missing.push(d);
  }
  return { logged: sum([logged]), target: sum([target]), missing };
}
/** Spread a weekly total over the working days in quarter hours, so the days always add back up. */
export function spreadWeek(week: number[], total: number): number[] {
  const on = week.map((x) => x > 0);
  const days = on.some(Boolean) ? on : week.map((_, i) => i < 6);
  const n = days.filter(Boolean).length, units = Math.round(total * 4), base = Math.floor(units / n);
  let extra = units - base * n;
  return days.map((d) => (d ? (base + (extra-- > 0 ? 1 : 0)) / 4 : 0));
}
/** A new schedule from a date; anything later is replaced, anything earlier is left alone. */
export function setSchedule(s: State, emp: string, from: string, week: number[], split?: Record<string, number>): State {
  const rest = s.schedules.filter((x) => x.emp !== emp || x.from < from);
  return { ...s, schedules: [...rest, { emp, from, week, split }] };
}
/** Tidy a typed output name, reusing the listed one when only spacing or capitals differ. */
export function outputName(list: string[], typed: string) {
  const clean = typed.trim().replace(/\s+/g, " ");
  return list.find((x) => x.toLowerCase() === clean.toLowerCase()) ?? (clean && clean[0].toUpperCase() + clean.slice(1));
}
export const addOutput = (s: State, dept: string, name: string): State =>
  s.outputs[dept]?.includes(name) ? s : { ...s, outputs: { ...s.outputs, [dept]: [...(s.outputs[dept] ?? []), name] } };
/** Quantities by measure; several lines of the same kind add together. */
export function totals(lines: Line[], into: Record<string, number> = {}) {
  for (const l of lines) if (l.metric && l.qty) into[l.metric] = (into[l.metric] ?? 0) + l.qty;
  return into;
}
/** The kind of an output. One the list doesn't know is its own kind. */
export const outputType = (name: string, types: State["outputTypes"]) => types[nameKey(name)] ?? name[0].toUpperCase() + name.slice(1);
/** Names typed by different people match whatever their capitals or spacing. */
export const nameKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
type Tally = { name: string; total: number; by: Record<string, number> };
/** What several people produced together: one entry per kind of output, with each person's share and the brand split. */
export function teamOutputs(people: { id: string; rows: { qty: Record<string, number> }[] }[], kinds: State["outputTypes"]) {
  const types = new Map<string, Tally & { parts: Map<string, Tally> }>();
  const count = (t: Tally, id: string, n: number) => { t.total += n; t.by[id] = (t.by[id] ?? 0) + n; };
  for (const { id, rows } of people) for (const row of rows) for (const [name, n] of Object.entries(row.qty)) {
    const type = outputType(name, kinds), k = nameKey(type), pk = nameKey(name);
    if (!types.has(k)) types.set(k, { name: type, total: 0, by: {}, parts: new Map() });
    const t = types.get(k)!;
    if (!t.parts.has(pk)) t.parts.set(pk, { name, total: 0, by: {} });
    count(t, id, n); count(t.parts.get(pk)!, id, n);
  }
  const sorted = <T extends Tally>(m: Map<string, T>) => [...m.values()].sort((a, b) => b.total - a.total);
  return sorted(types).map((t) => ({ ...t, parts: sorted(t.parts) }));
}
export const lineText = (l: Line) => [l.metric && (l.qty ? `${l.metric}: ${l.qty}` : l.metric), l.note].filter(Boolean).join(", ");
/** A task's target on a full day, as it stood on that date. */
export const taskTarget = (s: State, a: Activity, date: string) =>
  a.removed && date >= a.removed ? 0 : scheduleFor(s, a.emp, date).split?.[a.id] ?? a.target;

export const monthOf = (date: string) => date.slice(0, 7);
export const monthName = (m: string) => parse(m + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
export const monthDates = (m: string) => { const a = m + "-01", d = parse(a); d.setMonth(d.getMonth() + 1); return range(a, addDays(iso(d), -1)); };
/** Hours in a full day. Days a quarter hour apart only come from splitting a weekly total, so they are averaged. */
function fullDay(week: number[]) {
  const on = week.filter((x) => x > 0), max = Math.max(0, ...on);
  return on.length && max - Math.min(...on) <= 0.25 ? on.reduce((a, b) => a + b, 0) / on.length : max;
}
/** The part of a full day's targets that applies on a date, for a day of this type. */
export function shareOf(s: State, emp: string, date: string, type: DayType) {
  const week = scheduleFor(s, emp, date).week, full = fullDay(week);
  return date >= s.settings.start && full > 0 ? (week[weekday(date)] * SHARE[type]) / full : 0;
}
/** Target, hours spent and output for each task over some dates. Days off and leave add no target; half and short days add a
 *  proportional share. Pass today to count only targets already due: past days, and today once it is submitted. */
export function taskSummary(s: State, emp: string, dates: string[], today?: string) {
  return s.activities.filter((a) => a.emp === emp).map((task) => {
    let target = 0, spent = 0; const qty: Record<string, number> = {}, notes: { date: string; text: string }[] = [];
    for (const d of dates) {
      const full = fullDay(scheduleFor(s, emp, d).week);
      const due = !today || d < today || (d === today && !!s.days[key(emp, d)]?.submitted);
      if (due && full > 0) target += (taskTarget(s, task, d) * targetOn(s, emp, d)) / full;
      spent += s.time[key(emp, d, task.id)] ?? 0;
      const lines = s.out[key(emp, d, task.id)]?.lines ?? [];
      totals(lines, qty);
      for (const l of lines) if (l.note) notes.push({ date: d, text: l.metric ? `${l.metric}, ${l.note}` : l.note });
    }
    return { task, target, spent: sum([spent]), qty, notes };
  }).filter((r) => r.target > 0 || r.spent > 0);
}
export type TaskRow = ReturnType<typeof taskSummary>[number];
export const monthSummary = (s: State, emp: string, month: string) =>
  taskSummary(s, emp, monthDates(month)).map((r) => ({ ...r, target: Math.round(r.target * 4) / 4 }));
/** Months the employee can look back on, newest first. */
export function monthsFor(s: State, emp: string, today: string) {
  const seen = Object.keys(s.days).filter((k) => k.startsWith(emp + "|")).map((k) => monthOf(k.split("|")[1]));
  return [...new Set([monthOf(today), ...seen])].sort().reverse();
}
/** Tasks to show on a date: those not yet removed by then, plus removed ones that still hold hours that day. */
export const tasksOn = (s: State, emp: string, date: string) =>
  s.activities.filter((a) => a.emp === emp && (!a.removed || date < a.removed || s.time[key(emp, date, a.id)]));
export function metricTotals(s: State, emp: string, dates: string[], project = "") {
  const t: Record<string, number> = {};
  for (const a of s.activities) if (a.emp === emp && (!project || a.project === project))
    for (const d of dates) totals(s.out[key(emp, d, a.id)]?.lines ?? [], t);
  return t;
}

// Usual outputs for each kind of work, taken from the team's responsibilities sheet.
const HUNT = ["Creators hunted", "Creators outreached", "Creators responded", "Creators locked", "Calls made", "Creator follow-ups"];
const RESEARCH = ["Trends found", "New ideas", "Scripts written", "Ideas implemented"];
const EXEC = ["Calls made", "Videos closed", "Videos approved", "Deals locked", "Creator follow-ups", "Payments processed"];
const MICRO = ["Products ordered", "Products dispatched", "Deliveries confirmed", "First videos collected", "Creator follow-ups", "Creators live"];
const ANALYSIS = ["Reports delivered", "Creators analysed"];
const COMPETITOR = ["Competitors tracked", "Profiles analysed", "Content buckets prepared"];
const SHEETS = ["Sheets updated", "Video links collected"];
const AI = ["Videos edited", "AI creatives made", "AI videos made"];
const TECH = ["Tasks completed", "Issues fixed"];
const MEET = ["Meetings attended", "Follow-ups completed"];

// Design outputs count content pieces by brand, as in the design team's sheet.
const by = (brands: string[], ...types: string[]) => types.flatMap((x) => brands.map((b) => `${b} ${x}`));
const NIKHIL = ["Feviseal", "Fevikwik", "Araldite"], VANSH = ["Araldite", "Cleaners"];
const MISC = ["Other content pieces", "Meetings attended"];
type Row = [emp: string, project: string, name: string, target: number, metrics: string[]];
/** The design sheet gives weekly hours; a working week is six days. */
const weekly = (emp: string, rows: [string, string, number, string[]][]): Row[] => rows.map(([project, name, hrs, m]) => [emp, project, name, hrs / 6, m]);
const DESIGN: Row[] = [
  ...weekly("nikhil", [
    ["pidilite", "AI reels", 18, by(NIKHIL, "AI reels")], ["pidilite", "Other reels", 7, by(NIKHIL, "ASMR reels", "motion/shoot reels")],
    ["pidilite", "Carousels", 3, by(NIKHIL, "carousels")], ["pidilite", "Testimonials", 10, by(NIKHIL, "testimonials")], ["pidilite", "Changes", 5, by(NIKHIL, "edited reels")],
    ["eatstreet", "EatStreet Taco", 4, ["EatStreet content pieces"]], ["vylo", "Vylo", 2, ["Vylo reels"]],
    ["pidilite", "Shoot and travel", 0, ["Shoots completed"]], ["internal", "Miscellaneous", 3, MISC]]),
  ...weekly("nitish", [
    ["ashu", "AG brand videos", 16, ["AG brand videos"]], ["ashu", "AG growth videos", 7, ["AG growth videos"]], ["nst", "Team videos", 6, ["NST team videos"]],
    ["ashu", "YT long videos", 6, ["YT long videos"]], ["ashu", "Posts and designs", 6, ["Ashu Gandhi posts/designs", "NST posts/designs", "Other posts/designs", "Reel thumbnails"]],
    ["ashu", "Shoot days", 11, ["Shoots completed"]], ["internal", "Miscellaneous (MS)", 0, ["Other brand videos", ...MISC]]]),
  ...weekly("vansh", [
    ["pidilite", "AI reels", 20, by(VANSH, "AI reels")], ["pidilite", "Other reels", 8, by(VANSH, "ASMR reels", "motion/shoot reels", "testimonials")],
    ["pidilite", "Carousels", 4, by(VANSH, "carousels")], ["pidilite", "Influencer reels", 6, ["Influencer reels"]], ["pidilite", "Changes", 6, by(VANSH, "edited reels")],
    ["vylo", "Vylo", 6, ["Vylo reels"]], ["internal", "Miscellaneous", 2, MISC]]),
  ...weekly("rohan", [
    ["pidilite", "AI reels", 8, ["AI reels"]], ["pidilite", "Other reels", 1, ["Other reels"]], ["pidilite", "Carousels", 0, ["Carousels"]], ["pidilite", "Testimonials", 3, ["Testimonials"]],
    ["pidilite", "Changes", 1, ["Edited reels"]], ["anoop", "Anoop project", 12, ["Anoop videos"]], ["ashu", "AG shoot", 10, ["Shoots completed"]],
    ["pidilite", "Product shoot", 5, ["Product shoots completed"]], ["internal", "Miscellaneous", 0, MISC]]),
];
// Placeholder until the tech team's own sheet arrives.
const SAMPLE_TECH: Row[] = [
  ["techsample", "product", "Development", 5, ["Features completed", "Tasks completed", "Code reviews done"]], ["techsample", "product", "Bug fixing", 1.5, ["Bugs fixed"]],
  ["techsample", "product", "Testing and release", 1, ["Tests completed", "Releases shipped"]], ["techsample", "internal", "Meetings and misc", 0.5, MEET],
];

const BRANDS = ["Feviseal", "Fevikwik", "Araldite", "Cleaners", "Ashu Gandhi", "NST", "Other"];
const sampleType = (name: string) => { const b = BRANDS.find((x) => name.startsWith(x + " ") && (x !== "Other" || name === "Other posts/designs")), t = b ? name.slice(b.length + 1) : name; return t[0].toUpperCase() + t.slice(1); };

/** Invented data, shown when there is no sheet to read. */
export function seed(today: string): State {
  const depts: Dept[] = [{ id: "pidilite", name: "Pidilite" }, { id: "design", name: "Design" }, { id: "tech", name: "Tech" }];
  const team = (dept: string, names: string[]) => names.map((name) => ({ id: name.toLowerCase(), name, dept }));
  const employees: Employee[] = [...team("pidilite", ["Piyush", "Ronit", "Karan", "Dhairya"]), ...team("design", ["Nikhil", "Nitish", "Vansh", "Rohan"]),
    { id: "techsample", name: "Sample tech member", dept: "tech" }];
  const projects: Project[] = [
    { id: "pidilite", name: "Pidilite", depts: ["pidilite", "design"] }, { id: "sample", name: "Sample Client", depts: ["pidilite"] },
    { id: "ashu", name: "Ashu Gandhi", depts: ["design"] }, { id: "anoop", name: "Anoop ji", depts: ["design"] }, { id: "eatstreet", name: "EatStreet", depts: ["design"] },
    { id: "vylo", name: "Vylo", depts: ["design"] }, { id: "nst", name: "NST", depts: ["design"] }, { id: "product", name: "Sample Product", depts: ["tech"] },
    { id: "internal", name: "Internal", depts: ["pidilite", "design", "tech"] },
  ];
  const plan: Row[] = [
    ["piyush", "pidilite", "Campaign execution", 4, EXEC], ["piyush", "pidilite", "Creator and campaign analysis", 2, ANALYSIS],
    ["piyush", "pidilite", "Competitor analysis", 1, COMPETITOR], ["piyush", "sample", "Campaign execution", 2, EXEC], ["piyush", "internal", "Meetings and misc", 0.5, MEET],
    ["ronit", "pidilite", "Campaign execution", 4.5, EXEC], ["ronit", "pidilite", "Creator and campaign analysis", 1, ANALYSIS],
    ["ronit", "sample", "Campaign execution", 1.5, EXEC], ["ronit", "internal", "Meetings and misc", 0.5, MEET],
    ["karan", "pidilite", "Creator hunting", 3, HUNT], ["karan", "pidilite", "Campaign execution", 0.5, MICRO], ["karan", "pidilite", "Creative research", 1, RESEARCH],
    ["karan", "pidilite", "Campaign updates", 0.5, SHEETS], ["karan", "sample", "Creator hunting", 1.5, HUNT], ["karan", "internal", "Tech", 0, TECH], ["karan", "internal", "Meetings and misc", 0.5, MEET],
    ["dhairya", "pidilite", "Creator hunting", 2, HUNT], ["dhairya", "pidilite", "Campaign execution", 0.5, MICRO], ["dhairya", "pidilite", "Creative research", 0.5, RESEARCH],
    ["dhairya", "pidilite", "Sheet management", 0.5, SHEETS], ["dhairya", "sample", "AI content and edits", 2, AI], ["dhairya", "internal", "Meetings and misc", 0.5, MEET],
    ...DESIGN, ...SAMPLE_TECH,
  ];
  const activities: Activity[] = plan.map(([emp, project, name, target, metrics], i) => ({ id: `a${i + 1}`, emp, project, name, target, metrics }));
  const start = monthOf(addDays(monthOf(today) + "-01", -1)) + "-01"; // from the start of last month
  const schedules = employees.map((e) => {
    const t = activities.filter((a) => a.emp === e.id).reduce((x, a) => x + a.target, 0);
    return { emp: e.id, from: start, week: spreadWeek([1, 1, 1, 1, 1, 1, 0], t * 6) };
  });
  const outputs = Object.fromEntries(depts.map((d) => [d.id, [...new Set(activities.filter((a) => employees.find((e) => e.id === a.emp)!.dept === d.id).flatMap((a) => a.metrics))]]));
  const outputTypes = Object.fromEntries(Object.values(outputs).flat().map((n) => [nameKey(n), sampleType(n)]));
  const s: State = { settings: DEFAULTS, outputTypes, depts, employees, projects, activities, schedules, time: {}, notes: {}, out: {}, days: {}, outputs, goals: [["pidilite", "Creators locked", 60], ["pidilite", "AI reels", 90], ["sample", "Creators hunted", 40]].map(([project, type, goal]) => ({ project, month: monthOf(today), type, goal }) as Goal) };
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (const d of range(start, today)) employees.forEach((e, i) => {
    if (weekday(d) === 6) return;
    const ago = Math.round((+parse(today) - +parse(d)) / 864e5);
    if (ago === 0 && (i === 1 || i === 2 || i === 5)) return; // some people still to submit today
    if ((ago === 1 && i === 2) || (ago === 9 && i === 1) || (ago === 10 && i === 2)) return; // missed days
    if (ago === 5 && i === 3) { s.days[key(e.id, d)] = { ...emptyDay(), type: "Leave", lunch: 0, submitted: true, remarks: "Planned leave" }; return; }
    s.days[key(e.id, d)] = { ...emptyDay(), submitted: true };
    for (const a of activities.filter((a) => a.emp === e.id)) {
      const v = Math.max(0, Math.round((a.target + (rnd() - 0.5) * (a.target > 1 ? 1.5 : 0.5)) * 4) / 4);
      if (!v) continue;
      const k = key(e.id, d, a.id), n = (x: number) => Math.round(rnd() * x);
      s.time[k] = v;
      const hunted = 4 + n(6), outreached = hunted - n(2), responded = Math.min(outreached, 1 + n(3)), locked = Math.min(responded, n(1));
      const made: Record<string, number> = { "Calls made": 6 + n(10), "Videos closed": 1 + n(3), "Reports delivered": n(1), "Profiles analysed": 2 + n(4),
        "Creators hunted": hunted, "Creators outreached": outreached, "Creators responded": responded, "Creators locked": locked,
        "First videos collected": n(3), "Creators live": n(1), "New ideas": 1 + n(2), "Ideas implemented": n(1), "Sheets updated": 1 + n(2), "Videos edited": 1 + n(2), "AI creatives made": n(3) };
      const lines = a.metrics.map((m) => ({ metric: m, qty: made[m] ?? (e.dept === "design" ? n(0.7) : n(2)), note: "" })).filter((l) => l.qty);
      s.out[k] = { lines: lines.length ? lines : [{ metric: "", qty: 0, note: "Work in progress, to finish tomorrow" }] };
    }
  });
  return s;
}
