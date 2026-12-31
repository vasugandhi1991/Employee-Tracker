"use client";
import { useState, type ReactNode } from "react";
import { addDays, DAYS, gone, h, monday, nice, planFor, spreadWeek, sum } from "@/lib/data";
import type { ViewProps } from "./App";
import { Avatar, Banner, ProjectTag } from "./ui";

export default function WorkingHours(p: ViewProps & { deptFilter: ReactNode; onSaved: (m: string) => void }) {
  const team = p.state.employees.filter((e) => !gone(e, p.today)), [emp, setEmp] = useState(team[0]?.id);
  return (
    <>
      <Banner title="Set working hours" sub="Set the hours you expect from each person. To correct hours already logged, use Edit in Daily or Performance.">{p.deptFilter}</Banner>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {team.map((e) => <button key={e.id} aria-pressed={e.id === emp} onClick={() => { if (e.id !== emp && p.leave()) { p.dirty.current = false; setEmp(e.id); p.onSaved(""); } }}
          className="pick flex items-center gap-3 p-3 text-left text-sm">
          <Avatar name={e.name} dept={e.dept} /><span><span className="block font-medium">{e.name}</span><span className="text-soft">{h(sum(planFor(p.state, e.id, p.today).week))} a week</span></span>
        </button>)}
      </div>
      {emp ? <Editor key={emp} emp={emp} {...p} /> : <p className="card p-4 text-sm text-soft">No one is in this department yet.</p>}
    </>
  );
}

function Editor({ emp, state, save: send, today, dirty, onSaved }: ViewProps & { emp: string; onSaved: (m: string) => void }) {
  const person = state.employees.find((e) => e.id === emp)!;
  const acts = state.activities.filter((a) => a.emp === emp && !a.removed);
  const plan = planFor(state, emp, today), start = plan.week;
  const [week, setWeek] = useState(start.map(String));
  const [total, setTotal] = useState(String(sum(start)));
  const [from, setFrom] = useState(plan.from > today ? plan.from : monday(today));
  const [split, setSplit] = useState<Record<string, string>>(() => Object.fromEntries(acts.map((a) => [a.id, String(sum([plan.split?.[a.id] ?? a.target]))])));
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const touch = () => { dirty.current = true; setError(""); };
  const n = (v: string) => (v.trim() ? Number(v) : 0);
  const splitSum = sum(acts.map((a) => n(split[a.id]) || 0));
  const usual = Math.max(...week.map((x) => n(x) || 0));
  const history = state.schedules.filter((s) => s.emp === emp).sort((a, b) => b.from.localeCompare(a.from)).filter((s, i, all) => s.week.join() !== all[i + 1]?.week.join()); // only where the hours changed
  const later = history.filter((s) => s.from > from);

  const setDay = (i: number, v: string) => { const w = week.map((x, j) => (j === i ? v : x)); setWeek(w); setTotal(String(sum(w.map((x) => n(x) || 0)))); touch(); };
  const changeTotal = (v: string) => {
    setTotal(v); touch(); const t = n(v);
    if (v.trim() && Number.isFinite(t) && t >= 0 && t <= 168 && Number.isInteger(t * 4)) setWeek(spreadWeek(week.map((x) => n(x) || 0), t).map(String));
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = week.map(n), sp = acts.map((a) => n(split[a.id]));
    if ([...w, ...sp].some((x) => !Number.isFinite(x) || x < 0 || x > 24)) return setError("Each day and task must be a number from 0 to 24.");
    if (!Number.isFinite(n(total)) || sum(w) !== n(total)) return setError("The weekly total must be up to 168 hours, in steps of 0.25.");
    if (!from) return setError("Choose the date these hours start.");
    setBusy(true); setError("");
    const r = await send({ kind: "hours", emp, from, week: w, targets: Object.fromEntries(acts.map((a, i) => [a.id, sp[i]])) });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    dirty.current = false; onSaved(`Saved ${person.name}'s working hours: ${h(sum(w))} a week from ${nice(from)}.`);
  };
  return (
    <form onSubmit={save} noValidate className="card p-5">
      <h2 className="font-semibold">{person.name}</h2>
      <fieldset className="mt-3"><legend className="text-sm text-soft">Hours for each day, without lunch</legend>
        <div className="mt-2 grid grid-cols-4 gap-3 sm:grid-cols-8">
          {DAYS.map((d, i) => <label key={d} className="text-sm">{d}<input className="field mt-1" inputMode="decimal" value={week[i]} onChange={(e) => setDay(i, e.target.value)} /></label>)}
          <label className="text-sm font-semibold">Week<input className="field mt-1 !border-brand font-semibold" inputMode="decimal" value={total} onChange={(e) => changeTotal(e.target.value)} /></label>
        </div>
      </fieldset>
      <p className="mt-2 text-xs text-soft">Change a day and the week adds up. Change the week and it spreads across the working days.</p>
      <label className="mt-4 block text-sm">Starts from<input type="date" className="field mt-1 block !w-auto" value={from} min={addDays(today, -366)} onChange={(e) => { setFrom(e.target.value); touch(); }} /></label>
      <p className="mt-1 text-xs text-soft">Earlier dates keep their old hours.{later.length > 0 && ` This replaces the hours set from ${later.map((s) => nice(s.from)).join(", ")}.`}</p>
      <fieldset className="mt-6"><legend className="text-sm text-soft">Target hours for each task, on a full day</legend>
        <div className="mt-2 grid gap-x-8 gap-y-2 md:grid-cols-2">
          {acts.map((a) => <label key={a.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">{a.name}<ProjectTag state={state} id={a.project} /></span>
            <input className="field !w-24 text-right" inputMode="decimal" value={split[a.id]} onChange={(e) => { setSplit({ ...split, [a.id]: e.target.value }); touch(); }} />
          </label>)}
        </div>
        <p className="mt-2 text-sm">{splitSum === usual ? `Tasks add up to ${h(splitSum)}, a full day.` : `Tasks add up to ${h(splitSum)}, but the longest day is ${h(usual)}. You can still save.`}</p>
      </fieldset>
      {error && <p role="alert" className="mt-4 text-sm font-medium text-bad">{error}</p>}
      <button className="btn btn-main mt-4" disabled={busy}>{busy ? "Saving…" : "Save working hours"}</button>
      {history.length > 1 && <div className="mt-6 border-t border-line pt-4 text-sm"><h3 className="font-medium">Hours history</h3>
        <ul className="mt-1 text-soft">{history.map((s) => <li key={s.from}>From {nice(s.from)}: {h(sum(s.week))} a week</li>)}</ul></div>}
    </form>
  );
}
