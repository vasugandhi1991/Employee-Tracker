"use client";
import { useState } from "react";
import { addDays, gone, h, key, loggedOn, monday, monthDates, monthName, monthOf, monthsFor, monthSummary, nice, range, sum, targetOn, taskSummary, type State } from "@/lib/data";
import { gap, pct } from "./Performance";
import { Banner, ProjectTag } from "./ui";

const quarter = (n: number) => Math.round(n * 4) / 4;
const short = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
type Group = { id: string; label: string; name: string; target: number; actual: number; note: string };

/** One person's target against actual hours over a period, by day and by task. */
export default function EmployeeSummary({ state, emp, today }: { state: State; emp: string; today: string }) {
  const [period, setPeriod] = useState("week"), [custom, setCustom] = useState({ from: monday(today), to: today });
  const now = monthOf(today), last = monthOf(addDays(now + "-01", -1)), older = monthsFor(state, emp, today).filter((m) => m !== now && m !== last), m = monday(today);
  const month = period === "month" ? now : period === "lastmonth" ? last : period;
  const [from, to] = period === "week" ? [m, today] : period === "lastweek" ? [addDays(m, -7), addDays(m, -1)] : period === "month" ? [now + "-01", today] : period === "custom" ? [custom.from, custom.to] : [month + "-01", monthDates(month).at(-1)!];
  const valid = !!from && !!to && from <= to && to <= today && from >= addDays(today, -731);
  const dates = valid ? range(from, to) : [], person = state.employees.find((e) => e.id === emp)!;
  // Today counts once it is submitted, as on the team's screens.
  const days = dates.map((d) => { const day = state.days[key(emp, d)], due = d < today || !!day?.submitted, target = targetOn(state, emp, d); return { d, target: due ? target : 0, actual: loggedOn(state, emp, d), note: day?.submitted ? (day.type === "Full" ? "" : day.type === "Half" ? "Half day" : "Leave") : !target ? "Day off" : d === today ? "Not submitted yet" : gone(person, d) ? "" : "Not submitted" }; });
  const target = quarter(sum(days.map((x) => x.target))), actual = sum(days.map((x) => x.actual)), rows = taskSummary(state, emp, dates, today).map((r) => ({ ...r, target: quarter(r.target) }));
  const by = dates.length <= 31 ? "day" : dates.length <= 200 ? "week" : "month";
  const groups: Group[] = by === "day" ? days.map((x) => ({ id: x.d, label: (dates.length <= 7 ? nice(x.d).slice(0, 3) + " " : "") + Number(x.d.slice(8)), name: nice(x.d), target: x.target, actual: x.actual, note: x.note }))
    : [...Map.groupBy(days, (x) => (by === "week" ? monday(x.d) : monthOf(x.d)))].map(([id, all]) => ({ id, label: by === "week" ? short(all[0].d) : monthName(id).split(" ")[0].slice(0, 3), name: by === "week" ? `${short(all[0].d)} to ${short(all.at(-1)!.d)}` : monthName(id), target: quarter(sum(all.map((x) => x.target))), actual: sum(all.map((x) => x.actual)), note: "" }));
  const most = Math.max(1, ...rows.flatMap((r) => [r.target, r.spent])), whole = period === "month" ? sum(monthSummary(state, emp, now).map((r) => r.target)) : 0;
  const missing = days.filter((x) => x.note === "Not submitted");
  return (
    <>
      <Banner title="My summary" sub={valid ? (from === to ? nice(from) : `${nice(from)} to ${nice(to)}`) : ""} stats={valid ? [["Target", h(target)], ["Actual", h(actual)], ["Of target", pct(actual, target)], ["Difference", gap(actual, target)]] : undefined} />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="switch" role="group" aria-label="Period">{[["week", "Week till now"], ["month", "Month till now"]].map(([id, name]) => <button key={id} aria-pressed={period === id} onClick={() => setPeriod(id)}>{name}</button>)}</div>
        <label className="text-xs text-soft">Other periods<select className="field mt-1 text-ink" value={["week", "month"].includes(period) ? "" : period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="" disabled>Choose</option><option value="lastweek">Last week</option><option value="lastmonth">Last month</option>{older.map((x) => <option key={x} value={x}>{monthName(x)}</option>)}<option value="custom">Custom dates</option></select></label>
        {period === "custom" && (["from", "to"] as const).map((k) => <label key={k} className="text-xs text-soft">{k === "from" ? "From" : "To"}<input type="date" max={today} className="field mt-1 text-ink" value={custom[k]} onChange={(e) => setCustom({ ...custom, [k]: e.target.value })} /></label>)}
      </div>
      {!valid ? <p role="alert" className="text-sm font-medium text-bad">Choose a start date before the end date, no later than today and within the past two years.</p> : <div key={`${from}${to}`} className="fade space-y-5">
        <section className="card p-5"><div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2"><h2>Hours by {by}</h2><Key /></div>
          <Bars groups={groups} />
          {missing.length > 0 && <p className="mt-3 text-sm">Not submitted: <span className="font-medium text-bad">{missing.length > 4 ? `${missing.length} days` : missing.map((x) => nice(x.d)).join("; ")}</span></p>}
        </section>
        <section className="card"><div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 px-4 pt-5 pb-1"><h2>Hours by task</h2><Key /></div>
          <table className="stack w-full"><thead><tr><th className="th">Task</th><th className="th w-1/3">Target and actual</th><th className="th">Difference</th><th className="th w-1/4">Output</th></tr></thead>
            <tbody>{rows.map(({ task, target: t, spent: s, qty }, i) => <tr key={task.id}>
              <td className="td"><span className="font-medium">{task.name}</span><span className="mt-1 block"><ProjectTag state={state} id={task.project} /></span></td>
              <td className="td"><div className="pair num" style={{ "--i": i } as React.CSSProperties}><div><i className="goal" style={{ width: `${(t / most) * 78}%` }} /><span className="text-soft">{h(t)}</span></div><div><i style={{ width: `${(s / most) * 78}%` }} /><span className="font-medium">{h(s)}</span></div></div></td>
              <td className="td whitespace-nowrap" data-label="Difference">{gap(s, t)}</td>
              <td className="td text-soft">{Object.entries(qty).map(([m, v]) => <span key={m} className="block">{m}: <span className="text-ink">{v}</span></span>)}</td></tr>)}
              {!rows.length && <tr><td colSpan={4} className="td text-soft">Nothing logged or expected in this period.</td></tr>}</tbody></table></section>
        {whole > 0 && <p className="text-sm text-soft">The whole of {monthName(now)} has {h(whole)} of targets{whole > actual ? `, so ${h(sum([whole, -actual]))} are left` : ""}.</p>}
      </div>}
    </>
  );
}

const Key = () => <ul className="flex gap-4 text-[.8125rem] text-soft">{[["goal", "Target"], ["", "Actual"]].map(([c, n]) => <li key={n} className={`key ${c}`}><i />{n}</li>)}</ul>;

/** Target and actual side by side for each day, week or month. */
function Bars({ groups }: { groups: Group[] }) {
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
