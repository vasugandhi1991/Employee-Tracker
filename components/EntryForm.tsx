"use client";
import { useState } from "react";
import { dayStamp } from "@/lib/changes";
import { addDays, emptyDay, h, key, loggedOn, outputName, nice, scheduleFor, SHARE, shareOf, monthOf, monthSummary, sum, tasksOn, taskTarget, todayIn, totals, weekday, type Activity, type Day, type DayType } from "@/lib/data";
import type { ViewProps } from "./App";
import DayPies from "./DayPies";
import TaskDialog from "./TaskDialog";
import { Check, ProjectTag, toneOf } from "./ui";

type Props = Omit<ViewProps, "leave" | "today"> & { emp: string; date: string; locked?: boolean; director?: boolean; onSaved: (msg: string) => void };
type Draft = { items: { metric: string; qty: string; note: string }[]; note: string };
const num = (v: string | undefined) => (v?.trim() ? Number(v) : 0);
const str = (n: number | undefined) => (n ? String(n) : "");
const NEW = "\u0000new"; // can never be a real output name

/** One day in two steps: Input (hours for each task), then Output (what each task produced). */
export default function EntryForm({ state, save, emp, date, locked, director, dirty, onSaved }: Props) {
  const person = state.employees.find((e) => e.id === emp)!;
  const tasks = tasksOn(state, emp, date);
  const outputs = state.outputs[person.dept] ?? []; // this department's reference list
  const projectName = (a: Activity) => state.projects.find((p) => p.id === a.project)!.name;
  const saved: Day = state.days[key(emp, date)] ?? emptyDay(state.settings.lunch);
  const [step, setStep] = useState<"input" | "output">("input");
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
  const go = (s: "input" | "output") => {
    const e = s === "output" && !locked ? checkInput() : null;
    setError(e); if (!e) setStep(s);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (working) {
      const a = checkInput(); if (a) { setStep("input"); return setError(a); }
      if (step === "input") return go("output");
      const b = checkOutput(); if (b) return setError(b);
    }
    setBusy(true); setError(null);
    const r = await save({ kind: "day", emp, date, base, type: day.type, lunch: working ? num(day.lunch) : 0, remarks: day.remarks, improve: day.improve,
      lists: working ? Object.fromEntries(Object.entries(lists).filter(([id]) => tasks.some((a) => a.id === id))) : {},
      targets: working ? Object.fromEntries(tasks.filter((a) => targets[a.id] !== undefined).map((a) => [a.id, num(targets[a.id])])) : {},
      work: working ? tasks.filter((a) => num(hours[a.id]) > 0 || about[a.id]?.trim()).map((a) => ({ task: a.id, hours: num(hours[a.id]), about: about[a.id]?.trim() ?? "", note: draft(a).note.trim(), lines: draft(a).items.filter((x) => num(x.qty) || x.note.trim()).map((x) => ({ metric: x.metric, qty: num(x.qty), note: x.note.trim() })) })) : [] });
    setBusy(false);
    if (!r.ok) return setError({ text: r.error, reload: r.conflict });
    setBase(dayStamp(r.sheet.state, emp, date)); setLists({}); setOut({}); setTargets({});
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
        <fieldset disabled={locked || busy}>
          {(!working || step === "input") && <>
            <div className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-3">
              <label className="w-36 grow text-sm sm:w-40 sm:grow-0">Day type<select className="field mt-1" value={day.type} onChange={(e) => { setDay({ ...day, type: e.target.value as DayType }); touch(); }}><option>Full</option><option>Half</option><option>Leave</option></select></label>
              {working && <label className="w-36 grow text-sm sm:w-40 sm:grow-0">Lunch (not counted)<input className="field mt-1" inputMode="decimal" value={day.lunch} onChange={(e) => { setDay({ ...day, lunch: e.target.value }); touch(); }} /></label>}
              {working && !locked && <div className="flex w-full gap-2 max-sm:[&>button]:grow sm:ml-auto sm:w-auto">
                <button type="button" className="btn" onClick={copyLast}>Copy last working day</button>
                {!director && <button type="button" className="btn" onClick={() => setEditing("new")}>Add task</button>}
              </div>}
            </div>
            {working && <div className="card"><table className="stack hours w-full">
              <thead><tr><th className="th">Task</th><th className="th">Project</th><th className="th !text-right">Target hours</th><th className="th !text-right">{director ? "Hours" : date === todayIn(state.settings.timezone) ? "Your hours today" : "Your hours"}</th><th className="th">Notes</th><th className="th !text-right">Month so far</th>{!director && !locked && <th className="th"><span className="sr-only">Edit</span></th>}</tr></thead>
              <tbody>{tasks.map((a) => <tr key={a.id} className={error?.task === a.id ? "bg-badtint" : ""}>
                <td className="td !align-middle font-medium">{a.name}</td>
                <td className="td !align-middle text-soft"><ProjectTag state={state} id={a.project} /></td>
                <td className="td enter-target w-28" data-label="Target"><input className="field text-right" inputMode="decimal" placeholder="0" aria-label={`${a.name}, ${projectName(a)}, target hours on a full day`} value={targets[a.id] ?? str(Math.round(taskTarget(state, a, date) * 100) / 100)} onChange={(e) => { setTargets({ ...targets, [a.id]: e.target.value }); touch(); }} />
                  {share > 0 && share !== 1 && targetOf(a) > 0 && <span className="mt-1 block text-right text-xs text-soft">{h(targetOf(a) * share)} {day.type === "Half" ? "for a half day" : "this day"}</span>}</td>
                <td className="td enter-hours w-28" data-label="Hours"><input className="field text-right" inputMode="decimal" placeholder="0" aria-label={`${a.name}, ${projectName(a)}, your hours`} value={hours[a.id] ?? ""} onChange={(e) => { setHours({ ...hours, [a.id]: e.target.value }); touch(); }} /></td>
                <td className="td enter-note min-w-48"><input className="field" maxLength={1000} placeholder="Add a note" aria-label={`${a.name}, ${projectName(a)}, note on hours`} value={about[a.id] ?? ""} onChange={(e) => { setAbout({ ...about, [a.id]: e.target.value }); touch(); }} /></td>
                <td className="td text-right whitespace-nowrap !align-middle" data-label="Month">{monthCell(a)}</td>
                {!director && !locked && <td className="td edit-task w-24 text-right"><button type="button" className="btn btn-quiet" aria-label={`Edit task ${a.name}, ${projectName(a)}`} onClick={() => setEditing(a)}>Edit</button></td>}
              </tr>)}
              {!tasks.length && <tr><td colSpan={7} className="td text-soft">No tasks yet. Add your first task to log hours.</td></tr>}
              </tbody>
            </table>{!locked && tasks.length > 0 && <p className="border-t border-line px-4 py-3 text-xs text-soft">Target hours are for a full day. A change applies from {nice(date)} on and is noted in the change history.</p>}</div>}
          </>}
          {working && step === "output" && <div className="space-y-3">
            {worked.map((a) => <section key={a.id} aria-label={`${a.name}, ${projectName(a)}`} className={`card grid gap-5 p-4 sm:grid-cols-[12rem_1fr] ${error?.task === a.id ? "outline-2 outline-bad" : ""}`}>
              <div className="out-side" data-tone={toneOf(state, a.project)}><h3 className="font-semibold">{a.name}</h3><p className="text-sm text-soft">{projectName(a)}</p><p className="mt-2 text-sm"><strong>{h(num(hours[a.id]))}</strong> spent</p></div>
              <div>
                <div className="outs">
                  {draft(a).items.length > 0 && <div className="outs-head" aria-hidden><span>Output</span><span>Quantity</span><span>Notes</span></div>}
                  {draft(a).items.map((x) => { const at = `${a.name}, ${projectName(a)}, ${x.metric}`; return <div key={x.metric}>
                    <label className="text-sm" htmlFor={`qty-${a.id}-${x.metric}`}>{x.metric}</label>
                      <button type="button" title="Remove from this task" aria-label={`Remove ${at}`} className="size-7 shrink-0 cursor-pointer rounded text-base text-soft hover:bg-track hover:text-ink" onClick={() => removeFrom(a, x.metric)}>×</button>
                    <input id={`qty-${a.id}-${x.metric}`} className="field" inputMode="numeric" placeholder="0" aria-label={at} value={x.qty} onChange={(e) => change(a, { items: draft(a).items.map((y) => (y.metric === x.metric ? { ...y, qty: e.target.value } : y)) })} />
                    <input className="field" maxLength={1000} placeholder="Add a note" aria-label={`${at}, note`} value={x.note} onChange={(e) => change(a, { items: draft(a).items.map((y) => (y.metric === x.metric ? { ...y, note: e.target.value } : y)) })} />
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
                  <label className="grow text-sm">Note for the whole task (optional)<input className="field mt-1" aria-label={`${a.name}, ${projectName(a)}, note`} value={draft(a).note} onChange={(e) => change(a, { note: e.target.value })} /></label>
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
        {working && !director && tasks.length > 0 && <DayPies target={target} slices={tasks.map((a) => ({ id: a.id, name: a.name, project: projectName(a), target: Math.max(0, Math.round(targetOf(a) * share * 100) / 100), actual: Math.max(0, num(hours[a.id]) || 0) }))} />}
        {saved.edits.length > 0 && <ul className="mt-3 text-xs text-soft">{saved.edits.map((x, i) => <li key={i}>{x.note}, {new Date(x.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</li>)}</ul>}
        {!locked && <div className="save-bar sticky bottom-0 z-10 -mx-4 mt-4 bg-panel px-4 py-3">
          {error && <p role="alert" className="mb-2 text-sm font-medium text-bad">{error.text}{error.reload && <button type="button" className="ml-2 cursor-pointer underline" onClick={() => { dirty.current = false; location.reload(); }}>Reload</button>}</p>}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="grow sm:max-w-md"><p className="num text-sm"><strong className="text-lg">{h(total)}</strong> of {h(target)} target for the day{target > total && <span className="text-soft">, {h(sum([target, -total]))} to go</span>}</p>
              {target > 0 && <div className="meter mt-1.5" aria-hidden><i style={{ width: "100%", transform: `scaleX(${Math.min(1, total / target)})` }} /></div>}</div>
            <div className="flex gap-2 max-sm:w-full max-sm:[&>button]:grow">
              {working && step === "output" && <button type="button" className="btn" disabled={busy} onClick={() => go("input")}>Back to input</button>}
              <button className="btn btn-main" disabled={busy}>{busy ? "Saving…" : !last ? "Next: add output" : director ? "Save changes" : saved.submitted ? "Update day" : "Submit day"}</button>
            </div>
          </div>
        </div>}
      </form>
      {editing && <TaskDialog state={state} save={save} emp={emp} task={editing === "new" ? undefined : editing} onClose={(done) => { setEditing(null); if (done) onSaved(done); }} />}
    </>
  );
}
