"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { addDays, clock, gone, h, key, lineText, loggedOn, metricTotals, nice, sum, targetOn, type Day, type Employee, type Output, type State } from "@/lib/data";
import type { Problem } from "@/lib/sheet";
import type { ViewProps } from "./App";
import EntryForm from "./EntryForm";
import Performance from "./Performance";
import { Avatar, Chip, Fill, HoursNote, Nav, OutputList, ProjectTag, Ring, Toast } from "./ui";
import WorkingHours from "./WorkingHours";

const TABS = [["Performance", "Overview"], ["Daily", "Daily"], ["Working hours", "Working hours"]] as const;
/** Without canEdit, for managers, everything here is view only. */
export default function Director({ canEdit, whole, setsGoals, dept, setDept, problems, ...p }: ViewProps & { canEdit: boolean; /** Everyone, whatever is filtered: goals count the whole project. */ whole: State; setsGoals: boolean; problems: Problem[]; dept: string; setDept: (d: string) => void }) {
  const shown = dept ? { ...p.state, employees: p.state.employees.filter((e) => e.dept === dept) } : p.state;
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("Performance");
  const [edit, setEdit] = useState<{ emp: string; date: string } | null>(null);
  const [msg, setMsg] = useState(""), [hoursFor, setHoursFor] = useState("");
  const onEdit = canEdit ? (emp: string, date: string) => { setMsg(""); setEdit({ emp, date }); } : undefined;
  const deptFilter = <select aria-label="Department" className="field" value={dept} onChange={(e) => { setMsg(""); setDept(e.target.value); }}>
    <option value="">All departments</option>{p.state.depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
  </select>;
  return (
    <>
      <Nav label={canEdit ? "Admin sections" : "Team sections"} items={canEdit ? TABS : TABS.filter(([id]) => id !== "Working hours")} current={tab} onPick={(t) => { if (p.leave()) { p.dirty.current = false; setTab(t); setMsg(""); setHoursFor(""); } }} />
      <Toast msg={msg} onDone={() => setMsg("")} />
      <div key={tab} className="fade">
      {tab === "Daily" && <Daily deptFilter={deptFilter} state={shown} today={p.today} onEdit={onEdit} />}
      {tab === "Performance" && <Performance deptFilter={deptFilter} state={shown} today={p.today} onEdit={onEdit} goals={{ whole, save: setsGoals ? p.save : undefined, onSaved: setMsg }} act={onEdit && { save: p.save, onSaved: setMsg, onEdit, onHours: (emp) => { setHoursFor(emp); setTab("Working hours"); }, problems }} />}
      {canEdit && tab === "Working hours" && <WorkingHours key={dept} deptFilter={deptFilter} {...p} state={shown} first={hoursFor} onSaved={setMsg} />}
      </div>
      {edit && <DayDialog {...p} {...edit} onClose={() => { p.dirty.current = false; setEdit(null); }} onSaved={(m) => { setMsg(m); setEdit(null); }} />}
    </>
  );
}

function Daily({ state, today, onEdit, deptFilter }: { deptFilter: ReactNode; state: State; today: string; onEdit?: (e: string, d: string) => void }) {
  const [date, setDate] = useState(today);
  const rows = state.employees.filter((e) => !gone(e, date)).map((e) => {
    const day = state.days[key(e.id, date)], target = targetOn(state, e.id, date), logged = loggedOn(state, e.id, date);
    const status = day?.submitted ? (day.type === "Full" ? "Submitted" : day.type === "Half" ? "Half day" : day.type) : target === 0 ? "Day off" : date === today ? "Not yet" : "Missing";
    return { e, day, target, logged, status };
  });
  const due = rows.filter((r) => r.target > 0), pending = due.filter((r) => !r.day?.submitted);
  const off = rows.filter((r) => !r.day?.submitted && !r.logged && r.target === 0), full = rows.filter((r) => !off.includes(r) && !pending.includes(r));
  const sent = due.length - pending.length, logged = sum(rows.map((r) => r.logged)), goal = sum(due.map((r) => r.target)), name = date === today ? "today" : nice(date);
  return (
    <>
      <section className="banner !justify-start" aria-label="The day">
        <Ring value={sent} target={due.length} of="are in" />
        <div className="min-w-0 grow basis-72"><p className="text-sm">{date === today ? `Today, ${nice(date)}` : nice(date)}</p>
          <h1 className="mt-1">{!due.length ? `No one is due to work ${date === today ? "today" : "on this day"}` : !pending.length ? "Everyone is in" : date === today ? `${sent ? `${sent} of ${due.length} are in` : "No one has submitted yet"}` : `${pending.length} ${pending.length === 1 ? "person hasn't" : "people haven't"} submitted`}</h1>
          {(goal > 0 || logged > 0) && <p className="num mt-2 text-[.9375rem]">{h(logged)} logged{goal > 0 && ` of ${h(goal)} expected`}.</p>}</div>
        <div className="flex flex-wrap items-end gap-2">
          <div>{deptFilter}</div>
          <div className="flex gap-2">
          <button className="btn !px-3" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Arrow left /></button>
          <input type="date" aria-label="Date" className="field !w-auto" value={date} max={today} onChange={(e) => e.target.value && e.target.value <= today && setDate(e.target.value)} />
          <button className="btn !px-3" aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}><Arrow /></button>
          </div>
        </div>
      </section>
      {pending.length > 0 && <section className="card mb-4 p-5" aria-labelledby="waiting"><h2 id="waiting">{date === today ? "Still to come" : "Not submitted"}</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{pending.map(({ e, target }) => <li key={e.id} className="now"><Avatar name={e.name} dept={e.dept} /><span className="min-w-0 grow"><span className="block truncate text-sm font-medium">{e.name}</span><span className="num block text-[.8125rem] text-soft">{h(target)} expected</span></span>
          {onEdit && <button className="btn btn-quiet !px-2" aria-label={`Fill in ${e.name}'s day`} onClick={() => onEdit(e.id, date)}>Fill in</button>}</li>)}</ul></section>}
      {full.length > 0 && <section className="card p-2" aria-label={`Who did what ${name}`}>{full.map((r) => <DayRow key={`${r.e.id}${date}`} {...r} state={state} date={date} onEdit={onEdit} />)}</section>}
      {off.length > 0 && <div className="mt-4 flex flex-wrap items-center gap-1.5 text-sm"><span className="mr-1 text-soft">Day off:</span>{off.map(({ e }) => onEdit ? <button key={e.id} type="button" className="who" title={`Fill in ${e.name}'s day`} onClick={() => onEdit(e.id, date)}>{e.name}</button> : <span key={e.id} className="who">{e.name}</span>)}</div>}
    </>
  );
}

