"use client";
import { useRef, useState } from "react";
import type { Change } from "@/lib/changes";
import { addDays, monthDates, monthName, monthOf, nameKey, outputType, type State } from "@/lib/data";
import { goalsIn, madeFor, touches, type Progress } from "@/lib/insight";
import type { Saved } from "@/lib/source";
import { useGenie } from "./motion/genie";
import Metal from "./motion/Metal";
import Morph from "./motion/Morph";
import Odometer from "./motion/Odometer";
import { bigAction } from "./motion/Waves";
import { Check } from "./ui";

/** Goals count the whole project, so they need everyone's work even when the page shows one department. Without save they can only be looked at. */
export type GoalsFrom = { whole: State; save?: (c: Change) => Promise<Saved> };
const short = (month: string) => monthName(month).split(" ")[0];
const next = (month: string, by: number) => { const d = monthDates(month); return monthOf(by > 0 ? addDays(d[d.length - 1], 1) : addDays(d[0], -1)); };

/** How far each project is towards what it should produce this month. */
export default function Goals({ whole, save, state, month, today, project }: GoalsFrom & { state: State; month: string; today: string; project: string }) {
  const [edit, setEdit] = useState(false), all = goalsIn(whole, month, today).filter((g) => (!project || g.project === project) && touches(state, g));
  const elsewhere = !all.length && whole.goals.some((g) => g.month === month); // other projects or departments have some
  if (!all.length && !save) return null;
  const groups = whole.projects.map((p) => ({ p, goals: all.filter((g) => g.project === p.id) })).filter((x) => x.goals.length), done = all.filter((g) => g.made >= g.goal).length;
  return <section className="card p-5" aria-labelledby="goals">
    <div className="flex items-start justify-between gap-3"><div><h2 id="goals">{short(month)} goals</h2><p className="text-sm text-soft">{all.length ? `${done} of ${all.length} reached` : elsewhere ? "None for the work shown here" : "What should each project produce?"}</p></div>
      {save && (all.length > 0 || elsewhere) && <button type="button" className="btn !min-h-9" onClick={() => setEdit(true)}>Edit</button>}</div>
    {!all.length ? !elsewhere && <Metal type="button" className="mt-4" onClick={() => setEdit(true)}>Set goals</Metal> :
      <div className="mt-4 grid gap-5">{groups.map(({ p, goals }) => <div key={p.id}><h3 className="text-sm font-medium text-soft">{p.name}</h3><ul className="mt-2 grid gap-4">{goals.map((g) => <Row key={g.type} g={g} over={month < monthOf(today)} low={state.settings.behind} />)}</ul></div>)}{all.some((g) => g.likely !== null && g.likely > g.made) && <p className="text-[.8125rem] text-soft">The mark shows where the month ends at the usual pace.</p>}</div>}
    {edit && save && <Editor state={whole} from={month} today={today} first={project || groups[0]?.p.id || ""} save={save} onClose={() => setEdit(false)} />}
  </section>;
}

function Row({ g, over, low }: { g: Progress; over: boolean; low: number }) {
  const made = g.made >= g.goal, behind = !made && (over || (g.likely !== null && g.likely < g.goal * low));
  const say = made ? (g.made > g.goal ? `Reached, ${g.made - g.goal} over` : "Reached") : over ? `${g.goal - g.made} short` : g.partial ? "Your team's part only" : g.likely === null ? `${g.goal - g.made} to go` : g.likely >= g.goal ? `On track for about ${g.likely}` : `Heading for about ${g.likely}`;
  return <li className="num">
    <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 font-medium">{g.type}</span><span className="text-sm whitespace-nowrap"><strong className="text-lg leading-none font-medium"><Odometer>{String(g.made)}</Odometer></strong><span className="text-soft"> of {g.goal}</span></span></p>
    <span className="meter mt-2 block" aria-hidden><i className="sweep" style={{ width: `${Math.min(100, (g.made / g.goal) * 100)}%` }} />{!made && g.likely !== null && g.likely > g.made && <b style={{ left: `calc(${Math.min(100, (g.likely / g.goal) * 100)}% - 2px)` }} />}</span>
    <p className={`mt-1.5 flex items-center gap-1 text-[.8125rem] ${made ? "font-medium" : behind ? "font-medium text-low" : "text-soft"}`}>{made && <span className="tick"><Check size={15} /></span>}{say}</p>
  </li>;
}

