"use client";
import { useState } from "react";
import { h, monthName, monthOf, monthsFor, monthSummary, sum, type State } from "@/lib/data";
import { Banner, Bar, ProjectTag } from "./ui";

export default function MonthSummary({ state, emp, today }: { state: State; emp: string; today: string }) {
  const now = monthOf(today);
  const [month, setMonth] = useState(now);
  const rows = monthSummary(state, emp, month), current = month === now;
  const target = sum(rows.map((r) => r.target)), spent = sum(rows.map((r) => r.spent));
  const max = Math.max(1, ...rows.flatMap((r) => [r.target, r.spent]));
  const left = (t: number, s: number) => (!t ? "–" : s > t ? `${h(sum([s, -t]))} over` : s === t ? "Done" : `${h(sum([t, -s]))} ${current ? "left" : "short"}`);
  return (
    <>
      <Banner title={monthName(month)} sub={<><strong>{h(spent)}</strong> spent{current && " so far"} of {h(target)} total for the month</>}>
        <label className="text-xs text-soft">Month
          <select className="field mt-1 text-ink" value={month} onChange={(e) => setMonth(e.target.value)}>
            {monthsFor(state, emp, today).map((m) => <option key={m} value={m}>{monthName(m)}{m === now ? " (current)" : ""}</option>)}
          </select>
        </label>
      </Banner>
      <div className="card">
        <table className="stack w-full">
          <thead><tr><th className="th">Task</th><th className="th !text-right">Total hours</th><th className="th w-1/4 !pl-8">{current ? "Spent so far" : "Spent"}</th><th className="th">{current ? "Remaining" : "Difference"}</th><th className="th w-1/4">Output</th></tr></thead>
          <tbody>
            {rows.map(({ task, target: t, spent: s, qty }) => <tr key={task.id}>
              <td className="td"><span className="font-medium">{task.name}</span><span className="mt-1 block"><ProjectTag state={state} id={task.project} /></span></td>
              <td className="td text-right" data-label="Total hours">{t ? h(t) : <span className="text-soft">Not set</span>}</td>
              <td className="td sm:!pl-8" title={`${h(s)} spent, ${t ? h(t) : "no"} target`}><strong className="mb-1.5 block">{h(s)} <span className="font-normal text-soft sm:hidden">{current ? "spent so far" : "spent"}</span></strong><Bar value={s} target={t} max={max} /></td>
              <td className="td whitespace-nowrap" data-label={current ? "Remaining" : "Difference"}>{left(t, s)}</td>
              <td className="td text-soft">{Object.entries(qty).map(([m, v]) => <span key={m} className="block">{m}: <span className="text-ink">{v}</span></span>)}</td>
            </tr>)}
            {rows.length > 0 && <tr className="font-semibold"><td className="td">Total</td><td className="td text-right" data-label="Total hours">{h(target)}</td><td className="td sm:!pl-8" data-label="Spent">{h(spent)}</td><td className="td" data-label={current ? "Remaining" : "Difference"}>{left(target, spent)}</td><td className="td" /></tr>}
            {!rows.length && <tr><td colSpan={5} className="td text-soft">Nothing logged for this month.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-soft">The black mark is the month&apos;s total hours: the daily target for every working day, leaving out leave and holidays. Submitted days only.</p>
    </>
  );
}
