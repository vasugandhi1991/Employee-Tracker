"use client";
import { useState } from "react";
import { h, monthName, monthOf, monthsFor, monthSummary, sum, type State } from "@/lib/data";

export default function MonthSummary({ state, emp, today }: { state: State; emp: string; today: string }) {
  const now = monthOf(today);
  const [month, setMonth] = useState(now);
  const rows = monthSummary(state, emp, month), current = month === now;
  const target = sum(rows.map((r) => r.target)), spent = sum(rows.map((r) => r.spent));
  const max = Math.max(1, ...rows.flatMap((r) => [r.target, r.spent]));
  const left = (t: number, s: number) => (!t ? "–" : s > t ? `${h(sum([s, -t]))} over` : s === t ? "Done" : `${h(sum([t, -s]))} ${current ? "left" : "short"}`);
  return (
    <>
      <div className="emp-hero mb-4 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">{monthName(month)}</h1>
          <p className="mt-1 text-sm text-soft"><strong className="text-ink">{h(spent)}</strong> spent{current && " so far"} of {h(target)} total for the month</p>
        </div>
        <label className="text-xs text-soft">Month
          <select className="field mt-1 text-ink" value={month} onChange={(e) => setMonth(e.target.value)}>
            {monthsFor(state, emp, today).map((m) => <option key={m} value={m}>{monthName(m)}{m === now ? " (current)" : ""}</option>)}
          </select>
        </label>
      </div>
      <div className="card">
        <table className="w-full">
          <thead><tr><th className="th">Task</th><th className="th !text-right">Total hours</th><th className="th w-1/4 !pl-8">{current ? "Spent so far" : "Spent"}</th><th className="th">{current ? "Remaining" : "Difference"}</th><th className="th w-1/4">Output</th></tr></thead>
          <tbody>
            {rows.map(({ task, target: t, spent: s, qty }) => <tr key={task.id}>
              <td className="td"><span className="font-medium">{task.name}</span><span className="proj block text-soft" data-tone={state.projects.findIndex((p) => p.id === task.project) % 6}>{state.projects.find((p) => p.id === task.project)!.name}</span></td>
              <td className="td text-right">{t ? h(t) : <span className="text-soft">Not set</span>}</td>
              <td className="td !pl-8" title={`${h(s)} spent, ${t ? h(t) : "no"} target`}><strong>{h(s)}</strong>
                <div className="relative mt-1 h-3 rounded-r bg-track" aria-hidden>
                  <div className="h-3 rounded-r bg-bar" style={{ width: `${(s / max) * 100}%` }} />
                  {t > 0 && <div className="absolute -top-0.5 h-4 w-0.5 bg-ink" style={{ left: `calc(${(t / max) * 100}% - 2px)` }} />}
                </div></td>
              <td className="td whitespace-nowrap">{left(t, s)}</td>
              <td className="td text-soft">{Object.entries(qty).map(([m, v]) => <span key={m} className="block">{m}: <span className="text-ink">{v}</span></span>)}</td>
            </tr>)}
            {rows.length > 0 && <tr className="font-semibold"><td className="td">Total</td><td className="td text-right">{h(target)}</td><td className="td !pl-8">{h(spent)}</td><td className="td">{left(target, spent)}</td><td className="td" /></tr>}
            {!rows.length && <tr><td colSpan={5} className="td text-soft">Nothing logged for this month.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-soft">The black mark is the month&apos;s total hours: the daily target for every working day, leaving out leave and holidays. Submitted days only.</p>
    </>
  );
}
