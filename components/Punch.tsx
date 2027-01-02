"use client";
import { useEffect, useState } from "react";
import { clock, minutesBetween, presence, punchDay, span, type State } from "@/lib/data";
import { stampNumber, stampTime } from "@/lib/edits";
import type { ViewProps } from "./App";
import Metal from "./motion/Metal";
import Morph from "./motion/Morph";
import Odometer from "./motion/Odometer";
import { bigAction } from "./motion/Waves";
import { Avatar } from "./ui";

/** The time now on the team's clock, for showing only. What gets saved is the server's time. */
export function useClock(timezone: string) {
  const read = () => stampTime(stampNumber(new Date(), timezone)), [now, setNow] = useState(read);
  useEffect(() => { const t = setInterval(() => setNow(read()), 10_000); return () => clearInterval(t); });
  return now;
}
const Power = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M12 3v8M6.8 6.8a7.5 7.5 0 1 0 10.4 0" /></svg>;

/** Pressed once when work starts and once when it ends. */
export default function Punch({ state, emp, today, save }: Pick<ViewProps, "state" | "today" | "save"> & { emp: string }) {
  const now = useClock(state.settings.timezone), at = presence(state, emp, today, now), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const late = at.in && punchDay(state, emp, today, now) !== today;
  const press = async (out: boolean, el: Element) => {
    if (busy || (out && at.out && !confirm(`Replace your ${clock(at.out)} punch out with the time now?`))) return;
    const saved = bigAction(el); setBusy(true); setError("");
    const r = await save({ kind: "punch", emp, out });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const after = presence(r.sheet.state, emp, today, stampTime(stampNumber(new Date(), state.settings.timezone)));
    saved(out ? { title: "You're done for the day", value: after.in && after.out ? span(minutesBetween(after.in, after.out)) : undefined, note: `Punched out at ${clock(after.out ?? now)}` } : { title: "You're on the clock", value: clock(after.in ?? now), note: "Have a good day" });
  };
  return (
    <section aria-label="Punch in and out" className="card punch mb-4" data-is={at.is}>
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm"><i className="dot" data-is={at.is} />{at.is === "active" ? `Working since ${clock(at.in!)}${late ? " yesterday" : ""}` : at.is === "finished" ? "Finished for the day" : at.is === "leave" ? "On leave today" : "Not started yet"}</p>
        <p className="num mt-1 text-3xl leading-tight font-medium tracking-tight"><Odometer>{at.in ? span(minutesBetween(at.in, at.out ?? now)) : clock(now)}</Odometer></p>
        {at.out && <p className="num text-sm text-soft">{clock(at.in!)} to {clock(at.out)}</p>}
        {error && <p role="alert" className="mt-1 text-sm font-medium text-bad">{error}</p>}
      </div>
      {at.is === "finished" ? <button type="button" className="btn btn-quiet" disabled={busy} onClick={(e) => press(true, e.currentTarget)}><Morph>{busy ? "Saving…" : "Punch out again"}</Morph></button>
        : <Metal type="button" stop={at.is === "active"} className="btn-punch" disabled={busy} onClick={(e) => press(at.is === "active", e.currentTarget)}><Power /><Morph>{busy ? "Saving…" : at.is === "active" ? "Punch out" : "Punch in"}</Morph></Metal>}
    </section>
  );
}

const ORDER = { active: 0, finished: 1, offline: 2, leave: 3 }, WORDS = { active: "Active", finished: "Finished", offline: "Offline", leave: "On leave" };
/** Who is working right now, from their punches. */
export function RightNow({ state, today }: { state: State; today: string }) {
  const now = useClock(state.settings.timezone);
  const team = state.employees.filter((e) => !e.left || today <= e.left).map((e) => ({ e, at: presence(state, e.id, today, now) })).sort((a, b) => ORDER[a.at.is] - ORDER[b.at.is]);
  const on = team.filter((x) => x.at.is === "active").length, rest = (["finished", "leave"] as const).map((k) => [team.filter((x) => x.at.is === k).length, WORDS[k].toLowerCase()] as const).filter(([n]) => n);
  return (
    <section className="card at-now p-5" aria-labelledby="right-now">
      <h2 id="right-now" className="num">{on ? `${on} of ${team.length} working now` : "No one is working right now"}</h2>
      {rest.length > 0 && <p className="num text-sm text-soft">{rest.map(([n, w]) => `${n} ${w}`).join(", ")}</p>}
      <ul className="faces">{team.map(({ e, at }) => { const text = at.is === "active" ? `Working since ${clock(at.in!)}` : at.is === "finished" ? `Finished at ${clock(at.out!)}` : WORDS[at.is]; return <li key={e.id} data-is={at.is} title={`${e.name}: ${text}`}><Avatar name={e.name} dept={e.dept} /><span className="block truncate text-xs">{e.name}</span><span className="sr-only">{text}</span></li>; })}</ul>
    </section>
  );
}
