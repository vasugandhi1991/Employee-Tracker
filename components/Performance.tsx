"use client";
import { useState, type ReactNode } from "react";
import { addDays, clock, deptName, gone, h, key, monday, monthDates, monthOf, nameKey, nice, outputType, periodStats, range, sum, taskSummary, workDays, type Employee, type State, type TaskRow, type WorkDays } from "@/lib/data";
import { weeksUpTo } from "@/lib/insight";
import type { Act } from "./Attention";
import { outputText } from "./Director";
import { Bars, hoursBy, Key } from "./EmployeeSummary";
import type { GoalsFrom } from "./Goals";
import { OutputTiles } from "./ProjectOutputs";
import TeamOverview, { about } from "./TeamOverview";
import Trend from "./Trend";
import { Avatar, behind, Fill, HoursNote, OutputList, ProjectTag, Ring } from "./ui";

export const pct = (a = 0, b = 0) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");
/** Days worked, of the working days due. Under a filter there is no number due, only days with hours on that work. */
export const daysText = (d: { worked: number; due: number }) => (d.due ? `${d.worked} of ${d.due}` : String(d.worked));
const quarter = (n: number) => Math.round(n * 4) / 4;
export const add = (rows: TaskRow[]) => ({ target: rows.reduce((t, r) => t + r.target, 0), spent: sum(rows.map((r) => r.spent)) });
const csvCell = (v: string | number) => { let t = String(v); if (typeof v === "string" && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
/** One person's period. With some true, the rows are only part of their work, so the target is that part's. */
export function toRow(state: State, e: Employee, exact: TaskRow[], dates: string[], today: string, some = false): PersonRow {
  const st = dates.length ? periodStats(state, e.id, dates[0], dates[dates.length - 1], today) : { target: 0, missing: [] }, t = add(exact);
  const rows = exact.map((r) => ({ ...r, target: quarter(r.target) })); // shown to the quarter hour, so each project's tasks add up
  // Hours expected for the day but not given to any task, after an admin changes one and not the other.
  const spare = some ? 0 : sum([st.target, -t.target]);
  return { e, rows, spent: t.spent, target: quarter(some ? t.target : st.target), spare: Math.abs(spare) >= 0.25 ? spare : 0, missing: st.missing,
    days: some ? { worked: dates.filter((d) => rows.some((r) => state.time[key(e.id, d, r.task.id)])).length, due: 0, full: 0, half: 0, leave: 0 } : workDays(state, e.id, dates, today) };
}
type Edit = (emp: string, date: string) => void;
export const PERIODS = [["week", "This week"], ["lastweek", "Last week"], ["month", "This month"], ["lastmonth", "Last month"], ["custom", "Custom"]] as const;

export default function Performance({ state, today, onEdit, act, goals, deptFilter }: { goals: GoalsFrom; state: State; today: string; onEdit?: Edit; act?: Act; deptFilter: ReactNode }) {
  const [preset, setPreset] = useState<(typeof PERIODS)[number][0]>("week"), [more, setMore] = useState(false);
  const [custom, setCustom] = useState({ from: monday(today), to: today });
  const [projectPick, setProject] = useState(""), [workPick, setWork] = useState(""), [outputPick, setOutput] = useState(""), [who, setWho] = useState("");
  const m = monday(today), lastMonth = monthDates(monthOf(addDays(monthOf(today) + "-01", -1)));
  const [from, to] = preset === "week" ? [m, today] : preset === "lastweek" ? [addDays(m, -7), addDays(m, -1)] : preset === "month" ? [monthOf(today) + "-01", today]
    : preset === "lastmonth" ? [lastMonth[0], lastMonth[lastMonth.length - 1]] : [custom.from, custom.to];
  const valid = !!from && !!to && from <= to && to <= today && from >= addDays(today, -366);
  const dates = valid ? range(from, to) : [];
  const projects = state.projects.filter((p) => state.activities.some((a) => a.project === p.id && state.employees.some((e) => e.id === a.emp)));
  const everyone = state.employees.filter((e) => !gone(e, from)).map((e) => ({ e, all: taskSummary(state, e.id, dates, today) }));
  // Each list offers only what fits the filters before it; a choice that no longer fits falls back to "All".
  const options = (names: string[]) => [...new Map(names.map((n) => [nameKey(n), n] as const).reverse())].sort((a, b) => a[1].localeCompare(b[1]));
  const project = projects.some((p) => p.id === projectPick) ? projectPick : "";
  const tasks = state.activities.filter((a) => (!project || a.project === project) && state.employees.some((e) => e.id === a.emp));
  const works = options(tasks.map((a) => a.name)), work = works.some(([k]) => k === workPick) ? workPick : "";
  const fits = (a: { project: string; name: string }) => (!project || a.project === project) && (!work || nameKey(a.name) === work);
  const made = everyone.flatMap((x) => x.all.filter((r) => fits(r.task)).flatMap((r) => Object.keys(r.qty)));
  const outputs = options([...tasks.filter(fits).flatMap((a) => a.metrics), ...made].map((n) => outputType(n, state.outputTypes))), output = outputs.some(([k]) => k === outputPick) ? outputPick : "";
  const people = everyone.map(({ e, all }) => {
    let exact = all.filter((r) => fits(r.task));
    if (output) exact = exact.map((r) => ({ ...r, notes: [], qty: Object.fromEntries(Object.entries(r.qty).filter(([m]) => nameKey(outputType(m, state.outputTypes)) === output)) })).filter((r) => Object.keys(r.qty).length);
    return toRow(state, e, exact, dates, today, !!(project || work || output));
  }).filter((x) => !(work || output) || x.rows.length);
  const label = [works.find(([k]) => k === work)?.[1], outputs.find(([k]) => k === output)?.[1]];
  const one = people.find((x) => x.e.id === who);

  const before = preset === "week" ? { name: "Last week", from: addDays(m, -7), to: addDays(m, -1) } : preset === "lastweek" ? { name: "The week before", from: addDays(m, -14), to: addDays(m, -8) } : preset === "month" ? { name: "Last month", from: lastMonth[0], to: lastMonth[lastMonth.length - 1] } : undefined;
  const ahead = preset === "week" ? { name: "this week", to: addDays(m, 6) } : preset === "month" ? { name: "this month", to: monthDates(monthOf(today)).pop()! } : undefined;
  const narrowed = [project, work, output].filter(Boolean).length;

  const download = () => {
    const out: (string | number)[][] = [["Date", "Department", "Employee", "Project", "Task", "Hours", "Output", "Remarks", "Note on hours", "Day type", "Punch in", "Punch out"]];
    for (const d of dates) for (const { e, rows } of one ? [one] : people) for (const { task: a } of rows) {
      const k = key(e.id, d, a.id), day = state.days[key(e.id, d)];
      if (!state.time[k] && !state.notes[k]) continue;
      out.push([d, deptName(state, e.dept), e.name, state.projects.find((p) => p.id === a.project)!.name, a.name, state.time[k] ?? 0, state.out[k] ? outputText(state.out[k]) : "", day?.remarks ?? "", state.notes[k] ?? "", day?.type ?? "", day?.in ? clock(day.in) : "", day?.out ? clock(day.out) : ""]);
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + out.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv" }));
    a.download = `worktrack_${one ? one.e.id + "_" : ""}${from}_to_${to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <>
      <div className="tools">
        <div className="switch strip" role="group" aria-label="Period">{PERIODS.map(([id, name]) => <button key={id} aria-pressed={preset === id} onClick={() => setPreset(id)}>{name}</button>)}</div>
        <div className="tools-end">
          {deptFilter}
          <select aria-label="Person" className="field" value={one?.e.id ?? ""} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{people.map((x) => <option key={x.e.id} value={x.e.id}>{x.e.name}</option>)}</select>
          <button type="button" className="btn" aria-expanded={more || narrowed > 0} aria-controls="more-filters" disabled={narrowed > 0} onClick={() => setMore(!more)}>Filters{narrowed > 0 && ` (${narrowed})`}</button>
          <button type="button" className="btn" disabled={!valid} onClick={download} title="Download these entries for Excel"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4v11m-5-4.5 5 5 5-5M5 20h14" /></svg>Excel</button>
        </div>
      </div>
      {preset === "custom" && <div className="mb-4 flex flex-wrap gap-3">{(["from", "to"] as const).map((k) => <label key={k} className="text-xs text-soft">{k === "from" ? "From" : "To"}<input type="date" max={today} className="field mt-1 text-ink" value={custom[k]} onChange={(e) => setCustom({ ...custom, [k]: e.target.value })} /></label>)}</div>}
      {(more || narrowed > 0) && <div id="more-filters" className="fade mb-4 grid items-end gap-3 sm:flex sm:flex-wrap sm:[&>label]:min-w-44">
        <label className="text-xs text-soft">Project
          <select className="field mt-1 text-ink" value={project} onChange={(e) => setProject(e.target.value)}><option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="text-xs text-soft">Work
          <select className="field mt-1 text-ink" value={work} onChange={(e) => setWork(e.target.value)}><option value="">All work</option>{works.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="text-xs text-soft">Output
          <select className="field mt-1 text-ink" value={output} onChange={(e) => setOutput(e.target.value)}><option value="">All outputs</option>{outputs.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {narrowed > 0 && <button type="button" className="btn btn-quiet" onClick={() => { setProject(""); setWork(""); setOutput(""); setMore(false); }}>Clear filters</button>}
      </div>}
      {!valid ? <p role="alert" className="text-sm font-medium text-bad">Choose a start date before the end date, no later than today and within the past year.</p> :
        <div key={one?.e.id ?? ""} className="fade min-w-0">{one
          ? <Person {...one} state={state} dates={dates} today={today} title={`${nice(from)} to ${nice(to)}`} filtered={!!(project || work || output)} onEdit={onEdit} onBack={() => setWho("")} />
          : work || output ? <Team state={state} dates={dates} people={people} work={label[0]} output={label[1]} title={`${nice(from)} to ${nice(to)}`} onOpen={setWho} />
          : <TeamOverview {...{ state, people, dates, today, project, before, ahead, act, goals }} title={from === to ? nice(from) : `${nice(from)} to ${nice(to)}`} onOpen={setWho} />}</div>}
    </>
  );
}

export type PersonRow = { e: Employee; rows: TaskRow[]; spent: number; target: number; spare: number; missing: string[]; days: WorkDays };

/** One kind of work or output: how much of it, then who did it. */
function Team({ state, dates, people, work, output, title, onOpen }: { state: State; dates: string[]; people: PersonRow[]; work?: string; output?: string; title: string; onOpen: (id: string) => void }) {
  const t = add(people.flatMap((x) => x.rows)), name = output ?? work, total = sum(people.flatMap((x) => x.rows.flatMap((r) => Object.values(r.qty)))), low = behind(state, t.spent, t.target);
  const list = [...people].sort((a, b) => b.spent - a.spent);
  return <>
    <section className="banner !justify-start" aria-label={name}>
      {!output && <Ring value={t.spent} target={t.target} />}
      <div className="min-w-0 grow basis-72"><p className="text-sm">{output && work ? `From ${work}, ` : ""}{title}</p>
        <h1 className="mt-1">{output ? `${name}: ${total}` : `${name}: ${t.target <= 0 ? `${about(t.spent)} logged` : low ? `${about(t.target - t.spent)} short` : t.spent > t.target + 0.5 ? `${about(t.spent - t.target)} over` : "on target"}`}</h1>
        <p className="num mt-2 text-[.9375rem]">{people.length ? `${people.length} ${people.length === 1 ? "person" : "people"}, ${about(t.spent)}${t.target > 0 ? ` of ${about(t.target)} target` : ""}${output ? " on the tasks it came from" : ""}.` : "No one recorded any in this period."}</p></div>
    </section>
    {people.length > 0 && <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="card px-5 pt-5 pb-2"><h2>Time by person</h2><ul className="mt-2">{list.map((x) => <li key={x.e.id}><button type="button" className="line flex items-center gap-3" onClick={() => onOpen(x.e.id)}><Avatar name={x.e.name} dept={x.e.dept} /><span className="min-w-0 grow">
        <span className="flex items-baseline justify-between gap-3"><span className="font-medium">{x.e.name}</span><span className="num text-sm"><strong className="font-medium">{about(x.spent)}</strong>{x.target > 0 && <span className="text-soft"> of {about(x.target)}</span>}</span></span>
        <span className="mt-2 block"><Fill value={x.spent} target={x.target || Math.max(...list.map((y) => y.spent))} /></span></span></button></li>)}</ul></section>
      <section className="card p-5"><h2>What it produced</h2><OutputTiles people={people} state={state} dates={dates} onOpen={onOpen} wide={false} /></section>
    </div>}
  </>;
}

/** One person: how it is going, their days, and what each task produced. Without onBack it is their own page. */
export function Person({ state, e, rows, spent, target, spare, missing, days, dates, today, title, filtered, more, onEdit, onBack }: PersonRow & { state: State; dates: string[]; today: string; title: string; filtered: boolean; more?: string; onEdit?: Edit; onBack?: () => void }) {
  const [log, setLog] = useState(false);
  const projects = state.projects.map((p) => ({ p, rows: rows.filter((r) => r.task.project === p.id) })).filter((x) => x.rows.length);
  const hoursOn = (d: string) => sum(rows.map((r) => state.time[key(e.id, d, r.task.id)] ?? 0));
  const shown = [...dates].reverse().filter((d) => (state.days[key(e.id, d)]?.submitted && (!filtered || hoursOn(d) > 0)) || missing.includes(d));
  const off = sum([target, -spent]), low = behind(state, spent, target), { by, groups } = hoursBy(state, e.id, dates, today);
  const say = target <= 0 ? (spent > 0 ? `${h(spent)} logged` : "nothing due") : low ? `${h(off)} short` : off < -0.5 ? `${h(-off)} ahead` : "on target";
  const facts = [filtered ? `${days.worked} ${days.worked === 1 ? "day" : "days"} on this work` : days.due ? `${daysText(days)} days worked` : "", days.half && `${days.half} half`, days.leave && `${days.leave} on leave`].filter(Boolean).join(", ");
  return (
    <>
      {onBack && <button type="button" className="btn btn-quiet mb-2 !px-2" onClick={onBack}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 5-7 7 7 7" /></svg>Everyone</button>}
      <section className="banner !justify-start" aria-label={`How ${e.name} is doing`}>
        <Ring value={spent} target={target} />
        <div className="min-w-0 grow basis-72"><p className="text-sm">{onBack && `${deptName(state, e.dept)}, `}{title}</p><h1 className="mt-1">{onBack ? `${e.name}: ${say}` : target <= 0 && !spent ? "Nothing was due" : target <= 0 ? say : `You are ${say}`}</h1>
          <p className="num mt-2 text-[.9375rem]">{target > 0 && `${h(spent)} done of ${h(target)} due. `}{facts && `${facts}.`}{more && ` ${more}`}</p>
          {missing.length > 0 && <p className="mt-1 text-[.9375rem] font-medium">Not submitted: {missing.length > 4 ? `${missing.length} days, the latest ${nice(missing[missing.length - 1])}` : missing.map(nice).join("; ")}</p>}</div>
      </section>
      {!projects.length && <p className="card p-4 text-sm text-soft">No hours or targets in this period.</p>}
      <div className={filtered || !projects.length ? "" : "person"}>
        {!filtered && projects.length > 0 && <div className="grid min-w-0 gap-4"><section className="card p-5"><div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h2>Hours by {by}</h2><Key /></div><Bars groups={groups} /></section><Trend behind={state.settings.behind} weeks={weeksUpTo(state, [e.id], dates[dates.length - 1], today)} /></div>}
        {projects.length > 0 && <section className="card px-5 pt-5 pb-2"><h2>Work and output</h2>
          {projects.map(({ p, rows }) => <div key={p.id} className="mt-4"><h3><ProjectTag state={state} id={p.id} /></h3>
            <ul>{[...rows].sort((a, b) => b.spent - a.spent).map((r) => <li key={r.task.id} className="task"><span className="font-medium">{r.task.name}</span>
              <span title={`${h(r.spent)} of ${h(r.target)}`}><span className="num mb-1.5 flex justify-between gap-2 text-sm"><span><strong className="font-medium">{h(r.spent)}</strong>{r.target > 0 && <span className="text-soft"> of {h(r.target)}</span>}</span>{r.target > 0 && r.spent > r.target * 1.1 && <span className="text-soft">{about(r.spent - r.target)} over</span>}</span><Fill value={r.spent} target={r.target} /></span>
              <div className="min-w-0 text-sm"><Outputs row={r} /></div></li>)}</ul></div>)}</section>}
      </div>
      {spare !== 0 && <p className="mt-3 text-sm text-soft">{spare > 0 ? `${h(spare)} of the target isn't given to any task.` : `Task targets add up to ${h(-spare)} more than the working hours.`}{onEdit && " Adjust this in Working hours."}</p>}
      <button className="btn mt-4" aria-expanded={log} onClick={() => setLog(!log)}>{log ? "Hide daily entries" : "Show daily entries"}</button>
      {log && <ul className="card mt-3 px-4">{shown.map((d) => { const day = state.days[key(e.id, d)]; return <li key={d} className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-line py-3 text-sm first:border-0 sm:flex-nowrap">
        <span className="w-24 shrink-0 font-medium">{nice(d)}</span>
        <span className="w-16 shrink-0">{!day?.submitted ? <span className="font-medium text-bad">Missing</span> : day.type !== "Leave" ? h(hoursOn(d)) : day.type}</span>
        <div className="grow max-sm:order-last max-sm:w-full">{rows.map((r) => r.task).filter((a) => state.time[key(e.id, d, a.id)] || state.notes[key(e.id, d, a.id)]).map((a) => { const k = key(e.id, d, a.id); return <div key={a.id} className="mb-1.5 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 sm:grid-cols-[13rem_3.5rem_1fr]"><span>{a.name}<HoursNote text={state.notes[k]} /></span><span className="text-right font-medium">{h(state.time[k] ?? 0)}</span><OutputList out={state.out[k]} /></div>; })}
          {day?.remarks && <p><span className="text-soft">Remarks:</span> {day.remarks}</p>}{day?.improve && <p><span className="text-soft">Improvement areas:</span> {day.improve}</p>}</div>
        {onEdit && <button className="btn max-sm:ml-auto" aria-label={`Edit ${e.name}, ${nice(d)}`} onClick={() => onEdit(e.id, d)}>Edit</button>}
      </li>; })}</ul>}
    </>
  );
}

/** What one task produced in the period. */
function Outputs({ row: { spent, qty, notes } }: { row: TaskRow }) {
  const items = Object.entries(qty).sort((a, b) => b[1] - a[1]), hunted = qty["Creators hunted"] ?? 0, responded = qty["Creators responded"] ?? 0;
  if (!items.length && !notes.length) return spent > 0 ? <span className="font-medium text-bad">No output recorded</span> : null;
  return <>
    {items.length > 0 && <span className="flex flex-wrap gap-1.5">{items.map(([m, v]) => <span key={m} className="made num"><b>{v}</b> {m}</span>)}</span>}
    {hunted > 0 && responded > 0 && <p className="num mt-1.5 text-[.8125rem] text-soft">{pct(responded, hunted)} responded, {pct(qty["Creators locked"], responded)} of those locked</p>}
    {notes.length > 0 && <details className={items.length ? "mt-1.5" : ""}><summary className="cursor-pointer text-soft">{notes.length} {notes.length === 1 ? "note" : "notes"}</summary>
      <ul className="mt-1">{notes.map((n, i) => <li key={i}><span className="text-soft">{nice(n.date)}:</span> {n.text}</li>)}</ul></details>}
  </>;
}
