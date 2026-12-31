"use client";
import { useEffect, useRef, useState } from "react";
import { addOutput, outputName, todayIn, type Activity, type State } from "@/lib/data";

/** Add, edit or remove one of the employee's own tasks. Targets stay with the admin. */
export default function TaskDialog({ state, setState, emp, task, onClose }: {
  state: State; setState: (f: (s: State) => State) => void; emp: string; task?: Activity; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  const dept = state.employees.find((e) => e.id === emp)!.dept, outputs = state.outputs[dept] ?? [];
  const projects = state.projects.filter((p) => (p.depts.includes(dept) && !p.removed) || p.id === task?.project);
  const [name, setName] = useState(task?.name ?? "");
  const [project, setProject] = useState(task?.project ?? projects[0]?.id ?? "");
  const [metrics, setMetrics] = useState<string[]>(task?.metrics ?? []);
  const [error, setError] = useState("");
  // Moving a task would also move its past hours, so the project is fixed once hours exist.
  const used = !!task && Object.keys(state.time).some((k) => k.endsWith(`|${task.id}`));
  const [fresh, setFresh] = useState("");
  const addFresh = () => {
    const n = outputName(outputs, fresh);
    if (!n) return;
    setState((s) => addOutput(s, dept, n)); setMetrics((m) => (m.includes(n) ? m : [...m, n])); setFresh("");
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return setError("Enter a task name.");
    if (!project) return setError("Your department has no projects yet. Ask your admin to add one.");
    if (state.activities.some((a) => a.emp === emp && !a.removed && a.id !== task?.id && a.project === project && a.name.toLowerCase() === clean.toLowerCase()))
      return setError("You already have this task in that project.");
    setState((s) => ({ ...s, activities: task
      ? s.activities.map((a) => (a.id === task.id ? { ...a, name: clean, project, metrics } : a))
      : [...s.activities, { id: `t${Date.now()}`, emp, project, name: clean, target: 0, metrics }] }));
    onClose();
  };
  const remove = () => {
    if (!task || !confirm(`Remove "${task.name}" from your tasks? Hours already submitted for it are kept.`)) return;
    setState((s) => ({ ...s, activities: s.activities.map((a) => (a.id === task.id ? { ...a, removed: todayIn(state.settings.timezone) } : a)) }));
    onClose();
  };
  return (
    <dialog ref={ref} aria-labelledby="task-title" onCancel={(e) => { e.preventDefault(); onClose(); }} className="m-auto w-[min(34rem,calc(100vw-1rem))] rounded-xl bg-panel p-6 backdrop:bg-black/40">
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
        <p className="text-sm text-soft">Your admin sets the target hours.</p>
        {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-main">{task ? "Save task" : "Add task"}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {task && <button type="button" className="btn ml-auto !text-bad" onClick={remove}>Remove task</button>}
        </div>
      </form>
    </dialog>
  );
}
