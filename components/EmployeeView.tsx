"use client";
import { useContext, useState } from "react";
import { addDays, h, key, loggedOn, monday, nice, periodStats, scheduleFor, sum, targetOn } from "@/lib/data";
import type { ViewProps } from "./App";
import { DesignContext } from "./DesignHero";
import EntryForm from "./EntryForm";
import MonthSummary from "./MonthSummary";

export default function EmployeeView({ emp, ...p }: ViewProps & { emp: string }) {
  const { state, today } = p, pro = useContext(DesignContext) === "g";
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState<"day" | "month">("day");
  const [msg, setMsg] = useState("");
  const person = state.employees.find((e) => e.id === emp)!;
  const week = periodStats(state, emp, monday(today), today, today);
  const weekly = sum(scheduleFor(state, emp, today).week);
  const locked = date < addDays(today, -1) && !state.days[key(emp, date)]?.unlocked;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return (
    <div className="emp-view mx-auto max-w-5xl">
      <nav className="tabs mb-6 flex gap-1 border-b border-line" aria-label="Your views">
        {([["day", "Log my day"], ["month", "Monthly summary"]] as const).map(([id, label]) => <button key={id} aria-current={tab === id ? "page" : undefined}
          onClick={() => { if (id !== tab && p.leave()) { p.dirty.current = false; setTab(id); setMsg(""); } }}
          className={`-mb-px min-h-11 cursor-pointer border-b-2 px-4 text-sm font-medium ${tab === id ? "border-brand text-brand" : "border-transparent text-soft hover:text-ink"}`}>{label}</button>)}
      </nav>
      {tab === "month" ? <MonthSummary state={state} emp={emp} today={today} /> : <>
      <div className="emp-hero">
        <div><h1 className="text-xl font-semibold">Hi {person.name}, log your day</h1>
        <p className="mt-1 text-sm text-soft">This week so far: {h(week.logged)} logged. Your weekly hours are {h(weekly)}.</p></div>
        {pro && weekly > 0 && <div className="w-64 shrink-0" aria-hidden><p className="text-right text-3xl font-medium tracking-tight">{Math.round((week.logged / weekly) * 100)}% <span className="text-sm tracking-normal">of your week</span></p>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/60"><div className="h-full rounded-full bg-ink" style={{ width: `${Math.min(100, (week.logged / weekly) * 100)}%` }} /></div></div>}
      </div>
      <div className="mt-4 grid grid-cols-7 gap-2">
        {days.map((d) => {
          const day = state.days[key(emp, d)];
          const text = day?.submitted ? (day.type === "Working" ? h(loggedOn(state, emp, d)) : day.type) : targetOn(state, emp, d) === 0 ? "Off" : d === today ? "To do" : "Missing";
          return <button key={d} data-state={day?.submitted ? "done" : text} aria-pressed={d === date} onClick={() => { if (d !== date && p.leave()) { p.dirty.current = false; setDate(d); setMsg(""); } }}
            className={`pick min-h-14 cursor-pointer rounded-lg border px-1 py-2 text-center text-xs ${d === date ? "border-brand bg-tint ring-1 ring-brand" : "border-line bg-panel hover:bg-wash"}`}>
            <span className="block font-medium">{d === today ? "Today" : nice(d)}</span>
            <span className={text === "Missing" ? "font-medium text-bad" : "text-soft"}>{text}</span>
          </button>;
        })}
      </div>
      <p role="status" className="mt-4 text-sm font-medium text-good empty:hidden">{msg}</p>
      <h2 className="mt-4 mb-3 font-semibold">{nice(date)}</h2>
      {locked && <p className="mb-3 rounded-lg bg-note p-3 text-sm">This day is locked. You can edit today and yesterday. Ask your admin to unlock it.</p>}
      <EntryForm key={date} state={state} setState={p.setState} dirty={p.dirty} emp={emp} date={date} locked={locked} onSaved={setMsg} />
      </>}
    </div>
  );
}
