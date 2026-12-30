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
      {stats && <dl className="flex shrink-0 gap-7">{stats.map(([k, v, note]) => <div key={k}><dt className="text-[.8125rem]">{k}</dt><dd className="text-2xl leading-tight font-medium tracking-tight whitespace-nowrap">{v}</dd>{note && <dd className="text-[.8125rem]">{note}</dd>}</div>)}</dl>}
      {children}
    </div>
  );
}

/** Each project keeps the same colour on every screen. */
export const toneOf = (state: State, project: string) => state.projects.findIndex((p) => p.id === project) % 6;
export const ProjectTag = ({ state, id }: { state: State; id: string }) => <span className="proj" data-tone={toneOf(state, id)}>{state.projects.find((p) => p.id === id)!.name}</span>;
export const Avatar = ({ name, dept }: { name: string; dept: string }) => <span className="avatar" data-dept={dept} aria-hidden>{name[0]}</span>;
export const Chip = ({ kind, children }: { kind: "good" | "low" | "none"; children: ReactNode }) => <span className="chip" data-kind={kind}>{children}</span>;
/** Behind means less than 90% of the target. */
export const behind = (spent: number, target: number) => target > 0 && spent < target * 0.9;

export const OutputList = ({ out }: { out?: Output }) => <span className="flex flex-wrap items-center gap-1.5">
  {out?.lines.map((l, i) => <span key={i} className={l.metric ? "made" : "text-soft"}>{l.metric && <><b>{l.qty}</b> {l.metric}</>}{l.note && (l.metric ? ` (${l.note})` : l.note)}</span>)}</span>;
