"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { addDays, clock, gone, h, key, lineText, loggedOn, nice, targetOn, type Output, type State } from "@/lib/data";
import type { ViewProps } from "./App";
import EntryForm from "./EntryForm";
import Performance from "./Performance";
import { Avatar, Banner, Bar, Chip, HoursNote, Nav, OutputList, ProjectTag, Toast } from "./ui";
import WorkingHours from "./WorkingHours";

const TABS = [["Performance", "Performance"], ["Daily", "Daily"], ["Working hours", "Working hours"]] as const;
/** Without canEdit, for managers, everything here is view only. */
export default function Director({ canEdit, dept, setDept, ...p }: ViewProps & { canEdit: boolean; dept: string; setDept: (d: string) => void }) {
  const shown = dept ? { ...p.state, employees: p.state.employees.filter((e) => e.dept === dept) } : p.state;
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("Performance");
  const [edit, setEdit] = useState<{ emp: string; date: string } | null>(null);
  const [msg, setMsg] = useState("");
  const onEdit = canEdit ? (emp: string, date: string) => { setMsg(""); setEdit({ emp, date }); } : undefined;
  const deptFilter = <label className="text-xs text-soft">Department
    <select className="field mt-1 text-ink" value={dept} onChange={(e) => { setMsg(""); setDept(e.target.value); }}>
      <option value="">All departments</option>{p.state.depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
    </select></label>;
  return (
    <>
      <Nav label={canEdit ? "Admin sections" : "Team sections"} items={canEdit ? TABS : TABS.filter(([id]) => id !== "Working hours")} current={tab} onPick={(t) => { if (p.leave()) { p.dirty.current = false; setTab(t); setMsg(""); } }} />
      <Toast msg={msg} onDone={() => setMsg("")} />
      <div key={tab} className="fade">
      {tab === "Daily" && <Daily deptFilter={deptFilter} state={shown} today={p.today} onEdit={onEdit} />}
      {tab === "Performance" && <Performance deptFilter={deptFilter} state={shown} today={p.today} onEdit={onEdit} />}
      {canEdit && tab === "Working hours" && <WorkingHours key={dept} deptFilter={deptFilter} {...p} state={shown} onSaved={setMsg} />}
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
  const max = Math.max(1, ...rows.flatMap((r) => [r.target, r.logged]));
  return (
    <>
      <Banner title={`${date === today ? "Today, " : ""}${nice(date)}`} sub={due.length === 0 ? "No one is due to work." : pending.length ? `${due.length - pending.length} of ${due.length} submitted. Waiting for ${new Intl.ListFormat("en-GB").format(pending.map((r) => r.e.name))}.` : `All ${due.length} submitted.`}>
        <div className="flex flex-wrap items-end gap-2">
          {deptFilter}
          <div className="flex gap-2">
          <button className="btn !px-3" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Arrow left /></button>
          <input type="date" aria-label="Date" className="field !w-auto" value={date} max={today} onChange={(e) => e.target.value && e.target.value <= today && setDate(e.target.value)} />
          <button className="btn !px-3" aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}><Arrow /></button>
          </div>
        </div>
      </Banner>
      <div className="space-y-3">
        {rows.map(({ e, day, target, logged, status }) => (
          <section key={e.id} className="card relative grid gap-x-6 gap-y-3 p-4 sm:grid-cols-[13rem_1fr_auto]" aria-label={e.name}>
            <div>
              <div className="flex items-center gap-3"><Avatar name={e.name} dept={e.dept} /><div><h2 className="leading-tight">{e.name}</h2>
              <p className="mt-0.5"><Chip kind={status === "Submitted" || status === "Half day" ? "good" : status === "Missing" || status === "Not yet" ? "low" : "none"}>{status}</Chip></p></div></div>
              {day?.in && <p className="num mt-2 text-[.8125rem] text-soft">In {clock(day.in)}{day.out && `, out ${clock(day.out)}`}</p>}
              {day?.submitted && <div className="mt-3"><Meter logged={logged} target={target} max={max} /></div>}
            </div>
            <div className="space-y-3 text-sm">
              {state.projects.map((p) => {
                const acts = state.activities.filter((a) => a.emp === e.id && a.project === p.id && (state.time[key(e.id, date, a.id)] || state.notes[key(e.id, date, a.id)]));
                if (!acts.length) return null;
                return <div key={p.id}>
                  <p className="mb-1 flex items-center gap-2"><ProjectTag state={state} id={p.id} /><strong className="font-medium">{h(loggedOn(state, e.id, date, p.id))}</strong></p>
                  {acts.map((a) => <div key={a.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-line py-2 sm:grid-cols-[13rem_3.5rem_1fr]"><span>{a.name}<HoursNote text={state.notes[key(e.id, date, a.id)]} /></span><span className="text-right font-medium">{h(state.time[key(e.id, date, a.id)] ?? 0)}</span><OutputList out={state.out[key(e.id, date, a.id)]} /></div>)}
                </div>;
              })}
              {!day?.submitted && target > 0 && <p className="text-soft sm:pt-2.5">{h(target)} expected</p>}
              {day?.remarks && <p><span className="text-soft">Remarks:</span> {day.remarks}</p>}
              {day?.improve && <p><span className="text-soft">Improvement areas:</span> {day.improve}</p>}
            </div>
            {onEdit && <button className="btn max-sm:absolute max-sm:top-4 max-sm:right-4 self-start" onClick={() => onEdit(e.id, date)}>{day?.submitted ? "Edit day" : "Fill in day"}</button>}
          </section>
        ))}
      </div>
    </>
  );
}

const Arrow = ({ left }: { left?: boolean }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={left ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} /></svg>;

export const outputText = (o: Output) => o.lines.map(lineText).join("; ");

/** Logged hours as a bar, with a tick where the target sits. */
export function Meter({ logged, target, max }: { logged: number; target: number; max: number }) {
  return (
    <div title={`${h(logged)} logged, ${h(target)} target`}>
      <p className="num mb-1.5 text-sm"><strong>{h(logged)}</strong> <span className="text-soft">of {h(target)}</span></p>
      <Bar value={logged} target={target} max={max} />
    </div>
  );
}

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
