// What the numbers mean: direction over time, who moved, and a summary to send. Nothing here changes any data.
import { addDays, addsTo, gone, h, key, loggedOn, minutesBetween, monday, monthDates, monthName, monthOf, nameKey, nice, outputType, periodStats, range, scheduleFor, sum, targetOn, taskSummary, totals, workDays, type Day, type Employee, type Goal, type State, type TaskRow } from "./data.ts";

export type Week = { from: string; to: string; spent: number; target: number; /** Days nobody sent in, which count as no hours. */ missing: number; /** This week, still under way. */ now: boolean };
/** Hours against target for each of the last weeks up to a date. Weeks where nothing was due are left out. */
export function weeksUpTo(s: State, emps: string[], end: string, today: string, count = 8): Week[] {
  return Array.from({ length: count }, (_, i) => addDays(monday(end), (i - count + 1) * 7)).map((from) => {
    const last = addDays(from, 6), to = last < today ? last : today, all = emps.map((e) => periodStats(s, e, from, to, today));
    return { from, to, spent: sum(all.map((x) => x.logged)), target: sum(all.map((x) => x.target)), missing: all.reduce((n, x) => n + x.missing.length, 0), now: from === monday(today) };
  }).filter((w) => w.target > 0);
}
/** Share of target in whole percent. */
export const share = (x: { spent: number; target: number }) => Math.round((x.spent / x.target) * 100);

type Span = { from: string; to: string };
export type Move = { e: Employee; was: number; is: number };
/** The person who gained most and the one who lost most between two periods, when it is at least 10 points. */
export function movers(s: State, people: Employee[], before: Span, now: Span, today: string): { up?: Move; down?: Move } {
  const moves = people.flatMap((e) => {
    const [a, b] = [before, now].map((p) => { const x = periodStats(s, e.id, p.from, p.to, today); return { spent: x.logged, target: x.target }; });
    return a.target > 0 && b.target > 0 ? [{ e, was: share(a), is: share(b) }] : [];
  }).sort((a, b) => (b.is - b.was) - (a.is - a.was));
  const up = moves[0], down = moves[moves.length - 1];
  return { up: up && up.is - up.was >= 10 ? up : undefined, down: down && down.is - down.was <= -10 ? down : undefined };
}

/** Tasks with hours but nothing said about what came out of them. */
export const silentTasks = (rows: TaskRow[]) => rows.filter((r) => r.spent > 0 && !Object.keys(r.qty).length && !r.notes.length);
/** The days those hours were logged on. */
export const silentDays = (s: State, emp: string, rows: TaskRow[], dates: string[]) => dates.filter((d) => silentTasks(rows).some((r) => s.time[key(emp, d, r.task.id)]));
export const withoutHours = (s: State, e: Employee, today: string) => !gone(e, today) && !scheduleFor(s, e.id, today).week.some((n) => n > 0);

