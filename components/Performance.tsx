"use client";
import { Fragment, useState, type ReactNode } from "react";
import { addDays, clock, deptName, gone, h, key, monday, monthDates, monthOf, nameKey, nice, outputType, periodStats, range, sum, taskSummary, teamOutputs, workDays, type Employee, type State, type TaskRow, type WorkDays } from "@/lib/data";
import { Meter, outputText } from "./Director";
import Fold, { setFold } from "./Fold";
import ProjectOutputs from "./ProjectOutputs";
import TeamOverview from "./TeamOverview";
import { Avatar, Banner, HoursNote, OutputList, ProjectTag } from "./ui";

export const pct = (a = 0, b = 0) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");
export const gap = (spent: number, target: number) => { const d = sum([spent, -target]); return target <= 0 ? "No target" : Math.abs(d) < 0.05 ? "On target" : `${h(Math.abs(d))} ${d > 0 ? "over" : "under"}`; };
/** Days worked, of the working days due. Under a filter there is no number due, only days with hours on that work. */
export const daysText = (d: { worked: number; due: number }) => (d.due ? `${d.worked} of ${d.due}` : String(d.worked));
const quarter = (n: number) => Math.round(n * 4) / 4;
const add = (rows: TaskRow[]) => ({ target: rows.reduce((t, r) => t + r.target, 0), spent: sum(rows.map((r) => r.spent)) });
const csvCell = (v: string | number) => { let t = String(v); if (typeof v === "string" && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
type Edit = (emp: string, date: string) => void;

export default function Performance({ state, today, onEdit, deptFilter }: { state: State; today: string; onEdit?: Edit; deptFilter: ReactNode }) {
  const [preset, setPreset] = useState("week");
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
    const st = periodStats(state, e.id, from, to, today), t = add(exact);
    const rows = exact.map((r) => ({ ...r, target: quarter(r.target) })); // shown to the quarter hour, so each project's tasks add up
    // Hours expected for the day but not given to any task, after an admin changes one and not the other.
    const some = !!(project || work || output), spare = some ? 0 : sum([st.target, -t.target]);
    return { e, rows, spent: t.spent, target: quarter(some ? t.target : st.target), spare: Math.abs(spare) >= 0.25 ? spare : 0, missing: st.missing,
      days: some ? { worked: dates.filter((d) => rows.some((r) => state.time[key(e.id, d, r.task.id)])).length, due: 0, full: 0, half: 0, leave: 0 } : workDays(state, e.id, dates, today) };
  }).filter((x) => !(work || output) || x.rows.length);
  const label = [works.find(([k]) => k === work)?.[1], outputs.find(([k]) => k === output)?.[1]];
  const one = people.find((x) => x.e.id === who);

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
      <div className="mb-5 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap sm:[&>label]:max-w-44">
        {deptFilter}
        <label className="text-xs text-soft">Period
          <select className="field mt-1 text-ink" value={preset} onChange={(e) => setPreset(e.target.value)}>
            <option value="week">This week</option><option value="lastweek">Last week</option><option value="month">This month</option><option value="lastmonth">Last month</option><option value="custom">Custom dates</option>
          </select></label>
        {preset === "custom" && <>
          <label className="text-xs text-soft">From<input type="date" max={today} className="field mt-1 text-ink" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></label>
          <label className="text-xs text-soft">To<input type="date" max={today} className="field mt-1 text-ink" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></label></>}
        <label className="text-xs text-soft">Project
          <select className="field mt-1 text-ink" value={project} onChange={(e) => setProject(e.target.value)}><option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="text-xs text-soft">Work
          <select className="field mt-1 text-ink" value={work} onChange={(e) => setWork(e.target.value)}><option value="">All work</option>{works.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="text-xs text-soft">Output
          <select className="field mt-1 text-ink" value={output} onChange={(e) => setOutput(e.target.value)}><option value="">All outputs</option>{outputs.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <button className="btn sm:ml-auto" disabled={!valid} onClick={download}>Download for Excel</button>
      </div>
      {!valid ? <p role="alert" className="text-sm font-medium text-bad">Choose a start date before the end date, no later than today and within the past year.</p> :
        <div>
          <nav aria-label="Employees" className="strip mb-5 flex flex-wrap gap-2">
            {[{ id: "", name: work || output ? "Team total" : "Team overview" }, ...people.map((x) => ({ id: x.e.id, name: x.e.name }))].map((x) =>
              <button key={x.id} aria-current={x.id === (one?.e.id ?? "") ? "true" : undefined} onClick={() => setWho(x.id)} className="pill">{x.name}</button>)}
          </nav>
          <div key={one?.e.id ?? ""} className="fade min-w-0">{one
            ? <Person key={one.e.id} {...one} state={state} dates={dates} today={today} filtered={!!(project || work || output)} onEdit={onEdit} />
            : work || output ? <Team kinds={state.outputTypes} people={people} work={label[0]} output={label[1]} title={`${nice(from)} to ${nice(to)}`} onOpen={setWho} />
            : <Overview state={state} people={people} dates={dates} today={today} project={project} title={`${nice(from)} to ${nice(to)}`} onOpen={setWho} />}</div>
        </div>}
    </>
  );
}

export type PersonRow = { e: Employee; rows: TaskRow[]; spent: number; target: number; spare: number; missing: string[]; days: WorkDays };

function Overview({ state, people, title, onOpen, dates, today, project }: { state: State; people: PersonRow[]; title: string; onOpen: (id: string) => void; dates: string[]; today: string; project: string }) {
  const byProject = state.projects.map((p) => ({ p, ...add(people.flatMap((x) => x.rows.filter((r) => r.task.project === p.id))), who: people.filter((x) => x.rows.some((r) => r.task.project === p.id && r.spent > 0)) }))
    .filter((x) => x.spent > 0 || x.target > 0);
  const [picked, setPicked] = useState("");
  const showOutput = (id: string) => { setPicked(id); const wait = document.querySelector<HTMLDetailsElement>("#project-outputs")?.open ? 0 : 400; setFold("project-outputs", true); // a closed section has to finish opening before there is room to scroll
    setTimeout(() => document.getElementById("project-outputs")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), wait); };
  const pmax = Math.max(1, ...byProject.flatMap((x) => [x.spent, x.target]));
  return (
    <>
      <TeamOverview {...{ state, people, title, onOpen, dates, today, project }} />
      <Fold id="by-project" title="By project" sub="Hours against target. Choose a project to see its output."><div className="-mx-5 -mb-5"><table className="stack w-full">
        <thead><tr><th className="th">Project</th><th className="th w-2/5">Achieved against target</th><th className="th">Achieved</th><th className="th">Difference</th><th className="th">Who worked on it</th></tr></thead>
        <tbody>{byProject.map((x) => <tr key={x.p.id}>
          <td className="td"><button type="button" className="tag-button" title={`See output for ${x.p.name}`} onClick={() => showOutput(x.p.id)}><ProjectTag state={state} id={x.p.id} /></button></td><td className="td"><Meter logged={x.spent} target={x.target} max={pmax} /></td>
          <td className="td" data-label="Achieved">{pct(x.spent, x.target)}</td><td className="td whitespace-nowrap" data-label="Difference">{gap(x.spent, x.target)}</td>
          <td className="td text-soft">{x.who.map((w) => w.e.name).join(", ") || "No one yet"}</td>
        </tr>)}</tbody></table></div></Fold>
      <ProjectOutputs state={state} people={people} items={byProject} picked={picked} onPick={setPicked} onOpen={onOpen} />
    </>
  );
}

