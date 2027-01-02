"use client";
import { useState } from "react";
import { dayOpen } from "@/lib/access";
import { addDays, h, key, loggedOn, monday, nice, periodStats, planFor, sum, targetOn } from "@/lib/data";
import type { ViewProps } from "./App";
import EntryForm from "./EntryForm";
import EmployeeSummary from "./EmployeeSummary";
import Punch from "./Punch";
import { Banner, Nav, Toast } from "./ui";

export default function EmployeeView({ emp, ...p }: ViewProps & { emp: string }) {
  const { state, today } = p;
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState<"day" | "summary">("day");
  const [msg, setMsg] = useState("");
  const person = state.employees.find((e) => e.id === emp)!;
  const week = periodStats(state, emp, monday(today), today, today);
  const weekly = sum(planFor(state, emp, today).week);
  const locked = !dayOpen(state, emp, date, today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const missed = periodStats(state, emp, days[0], today, today).missing, open = missed.filter((d) => dayOpen(state, emp, d, today)), shut = missed.filter((d) => !open.includes(d));
  const go = (d: string) => { if (d !== date && p.leave()) { p.dirty.current = false; setDate(d); setMsg(""); } };
  return (
    <div className={tab === "summary" ? "" : "mx-auto max-w-5xl"}>
      <Nav label="Your views" items={[["day", "Log my day"], ["summary", "My summary"]]} current={tab} onPick={(id) => { if (id !== tab && p.leave()) { p.dirty.current = false; setTab(id); setMsg(""); } }} />
      {tab === "summary" ? <EmployeeSummary state={state} emp={emp} today={today} /> : <>
      <div className="hello cascade">
        <Banner title={state.days[key(emp, today)]?.submitted ? `${person.name}, today is in` : `Hi ${person.name}, log your day`} sub={<>{weekly > 0 ? `${h(week.logged)} of ${h(weekly)} done this week.` : "Your working hours aren't set yet."}{shut.length > 0 && ` ${shut.map(nice).join("; ")} ${shut.length > 1 ? "weren't" : "wasn't"} sent in and ${shut.length > 1 ? "are" : "is"} locked now. Ask your admin to unlock ${shut.length > 1 ? "them" : "it"}.`}</>}>
          {weekly > 0 && <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/60" aria-hidden><div className="sweep h-full origin-left rounded-full bg-ink" style={{ width: `${Math.min(100, (week.logged / weekly) * 100)}%` }} /></div>}
          {open.length > 0 && <div className="stagger flex flex-wrap gap-2">{open.map((d) => <button key={d} type="button" className="btn" onClick={() => go(d)}>Fill in {nice(d)}</button>)}</div>}
        </Banner>
        <Punch state={state} emp={emp} today={today} save={p.save} />
      </div>
      <div className="cascade grid grid-cols-7 gap-1 sm:gap-2">
        {days.map((d) => {
          const day = state.days[key(emp, d)];
          const text = day?.submitted ? (day.type !== "Leave" ? h(loggedOn(state, emp, d)) : day.type) : targetOn(state, emp, d) === 0 ? "Off" : d === today ? "To do" : "Missing";
          const goal = targetOn(state, emp, d), done = loggedOn(state, emp, d);
          return <button key={d} aria-label={`${d === today ? "Today" : nice(d)}, ${text}`} data-state={day?.submitted ? "done" : text} aria-pressed={d === date} onClick={() => go(d)}
            className="pick day num">
            {d === today ? "Today" : nice(d).slice(0, 3)}<strong>{Number(d.slice(8))}</strong>
            <span className={text === "Missing" ? "font-medium text-bad" : "text-soft"}>{text}</span>
            <span className="fill">{done > 0 && <i className="sweep" style={{ width: `${goal > 0 ? Math.min(100, (done / goal) * 100) : 100}%` }} />}</span>
          </button>;
        })}
      </div>
      <Toast msg={msg} onDone={() => setMsg("")} />
      <div key={date} className="fade">
      <h2 className="mt-6 mb-3 !text-xl">{nice(date)}</h2>
      {locked && <p className="mb-3 rounded-lg bg-note p-3 text-sm">This day is locked. You can edit {["today", "today and yesterday"][state.settings.editDays] ?? `today and the ${state.settings.editDays} days before`}. Ask your admin to unlock it.</p>}
      <EntryForm key={date} state={state} save={p.save} dirty={p.dirty} emp={emp} date={date} locked={locked} onSaved={setMsg} />
      </div></>}
    </div>
  );
}
