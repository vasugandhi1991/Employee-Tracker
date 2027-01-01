// Who may see and do what. Every read and write on the server goes through this file.
import { addDays, addsTo, gone, key, nameKey, type State } from "./data.ts";

export type Access = "EMPLOYEE" | "MANAGER" | "ADMIN";
/** A row of Employees. Holds a Gmail address, so it stays on the server. */
export type Person = { id: string; name: string; email: string; access: Access; /** Employee ID of the person they report to. */ manager: string; /** Whether they log hours; founders don't. */ logs: boolean; left?: string };
/** The person signed in. Safe to send to their browser. */
export type Viewer = { id: string; name: string; access: Access; logs: boolean; /** Everyone below them, all the way down. */ team: string[]; /** Whether they can correct the people they can see. */ corrects: boolean };
/** log: enter one's own day. tasks: change one's own tasks. correct: change someone's day. unlock: open an old day. hours: set hours and targets. */
export type Action = "view" | "log" | "tasks" | "correct" | "unlock" | "hours";

/** Gmail ignores capitals and dots, so two spellings of one address are the same person. */
export const emailKey = (email: string) => {
  const [name, host = ""] = email.trim().toLowerCase().split("@");
  return `${host === "gmail.com" ? name.replaceAll(".", "") : name}@${host}`;
};

export function below(people: Person[], id: string): string[] {
  const found = new Set<string>(), next = [id];
  for (let at = next.pop(); at !== undefined; at = next.pop())
    for (const p of people) if (p.manager === at && p.id !== id && !found.has(p.id)) { found.add(p.id); next.push(p.id); } // each once, so a loop in the sheet ends
  return [...found];
}

/** The person with this Gmail, or null when there is none, more than one, or they have left. */
export function viewerFor(people: Person[], email: string, today: string, managersEdit = false): Viewer | null {
  const same = email.includes("@") ? people.filter((p) => p.email && emailKey(p.email) === emailKey(email)) : [];
  if (same.length !== 1 || gone(same[0], today)) return null;
  const { id, name, access, logs } = same[0];
  return { id, name, access, logs, team: access === "MANAGER" ? below(people, id) : [], corrects: access === "ADMIN" || (access === "MANAGER" && managersEdit) };
}

/** A goal belongs to a whole project, so only admins set it. */
export const setsGoals = (v: Viewer) => v.access === "ADMIN";
export function can(v: Viewer, action: Action, emp: string): boolean {
  const own = emp === v.id, over = v.access === "ADMIN" || v.team.includes(emp);
  if (action === "view") return own || over;
  if (action === "log" || action === "tasks") return own && v.logs;
  return over && v.corrects && (!own || v.access === "ADMIN");
}
/** Whether a person can still enter this day themselves: recent enough, or unlocked for them. */
export const dayOpen = (s: State, emp: string, date: string, today: string) =>
  date <= today && (date >= addDays(today, -s.settings.editDays) || !!s.days[key(emp, date)]?.unlocked);

/** The part of the data this person may see. Anything left out never leaves the server. */
export function scope(s: State, v: Viewer): State {
  if (v.access === "ADMIN") return s;
  const sees = (id: string) => can(v, "view", id), mine = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([k]) => sees(k.split("|")[0])));
  const employees = s.employees.filter((e) => sees(e.id)), depts = s.depts.filter((d) => employees.some((e) => e.dept === d.id));
  const activities = s.activities.filter((a) => sees(a.emp)), out = mine(s.out), outputs = Object.fromEntries(depts.map((d) => [d.id, s.outputs[d.id] ?? []]));
  const names = new Set([...Object.values(outputs).flat(), ...activities.flatMap((a) => a.metrics), ...Object.values(out).flatMap((o) => o.lines.map((l) => l.metric))].map(nameKey));
  // Managers get the goals their team works on. Employees get none: one person's count says nothing about a project's.
  const goals = v.access !== "MANAGER" ? [] : s.goals.filter((g) => employees.some((e) => addsTo(s, e.id, g))).map((g) => (s.employees.some((e) => !sees(e.id) && addsTo(s, e.id, g)) ? { ...g, partial: true } : g));
  const has = (id: string) => depts.some((d) => d.id === id);
  return { settings: s.settings, depts, employees, activities, out, outputs, goals, schedules: s.schedules.filter((x) => sees(x.emp)), time: mine(s.time), notes: mine(s.notes), days: mine(s.days),
    projects: s.projects.filter((p) => p.depts.some(has) || activities.some((a) => a.project === p.id)).map((p) => ({ ...p, depts: p.depts.filter(has) })),
    outputTypes: Object.fromEntries(Object.entries(s.outputTypes).filter(([k]) => names.has(k))) };
}