/** One kind of work or output: the team's total, then each person's share. */
function Team({ kinds, people, work, output, title, onOpen }: { kinds: State["outputTypes"]; people: PersonRow[]; work?: string; output?: string; title: string; onOpen: (id: string) => void }) {
  const t = add(people.flatMap((x) => x.rows)), made = teamOutputs(people.map((x) => ({ id: x.e.id, rows: x.rows })), kinds);
  const max = Math.max(1, ...people.flatMap((x) => [x.spent, x.target])), name = output ?? work;
  const cells = (by: Record<string, number>) => people.map((x) => <td key={x.e.id} className="td text-right">{by[x.e.id] ?? <span className="text-soft">–</span>}</td>);
  return (
    <>
      <Banner title={name ?? ""} sub={`${output && work ? `From ${work}. ` : ""}${title}`} stats={[...(output ? [["Team total", made[0]?.total ?? 0] as [string, number]] : []), ["People", people.length], [output ? "Time on these tasks" : "Team time", h(t.spent)], ["Target", h(t.target)], ["Difference", gap(t.spent, t.target)]]} />
      {!people.length ? <p className="card p-4 text-sm text-soft">No one recorded {name} in this period.</p> : <>
        <h2 className="mb-2 font-semibold">Output</h2>
        {!made.length ? <p className="card p-4 text-sm text-soft">No output quantities recorded in this period.</p> :
          <div className="card overflow-x-auto"><table className="w-full">
            <thead><tr><th className="th">Output</th><th className="th !text-right">Team total</th>{people.map((x) => <th key={x.e.id} className="th !text-right">{x.e.name}</th>)}</tr></thead>
            <tbody>{made.map((o) => <Fragment key={o.name}>
              <tr><td className="td font-medium">{o.name}</td><td className="td text-right font-semibold">{o.total}</td>{cells(o.by)}</tr>
              {o.parts.length > 1 && o.parts.map((b) => <tr key={b.name} className="text-soft"><td className="td !border-t-0 !pt-0 !pl-8">{nameKey(b.name) === nameKey(o.name) ? "No brand given" : b.name}</td><td className="td !border-t-0 !pt-0 text-right">{b.total}</td>
                {people.map((x) => <td key={x.e.id} className="td !border-t-0 !pt-0 text-right">{b.by[x.e.id] ?? "–"}</td>)}</tr>)}
            </Fragment>)}</tbody></table></div>}
        <h2 className="mt-6 mb-2 font-semibold">Time by person</h2>
        <div className="card"><table className="stack w-full">
          <thead><tr><th className="th">Employee</th><th className="th w-2/5">Achieved against target</th><th className="th">Difference</th><th className="th">Share of team time</th></tr></thead>
          <tbody>{people.map((x) => <tr key={x.e.id}>
            <td className="td"><button className="cursor-pointer font-medium text-brand underline-offset-2 hover:underline" onClick={() => onOpen(x.e.id)}>{x.e.name}</button></td>
            <td className="td"><Meter logged={x.spent} target={x.target} max={max} /></td><td className="td whitespace-nowrap" data-label="Difference">{gap(x.spent, x.target)}</td><td className="td" data-label="Share of team time">{pct(x.spent, t.spent)}</td>
          </tr>)}</tbody></table></div>
        {output && <p className="mt-3 text-sm text-soft">Time covers the whole task each output was logged under, so it can include other output too.</p>}
      </>}
    </>
  );
}

