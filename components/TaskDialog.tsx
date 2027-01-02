"use client";
import { useRef, useState } from "react";
import { outputName, type Activity } from "@/lib/data";
import type { ViewProps } from "./App";
import { useGenie } from "./motion/genie";
import Metal from "./motion/Metal";
import Morph from "./motion/Morph";

/** Add, edit or remove one of the employee's own tasks. Targets are set in the Input table. */
export default function TaskDialog({ state, save: send, emp, task, onClose }: Pick<ViewProps, "state" | "save"> & { emp: string; task?: Activity; onClose: (saved?: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useGenie(ref);
  const dept = state.employees.find((e) => e.id === emp)!.dept, listed = state.outputs[dept] ?? [];
  const projects = state.projects.filter((p) => (p.depts.includes(dept) && !p.removed) || p.id === task?.project);
  const [name, setName] = useState(task?.name ?? "");
  const [project, setProject] = useState(task?.project ?? projects[0]?.id ?? "");
  const [metrics, setMetrics] = useState<string[]>(task?.metrics ?? []);
  const outputs = [...listed, ...metrics.filter((m) => !listed.includes(m))]; // with names added here, which are saved with the task
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  // Moving a task would also move its past hours, so the project is fixed once hours exist.
  const used = !!task && Object.keys(state.time).some((k) => k.endsWith(`|${task.id}`));
  const [fresh, setFresh] = useState("");
  const addFresh = () => {
    const n = outputName(outputs, fresh);
    if (!n) return;
    setMetrics((m) => (m.includes(n) ? m : [...m, n])); setFresh("");
  };
  const store = async (c: Parameters<typeof send>[0], done: string) => {
    setBusy(true); setError("");
    const r = await send(c);
    setBusy(false);
    if (r.ok) onClose(done); else setError(r.error);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return setError("Enter a task name.");
    if (!project) return setError("Your department has no projects yet. Ask your admin to add one.");
    if (state.activities.some((a) => a.emp === emp && !a.removed && a.id !== task?.id && a.project === project && a.name.toLowerCase() === clean.toLowerCase()))
      return setError("You already have this task in that project.");
    if (fresh.trim()) return setError(`You typed "${fresh.trim()}" as a new output but haven't added it. Press Add to list, or clear it.`);
    store({ kind: "task", emp, ...(task && { id: task.id }), project, name: clean, metrics }, `Saved the task ${clean}.`);
  };
  const remove = () => {
    if (!task || !confirm(`Remove "${task.name}" from your tasks? Hours already submitted for it are kept.`)) return;
    store({ kind: "remove-task", emp, id: task.id }, `Removed the task ${task.name}.`);
  };
  return (
    <dialog ref={ref} aria-labelledby="task-title" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} className="m-auto w-[min(34rem,calc(100vw-1rem))] rounded-xl bg-panel p-6 backdrop:bg-black/50">
      <form onSubmit={save} noValidate className="space-y-4">
        <h2 id="task-title" className="text-lg font-semibold">{task ? "Edit task" : "Add a task"}</h2>
        <label className="block text-sm">Task name<input autoFocus className="field mt-1" maxLength={80} value={name} onChange={(e) => { setName(e.target.value); setError(""); }} /></label>
        <label className="block text-sm">Project<select className="field mt-1" disabled={used} value={project} onChange={(e) => { setProject(e.target.value); setError(""); }}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          {used && <span className="mt-1 block text-xs text-soft">Hours are already logged to this project. For another project, add a new task.</span>}</label>
        <fieldset><legend className="text-sm">Usual outputs for this task</legend>
          <div className="mt-2 grid max-h-56 gap-x-4 sm:grid-cols-2 gap-y-1 overflow-y-auto">{outputs.map((m) => <label key={m} className="flex min-h-8 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={metrics.includes(m)} onChange={(e) => setMetrics(e.target.checked ? [...metrics, m] : metrics.filter((x) => x !== m))} />{m}</label>)}</div>
          <div className="mt-2 flex gap-2">
            <input className="field" maxLength={50} aria-label="New output name" placeholder="Not in the list? Type a new output" value={fresh} onChange={(e) => setFresh(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addFresh(); } }} />
            <button type="button" className="btn shrink-0" disabled={!fresh.trim()} onClick={addFresh}>Add to list</button>
          </div>
          <p className="mt-2 text-xs text-soft">These appear ready to fill in on the Output screen. You can add others there on any day.</p>
        </fieldset>
        <p className="text-sm text-soft">Set its target hours in the Input table.</p>
        {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
        <div className="stagger flex flex-wrap gap-2">
          <Metal disabled={busy}><Morph>{busy ? "Saving…" : task ? "Save task" : "Add task"}</Morph></Metal>
          <button type="button" className="btn" disabled={busy} onClick={() => onClose()}>Cancel</button>
          {task && <button type="button" className="btn ml-auto !text-bad" disabled={busy} onClick={remove}>Remove task</button>}
        </div>
      </form>
    </dialog>
  );
}