const names = (list: string[]) => new Intl.ListFormat("en-GB").format(list);
/** A short text for the morning: the last working day, the week so far, and what needs a decision. */
export function briefing(s: State, today: string, setsHours = true, /** Everyone, when s is only some of them: a goal counts the whole project. */ whole = s): string {
  const team = s.employees.filter((e) => !gone(e, today)), lines = [`Worktrack, ${nice(today)}`];
  const day = Array.from({ length: 14 }, (_, i) => addDays(today, -1 - i)).find((d) => team.some((e) => targetOn(s, e.id, d) > 0));
  if (day) {
    const due = team.filter((e) => targetOn(s, e.id, day) > 0), late = due.filter((e) => !s.days[key(e.id, day)]?.submitted);
    lines.push("", `${nice(day)}: ${late.length ? `${due.length - late.length} of ${due.length} submitted. Waiting for ${names(late.map((e) => e.name))}.` : `all ${due.length} submitted.`}`);
  }
  // Early in the week there is nothing to say about it yet, so the last one stands in.
  const total = (from: string, to: string) => team.map((e) => { const x = periodStats(s, e.id, from, to, today); return { e, spent: x.logged, target: x.target }; });
  let from = monday(today), to = today, rows = total(from, to), name = "This week";
  if (!sum(rows.map((x) => x.target))) { from = addDays(from, -7); to = addDays(from, 6); rows = total(from, to); name = "Last week"; }
  const all = { spent: sum(rows.map((x) => x.spent)), target: sum(rows.map((x) => x.target)) };
  if (all.target > 0) {
    const low = rows.filter((x) => x.target > 0 && x.spent < x.target * s.settings.behind).sort((a, b) => (b.target - b.spent) - (a.target - a.spent));
    lines.push("", `${name}: ${h(all.spent)} of ${h(all.target)} (${share(all)}%). ${low.length ? `Behind: ${names(low.slice(0, 4).map((x) => `${x.e.name} (${h(sum([x.target, -x.spent]))} short)`))}${low.length > 4 ? `, and ${low.length - 4} more` : ""}.` : "No one is behind."}`);
  }
  const goals = goalsIn(whole, monthOf(today), today).filter((g) => touches(s, g)), short = goals.filter((g) => g.likely !== null && g.likely < g.goal * s.settings.behind);
  if (goals.length) lines.push("", `Goals for ${monthName(monthOf(today)).split(" ")[0]}: ${goals.filter((g) => g.made >= g.goal).length} of ${goals.length} reached.${short.length ? ` Likely to fall short: ${names(short.slice(0, 4).map((g) => `${g.type} for ${s.projects.find((p) => p.id === g.project)!.name} (about ${g.likely} of ${g.goal})`))}${short.length > 4 ? `, and ${short.length - 4} more` : ""}.` : ""}`);
  const unset = setsHours ? team.filter((e) => withoutHours(s, e, today)) : [], dates = range(from, to);
  const silent = team.map((e) => ({ e, hours: sum(silentTasks(taskSummary(s, e.id, dates, today)).map((r) => r.spent)) })).filter((x) => x.hours > 0);
  const asks = [unset.length && `Set working hours for ${names(unset.map((e) => e.name))}.`, silent.length && `Ask for missing output: ${names(silent.map((x) => `${x.e.name} (${h(x.hours)})`))}.`].filter(Boolean);
  if (asks.length) lines.push("", "Needs you:", ...asks.map((x) => `- ${x}`));
  return lines.join("\n");
}

/** How a full day really splits into tasks: the last four weeks of submitted days, scaled to the day's length in quarter hours. Nothing with under five days to go on, or when no task is off by half an hour. */
export function realSplit(s: State, emp: string, today: string, full: number): { split: Record<string, number>; days: number } | null {
  const sent = range(addDays(today, -28), today).filter((d) => { const x = s.days[key(emp, d)]; return x?.submitted && x.type !== "Leave" && loggedOn(s, emp, d) > 0; });
  const acts = s.activities.filter((a) => a.emp === emp && !a.removed), now = scheduleFor(s, emp, today).split;
  const spent = acts.map((a) => sum(sent.map((d) => s.time[key(emp, d, a.id)] ?? 0))), all = sum(spent);
  if (sent.length < 5 || !all || full <= 0) return null;
  // Whole quarters first; the quarters left over go to the tasks that lost most by rounding down, so it always adds up.
  const exact = spent.map((x) => (x / all) * full * 4), units = exact.map(Math.floor);
  const order = exact.map((x, i) => [x - units[i], i]).sort((a, b) => b[0] - a[0]);
  for (let left = Math.round(full * 4) - units.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i++) units[order[i % order.length][1]]++;
  const split = Object.fromEntries(acts.map((a, i) => [a.id, units[i] / 4]));
  return acts.some((a) => Math.abs(split[a.id] - (now?.[a.id] ?? a.target)) >= 0.5) ? { split, days: sent.length } : null;
}
/** Hours between punching in and out that no task accounts for, lunch left out. Under half an hour isn't worth a mention. */
export function unlogged(day: Pick<Day, "in" | "out"> | undefined, lunch: number, logged: number) {
  if (!day?.in || !day.out) return 0;
  const gap = Math.round((minutesBetween(day.in, day.out) / 60 - lunch - logged) * 4) / 4;
  return gap >= 0.5 ? gap : 0;
}

/** Where a period still under way will end, as shares of its whole target: at the pace of the last four weeks, and with full hours from here. Nothing once it is over, or with under five due days to judge by. */
export function outlook(s: State, emps: string[], from: string, to: string, today: string): { pace: number; likely: number; best: number } | null {
  const past = range(addDays(today, -28), addDays(today, -1)), old = emps.map((e) => periodStats(s, e, past[0], past[past.length - 1], today)), was = sum(old.map((x) => x.target));
  if (!was || emps.reduce((n, e) => n + workDays(s, e, past, today).due, 0) < 5) return null;
  const so = emps.map((e) => periodStats(s, e, from, to, today)), spent = sum(so.map((x) => x.logged));
  const left = sum(emps.flatMap((e) => (today > to ? [] : range(today, to)).filter((d) => d > today || !s.days[key(e, d)]?.submitted).map((d) => Math.max(0, targetOn(s, e, d) - (d === today ? loggedOn(s, e, d) : 0)))));
  // Hours already put into today count towards what today asks for.
  const open = sum(emps.map((e) => (today >= from && today <= to && !s.days[key(e, today)]?.submitted ? Math.min(targetOn(s, e, today), loggedOn(s, e, today)) : 0)));
  const whole = sum(so.map((x) => x.target)) + open + left, pace = sum(old.map((x) => x.logged)) / was, as = (n: number) => Math.round((n / whole) * 100);
  return left > 0 ? { pace: Math.round(pace * 100), likely: as(spent + left * pace), best: as(spent + left) } : null;
}