/** One person's day on one line: how much, and what came of it. The tasks are a click away. */
function DayRow({ state, date, e, day, target, logged, status, onEdit }: { state: State; date: string; e: Employee; day?: Day; target: number; logged: number; status: string; onEdit?: (e: string, d: string) => void }) {
  const acts = state.activities.filter((a) => a.emp === e.id && (state.time[key(e.id, date, a.id)] || state.notes[key(e.id, date, a.id)])).sort((a, b) => (state.time[key(e.id, date, b.id)] ?? 0) - (state.time[key(e.id, date, a.id)] ?? 0));
  const made = Object.entries(metricTotals(state, e.id, [date])).sort((a, b) => b[1] - a[1]), silent = acts.filter((a) => state.time[key(e.id, date, a.id)] && !state.out[key(e.id, date, a.id)]?.lines.length).length;
  return <details className="day-row">
    <summary><Avatar name={e.name} dept={e.dept} />
      <span className="min-w-0"><span className="block truncate font-medium">{e.name}</span><span className="num block truncate text-[.8125rem] text-soft">{day?.in ? `${clock(day.in)}${day.out ? ` to ${clock(day.out)}` : ", still in"}` : status === "Submitted" ? `${acts.length} ${acts.length === 1 ? "task" : "tasks"}` : status}</span></span>
      <span className="day-hours">{day?.type === "Leave" ? <span className="num flex items-center gap-2 text-sm"><Chip kind="none">Leave</Chip>{logged > 0 && <span><strong className="font-medium">{h(logged)}</strong> logged</span>}</span> : <><span className="num mb-1.5 block text-sm"><strong className="font-medium">{h(logged)}</strong>{target > 0 && <span className="text-soft"> of {h(target)}</span>}</span><Fill value={logged} target={target} /></>}</span>
      <span className="day-made">{made.slice(0, 3).map(([m, n]) => <span key={m} className="made num"><b>{n}</b> {m}</span>)}{made.length > 3 && <span className="text-[.8125rem] text-soft">and {made.length - 3} more</span>}{silent > 0 && <span className="text-[.8125rem] font-medium text-bad">{silent} {silent === 1 ? "task" : "tasks"} without output</span>}</span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg></summary>
    <div className="day-more">
      {acts.map((a) => <div key={a.id} className="task !text-sm"><span><span className="font-medium">{a.name}</span> <ProjectTag state={state} id={a.project} /><HoursNote text={state.notes[key(e.id, date, a.id)]} /></span><span className="num font-medium">{h(state.time[key(e.id, date, a.id)] ?? 0)}</span><OutputList out={state.out[key(e.id, date, a.id)]} /></div>)}
      {day?.remarks && <p className="py-1.5 text-sm"><span className="text-soft">Remarks:</span> {day.remarks}</p>}
      {day?.improve && <p className="py-1.5 text-sm"><span className="text-soft">Improvement areas:</span> {day.improve}</p>}
      {onEdit && <button className="btn mt-2" onClick={() => onEdit(e.id, date)}>{day?.submitted ? "Edit day" : "Fill in day"}</button>}
    </div>
  </details>;
}

