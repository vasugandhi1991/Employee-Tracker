"use client";
import { Fragment, useState, type ReactNode } from "react";
import { addDays, h, key, monday, monthDates, monthOf, nameKey, nice, outputType, periodStats, range, sum, taskSummary, teamOutputs, type Employee, type State, type TaskRow } from "@/lib/data";
import { Meter, outputText } from "./Director";

const pct = (a = 0, b = 0) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");
const gap = (spent: number, target: number) => { const d = sum([spent, -target]); return target <= 0 ? "No target" : Math.abs(d) < 0.05 ? "On target" : `${h(Math.abs(d))} ${d > 0 ? "over" : "under"}`; };
const quarter = (n: number) => Math.round(n * 4) / 4;
const add = (rows: TaskRow[]) => ({ target: rows.reduce((t, r) => t + r.target, 0), spent: sum(rows.map((r) => r.spent)) });
const csvCell = (v: string | number) => { let t = String(v); if (typeof v === "string" && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
type Edit = (emp: string, date: string) => void;

export default function Performance({ state, today, onEdit, deptFilter }: { state: State; today: string; onEdit: Edit; deptFilter: ReactNode }) {
  const [preset, setPreset] = useState("week");
  const [custom, setCustom] = useState({ from: monday(today), to: today });
  const [projectPick, setProject] = useState(""), [workPick, setWork] = useState(""), [outputPick, setOutput] = useState(""), [who, setWho] = useState("");
  const m = monday(today), lastMonth = monthDates(monthOf(addDays(monthOf(today) + "-01", -1)));
  const [from, to] = preset === "week" ? [m, today] : preset === "lastweek" ? [addDays(m, -7), addDays(m, -1)] : preset === "month" ? [monthOf(today) + "-01", today]
    : preset === "lastmonth" ? [lastMonth[0], lastMonth[lastMonth.length - 1]] : [custom.from, custom.to];
  const valid = !!from && !!to && from <= to && to <= today && from >= addDays(today, -366);
  const dates = valid ? range(from, to) : [];
  const projects = state.projects.filter((p) => state.activities.some((a) => a.project === p.id && state.employees.some((e) => e.id === a.emp)));
  const everyone = state.employees.map((e) => ({ e, all: taskSummary(state, e.id, dates, today) }));
  // Each list offers only what fits the filters before it; a choice that no longer fits falls back to "All".
  const options = (names: string[]) => [...new Map(names.map((n) => [nameKey(n), n] as const).reverse())].sort((a, b) => a[1].localeCompare(b[1]));
  const project = projects.some((p) => p.id === projectPick) ? projectPick : "";
  const tasks = state.activities.filter((a) => (!project || a.project === project) && state.employees.some((e) => e.id === a.emp));
  const works = options(tasks.map((a) => a.name)), work = works.some(([k]) => k === workPick) ? workPick : "";
  const fits = (a: { project: string; name: string }) => (!project || a.project === project) && (!work || nameKey(a.name) === work);
  const made = everyone.flatMap((x) => x.all.filter((r) => fits(r.task)).flatMap((r) => Object.keys(r.qty)));
  const outputs = options([...tasks.filter(fits).flatMap((a) => a.metrics), ...made].map(outputType)), output = outputs.some(([k]) => k === outputPick) ? outputPick : "";
  const people = everyone.map(({ e, all }) => {
    let exact = all.filter((r) => fits(r.task));
    if (output) exact = exact.map((r) => ({ ...r, notes: [], qty: Object.fromEntries(Object.entries(r.qty).filter(([m]) => nameKey(outputType(m)) === output)) })).filter((r) => Object.keys(r.qty).length);
    const st = periodStats(state, e.id, from, to, today), t = add(exact);
    const rows = exact.map((r) => ({ ...r, target: quarter(r.target) })); // shown to the quarter hour, so each project's tasks add up
    // Hours expected for the day but not given to any task, after an admin changes one and not the other.
    const some = !!(project || work || output), spare = some ? 0 : sum([st.target, -t.target]);
    return { e, rows, spent: t.spent, target: quarter(some ? t.target : st.target), spare: Math.abs(spare) >= 0.25 ? spare : 0, missing: st.missing };
  }).filter((x) => !(work || output) || x.rows.length);
  const label = [works.find(([k]) => k === work)?.[1], outputs.find(([k]) => k === output)?.[1]];
  const one = people.find((x) => x.e.id === who);

  const download = () => {
    const out: (string | number)[][] = [["Date", "Department", "Employee", "Project", "Task", "Hours", "Output", "Remarks"]];
    for (const d of dates) for (const { e, rows } of one ? [one] : people) for (const { task: a } of rows) {
      const k = key(e.id, d, a.id);
      if (!state.time[k]) continue;
      out.push([d, state.depts.find((x) => x.id === e.dept)!.name, e.name, state.projects.find((p) => p.id === a.project)!.name, a.name, state.time[k], state.out[k] ? outputText(state.out[k]) : "", state.days[key(e.id, d)]?.remarks ?? ""]);
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + out.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv" }));
    a.download = `worktrack_${one ? one.e.id + "_" : ""}${from}_to_${to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end gap-3 [&>label]:max-w-44">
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
        <button className="btn ml-auto" disabled={!valid} onClick={download}>Download for Excel</button>
      </div>
      {!valid ? <p role="alert" className="text-sm font-medium text-red-700">Choose a start date before the end date, no later than today and within the past year.</p> :
        <div className="grid grid-cols-[14rem_1fr] items-start gap-6">
          <nav aria-label="Employees" className="card overflow-hidden">
            {[{ id: "", name: work || output ? "Team total" : "Team overview", sub: `${people.length} ${people.length === 1 ? "person" : "people"}` }, ...people.map((x) => ({ id: x.e.id, name: x.e.name, sub: `${h(x.spent)} of ${h(x.target)}` }))].map((x) =>
              <button key={x.id} aria-current={x.id === (one?.e.id ?? "") ? "true" : undefined} onClick={() => setWho(x.id)}
                className={`block w-full cursor-pointer border-b border-line px-4 py-3 text-left text-sm last:border-0 ${x.id === (one?.e.id ?? "") ? "bg-blue-50 text-brand" : "hover:bg-gray-50"}`}>
                <span className="block font-medium">{x.name}</span><span className="text-soft">{x.sub}</span></button>)}
          </nav>
          <div className="min-w-0">{one
            ? <Person key={one.e.id} {...one} state={state} dates={dates} today={today} filtered={!!(project || work || output)} onEdit={onEdit} />
            : work || output ? <Team people={people} work={label[0]} output={label[1]} title={`${nice(from)} to ${nice(to)}`} onOpen={setWho} />
            : <Overview state={state} people={people} title={`${nice(from)} to ${nice(to)}`} onOpen={setWho} />}</div>
        </div>}
    </>
  );
}

type PersonRow = { e: Employee; rows: TaskRow[]; spent: number; target: number; spare: number; missing: string[] };

function Overview({ state, people, title, onOpen }: { state: State; people: PersonRow[]; title: string; onOpen: (id: string) => void }) {
  const max = Math.max(1, ...people.flatMap((x) => [x.spent, x.target]));
  const byProject = state.projects.map((p) => ({ p, ...add(people.flatMap((x) => x.rows.filter((r) => r.task.project === p.id))), who: people.filter((x) => x.rows.some((r) => r.task.project === p.id && r.spent > 0)) }))
    .filter((x) => x.spent > 0 || x.target > 0);
  const pmax = Math.max(1, ...byProject.flatMap((x) => [x.spent, x.target]));
  return (
    <>
      <h1 className="text-xl font-semibold">Team overview</h1>
      <p className="mt-1 mb-4 text-sm text-soft">{title}. Bars show achieved hours; the black mark is the target.</p>
      <div className="card mb-6"><table className="w-full">
        <thead><tr><th className="th">Employee</th><th className="th w-2/5">Achieved against target</th><th className="th">Achieved</th><th className="th">Difference</th><th className="th">Days not submitted</th></tr></thead>
        <tbody>{people.map((x) => <tr key={x.e.id}>
          <td className="td"><button className="cursor-pointer font-medium text-brand underline-offset-2 hover:underline" onClick={() => onOpen(x.e.id)}>{x.e.name}</button></td>
          <td className="td"><Meter logged={x.spent} target={x.target} max={max} /></td>
          <td className="td">{pct(x.spent, x.target)}</td><td className="td whitespace-nowrap">{gap(x.spent, x.target)}</td>
          <td className="td"><Missing days={x.missing} /></td>
        </tr>)}</tbody></table></div>
      <h2 className="mb-2 font-semibold">By project</h2>
      <div className="card"><table className="w-full">
        <thead><tr><th className="th">Project</th><th className="th w-2/5">Achieved against target</th><th className="th">Achieved</th><th className="th">Difference</th><th className="th">Who worked on it</th></tr></thead>
        <tbody>{byProject.map((x) => <tr key={x.p.id}>
          <td className="td font-medium">{x.p.name}</td><td className="td"><Meter logged={x.spent} target={x.target} max={pmax} /></td>
          <td className="td">{pct(x.spent, x.target)}</td><td className="td whitespace-nowrap">{gap(x.spent, x.target)}</td>
          <td className="td text-soft">{x.who.map((w) => w.e.name).join(", ") || "No one yet"}</td>
        </tr>)}</tbody></table></div>
    </>
  );
}

/** One kind of work or output: the team's total, then each person's share. */
function Team({ people, work, output, title, onOpen }: { people: PersonRow[]; work?: string; output?: string; title: string; onOpen: (id: string) => void }) {
  const t = add(people.flatMap((x) => x.rows)), made = teamOutputs(people.map((x) => ({ id: x.e.id, rows: x.rows })));
  const max = Math.max(1, ...people.flatMap((x) => [x.spent, x.target])), name = output ?? work;
  const cells = (by: Record<string, number>) => people.map((x) => <td key={x.e.id} className="td text-right">{by[x.e.id] ?? <span className="text-soft">–</span>}</td>);
  return (
    <>
      <div className="mb-4 flex items-start justify-between gap-6">
        <div><h1 className="text-xl font-semibold">{name}</h1><p className="mt-1 text-sm text-soft">{output && work ? `From ${work}. ` : ""}{title}</p></div>
        <dl className="flex gap-8 text-sm">
          {[...(output ? [["Team total", made[0]?.total ?? 0]] : []), ["People", people.length], [output ? "Time on these tasks" : "Team time", h(t.spent)], ["Target", h(t.target)], ["Difference", gap(t.spent, t.target)]].map(([k, v]) =>
            <div key={k}><dt className="text-soft">{k}</dt><dd className="text-lg font-semibold whitespace-nowrap">{v}</dd></div>)}
        </dl>
      </div>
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
        <div className="card"><table className="w-full">
          <thead><tr><th className="th">Employee</th><th className="th w-2/5">Achieved against target</th><th className="th">Difference</th><th className="th">Share of team time</th></tr></thead>
          <tbody>{people.map((x) => <tr key={x.e.id}>
            <td className="td"><button className="cursor-pointer font-medium text-brand underline-offset-2 hover:underline" onClick={() => onOpen(x.e.id)}>{x.e.name}</button></td>
            <td className="td"><Meter logged={x.spent} target={x.target} max={max} /></td><td className="td whitespace-nowrap">{gap(x.spent, x.target)}</td><td className="td">{pct(x.spent, t.spent)}</td>
          </tr>)}</tbody></table></div>
        {output && <p className="mt-3 text-sm text-soft">Time covers the whole task each output was logged under, so it can include other output too.</p>}
      </>}
    </>
  );
}

const Missing = ({ days }: { days: string[] }) => !days.length ? <span className="text-soft">None</span>
  : <span className="font-medium text-red-700" title={days.map(nice).join("; ")}>{days.length > 2 ? `${days.length} days` : days.map(nice).join("; ")}</span>;

function Person({ state, e, rows, spent, target, spare, missing, dates, today, filtered, onEdit }: PersonRow & { state: State; dates: string[]; today: string; filtered: boolean; onEdit: Edit }) {
  const [log, setLog] = useState(false);
  const projects = state.projects.map((p) => ({ p, rows: rows.filter((r) => r.task.project === p.id) })).filter((x) => x.rows.length);
  const max = Math.max(1, ...projects.flatMap((x) => { const t = add(x.rows); return [t.spent, t.target]; }));
  const hoursOn = (d: string) => sum(rows.map((r) => state.time[key(e.id, d, r.task.id)] ?? 0));
  const shown = [...dates].reverse().filter((d) => (state.days[key(e.id, d)]?.submitted && (!filtered || hoursOn(d) > 0)) || missing.includes(d));
  return (
    <>
      <div className="mb-4 flex items-start justify-between gap-6">
        <div><h1 className="text-xl font-semibold">{e.name}</h1>
          <p className="mt-1 text-sm text-soft">{state.depts.find((d) => d.id === e.dept)!.name} department</p></div>
        <dl className="flex gap-8 text-sm">
          {[["Target", h(target)], ["Achieved", `${h(spent)} (${pct(spent, target)})`], ["Difference", gap(spent, target)]].map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="text-lg font-semibold">{v}</dd></div>)}
          <div><dt className="text-soft">Days not submitted</dt><dd className="mt-1"><Missing days={missing} /></dd></div>
        </dl>
      </div>
      {!projects.length && <p className="card p-4 text-sm text-soft">No hours or targets in this period.</p>}
      <div className="space-y-4">{projects.map(({ p, rows }) => { const t = add(rows); return <section key={p.id} aria-label={p.name} className="card overflow-hidden">
        <div className="grid grid-cols-[1fr_16rem_7rem] items-center gap-6 bg-gray-50 px-3 py-3">
          <h2 className="font-semibold">{p.name}</h2><Meter logged={t.spent} target={t.target} max={max} /><p className="text-right text-sm">{gap(t.spent, t.target)}</p>
        </div>
        <table className="w-full table-fixed">
          <thead><tr><th className="th w-[24%]">Input</th><th className="th w-[10%] !text-right">Target</th><th className="th w-[11%] !text-right">Achieved</th><th className="th w-[15%] !text-right">Difference</th><th className="th !pl-8">Output</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.task.id}>
            <td className="td font-medium">{r.task.name}</td>
            <td className="td text-right">{r.target > 0 ? h(r.target) : <span className="text-soft">Not set</span>}</td>
            <td className="td text-right font-medium">{h(r.spent)}</td>
            <td className="td text-right">{r.target > 0 ? gap(r.spent, r.target) : "–"}</td>
            <td className="td !pl-8"><Outputs row={r} /></td>
          </tr>)}</tbody>
        </table>
      </section>; })}</div>
      {spare !== 0 && <p className="mt-3 text-sm text-soft">{spare > 0 ? `${h(spare)} of the target isn't given to any task.` : `Task targets add up to ${h(-spare)} more than the working hours.`} Adjust this in Working hours.</p>}
      <button className="btn mt-4" aria-expanded={log} onClick={() => setLog(!log)}>{log ? "Hide daily entries" : "Show daily entries"}</button>
      {log && <ul className="card mt-3 px-4">{shown.map((d) => { const day = state.days[key(e.id, d)]; return <li key={d} className="flex items-start gap-4 border-t border-line py-3 text-sm first:border-0">
        <span className="w-24 shrink-0 font-medium">{nice(d)}</span>
        <span className="w-16 shrink-0">{!day?.submitted ? <span className="font-medium text-red-700">Missing</span> : day.type === "Working" ? h(hoursOn(d)) : day.type}</span>
        <div className="grow">{rows.map((r) => r.task).filter((a) => state.time[key(e.id, d, a.id)]).map((a) => { const k = key(e.id, d, a.id); return <p key={a.id}>{a.name} {h(state.time[k])}<span className="text-soft">{state.out[k] && `: ${outputText(state.out[k])}`}</span></p>; })}
          {day?.remarks && <p><span className="text-soft">Remarks:</span> {day.remarks}</p>}{day?.improve && <p><span className="text-soft">Improvement areas:</span> {day.improve}</p>}</div>
        <button className="btn" aria-label={`Edit ${e.name}, ${nice(d)}`} onClick={() => onEdit(e.id, d)}>Edit</button>
      </li>; })}</ul>}
    </>
  );
}

/** What one task produced in the period. */
function Outputs({ row: { spent, qty, notes } }: { row: TaskRow }) {
  const items = Object.entries(qty).sort((a, b) => b[1] - a[1]);
  if (!items.length && !notes.length) return spent > 0 ? <span className="font-medium text-red-700">No output recorded</span> : <span className="text-soft">No hours yet</span>;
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