export const Missing = ({ days }: { days: string[] }) => !days.length ? <span className="text-soft">None</span>
  : <span className="font-medium text-bad" title={days.map(nice).join("; ")}>{days.length > 2 ? `${days.length} days` : days.map(nice).join("; ")}</span>;

function Person({ state, e, rows, spent, target, spare, missing, days, dates, today, filtered, onEdit }: PersonRow & { state: State; dates: string[]; today: string; filtered: boolean; onEdit?: Edit }) {
  const [log, setLog] = useState(false);
  const projects = state.projects.map((p) => ({ p, rows: rows.filter((r) => r.task.project === p.id) })).filter((x) => x.rows.length);
  const max = Math.max(1, ...projects.flatMap((x) => { const t = add(x.rows); return [t.spent, t.target]; }));
  const hoursOn = (d: string) => sum(rows.map((r) => state.time[key(e.id, d, r.task.id)] ?? 0));
  const shown = [...dates].reverse().filter((d) => (state.days[key(e.id, d)]?.submitted && (!filtered || hoursOn(d) > 0)) || missing.includes(d));
  return (
    <>
      <Banner lead={<Avatar name={e.name} dept={e.dept} />} title={e.name} sub={state.depts.some((d) => d.id === e.dept) ? `${deptName(state, e.dept)} department` : deptName(state, e.dept)}
        stats={[["Target", h(target)], ["Achieved", h(spent)], ["Of target", pct(spent, target)], ["Difference", gap(spent, target)],
          filtered ? ["Days on this work", days.worked] : ["Days worked", daysText(days), [days.half && `${days.half} half`, days.leave && `${days.leave} on leave`].filter(Boolean).join(", ")], ["Days not submitted", missing.length || "None"]]} />
      {missing.length > 0 && <p className="mb-4 text-sm">Not submitted: <Missing days={missing} /></p>}
      {!projects.length && <p className="card p-4 text-sm text-soft">No hours or targets in this period.</p>}
      <div className="space-y-4">{projects.map(({ p, rows }) => { const t = add(rows); return <section key={p.id} aria-label={p.name} className="card overflow-hidden">
        <div className="grid items-center gap-x-6 gap-y-2 border-b border-line px-4 py-4 sm:grid-cols-[1fr_16rem_7rem]">
          <h2><ProjectTag state={state} id={p.id} /></h2><Meter logged={t.spent} target={t.target} max={max} /><p className="text-sm sm:text-right">{gap(t.spent, t.target)}</p>
        </div>
        <table className="stack w-full table-fixed">
          <thead><tr><th className="th w-[24%]">Input</th><th className="th w-[10%] !text-right">Target</th><th className="th w-[11%] !text-right">Achieved</th><th className="th w-[15%] !text-right">Difference</th><th className="th sm:!pl-8">Output</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.task.id}>
            <td className="td font-medium">{r.task.name}</td>
            <td className="td text-right" data-label="Target">{r.target > 0 ? h(r.target) : <span className="text-soft">Not set</span>}</td>
            <td className="td text-right font-medium" data-label="Achieved">{h(r.spent)}</td>
            <td className="td text-right" data-label="Difference">{r.target > 0 ? gap(r.spent, r.target) : "–"}</td>
            <td className="td sm:!pl-8"><Outputs row={r} /></td>
          </tr>)}</tbody>
        </table>
      </section>; })}</div>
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
  const items = Object.entries(qty).sort((a, b) => b[1] - a[1]);
  if (!items.length && !notes.length) return spent > 0 ? <span className="font-medium text-bad">No output recorded</span> : <span className="text-soft">No hours yet</span>;
  return <>
    {items.length > 0 && <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
      {items.map(([m, v]) => <Fragment key={m}><dt className="text-soft">{m}</dt><dd className="text-right font-medium">{v}</dd></Fragment>)}
      {qty["Creators hunted"] > 0 && <><dt className="text-soft">Response rate</dt><dd className="text-right font-medium">{pct(qty["Creators responded"], qty["Creators hunted"])}</dd>
        <dt className="text-soft">Lock rate</dt><dd className="text-right font-medium">{pct(qty["Creators locked"], qty["Creators responded"])}</dd></>}
    </dl>}
    {notes.length > 0 && <details className={items.length ? "mt-2" : ""}><summary className="cursor-pointer text-soft">{notes.length} {notes.length === 1 ? "note" : "notes"}</summary>
      <ul className="mt-1">{notes.map((n, i) => <li key={i}><span className="text-soft">{nice(n.date)}:</span> {n.text}</li>)}</ul></details>}
  </>;
}