/** How many of each kind of output a project got between two dates, by nameKey of the kind. */
export function madeFor(s: State, project: string, from: string, to: string): Record<string, number> {
  const tasks = new Set(s.activities.filter((a) => a.project === project).map((a) => a.id)), made: Record<string, number> = {};
  for (const [k, o] of Object.entries(s.out)) {
    const [, date, task] = k.split("|");
    if (date < from || date > to || !tasks.has(task)) continue;
    for (const [name, n] of Object.entries(totals(o.lines))) { const t = nameKey(outputType(name, s.outputTypes)); made[t] = (made[t] ?? 0) + n; }
  }
  return made;
}
/** Whether anyone in this view adds to a goal. */
export const touches = (s: State, g: Goal) => s.employees.some((e) => addsTo(s, e.id, g));
export type Progress = Goal & { made: number; /** Where the month will end at the pace of the last four weeks. Null when it is over, already reached, or too little is known. */ likely: number | null };
/** A month's goals, those furthest from being met first. */
export function goalsIn(s: State, month: string, today: string): Progress[] {
  const days = monthDates(month), end = days[days.length - 1], past = range(addDays(today, -28), addDays(today, -1));
  return s.goals.filter((g) => g.month === month).map((g) => {
    const made = madeFor(s, g.project, days[0], today < end ? today : end)[nameKey(g.type)] ?? 0;
    if (g.partial || made >= g.goal || today > end) return { ...g, made, likely: null };
    const team = s.employees.filter((e) => addsTo(s, e.id, g)).map((e) => e.id), before = team.reduce((n, e) => n + workDays(s, e, past, today).due, 0);
    if (before < 5) return { ...g, made, likely: null };
    const first = days[0] > today ? days[0] : today, left = team.reduce((n, e) => n + range(first, end).filter((d) => targetOn(s, e, d) > 0 && !s.days[key(e, d)]?.submitted).length, 0);
    return { ...g, made, likely: Math.round(made + ((madeFor(s, g.project, past[0], past[past.length - 1])[nameKey(g.type)] ?? 0) / before) * left) };
  }).sort((a, b) => a.made / a.goal - b.made / b.goal);
}

export const LONG = 10;
/** Days with ten hours or more. One can happen to anyone; two or more in a period are worth a look. */
export function longDays(s: State, emp: string, dates: string[]): string[] {
  const long = dates.filter((d) => loggedOn(s, emp, d) >= LONG);
  return long.length > 1 ? long : [];
}

export type Pace = { /** Minutes for each one. */ each: number; /** Whether the same hours also gave other results. */ shared: boolean };
/** Time for each result: the task's hours on the days it was recorded, over how many there were. At least three, so one odd day doesn't decide. */
export function timeEach(s: State, people: { e: Employee; rows: TaskRow[] }[], dates: string[]): Record<string, Pace> {
  const all: Record<string, { hours: number; n: number; shared: boolean }> = {};
  for (const { e, rows } of people) for (const { task } of rows) for (const d of dates) {
    const k = key(e.id, d, task.id), hours = s.time[k] ?? 0, kinds: Record<string, number> = {};
    if (!hours) continue;
    for (const [name, n] of Object.entries(totals(s.out[k]?.lines ?? []))) { const t = nameKey(outputType(name, s.outputTypes)); kinds[t] = (kinds[t] ?? 0) + n; }
    for (const [t, n] of Object.entries(kinds)) { const x = (all[t] ??= { hours: 0, n: 0, shared: false }); x.hours += hours; x.n += n; x.shared ||= Object.keys(kinds).length > 1; }
  }
  return Object.fromEntries(Object.entries(all).filter(([, x]) => x.n >= 3).map(([t, x]) => [t, { each: (x.hours / x.n) * 60, shared: x.shared }]));
}
