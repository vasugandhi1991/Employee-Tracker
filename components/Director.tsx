"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { addDays, emptyDay, h, key, lineText, loggedOn, nice, targetOn, type Output, type State } from "@/lib/data";
import type { ViewProps } from "./App";
import EntryForm from "./EntryForm";
import Performance from "./Performance";
import { Avatar, Banner, Chip, Nav, OutputList, ProjectTag } from "./ui";
import WorkingHours from "./WorkingHours";

const TABS = [["Performance", "Performance"], ["Daily", "Daily"], ["Working hours", "Working hours"]] as const;
export default function Director({ dept, setDept, ...p }: ViewProps & { dept: string; setDept: (d: string) => void }) {
  const shown = dept ? { ...p.state, employees: p.state.employees.filter((e) => e.dept === dept) } : p.state;
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("Performance");
  const [edit, setEdit] = useState<{ emp: string; date: string } | null>(null);
  const [msg, setMsg] = useState("");
  const deptFilter = <label className="text-xs text-soft">Department
    <select className="field mt-1 text-ink" value={dept} onChange={(e) => { setMsg(""); setDept(e.target.value); }}>
      <option value="">All departments</option>{p.state.depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
    </select></label>;
  return (
    <>
      <Nav label="Admin sections" items={TABS} current={tab} onPick={(t) => { if (p.leave()) { p.dirty.current = false; setTab(t); setMsg(""); } }} />
      <p role="status" className="mb-4 text-sm font-medium text-good empty:hidden">{msg}</p>
      {tab === "Daily" && <Daily deptFilter={deptFilter} state={shown} today={p.today} onEdit={(emp, date) => { setMsg(""); setEdit({ emp, date }); }} />}
      {tab === "Performance" && <Performance deptFilter={deptFilter} state={shown} today={p.today} onEdit={(emp, date) => { setMsg(""); setEdit({ emp, date }); }} />}
      {tab === "Working hours" && <WorkingHours key={dept} deptFilter={deptFilter} {...p} state={shown} onSaved={setMsg} />}
      {edit && <DayDialog {...p} {...edit} onClose={() => { p.dirty.current = false; setEdit(null); }} onSaved={(m) => { setMsg(m); setEdit(null); }} />}
    </>
  );
}

function Daily({ state, today, onEdit, deptFilter }: { deptFilter: ReactNode; state: State; today: string; onEdit: (e: string, d: string) => void }) {
  const [date, setDate] = useState(today);
  const rows = state.employees.map((e) => {
    const day = state.days[key(e.id, date)], target = targetOn(state, e.id, date), logged = loggedOn(state, e.id, date);
    const status = day?.submitted ? (day.type === "Working" ? "Submitted" : day.type) : target === 0 ? "Day off" : date === today ? "Not yet" : "Missing";
    return { e, day, target, logged, status };
  });
  const due = rows.filter((r) => r.target > 0), pending = due.filter((r) => !r.day?.submitted);
  const max = Math.max(1, ...rows.flatMap((r) => [r.target, r.logged]));
  return (
    <>
      <Banner title={`${date === today ? "Today, " : ""}${nice(date)}`} sub={due.length === 0 ? "No one is due to work." : pending.length ? `${due.length - pending.length} of ${due.length} submitted. Waiting for ${new Intl.ListFormat("en-GB").format(pending.map((r) => r.e.name))}.` : `All ${due.length} submitted.`}>
        <div className="flex shrink-0 items-end gap-2">
          {deptFilter}
          <button className="btn !px-3" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>←</button>
          <input type="date" aria-label="Date" className="field !w-auto" value={date} max={today} onChange={(e) => e.target.value && e.target.value <= today && setDate(e.target.value)} />
          <button className="btn !px-3" aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>→</button>
        </div>
      </Banner>
      <div className="space-y-3">
        {rows.map(({ e, day, target, logged, status }) => (
          <section key={e.id} className="card grid gap-4 p-4 grid-cols-[13rem_1fr_auto]" aria-label={e.name}>
            <div>
              <div className="flex items-center gap-3"><Avatar name={e.name} dept={e.dept} /><div><h2 className="leading-tight">{e.name}</h2>
              <p className="mt-0.5"><Chip kind={status === "Submitted" ? "good" : status === "Missing" || status === "Not yet" ? "low" : "none"}>{status}</Chip></p></div></div>
              <div className="mt-3"><Meter logged={logged} target={target} max={max} /></div>
            </div>
            <div className="space-y-3 text-sm">
              {state.projects.map((p) => {
                const acts = state.activities.filter((a) => a.emp === e.id && a.project === p.id && state.time[key(e.id, date, a.id)]);
                if (!acts.length) return null;
                return <div key={p.id}>
                  <p className="mb-1 flex items-center gap-2"><ProjectTag state={state} id={p.id} /><strong className="font-medium">{h(loggedOn(state, e.id, date, p.id))}</strong></p>
                  {acts.map((a) => <div key={a.id} className="grid grid-cols-[13rem_3.5rem_1fr] gap-3 border-t border-line py-1.5"><span>{a.name}</span><span className="text-right font-medium">{h(state.time[key(e.id, date, a.id)])}</span><OutputList out={state.out[key(e.id, date, a.id)]} /></div>)}
                </div>;
              })}
              {!day?.submitted && <p className="text-soft">{status === "Day off" ? "Not due to work." : "Nothing submitted for this day."}</p>}
              {day?.remarks && <p><span className="text-soft">Remarks:</span> {day.remarks}</p>}
              {day?.improve && <p><span className="text-soft">Improvement areas:</span> {day.improve}</p>}
            </div>
            <button className="btn self-start" onClick={() => onEdit(e.id, date)}>{day?.submitted ? "Edit day" : "Fill in day"}</button>
          </section>
        ))}
      </div>
    </>
  );
}

export const outputText = (o: Output) => o.lines.map(lineText).join("; ");

/** Logged hours as a bar, with a tick where the target sits. */
export function Meter({ logged, target, max }: { logged: number; target: number; max: number }) {
  return (
    <div title={`${h(logged)} logged, ${h(target)} target`}>
      <p className="text-sm"><strong>{h(logged)}</strong> <span className="text-soft">of {h(target)}</span></p>
      <div className="relative mt-1 h-3 rounded-r bg-track" aria-hidden>
        <div className="h-3 rounded-r bg-bar" style={{ width: `${(logged / max) * 100}%` }} />
        {target > 0 && <div className="absolute -top-0.5 h-4 w-0.5 bg-ink" style={{ left: `calc(${(target / max) * 100}% - 2px)` }} />}
      </div>
    </div>
  );
}

function DayDialog({ emp, date, onClose, onSaved, ...p }: ViewProps & { emp: string; date: string; onClose: () => void; onSaved: (m: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  const k = key(emp, date), day = p.state.days[k], person = p.state.employees.find((e) => e.id === emp)!;
  const old = date < addDays(p.today, -1);
  const close = () => { if (p.leave()) onClose(); };
  return (
    <dialog ref={ref} aria-label={`Edit ${person.name}, ${nice(date)}`} onCancel={(e) => { e.preventDefault(); close(); }}
      className="m-auto max-h-[92dvh] w-[min(64rem,calc(100vw-1rem))] overflow-y-auto rounded-xl bg-page px-4 pt-4 backdrop:bg-black/40">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{person.name}, {nice(date)}</h2>
          <p className="text-sm text-soft">{person.name} will see that you changed this day.</p>
        </div>
        <button className="btn" onClick={close}>Close</button>
      </div>
      {old && <label className="mb-4 flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="size-5" checked={!!day?.unlocked} onChange={(e) => p.setState((s) => ({ ...s, days: { ...s.days, [k]: { ...(s.days[k] ?? emptyDay()), unlocked: e.target.checked } } }))} />
        Unlock this day so {person.name} can edit it
      </label>}
      <EntryForm state={p.state} setState={p.setState} dirty={p.dirty} emp={emp} date={date} director onSaved={onSaved} />
    </dialog>
  );
}
