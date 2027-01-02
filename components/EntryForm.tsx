"use client";
import { useEffect, useState } from "react";
import { dayStamp } from "@/lib/changes";
import { addDays, emptyDay, h, key, loggedOn, outputName, nice, scheduleFor, SHARE, shareOf, monthOf, monthSummary, sum, tasksOn, taskTarget, totals, weekday, type Activity, type Day, type DayType } from "@/lib/data";
import { unlogged } from "@/lib/insight";
import type { ViewProps } from "./App";
import DayPies from "./DayPies";
import TaskDialog from "./TaskDialog";
import Metal from "./motion/Metal";
import Morph from "./motion/Morph";
import Odometer from "./motion/Odometer";
import { bigAction } from "./motion/Waves";
import { Check, ProjectTag } from "./ui";

type Props = Omit<ViewProps, "leave" | "today"> & { emp: string; date: string; locked?: boolean; director?: boolean; onSaved: (msg: string) => void };
type Draft = { items: { metric: string; qty: string; note: string }[]; note: string };
const num = (v: string | undefined) => (v?.trim() ? Number(v) : 0);
const str = (n: number | undefined) => (n ? String(n) : "");
const NEW = "\u0000new"; // can never be a real output name

/** One day on one list. Hours for a task open the place to say what it produced; everything less common is behind More. */
export default function EntryForm({ state, save, emp, date, locked, director, dirty, onSaved }: Props) {
  const person = state.employees.find((e) => e.id === emp)!;
  const tasks = tasksOn(state, emp, date);
  const outputs = state.outputs[person.dept] ?? []; // this department's reference list
  const projectName = (a: Activity) => state.projects.find((p) => p.id === a.project)!.name;
  const saved: Day = state.days[key(emp, date)] ?? emptyDay(state.settings.lunch);
  const [day, setDay] = useState({ ...saved, lunch: String(saved.lunch) });
  const [hours, setHours] = useState<Record<string, string>>(() => Object.fromEntries(tasks.map((a) => [a.id, str(state.time[key(emp, date, a.id)])])));
  const [about, setAbout] = useState<Record<string, string>>(() => Object.fromEntries(tasks.map((a) => [a.id, state.notes[key(emp, date, a.id)] ?? ""])));
  const [targets, setTargets] = useState<Record<string, string>>({}); // only targets changed here
  const [out, setOut] = useState<Record<string, Draft>>({}); // only tasks whose output was changed here
  const [error, setError] = useState<{ text: string; task?: string; reload?: boolean } | null>(null);
  const [base, setBase] = useState(() => dayStamp(state, emp, date)); // the day as it was when opened
  const [lists, setLists] = useState<Record<string, string[]>>({}); // usual outputs changed here, saved with the day
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Activity | "new" | null>(null);

  const [shown, setShown] = useState(() => tasks.filter((a) => state.time[key(emp, date, a.id)] || state.notes[key(emp, date, a.id)]).map((a) => a.id)); // tasks with no target that belong on this day's list
  const [first] = useState(() => tasks.map((a) => a.id)); // a task added since then goes straight on the list
  const [more, setMore] = useState<string[]>([]);
  useEffect(() => { if (error?.task) document.getElementById(`task-${error.task}`)?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [error]);

  const month = monthSummary(state, emp, monthOf(date));
  const monthCell = (a: Activity) => { const r = month.find((x) => x.task.id === a.id); return !r ? "0h" : r.target ? `${h(r.spent)} of ${h(r.target)}` : h(r.spent); };
  const [naming, setNaming] = useState<{ task: string; text: string } | null>(null); // a new output being typed

  const touch = () => { dirty.current = true; setError(null); };
  const working = day.type !== "Leave";
  const worked = tasks.filter((a) => num(hours[a.id]) > 0);
  const total = working ? sum(tasks.map((a) => num(hours[a.id]) || 0)) : 0;
  const target = working && date >= state.settings.start ? scheduleFor(state, emp, date).week[weekday(date)] * SHARE[day.type] : 0;
  const share = shareOf(state, emp, date, day.type), targetOf = (a: Activity) => (targets[a.id] === undefined ? taskTarget(state, a, date) : num(targets[a.id]) || 0);
  const usual = (a: Activity) => lists[a.id] ?? a.metrics;
  // The task's usual outputs, then anything else saved for this day.
  const draft = (a: Activity): Draft => {
    if (out[a.id]) return out[a.id];
    const lines = state.out[key(emp, date, a.id)]?.lines ?? [], done = totals(lines), said = (m: string) => lines.filter((l) => l.metric === m && l.note).map((l) => l.note).join("; ");
    return { items: [...new Set([...usual(a), ...lines.map((l) => l.metric).filter(Boolean)])].map((metric) => ({ metric, qty: str(done[metric]), note: said(metric) })), note: said("") };
  };
  const change = (a: Activity, d: Partial<Draft>) => { setOut({ ...out, [a.id]: { ...draft(a), ...d } }); touch(); };
  const hasOutput = (a: Activity) => !!draft(a).note.trim() || draft(a).items.some((x) => num(x.qty) !== 0 || x.note.trim());
  /** Put an output on this task's list, today and from now on. New names also join the shared list. All of it is saved with the day. */
  const addTo = (a: Activity, typed: string) => {
    const name = outputName(outputs, typed);
    if (!name) return;
    if (!usual(a).includes(name)) setLists({ ...lists, [a.id]: [...usual(a), name] });
    if (!draft(a).items.some((x) => x.metric === name)) change(a, { items: [...draft(a).items, { metric: name, qty: "", note: "" }] });
    setNaming(null);
    requestAnimationFrame(() => document.getElementById(`qty-${a.id}-${name}`)?.focus());
  };
  const removeFrom = (a: Activity, name: string) => { if (usual(a).includes(name)) setLists({ ...lists, [a.id]: usual(a).filter((x) => x !== name) }); change(a, { items: draft(a).items.filter((x) => x.metric !== name) }); };

  const copyLast = () => {
    for (let i = 1; i <= 14; i++) {
      const d = addDays(date, -i);
      if (loggedOn(state, emp, d) > 0) { setHours(Object.fromEntries(tasks.map((a) => [a.id, str(state.time[key(emp, d, a.id)])]))); touch(); return; }
    }
    setError({ text: "There are no earlier hours to copy." });
  };
  const checkInput = () => {
    const bad = (v: string | undefined) => { const n = num(v); return !Number.isFinite(n) || n < 0 || n > 24; };
    const wrong = tasks.find((a) => bad(hours[a.id]));
    if (wrong) return { text: `Hours for ${wrong.name} must be a number from 0 to 24.`, task: wrong.id };
    const off = tasks.find((a) => bad(targets[a.id]));
    if (off) return { text: `The target for ${off.name} must be a number from 0 to 24.`, task: off.id };
    if (bad(day.lunch)) return { text: "Lunch must be a number from 0 to 24." };
    if (total + num(day.lunch) > 24) return { text: `Work and lunch add up to ${h(total + num(day.lunch))}. A day can't be over 24h.` };
    if (!total) return { text: "Enter hours for at least one task, or choose Leave." };
    return null;
  };
  const checkOutput = () => {
    const waiting = naming?.text.trim() && worked.find((a) => a.id === naming.task);
    if (waiting) return { text: `You typed "${naming!.text.trim()}" for ${waiting.name} but haven't added it. Press Add or Cancel.`, task: waiting.id };
    const wrong = worked.find((a) => draft(a).items.some((x) => { const n = num(x.qty); return !Number.isInteger(n) || n < 0 || n > 1e6; }));
    if (wrong) return { text: `Quantities for ${wrong.name} must be whole numbers.`, task: wrong.id };
    const empty = worked.find((a) => !hasOutput(a));
    return empty ? { text: `Add output for ${empty.name}. If there was none, say why in the note.`, task: empty.id } : null;
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const wrong = working ? checkInput() ?? checkOutput() : null;
    if (wrong) return setError(wrong);
    const sent = bigAction((e.nativeEvent as SubmitEvent).submitter);
    setBusy(true); setError(null);
    const r = await save({ kind: "day", emp, date, base, type: day.type, lunch: working ? num(day.lunch) : 0, remarks: day.remarks, improve: day.improve,
      lists: working ? Object.fromEntries(Object.entries(lists).filter(([id]) => tasks.some((a) => a.id === id))) : {},
      targets: working ? Object.fromEntries(tasks.filter((a) => targets[a.id] !== undefined).map((a) => [a.id, num(targets[a.id])])) : {},
      work: working ? tasks.filter((a) => num(hours[a.id]) > 0 || about[a.id]?.trim()).map((a) => ({ task: a.id, hours: num(hours[a.id]), about: about[a.id]?.trim() ?? "", note: draft(a).note.trim(), lines: draft(a).items.filter((x) => num(x.qty) || x.note.trim()).map((x) => ({ metric: x.metric, qty: num(x.qty), note: x.note.trim() })) })) : [] });
    setBusy(false);
    if (!r.ok) return setError({ text: r.error, reload: r.conflict });
    setBase(dayStamp(r.sheet.state, emp, date)); setLists({}); setOut({}); setTargets({});
    dirty.current = false;
    if (director) return onSaved(`Saved ${person.name}'s entry for ${nice(date)}.`); // correcting several days should stay quick
    sent(working ? { title: saved.submitted ? "Your day is updated" : "Your day is in", value: h(total), note: target > 0 ? `${nice(date)}, ${h(target)} planned` : nice(date) } : { title: "Leave is logged", note: nice(date) });
  };
  const planned = tasks.filter((a) => taskTarget(state, a, date) > 0 || shown.includes(a.id) || !first.includes(a.id)), list = planned.length ? planned : tasks, others = tasks.filter((a) => !list.includes(a));
  const extra = working ? unlogged(saved, num(day.lunch) || 0, total) : 0;
  const waiting = worked.filter((a) => !hasOutput(a)).length;
  const step = (a: Activity, by: number) => { setHours({ ...hours, [a.id]: str(Math.min(24, Math.max(0, Math.round(((num(hours[a.id]) || 0) + by) * 100) / 100))) }); touch(); };
  const row = (a: Activity) => {
    const d = draft(a), on = num(hours[a.id]) > 0, done = on && hasOutput(a), open = more.includes(a.id), at = `${a.name}, ${projectName(a)}`, goal = targetOf(a) * share;
    const said = [about[a.id]?.trim(), ...d.items.filter((x) => x.note.trim()).map((x) => `${x.metric}: ${x.note.trim()}`)].filter(Boolean);
    const item = (x: Draft["items"][number], p: Partial<Draft["items"][number]>) => change(a, { items: d.items.map((y) => (y.metric === x.metric ? { ...y, ...p } : y)) });
    return <li key={a.id} id={`task-${a.id}`} className="entry" data-state={done ? "done" : on ? "open" : undefined} data-wrong={error?.task === a.id || undefined}>
      <div className="entry-top">
        <i className="entry-mark" aria-hidden>{done && <Check size={14} />}</i>
        <div className="min-w-0 grow"><p className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className="font-medium">{a.name}</span><ProjectTag state={state} id={a.project} /></p>
          <p className="num mt-0.5 text-[.8125rem] text-soft">{goal > 0 ? `${h(goal)} planned${day.type === "Half" ? " for a half day" : ""}` : "No target"}</p></div>
        <div className="stepper"><button type="button" aria-label={`Half an hour less, ${at}`} disabled={!on} onClick={() => step(a, -0.5)}>−</button>
          <input inputMode="decimal" placeholder="0" aria-label={`${at}, hours`} value={hours[a.id] ?? ""} onChange={(e) => { setHours({ ...hours, [a.id]: e.target.value }); touch(); }} /><span aria-hidden>h</span>
          <button type="button" aria-label={`Half an hour more, ${at}`} onClick={() => step(a, 0.5)}>+</button></div>
        <button type="button" className="entry-toggle" aria-expanded={open} aria-label={`More for ${at}`} title="Target, notes and task settings" onClick={() => setMore(open ? more.filter((x) => x !== a.id) : [...more, a.id])}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg></button>
      </div>
      {on && <div className="entry-body fade">
        <div className="made-grid">
          {d.items.map((x) => <div key={x.metric}><label htmlFor={`qty-${a.id}-${x.metric}`}>{x.metric}</label>
            <input id={`qty-${a.id}-${x.metric}`} className="field num" inputMode="numeric" placeholder="0" aria-label={`${at}, ${x.metric}`} value={x.qty} onChange={(e) => item(x, { qty: e.target.value })} /></div>)}
          {naming?.task !== a.id && <div><label htmlFor={`add-${a.id}`}>{d.items.length ? "Something else" : "What did it produce?"}</label>
            <select id={`add-${a.id}`} className="field" aria-label={`Add output to ${at}`} value="" onChange={(e) => (e.target.value === NEW ? setNaming({ task: a.id, text: "" }) : addTo(a, e.target.value))}>
              <option value="" disabled>Add output</option><option value={NEW}>+ New output…</option>
              {outputs.filter((m) => !d.items.some((x) => x.metric === m)).map((m) => <option key={m}>{m}</option>)}</select></div>}
        </div>
        {naming?.task === a.id && <div className="mt-3 flex flex-wrap items-end gap-2"><label className="grow text-[.8125rem] sm:max-w-80">New output name
          <input autoFocus className="field mt-1" maxLength={50} placeholder="For example, Invoices cleared" value={naming.text} onChange={(e) => setNaming({ task: a.id, text: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTo(a, naming.text); } }} /></label>
          <Metal type="button" className="!min-h-10" disabled={!naming.text.trim()} onClick={() => addTo(a, naming.text)}>Add</Metal><button type="button" className="btn" onClick={() => setNaming(null)}>Cancel</button></div>}
        <input className="field mt-3" maxLength={1000} aria-label={`${at}, note on the output`} placeholder={d.items.some((x) => num(x.qty) > 0) ? "Add a note (optional)" : "Nothing to count? Say what you did"} value={d.note} onChange={(e) => change(a, { note: e.target.value })} />
      </div>}
      {!open && said.length > 0 && <p className="entry-said">{said.join("; ")}</p>}
      {open && <div className="entry-more fade">
        <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
          <label>Target, full day<input className="field num mt-1" inputMode="decimal" placeholder="0" aria-label={`${at}, target hours on a full day`} value={targets[a.id] ?? str(Math.round(taskTarget(state, a, date) * 100) / 100)} onChange={(e) => { setTargets({ ...targets, [a.id]: e.target.value }); touch(); }} /></label>
          <label>Note on the hours<input className="field mt-1" maxLength={1000} placeholder="Add a note" aria-label={`${at}, note on hours`} value={about[a.id] ?? ""} onChange={(e) => { setAbout({ ...about, [a.id]: e.target.value }); touch(); }} /></label>
        </div>
        {targets[a.id] !== undefined && <p className="mt-2 text-soft">The new target applies from {nice(date)} on and is noted in the change history.</p>}
        {on && d.items.length > 0 && <ul className="mt-3 grid gap-2">{d.items.map((x) => <li key={x.metric} className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[9rem_1fr_auto] sm:items-center sm:gap-3"><span className="max-sm:col-span-2">{x.metric}</span>
          <input className="field" maxLength={1000} placeholder="Note on this output" aria-label={`${at}, ${x.metric}, note`} value={x.note} onChange={(e) => item(x, { note: e.target.value })} />
          <button type="button" className="btn btn-quiet !px-2" aria-label={`Remove ${x.metric} from ${at}`} onClick={() => removeFrom(a, x.metric)}>Remove</button></li>)}</ul>}
        <p className="num mt-3 flex flex-wrap items-center justify-between gap-2 text-soft"><span>This month: {monthCell(a)}</span>{!director && !locked && <button type="button" className="btn btn-quiet !min-h-8 !px-2" onClick={() => setEditing(a)}>Edit or remove task</button>}</p>
      </div>}
    </li>;
  };

  return (
    <>
      <form onSubmit={submit} noValidate onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
        <fieldset disabled={locked || busy}>
          <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="switch" role="group" aria-label="Day type">{([["Full", "Full day"], ["Half", "Half day"], ["Leave", "Leave"]] as [DayType, string][]).map(([id, name]) => <button key={id} type="button" aria-pressed={day.type === id} onClick={() => { if (day.type !== id) { setDay({ ...day, type: id }); touch(); } }}>{name}</button>)}</div>
            {working && <label className="flex items-center gap-2 text-sm text-soft">Lunch<input className="field num !w-16 text-center text-ink" inputMode="decimal" aria-label="Lunch hours, not counted" value={day.lunch} onChange={(e) => { setDay({ ...day, lunch: e.target.value }); touch(); }} />h</label>}
            {working && !locked && tasks.length > 0 && <button type="button" className="btn btn-quiet !px-2 sm:ml-auto" onClick={copyLast}>Copy hours from last working day</button>}
          </div>
          {working && <><ul className="card entries">{list.map(row)}{!tasks.length && <li className="p-4 text-sm text-soft">No tasks yet. {director ? "Tasks are added by the person themselves." : "Add your first task to log hours."}</li>}</ul>
            {!locked && (others.length > 0 || !director) && <div className="stagger mt-3 flex flex-wrap items-center gap-1.5 text-sm">{others.length > 0 && <span className="mr-1 text-soft">Worked on something else?</span>}
              {others.map((a) => <button key={a.id} type="button" className="who" onClick={() => { setShown([...shown, a.id]); requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[id="task-${a.id}"] .stepper input`)?.focus()); }}>{a.name}<b>{projectName(a)}</b></button>)}
              {!director && <button type="button" className="btn btn-quiet !min-h-8 !px-2" onClick={() => setEditing("new")}>+ New task</button>}</div>}</>}
          {!working && <p className="card p-4 text-sm">{director ? "No hours are expected on a leave day." : "Enjoy the day off. No hours are expected; just submit it."}</p>}
          <div className="mt-4 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            <label>Remarks for the day (optional)<textarea className="field mt-1" rows={2} value={day.remarks} onChange={(e) => { setDay({ ...day, remarks: e.target.value }); touch(); }} /></label>
            {director ? <label>Improvement areas<textarea className="field mt-1" rows={2} value={day.improve} onChange={(e) => { setDay({ ...day, improve: e.target.value }); touch(); }} /></label>
              : saved.improve && <div>Improvement areas from your admin<p className="mt-2 text-soft">{saved.improve}</p></div>}
          </div>
        </fieldset>
        {working && !director && tasks.length > 0 && <DayPies target={target} slices={tasks.map((a) => ({ id: a.id, name: a.name, project: projectName(a), target: Math.max(0, Math.round(targetOf(a) * share * 100) / 100), actual: Math.max(0, num(hours[a.id]) || 0) }))} />}
        {saved.edits.length > 0 && <ul className="mt-3 text-xs text-soft">{saved.edits.map((x, i) => <li key={i}>{x.note}, {new Date(x.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</li>)}</ul>}
        {!locked && <div className="save-bar sticky bottom-0 z-10 -mx-4 mt-4 bg-panel px-4 py-3">
          {extra > 0 && <p className="num mb-2 text-sm">{director ? "The punches show" : "Your punches show"} {h(extra)} more than is logged here, lunch left out. Is something missing?</p>}
          {error && <p role="alert" className="mb-2 text-sm font-medium text-bad">{error.text}{error.reload && <button type="button" className="ml-2 cursor-pointer underline" onClick={() => { dirty.current = false; location.reload(); }}>Reload</button>}</p>}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="grow sm:max-w-md"><p className="num text-sm"><strong className="text-lg"><Odometer>{h(total)}</Odometer></strong> of {h(target)}{target > total && <span className="text-soft">, {h(sum([target, -total]))} to go</span>}{waiting > 0 && <span className="font-medium text-low">{". "}{waiting} {waiting === 1 ? "task needs" : "tasks need"} output</span>}</p>
              {target > 0 && <div className="meter mt-1.5" aria-hidden><i style={{ width: "100%", transform: `scaleX(${Math.min(1, total / target)})` }} /></div>}</div>
            <div className="flex gap-2 max-sm:w-full max-sm:[&>button]:grow">
              <Metal disabled={busy}><Morph>{busy ? "Saving…" : director ? "Save changes" : saved.submitted ? "Update day" : "Submit day"}</Morph></Metal>
            </div>
          </div>
        </div>}
      </form>
      {editing && <TaskDialog state={state} save={save} emp={emp} task={editing === "new" ? undefined : editing} onClose={(done) => { setEditing(null); if (done) onSaved(done); }} />}
    </>
  );
}