const Arrow = ({ left }: { left?: boolean }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={left ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} /></svg>;

export const outputText = (o: Output) => o.lines.map(lineText).join("; ");

function DayDialog({ emp, date, onClose, onSaved, ...p }: ViewProps & { emp: string; date: string; onClose: () => void; onSaved: (m: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  const k = key(emp, date), day = p.state.days[k], person = p.state.employees.find((e) => e.id === emp)!;
  const old = date < addDays(p.today, -p.state.settings.editDays);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const unlock = async (open: boolean) => { setBusy(true); setError(""); const r = await p.save({ kind: "unlock", emp, date, open }); setBusy(false); if (!r.ok) setError(r.error); };
  const close = () => { if (p.leave()) onClose(); };
  return (
    <dialog ref={ref} aria-label={`Edit ${person.name}, ${nice(date)}`} onCancel={(e) => { e.preventDefault(); close(); }}
      className="m-auto max-h-[92dvh] w-[min(64rem,calc(100vw-1rem))] overflow-y-auto rounded-xl bg-page px-4 pt-4 backdrop:bg-black/50">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{person.name}, {nice(date)}</h2>
          <p className="text-sm text-soft">{person.name} will see that you changed this day.</p>
        </div>
        <button className="btn" onClick={close}>Close</button>
      </div>
      {old && <label className="mb-4 flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="size-5" checked={!!day?.unlocked} disabled={busy} onChange={(e) => unlock(e.target.checked)} />
        Unlock this day so {person.name} can edit it{busy && <span className="text-soft">Saving…</span>}
      </label>}
      {error && <p role="alert" className="mb-4 text-sm font-medium text-bad">{error}</p>}
      <EntryForm state={p.state} save={p.save} dirty={p.dirty} emp={emp} date={date} director onSaved={onSaved} />
    </dialog>
  );
}