type Draft = { text: string; was: number };
/** Goals for any project and a few months, saved together. Last month's count stands beside each one as a guide. */
function Editor({ state, from, today, first, save, onClose }: { state: State; from: string; today: string; first: string; save: NonNullable<GoalsFrom["save"]>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), now = monthOf(today), months = [...new Set([from, now, next(now, 1)])].sort();
  useGenie(ref);
  const projects = state.projects.filter((p) => !p.removed || state.goals.some((g) => g.project === p.id && months.includes(g.month)));
  const [project, setProject] = useState(projects.find((p) => p.id === first)?.id ?? projects[0]?.id ?? ""), [month, setMonth] = useState(from);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({}), [every, setEvery] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const at = (type: string) => [project, month, type].join("|"), goalOf = (m: string, type: string) => state.goals.find((g) => g.project === project && g.month === m && nameKey(g.type) === nameKey(type))?.goal ?? 0;
  const before = next(month, -1), days = monthDates(before), was = madeFor(state, project, days[0], days[days.length - 1]);

  // What this project's tasks produce, most made first. Anything else can't be counted here anyway.
  const acts = state.activities.filter((a) => a.project === project && !a.removed), known = new Map(Object.values(state.outputTypes).map((t) => [nameKey(t), t]));
  const kinds = [...new Map([...acts.flatMap((a) => a.metrics.map((m) => outputType(m, state.outputTypes))), ...Object.keys(was).map((k) => known.get(k) ?? ""), ...state.goals.filter((g) => g.project === project && g.month === month).map((g) => g.type)].filter((t) => known.has(nameKey(t))).map((t) => [nameKey(t), t])).values()]
    .sort((a, b) => (was[nameKey(b)] ?? 0) - (was[nameKey(a)] ?? 0) || a.localeCompare(b));
  const filled = (t: string) => !!goalOf(month, t) || !!drafts[at(t)], shown = every ? kinds : kinds.filter((t, i) => i < 8 || filled(t));
  const put = (list: [string, string][]) => { setError(""); setDrafts((d) => ({ ...d, ...Object.fromEntries(list.map(([t, text]) => [at(t), { text, was: d[at(t)]?.was ?? goalOf(month, t) }])) })); };
  const value = (t: string) => drafts[at(t)]?.text ?? (goalOf(month, t) ? String(goalOf(month, t)) : "");
  const empty = kinds.filter((t) => !value(t)), made = empty.filter((t) => was[nameKey(t)] && shown.includes(t)), old = empty.filter((t) => goalOf(before, t));

  const changed = Object.entries(drafts).filter(([, d]) => d.text.trim() !== (d.was ? String(d.was) : ""));
  const close = () => { if (!busy && (!changed.length || confirm("Close without saving your goals?"))) onClose(); };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const goals = changed.map(([k, d]) => { const [p, m, type] = k.split("|"); return { project: p, month: m, type, goal: Number(d.text.trim() || 0), was: d.was }; }), wrong = goals.find((g) => !Number.isInteger(g.goal) || g.goal < 0 || g.goal > 1e6);
    if (wrong) { setProject(wrong.project); setMonth(wrong.month); setEvery(true); return setError(`The goal for ${wrong.type} must be a whole number.`); }
    const saved = bigAction((e.nativeEvent as SubmitEvent).submitter); setBusy(true); setError("");
    const r = await save({ kind: "goals", goals });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    saved({ title: goals.length === 1 ? "goal saved" : "goals saved", value: String(goals.length), note: "Progress counts the whole team's work" }); onClose();
  };
  return <dialog ref={ref} aria-labelledby="set-goals" onCancel={(e) => { e.preventDefault(); close(); }} className="m-auto max-h-[92dvh] w-[min(38rem,calc(100vw-1rem))] overflow-y-auto rounded-xl bg-page p-5 backdrop:bg-black/50">
    <form onSubmit={send} noValidate>
      <div className="flex items-start justify-between gap-3"><div><h2 id="set-goals" className="!text-lg">Project goals</h2><p className="text-sm text-soft">How many should the whole team produce in the month?</p></div><button type="button" className="btn" onClick={close}>Close</button></div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:grid-cols-2">
        <label className="text-xs text-soft">Project<select className="field mt-1 text-ink" value={project} onChange={(e) => { setProject(e.target.value); setEvery(false); }}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="text-xs text-soft">Month<select className="field mt-1 text-ink" value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select></label>
      </div>
      {!kinds.length ? <p className="mt-5 text-sm">No one records output for this project yet. Add outputs to its tasks first.</p> : <div key={`${project} ${month}`} className="fade">
        {(made.length > 0 || old.length > 0) && <p className="mt-4 flex flex-wrap gap-2">
          {old.length > 0 && <button type="button" className="btn !min-h-9" onClick={() => put(old.map((t) => [t, String(goalOf(before, t))]))}>Copy {short(before)}&apos;s goals</button>}
          {made.length > 0 && <button type="button" className="btn !min-h-9" onClick={() => put(made.map((t) => [t, String(was[nameKey(t)])]))}>Fill in {short(before)}&apos;s results</button>}</p>}
        <ul className="mt-3">{shown.map((t) => <li key={t}><label className="flex items-center gap-3 py-1.5"><span className="min-w-0 grow"><span className="block font-medium">{t}</span><span className="num block text-[.8125rem] text-soft">{was[nameKey(t)] ? `${was[nameKey(t)]} made in ${short(before)}` : `None in ${short(before)}`}</span></span>
          <input className="field num !w-24 text-right" inputMode="numeric" placeholder="No goal" value={value(t)} onChange={(e) => put([[t, e.target.value]])} /></label></li>)}</ul>
        {shown.length < kinds.length && <button type="button" className="btn btn-quiet mt-1 !px-2" onClick={() => setEvery(true)}>Show {kinds.length - shown.length} more</button>}
      </div>}
      {error && <p role="alert" className="mt-3 text-sm font-medium text-bad">{error}</p>}
      <div className="sticky -bottom-5 -mx-5 mt-4 -mb-5 flex items-center gap-3 border-t border-line bg-page px-5 py-4"><Metal disabled={busy || !changed.length}><Morph>{busy ? "Saving…" : "Save goals"}</Morph></Metal><span className="text-sm text-soft">{changed.length ? `${changed.length} ${changed.length === 1 ? "change" : "changes"} to save` : "Clear a number to remove its goal."}</span></div>
    </form>
  </dialog>;
}
