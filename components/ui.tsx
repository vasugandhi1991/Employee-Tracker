"use client";
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Output, State } from "@/lib/data";

/** The place in the header where each view puts its tabs. */
export const NavSlot = createContext<HTMLElement | null>(null);
export function Nav<T extends string>({ label, items, current, onPick }: { label: string; items: readonly (readonly [T, string])[]; current: T; onPick: (id: T) => void }) {
  const slot = useContext(NavSlot);
  return slot && createPortal(<nav className="tabs" aria-label={label}>{items.map(([id, name]) =>
    <button key={id} aria-current={id === current ? "page" : undefined} onClick={() => onPick(id)}>{name}</button>)}</nav>, slot);
}

/** The orange strip at the top of every screen: what you are looking at, then its key numbers or controls. */
export function Banner({ title, sub, lead, stats, children }: { title: string; sub?: ReactNode; lead?: ReactNode; stats?: [label: string, value: ReactNode, note?: string][]; children?: ReactNode }) {
  return (
    <div className="banner">
      <div className="flex min-w-0 items-center gap-4">{lead}<div className="min-w-0"><h1>{title}</h1>{sub && <p className="mt-1 text-sm">{sub}</p>}</div></div>
      {stats && <dl className="grid grid-cols-2 gap-x-7 gap-y-3 sm:flex sm:flex-wrap">{stats.map(([k, v, note]) => <div key={k}><dt className="text-[.8125rem]">{k}</dt><dd className="text-2xl leading-tight font-medium tracking-tight whitespace-nowrap">{v}</dd>{note && <dd className="text-[.8125rem]">{note}</dd>}</div>)}</dl>}
      {children}
    </div>
  );
}

/** Each project keeps the same colour on every screen. */
export const toneOf = (state: State, project: string) => state.projects.findIndex((p) => p.id === project) % 6;
export const ProjectTag = ({ state, id }: { state: State; id: string }) => <span className="proj" data-tone={toneOf(state, id)}>{state.projects.find((p) => p.id === id)!.name}</span>;
export const Avatar = ({ name, dept }: { name: string; dept: string }) => <span className="avatar" data-dept={dept.toLowerCase()} aria-hidden>{name[0]}</span>;
export const Chip = ({ kind, children }: { kind: "good" | "low" | "none"; children: ReactNode }) => <span className="chip" data-kind={kind}>{children}</span>;
/** Behind means under the share of target set in Settings. */
export const behind = (state: State, spent: number, target: number) => target > 0 && spent < target * state.settings.behind;

export const Check = ({ size = 18 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path className="draw" pathLength={1} d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
/** Says that something was saved, wherever the page is scrolled to, then goes by itself. */
export const Toast = ({ msg, onDone }: { msg: string; onDone: () => void }) => <div role="status">{msg && <p key={msg} className="toast" onAnimationEnd={(e) => { if (e.target === e.currentTarget) onDone(); }}><Check />{msg}</p>}</div>;

/** A bar for `value`, with a mark at `target`, on a scale up to `max`. */
export const Bar = ({ value, target = 0, max }: { value: number; target?: number; max: number }) => <div className="meter" aria-hidden>
  <i className="grow" style={{ width: `${(value / max) * 100}%` }} />{target > 0 && <b style={{ left: `calc(${(target / max) * 100}% - 2px)` }} />}</div>;

/** The shape of a screen while its data loads. */
export const Loading = () => <div role="status"><span className="sr-only">Loading…</span>
  <div className="min-h-16 bg-panel" /><div className="mx-auto max-w-6xl space-y-4 px-4 py-6"><div className="bone h-28" /><div className="grid gap-4 sm:grid-cols-3"><div className="bone h-32" /><div className="bone h-32" /><div className="bone h-32" /></div></div></div>;

/** What someone wrote beside their hours. */
export const HoursNote = ({ text }: { text?: string }) => text ? <span className="block text-[.8125rem] text-soft">{text}</span> : null;
export const OutputList = ({ out }: { out?: Output }) => <span className="flex flex-wrap items-center gap-1.5">
  {out?.lines.map((l, i) => <span key={i} className={l.metric ? "made" : "text-soft"}>{l.metric && <><b>{l.qty}</b> {l.metric}</>}{l.note && (l.metric ? ` (${l.note})` : l.note)}</span>)}</span>;
