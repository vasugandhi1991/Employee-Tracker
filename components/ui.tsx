"use client";
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import EdgeGlow from "./motion/EdgeGlow";
import Odometer from "./motion/Odometer";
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

/** How full a target is. The bar stops at full; the numbers beside it say how far over. */
export const Fill = ({ value, target }: { value: number; target: number }) => <span className="fillbar" aria-hidden><i className="sweep" style={{ width: `${target > 0 ? Math.min(100, (value / target) * 100) : value > 0 ? 100 : 0}%` }} /></span>;
/** Share of the target as a ring, for the orange strip. */
export function Ring({ value, target, of = "of target" }: { value: number; target: number; of?: string }) {
  const share = target > 0 ? value / target : 0, text = target > 0 ? `${Math.round(share * 100)}%` : "–";
  return <span className="dial" role="img" aria-label={target > 0 ? `${text} ${of}` : "Nothing due"}><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" /><circle className="dial-on" cx="60" cy="60" r="50" pathLength={100} strokeDasharray={`${Math.min(100, share * 100)} 100`} transform="rotate(-90 60 60)" style={{ opacity: share > 0 ? 1 : 0 }} /></svg>
    <span className="dial-say"><span className="dial-big"><Odometer>{text}</Odometer></span><span className="dial-small">{of}</span></span></span>;
}

const Bone = ({ className }: { className: string }) => <span className={`bone block ${className}`} />;
/** The shape of a screen while its data loads: the header, the orange strip, then cards with their rows. */
export const Loading = () => <div role="status"><span className="sr-only">Loading…</span><EdgeGlow /><div className="bones min-h-dvh" aria-hidden>
  <div className="border-b border-line bg-panel"><div className="mx-auto flex min-h-16 max-w-[88rem] items-center gap-4 px-4">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/logo.svg" alt="" width={105} height={48} /><Bone className="h-4 w-20 max-sm:hidden" /><Bone className="ml-4 h-4 w-52 max-sm:hidden" /><Bone className="ml-auto h-8 w-15 !rounded-full" /><Bone className="h-10 w-20" /></div></div>
  <div className="mx-auto max-w-[88rem] px-4 py-5"><div className="grid gap-4 lg:grid-cols-[minmax(0,2.1fr)_minmax(19rem,1fr)]">
    <div className="card flex min-h-48 items-center gap-6 p-7"><Bone className="size-32 flex-none !rounded-full" /><span className="grid grow gap-3"><Bone className="h-4 w-32" /><Bone className="h-8 w-4/5 max-w-96" /><Bone className="h-4 w-3/5 max-w-72" /></span></div>
    <div className="card p-5"><Bone className="h-5 w-40" /><span className="mt-5 grid grid-cols-5 gap-3">{Array.from({ length: 10 }, (_, i) => <Bone key={i} className="h-10" />)}</span></div>
    <div className="card p-5"><Bone className="mb-5 h-5 w-24" />{Array.from({ length: 6 }, (_, i) => <span key={i} className="flex items-center gap-4 py-2.5"><Bone className="size-10 flex-none" /><Bone className="h-4 w-24 flex-none" /><Bone className="h-9 grow max-sm:hidden" /><Bone className="ml-auto h-4 w-16 flex-none" /></span>)}</div>
    <div className="card p-5"><Bone className="h-5 w-36" />{Array.from({ length: 4 }, (_, i) => <span key={i} className="mt-5 grid gap-2"><Bone className="h-4 w-1/2" /><Bone className="h-2" /></span>)}</div>
  </div></div></div></div>;

/** What someone wrote beside their hours. */
export const HoursNote = ({ text }: { text?: string }) => text ? <span className="block text-[.8125rem] text-soft">{text}</span> : null;
export const OutputList = ({ out }: { out?: Output }) => <span className="flex flex-wrap items-center gap-1.5">
  {out?.lines.map((l, i) => <span key={i} className={l.metric ? "made" : "text-soft"}>{l.metric && <><b>{l.qty}</b> {l.metric}</>}{l.note && (l.metric ? ` (${l.note})` : l.note)}</span>)}</span>;
