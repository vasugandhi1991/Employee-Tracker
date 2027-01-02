"use client";
import { useRef, useState } from "react";
import type { State } from "@/lib/data";
import { briefing } from "@/lib/insight";
import { useGenie } from "./motion/genie";
import Metal from "./motion/Metal";
import Morph from "./motion/Morph";

/** Today's summary as plain text, to paste or share wherever the team talks. It goes nowhere by itself. */
export default function Briefing({ state, whole, today, setsHours, onClose }: { state: State; whole: State; today: string; setsHours: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), box = useRef<HTMLTextAreaElement>(null), [text, setText] = useState(() => briefing(state, today, setsHours, whole)), [said, setSaid] = useState("");
  useGenie(ref);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setSaid("Copied."); } catch { box.current?.select(); setSaid("Press Ctrl+C to copy the selected text."); } };
  const share = async () => { try { await navigator.share({ text }); } catch {} }; // closing the share sheet is not an error
  return <dialog ref={ref} aria-labelledby="briefing" onCancel={(e) => { e.preventDefault(); onClose(); }} className="m-auto w-[min(36rem,calc(100vw-1rem))] rounded-xl bg-page p-5 backdrop:bg-black/50">
    <div className="flex items-start justify-between gap-3"><div><h2 id="briefing" className="!text-lg">Morning summary</h2><p className="text-sm text-soft">Change anything you like, then copy or share it.</p></div><button type="button" className="btn" onClick={onClose}>Close</button></div>
    <textarea ref={box} className="field mt-4 leading-relaxed" aria-label="Summary text" rows={Math.min(16, text.split("\n").length + 4)} value={text} onChange={(e) => { setText(e.target.value); setSaid(""); }} />
    <div className="stagger mt-3 flex items-center gap-2"><Metal type="button" onClick={copy}><Morph>{said === "Copied." ? "Copied" : "Copy"}</Morph></Metal>{typeof navigator !== "undefined" && "share" in navigator && <button type="button" className="btn" onClick={share}>Share…</button>}<span role="status" className="text-sm text-soft">{said}</span></div>
  </dialog>;
}
