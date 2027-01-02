"use client";
import { useState, type ReactNode } from "react";
import { addDays, DAYS, gone, h, monday, nice, planFor, spreadWeek, sum } from "@/lib/data";
import type { ViewProps } from "./App";
import { realSplit } from "@/lib/insight";
import Metal from "./motion/Metal";
import Morph from "./motion/Morph";
import Odometer from "./motion/Odometer";
import { bigAction } from "./motion/Waves";
import { Avatar, Banner, Fill, ProjectTag } from "./ui";

export default function WorkingHours(p: ViewProps & { deptFilter: ReactNode; /** Who to open on. */ first?: string; onSaved: (m: string) => void }) {
  const weekly = (id: string) => sum(planFor(p.state, id, p.today).week);
  const team = p.state.employees.filter((e) => !gone(e, p.today)).sort((a, b) => Number(weekly(a.id) > 0) - Number(weekly(b.id) > 0)), [picked, setEmp] = useState(p.first ?? "");
  const emp = team.some((e) => e.id === picked) ? picked : team[0]?.id, unset = team.filter((e) => !weekly(e.id)), most = Math.max(1, ...team.map((e) => weekly(e.id)));
  return (
    <>
      <Banner title={unset.length ? `${unset.length} ${unset.length === 1 ? "person has" : "people have"} no hours set` : "Everyone has hours set"} sub={unset.length ? "Until they do, nothing is expected of them and they won't show as behind." : "Choose someone to change what you expect from them."}>{p.deptFilter && <div>{p.deptFilter}</div>}</Banner>
      {!emp ? <p className="card p-4 text-sm text-soft">No one is in this department yet.</p> : <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <ul className="card cascade p-2 max-lg:grid max-lg:grid-cols-2">{team.map((e) => <li key={e.id}><button type="button" aria-pressed={e.id === emp} className="line flex items-center gap-3" onClick={() => { if (e.id !== emp && p.leave()) { p.dirty.current = false; setEmp(e.id); p.onSaved(""); } }}>
          <Avatar name={e.name} dept={e.dept} /><span className="min-w-0 grow"><span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="truncate font-medium">{e.name}</span><span className={`num text-sm ${weekly(e.id) ? "text-soft" : "font-medium text-low"}`}>{weekly(e.id) ? h(weekly(e.id)) : "Not set"}</span></span>
            <span className="mt-1.5 block"><Fill value={weekly(e.id)} target={most} /></span></span></button></li>)}</ul>
        <Editor key={emp} emp={emp} {...p} />
      </div>}
    </>
  );
}

function Editor({ emp, state, save: send, today, dirty }: ViewProps & { emp: string }) {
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
  const real = realSplit(state, emp, today, usual), used = !!real && acts.every((a) => n(split[a.id]) === real.split[a.id]);
  const most = real && acts.map((a) => ({ a, off: real.split[a.id] - (n(split[a.id]) || 0) })).sort((x, y) => Math.abs(y.off) - Math.abs(x.off))[0].a;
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
    const saved = bigAction((e.nativeEvent as SubmitEvent).submitter); setBusy(true); setError("");
    const r = await send({ kind: "hours", emp, from, week: w, targets: Object.fromEntries(acts.map((a, i) => [a.id, sp[i]])) });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    dirty.current = false; saved({ title: `a week for ${person.name}`, value: h(sum(w)), note: `From ${nice(from)}` });
  };
  return (
    <form onSubmit={save} noValidate className="card p-5">
      <h2 className="!text-xl">{person.name}</h2>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="text-sm">Hours a week<input className="field num mt-1 block !w-32 !text-2xl font-medium" inputMode="decimal" value={total} onChange={(e) => changeTotal(e.target.value)} /></label>
        <label className="text-sm">Starts from<input type="date" className="field mt-1 block !w-auto" value={from} min={addDays(today, -366)} onChange={(e) => { setFrom(e.target.value); touch(); }} /></label>
        <p className="basis-60 grow text-[.8125rem] text-soft">Spreads over the working days. Earlier dates keep their old hours.{later.length > 0 && ` This replaces the hours set from ${later.map((s) => nice(s.from)).join(", ")}.`}</p>
      </div>
      <fieldset className="mt-5"><legend className="text-sm text-soft">Each day, without lunch</legend>
        <div className="week-set mt-2">{DAYS.map((d, i) => <label key={d} className="text-center text-sm"><span className="week-bar" aria-hidden><i style={{ height: `${Math.min(100, ((n(week[i]) || 0) / Math.max(usual, 1)) * 100)}%` }} /></span>{d}<input className="field num mt-1 !px-1 text-center" inputMode="decimal" value={week[i]} onChange={(e) => setDay(i, e.target.value)} /></label>)}</div>
      </fieldset>
      <fieldset className="mt-6"><legend className="text-sm text-soft">How a full day splits into tasks</legend>
        {real && most && <div className="fix mt-2 mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2"><p className="num min-w-0 flex-1 basis-64">{used ? "These match the last four weeks. Nothing changes until you save." : <><strong className="font-medium">The plan and the work don&apos;t match.</strong> Over {real.days} days, {most.name} took about {h(real.split[most.id])} of a full day, not {h(n(split[most.id]) || 0)}.</>}</p>
          {!used && <button type="button" className="fix-do" onClick={() => { setSplit(Object.fromEntries(acts.map((a) => [a.id, String(real.split[a.id])]))); touch(); }}>Use what really happens</button>}</div>}
        <div className="mt-2 grid gap-x-8 gap-y-2 md:grid-cols-2">
          {acts.map((a) => <label key={a.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">{a.name}<ProjectTag state={state} id={a.project} /></span>
            <input className="field !w-24 text-right" inputMode="decimal" value={split[a.id]} onChange={(e) => { setSplit({ ...split, [a.id]: e.target.value }); touch(); }} />
          </label>)}
        </div>
        {!acts.length ? <p className="text-sm">No tasks yet. {person.name} adds them on Log my day.</p> : <div className="mt-4"><p className="num mb-1.5 flex justify-between gap-3 text-sm"><span><strong className="font-medium"><Odometer>{h(splitSum)}</Odometer></strong><span className="text-soft"> of a {h(usual)} day</span></span><span className={splitSum === usual ? "text-good" : "font-medium text-low"}>{splitSum === usual ? "Adds up" : splitSum < usual ? `${h(sum([usual, -splitSum]))} not given to a task` : `${h(sum([splitSum, -usual]))} too much`}</span></p><Fill value={splitSum} target={usual} /></div>}
      </fieldset>
      {error && <p role="alert" className="mt-4 text-sm font-medium text-bad">{error}</p>}
      <Metal className="mt-4" disabled={busy}><Morph>{busy ? "Saving…" : "Save working hours"}</Morph></Metal>
      {history.length > 1 && <details className="mt-5 text-sm"><summary className="cursor-pointer text-soft">Earlier hours</summary>
        <ul className="mt-1 text-soft">{history.map((s) => <li key={s.from}>From {nice(s.from)}: {h(sum(s.week))} a week</li>)}</ul></details>}
    </form>
  );
}
