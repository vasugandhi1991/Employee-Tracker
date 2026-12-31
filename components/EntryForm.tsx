"use client";
import { useState } from "react";
import { addDays, emptyDay, h, key, loggedOn, addOutput, outputName, nice, scheduleFor, monthOf, monthSummary, sum, tasksOn, taskTarget, todayIn, totals, weekday, type Activity, type Day, type DayType } from "@/lib/data";
import type { ViewProps } from "./App";
import TaskDialog from "./TaskDialog";
import { Check, ProjectTag, toneOf } from "./ui";

type Props = Omit<ViewProps, "leave" | "today"> & { emp: string; date: string; locked?: boolean; director?: boolean; onSaved: (msg: string) => void };
type Draft = { items: { metric: string; qty: string }[]; note: string };
const num = (v: string | undefined) => (v?.trim() ? Number(v) : 0);
const str = (n: number | undefined) => (n ? String(n) : "");
const NEW = "\u0000new"; // can never be a real output name

/** One day in two steps: Input (hours for each task), then Output (what each task produced). */
export default function EntryForm({ state, setState, emp, date, locked, director, dirty, onSaved }: Props) {
  const person = state.employees.find((e) => e.id === emp)!;
  const tasks = tasksOn(state, emp, date);
  const outputs = state.outputs[person.dept] ?? []; // this department's reference list
  const projectName = (a: Activity) => state.projects.find((p) => p.id === a.project)!.name;
  const saved: Day = state.days[key(emp, date)] ?? emptyDay(state.settings.lunch);
  const [step, setStep] = useState<"input" | "output">("input");
  const [day, setDay] = useState({ ...saved, lunch: String(saved.lunch) });
  const [hours, setHours] = useState<Record<string, string>>(() => Object.fromEntries(tasks.map((a) => [a.id, str(state.time[key(emp, date, a.id)])])));
  const [out, setOut] = useState<Record<string, Draft>>({}); // only tasks whose output was changed here
  const [error, setError] = useState<{ text: string; task?: string } | null>(null);
  const [editing, setEditing] = useState<Activity | "new" | null>(null);

  const month = monthSummary(state, emp, monthOf(date));
  const monthCell = (a: Activity) => { const r = month.find((x) => x.task.id === a.id); return !r ? "0h" : r.target ? `${h(r.spent)} of ${h(r.target)}` : h(r.spent); };
  const [naming, setNaming] = useState<{ task: string; text: string } | null>(null); // a new output being typed

  const touch = () => { dirty.current = true; setError(null); };
  const working = day.type === "Working";
  const worked = tasks.filter((a) => num(hours[a.id]) > 0);
  const total = working ? sum(tasks.map((a) => num(hours[a.id]) || 0)) : 0;
  const target = working && date >= state.settings.start ? scheduleFor(state, emp, date).week[weekday(date)] : 0;
  // The task's usual outputs, then anything else saved for this day.
  const draft = (a: Activity): Draft => {
    if (out[a.id]) return out[a.id];
    const lines = state.out[key(emp, date, a.id)]?.lines ?? [], done = totals(lines);
    return { items: [...new Set([...a.metrics, ...Object.keys(done)])].map((metric) => ({ metric, qty: str(done[metric]) })), note: lines.map((l) => l.note).filter(Boolean).join("; ") };
  };
  const change = (a: Activity, d: Partial<Draft>) => { setOut({ ...out, [a.id]: { ...draft(a), ...d } }); touch(); };
  const hasOutput = (a: Activity) => !!draft(a).note.trim() || draft(a).items.some((x) => num(x.qty) !== 0);
  const setMetrics = (a: Activity, f: (m: string[]) => string[]) => setState((s) => ({ ...s, activities: s.activities.map((x) => (x.id === a.id ? { ...x, metrics: f(x.metrics) } : x)) }));
  /** Put an output on this task's list, today and from now on. New names also join the shared list. */
  const addTo = (a: Activity, typed: string) => {
    const name = outputName(outputs, typed);
    if (!name) return;
    setState((s) => addOutput(s, person.dept, name));
    setMetrics(a, (m) => (m.includes(name) ? m : [...m, name]));
    if (!draft(a).items.some((x) => x.metric === name)) change(a, { items: [...draft(a).items, { metric: name, qty: "" }] });
    setNaming(null);
    requestAnimationFrame(() => document.getElementById(`qty-${a.id}-${name}`)?.focus());
  };
  const removeFrom = (a: Activity, name: string) => { setMetrics(a, (m) => m.filter((x) => x !== name)); change(a, { items: draft(a).items.filter((x) => x.metric !== name) }); };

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
    if (bad(day.lunch)) return { text: "Lunch must be a number from 0 to 24." };
    if (total + num(day.lunch) > 24) return { text: `Work and lunch add up to ${h(total + num(day.lunch))}. A day can't be over 24h.` };
    if (!total) return { text: "Enter hours for at least one task, or choose Leave or Holiday." };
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
  const go = (s: "input" | "output") => {
    const e = s === "output" && !locked ? checkInput() : null;
    setError(e); if (!e) setStep(s);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (working) {
      const a = checkInput(); if (a) { setStep("input"); return setError(a); }
      if (step === "input") return go("output");
      const b = checkOutput(); if (b) return setError(b);
    }
    const before = loggedOn(state, emp, date);
    setState((s) => {
      const time = { ...s.time }, outs = { ...s.out };
      for (const a of tasks) {
        const k = key(emp, date, a.id), n = working ? num(hours[a.id]) : 0;
        if (!n) { delete time[k]; delete outs[k]; continue; }
        time[k] = n;
        const note = draft(a).note.trim();
        outs[k] = { lines: [...draft(a).items.filter((x) => num(x.qty)).map((x) => ({ metric: x.metric, qty: num(x.qty), note: "" })), ...(note ? [{ metric: "", qty: 0, note }] : [])] };
      }
      const edits = director ? [...saved.edits, { at: new Date().toISOString(), note: before === total ? "Admin updated details" : `Admin changed hours from ${h(before)} to ${h(total)}` }] : saved.edits;
      return { ...s, time, out: outs, days: { ...s.days, [key(emp, date)]: { ...day, lunch: working ? num(day.lunch) : 0, submitted: true, edits, unlocked: director ? s.days[key(emp, date)]?.unlocked : false } } };
    });
    dirty.current = false;
    onSaved(`Saved ${person.name}'s entry for ${nice(date)}.`);
  };
  const last = !working || step === "output";

  return (
    <>
      <form onSubmit={submit} noValidate>
        {working && <div className="steps mb-5" role="group" aria-label="Steps">
          {([["input", "Input", `${h(total)} across ${worked.length} ${worked.length === 1 ? "task" : "tasks"}`], ["output", "Output", worked.length ? `${worked.filter(hasOutput).length} of ${worked.length} tasks have output` : "Add hours first"]] as const).map(([id, title, sub], i) => { const done = step !== id && worked.length > 0 && (id === "input" || worked.every(hasOutput)); return (
            <button key={id} type="button" aria-current={step === id ? "step" : undefined} onClick={() => go(id)}
              className="step"><i data-done={done || undefined}>{done ? <Check /> : i + 1}</i>
              <span><span className="block font-semibold">{title}</span><span className="num block text-sm leading-snug text-soft">{sub}</span></span>
            </button>); })}
        </div>}
        <fieldset disabled={locked}>
          {(!working || step === "input") && <>
            <div className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-3">
              <label className="w-36 grow text-sm sm:w-40 sm:grow-0">Day type<select className="field mt-1" value={day.type} onChange={(e) => { setDay({ ...day, type: e.target.value as DayType }); touch(); }}><option>Working</option><option>Leave</option><option>Holiday</option></select></label>
              {working && <label className="w-36 grow text-sm sm:w-40 sm:grow-0">Lunch (not counted)<input className="field mt-1" inputMode="decimal" value={day.lunch} onChange={(e) => { setDay({ ...day, lunch: e.target.value }); touch(); }} /></label>}
              {working && !locked && <div className="flex w-full gap-2 max-sm:[&>button]:grow sm:ml-auto sm:w-auto">
                <button type="button" className="btn" onClick={copyLast}>Copy last working day</button>
                {!director && <button type="button" className="btn" onClick={() => setEditing("new")}>Add task</button>}
              </div>}
            </div>
            {working && <div className="card"><table className="stack hours w-full">
              <thead><tr><th className="th">Task</th><th className="th">Project</th><th className="th !text-right">Target hours</th><th className="th !text-right">{director ? "Hours" : date === todayIn(state.settings.timezone) ? "Your hours today" : "Your hours"}</th><th className="th !text-right">Month so far</th>{!director && !locked && <th className="th"><span className="sr-only">Edit</span></th>}</tr></thead>
              <tbody>{tasks.map((a) => <tr key={a.id} className={error?.task === a.id ? "bg-badtint" : ""}>
                <td className="td !align-middle font-medium">{a.name}</td>
                <td className="td !align-middle text-soft"><ProjectTag state={state} id={a.project} /></td>
                <td className="td text-right !align-middle" data-label="Target">{taskTarget(state, a, date) ? h(taskTarget(state, a, date)) : <span className="text-soft">Not set</span>}</td>
                <td className="td enter-hours w-36"><input className="field text-right" inputMode="decimal" placeholder="0" aria-label={`${a.name}, ${projectName(a)}, your hours`} value={hours[a.id] ?? ""} onChange={(e) => { setHours({ ...hours, [a.id]: e.target.value }); touch(); }} /></td>
                <td className="td text-right whitespace-nowrap !align-middle" data-label="Month">{monthCell(a)}</td>
                {!director && !locked && <td className="td edit-task w-24 text-right"><button type="button" className="btn btn-quiet" aria-label={`Edit task ${a.name}, ${projectName(a)}`} onClick={() => setEditing(a)}>Edit</button></td>}
              </tr>)}
              {!tasks.length && <tr><td colSpan={6} className="td text-soft">No tasks yet. Add your first task to log hours.</td></tr>}
              </tbody>
            </table></div>}
          </>}
          {working && step === "output" && <div className="space-y-3">
            {worked.map((a) => <section key={a.id} aria-label={`${a.name}, ${projectName(a)}`} className={`card grid gap-5 p-4 sm:grid-cols-[12rem_1fr] ${error?.task === a.id ? "outline-2 outline-bad" : ""}`}>
              <div className="out-side" data-tone={toneOf(state, a.project)}><h3 className="font-semibold">{a.name}</h3><p className="text-sm text-soft">{projectName(a)}</p><p className="mt-2 text-sm"><strong>{h(num(hours[a.id]))}</strong> spent</p></div>
              <div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                  {draft(a).items.map((x) => { const at = `${a.name}, ${projectName(a)}, ${x.metric}`; return <div key={x.metric}>
                    <div className="flex items-center justify-between gap-2 text-sm"><label htmlFor={`qty-${a.id}-${x.metric}`}>{x.metric}</label>
                      <button type="button" title="Remove from this task" aria-label={`Remove ${at}`} className="size-7 shrink-0 cursor-pointer rounded text-base text-soft hover:bg-track hover:text-ink" onClick={() => removeFrom(a, x.metric)}>×</button></div>
                    <input id={`qty-${a.id}-${x.metric}`} className="field mt-1" inputMode="numeric" placeholder="0" aria-label={at} value={x.qty} onChange={(e) => change(a, { items: draft(a).items.map((y) => (y.metric === x.metric ? { ...y, qty: e.target.value } : y)) })} />
                  </div>; })}
                </div>
                <div className="mt-4 flex flex-wrap gap-4 sm:flex-nowrap">
                  {naming?.task === a.id ? <div className="w-full shrink-0 sm:w-80"><label className="block text-sm">New output name
                      <input autoFocus className="field mt-1" maxLength={50} placeholder="For example, Invoices cleared" value={naming.text} onChange={(e) => setNaming({ task: a.id, text: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTo(a, naming.text); } }} /></label>
                    <div className="mt-2 flex gap-2"><button type="button" className="btn btn-main" disabled={!naming.text.trim()} onClick={() => addTo(a, naming.text)}>Add</button><button type="button" className="btn" onClick={() => setNaming(null)}>Cancel</button></div></div>
                  : <label className="w-full shrink-0 text-sm sm:w-56">Add another output
                    <select className="field mt-1" aria-label={`Add output to ${a.name}, ${projectName(a)}`} value="" onChange={(e) => (e.target.value === NEW ? setNaming({ task: a.id, text: "" }) : addTo(a, e.target.value))}>
                      <option value="" disabled>Choose an output</option><option value={NEW}>+ Add new output…</option>
                      {outputs.filter((m) => !draft(a).items.some((x) => x.metric === m)).map((m) => <option key={m}>{m}</option>)}
                    </select></label>}
                  <label className="grow text-sm">Note (optional)<input className="field mt-1" aria-label={`${a.name}, ${projectName(a)}, note`} value={draft(a).note} onChange={(e) => change(a, { note: e.target.value })} /></label>
                </div>
              </div>
            </section>)}
          </div>}
          {last && <div className="card mt-4 grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2">
            <label className="text-sm">Remarks for the day (optional)<textarea className="field mt-1" rows={2} value={day.remarks} onChange={(e) => { setDay({ ...day, remarks: e.target.value }); touch(); }} /></label>
            {director ? <label className="text-sm">Improvement areas<textarea className="field mt-1" rows={2} value={day.improve} onChange={(e) => { setDay({ ...day, improve: e.target.value }); touch(); }} /></label>
              : saved.improve && <div className="text-sm">Improvement areas from your admin<p className="mt-2 text-soft">{saved.improve}</p></div>}
          </div>}
        </fieldset>
        {saved.edits.length > 0 && <ul className="mt-3 text-xs text-soft">{saved.edits.map((x, i) => <li key={i}>{x.note}, {new Date(x.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</li>)}</ul>}
        {!locked && <div className="save-bar sticky bottom-0 z-10 -mx-4 mt-4 bg-panel px-4 py-3">
          {error && <p role="alert" className="mb-2 text-sm font-medium text-bad">{error.text}</p>}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="grow sm:max-w-md"><p className="num text-sm"><strong className="text-lg">{h(total)}</strong> of {h(target)} target for the day{target > total && <span className="text-soft">, {h(sum([target, -total]))} to go</span>}</p>
              {target > 0 && <div className="meter mt-1.5" aria-hidden><i style={{ width: "100%", transform: `scaleX(${Math.min(1, total / target)})` }} /></div>}</div>
            <div className="flex gap-2 max-sm:w-full max-sm:[&>button]:grow">
              {working && step === "output" && <button type="button" className="btn" onClick={() => go("input")}>Back to input</button>}
              <button className="btn btn-main">{!last ? "Next: add output" : director ? "Save changes" : saved.submitted ? "Update day" : "Submit day"}</button>
            </div>
          </div>
        </div>}
      </form>
      {editing && <TaskDialog state={state} setState={setState} emp={emp} task={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
