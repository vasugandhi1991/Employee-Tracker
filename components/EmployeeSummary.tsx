"use client";
import { useState } from "react";
import { addDays, gone, h, key, loggedOn, monday, monthDates, monthName, monthOf, monthsFor, monthSummary, nice, range, sum, targetOn, taskSummary, type State } from "@/lib/data";
import { Person, toRow } from "./Performance";

const quarter = (n: number) => Math.round(n * 4) / 4;
const short = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
type Group = { id: string; label: string; name: string; target: number; actual: number; note: string };

/** Target and actual hours for each day, or for each week or month when the period is long. */
export function hoursBy(state: State, emp: string, dates: string[], today: string) {
  const person = state.employees.find((e) => e.id === emp)!;
  // Today counts once it is submitted, as on the team's screens.
  const days = dates.map((d) => { const day = state.days[key(emp, d)], due = d < today || !!day?.submitted, target = targetOn(state, emp, d); return { d, target: due ? target : 0, actual: loggedOn(state, emp, d), note: day?.submitted ? (day.type === "Full" ? "" : day.type === "Half" ? "Half day" : "Leave") : !target ? "Day off" : d === today ? "Not submitted yet" : gone(person, d) ? "" : "Not submitted" }; });
  const by = dates.length <= 31 ? "day" : dates.length <= 200 ? "week" : "month";
  const groups: Group[] = by === "day" ? days.map((x) => ({ id: x.d, label: (dates.length <= 7 ? nice(x.d).slice(0, 3) + " " : "") + Number(x.d.slice(8)), name: nice(x.d), target: x.target, actual: x.actual, note: x.note }))
    : [...Map.groupBy(days, (x) => (by === "week" ? monday(x.d) : monthOf(x.d)))].map(([id, all]) => ({ id, label: by === "week" ? short(all[0].d) : monthName(id).split(" ")[0].slice(0, 3), name: by === "week" ? `${short(all[0].d)} to ${short(all.at(-1)!.d)}` : monthName(id), target: quarter(sum(all.map((x) => x.target))), actual: sum(all.map((x) => x.actual)), note: "" }));
  return { days, by, groups };
}

/** One person's target against actual hours over a period, by day and by task. */
export default function EmployeeSummary({ state, emp, today }: { state: State; emp: string; today: string }) {
  const [period, setPeriod] = useState("week"), [custom, setCustom] = useState({ from: monday(today), to: today });
  const now = monthOf(today), last = monthOf(addDays(now + "-01", -1)), older = monthsFor(state, emp, today).filter((m) => m !== now && m !== last), m = monday(today);
  const month = period === "month" ? now : period === "lastmonth" ? last : period;
  const [from, to] = period === "week" ? [m, today] : period === "lastweek" ? [addDays(m, -7), addDays(m, -1)] : period === "month" ? [now + "-01", today] : period === "custom" ? [custom.from, custom.to] : [month + "-01", monthDates(month).at(-1)!];
  const valid = !!from && !!to && from <= to && to <= today && from >= addDays(today, -731);
  const dates = valid ? range(from, to) : [];
  const person = state.employees.find((e) => e.id === emp)!, row = toRow(state, person, taskSummary(state, emp, dates, today), dates, today);
  const whole = period === "month" ? sum(monthSummary(state, emp, now).map((r) => r.target)) : 0;
  return (
    <>
      <div className="tools">
        <div className="switch strip" role="group" aria-label="Period">{[["week", "This week"], ["lastweek", "Last week"], ["month", "This month"], ["lastmonth", "Last month"], ["custom", "Custom"]].map(([id, name]) => <button key={id} aria-pressed={period === id} onClick={() => setPeriod(id)}>{name}</button>)}</div>
        {older.length > 0 && <select aria-label="Earlier months" className="field !w-auto" value={older.includes(period) ? period : ""} onChange={(e) => setPeriod(e.target.value)}><option value="" disabled>Earlier months</option>{older.map((x) => <option key={x} value={x}>{monthName(x)}</option>)}</select>}
      </div>
      {period === "custom" && <div className="mb-4 flex flex-wrap gap-3">{(["from", "to"] as const).map((k) => <label key={k} className="text-xs text-soft">{k === "from" ? "From" : "To"}<input type="date" max={today} className="field mt-1 text-ink" value={custom[k]} onChange={(e) => setCustom({ ...custom, [k]: e.target.value })} /></label>)}</div>}
      {!valid ? <p role="alert" className="text-sm font-medium text-bad">Choose a start date before the end date, no later than today and within the past two years.</p> : <div key={`${from}${to}`} className="fade">
        <Person {...row} state={state} dates={dates} today={today} title={from === to ? nice(from) : `${nice(from)} to ${nice(to)}`} filtered={false} more={whole > row.spent ? `${h(sum([whole, -row.spent]))} left for all of ${monthName(now).split(" ")[0]}.` : undefined} />
      </div>}
    </>
  );
}

export const Key = () => <ul className="flex gap-4 text-[.8125rem] text-soft">{[["goal", "Target"], ["", "Actual"]].map(([c, n]) => <li key={n} className={`key ${c}`}><i />{n}</li>)}</ul>;

/** Target and actual side by side for each day, week or month. */
export function Bars({ groups }: { groups: Group[] }) {
  const [tip, setTip] = useState<{ g: Group; x: number; y: number } | null>(null);
  const most = Math.max(1, ...groups.flatMap((g) => [g.target, g.actual])), step = [0.5, 1, 2, 3, 5, 10, 20, 50, 100].find((x) => most / x <= 4) ?? 200, top = Math.ceil(most / step) * step, every = Math.ceil(groups.length / 11);
  const point = (e: React.SyntheticEvent<HTMLElement>, g: Group) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ g, x: Math.min(Math.max(r.x + r.width / 2, 120), innerWidth - 120), y: r.y + 8 }); };
  return <>
    <div className="bars num" onPointerLeave={() => setTip(null)}>
      <div className="bars-grid" aria-hidden>{Array.from({ length: Math.round(top / step) + 1 }, (_, i) => <span key={i} style={{ bottom: `${((i * step) / top) * 100}%` }}>{i * step}h</span>)}</div>
      <ul className="bars-plot">{groups.map((g, i) => <li key={g.id} style={{ "--i": Math.min(i, 24) } as React.CSSProperties} onPointerEnter={(e) => point(e, g)}>
        <span className="sr-only">{g.name}: {h(g.actual)} of {h(g.target)}{g.note && `, ${g.note}`}</span>
        <i className="goal" style={{ height: `${(g.target / top) * 100}%` }} /><i style={{ height: `${(g.actual / top) * 100}%` }} />
        {i % every === 0 && <b aria-hidden>{g.label}</b>}</li>)}</ul>
    </div>
    {tip && <p className="tip num" style={{ left: tip.x, top: tip.y }} aria-hidden>{tip.g.name}: {h(tip.g.actual)} of {h(tip.g.target)}{tip.g.note && `, ${tip.g.note.toLowerCase()}`}</p>}
  </>;
}
