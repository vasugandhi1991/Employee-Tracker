"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { program, still } from "./gl";
import Odometer from "./Odometer";

/** What the waves uncover once something big is saved. */
export type Done = { title: string; /** The number that matters, rolled up on wheels. */ value?: string; note?: string };
type From = { x: number; y: number };
let show: ((d: Done, from: From) => void) | undefined, warp: ((from: From) => void) | undefined;
const middle = (el?: Element | null): From => { const r = el?.isConnected ? el.getBoundingClientRect() : null; return r?.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : { x: innerWidth / 2, y: innerHeight * 0.7 }; };

/** Call when a big action is pressed: a wave runs through the page from the button. Returns what to call once it is really saved. */
export function bigAction(el?: Element | null) {
  const from = middle(el);
  if (!still()) warp?.(from);
  return (d: Done) => show?.(d, el?.isConnected ? middle(el) : from);
}

const FRAG = `precision highp float;
uniform vec2 res, from; uniform float scale, outer, inner, t;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y); }
float soft(vec2 p){ return noise(p) * .65 + noise(p * 2.1 + 4.) * .35; }
float swell(float d, float front, float calm){ float s = front - d; return sin(s * .05) * exp(-max(s, 0.) * .0045) * calm; }
void main(){ vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / scale, size = res / scale, v = p - from; float d = length(v); vec2 dir = v / max(d, 1.);
  float wob = (soft(dir * 2.6 + t * .5) - .5) * 90. + (soft(p * .011 - t * .35) - .5) * 46.;
  float rim = outer - d + wob * smoothstep(0., 260., outer), hole = d - inner + wob * .8 * smoothstep(0., 200., inner);
  float a = smoothstep(0., 2.5, rim) * (inner > 0. ? smoothstep(0., 2.5, hole) : 1.);
  if (a <= 0.) { gl_FragColor = vec4(0.); return; }
  float calm = exp(-t * .9), h = swell(d, outer, 1.) + (inner > 0. ? swell(-d, -inner, 1.) : 0.);
  float slow = soft(p * .0035 + vec2(t * .08, -t * .05));
  /* The surface bends what lies under it: the same flame gradient as the banner, looked up a little to the side. */
  vec2 q = (p + dir * h * 120. + (slow - .5) * 260.) / size; float g = clamp(q.x * .62 + q.y * .38, 0., 1.);
  vec3 col = g < .55 ? mix(vec3(1., .541, .078), vec3(1., .682, .122), g / .55) : mix(vec3(1., .682, .122), vec3(1., .847, .29), (g - .55) / .45);
  float slope = dot(dir, normalize(vec2(-.5, -1.))) * cos((outer - d) * .05) * exp(-max(outer - d, 0.) * .0045);
  col += max(slope, 0.) * vec3(.3, .28, .2) - max(-slope, 0.) * vec3(.1, .13, .06) * (.4 + calm);
  float lip = exp(-rim * .06) + (inner > 0. ? exp(-hole * .06) : 0.); col = mix(col, vec3(1., .97, .86), clamp(lip, 0., 1.) * .75);
  gl_FragColor = vec4(clamp(col, 0., 1.) * a, a); }`;

/** A picture of one ring: red and green say how far to push the page sideways and down. */
function ring() {
  const c = document.createElement("canvas"), n = (c.width = c.height = 256), g = c.getContext("2d")!, img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1, r = Math.hypot(dx, dy), band = Math.min(1, Math.max(0, (r - 0.45) / 0.55)), push = r < 1 ? Math.sin(band * Math.PI * 4) * Math.sin(band * Math.PI) ** 2 : 0, i = (y * n + x) * 4;
    img.data[i] = 128 + (dx / (r || 1)) * push * 127; img.data[i + 1] = 128 + (dy / (r || 1)) * push * 127; img.data[i + 2] = 128; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); return c.toDataURL();
}
const outEase = (t: number) => 1 - (1 - t) ** 3, inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const OPEN = 950, HOLD = 2300, SHUT = 850;

/** Sits over the whole app and stays empty until bigAction is used. */
export default function Waves() {
  const [scene, setScene] = useState<(Done & { from: From; id: number; calm: boolean }) | null>(null);
  const lens = useRef<HTMLDivElement>(null), image = useRef<SVGFEImageElement>(null), push = useRef<SVGFEDisplacementMapElement>(null);
  useEffect(() => {
    let frame = 0, map = "";
    const bends = !!(navigator as { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands.some((b) => b.brand === "Chromium"); // elsewhere the page can't be bent, so only the ring of light shows
    show = (d, from) => setScene((was) => ({ ...d, from, id: (was?.id ?? 0) + 1, calm: still() }));
    warp = (from) => {
      const el = lens.current!, start = performance.now(), reach = Math.min(1100, Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y)) + 80);
      cancelAnimationFrame(frame);
      if (bends) { map ||= ring(); image.current!.setAttribute("href", map); el.dataset.bends = ""; }
      el.style.setProperty("--x", `${from.x}px`); el.style.setProperty("--y", `${from.y}px`);
      if (!el.matches(":popover-open")) el.showPopover();
      const tick = () => {
        const t = Math.min(1, (performance.now() - start) / 900), r = 30 + outEase(t) * reach, fade = 1 - t;
        for (const [k, v] of [["x", from.x - r], ["y", from.y - r], ["width", r * 2], ["height", r * 2]] as const) image.current!.setAttribute(k, String(v));
        push.current!.setAttribute("scale", String(70 * fade)); el.style.setProperty("--r", `${r}px`); el.style.setProperty("--fade", String(fade));
        if (t < 1) frame = requestAnimationFrame(tick); else el.hidePopover();
      };
      tick();
    };
    return () => { show = warp = undefined; cancelAnimationFrame(frame); };
  }, []);
  return <>
    <svg className="warp-filter" aria-hidden><filter id="warp" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feFlood floodColor="rgb(128,128,128)" result="flat" /><feImage ref={image} preserveAspectRatio="none" result="ring" /><feMerge result="map"><feMergeNode in="flat" /><feMergeNode in="ring" /></feMerge>
      <feDisplacementMap ref={push} in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" /></filter></svg>
    <div ref={lens} className="warp" popover="manual" aria-hidden />
    <div role="status" className="sr-only">{scene && [scene.title, scene.value, scene.note].filter(Boolean).join(", ")}</div>
    {scene && <Scene key={scene.id} {...scene} onEnd={() => setScene((now) => (now?.id === scene.id ? null : now))} />}
  </>;
}

function Scene({ title, value, note, from, calm, onEnd }: Done & { from: From; calm: boolean; onEnd: () => void }) {
  const box = useRef<HTMLDivElement>(null), [leaving, setLeaving] = useState(false), end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  useLayoutEffect(() => {
    const el = box.current!, p = calm ? null : program(FRAG); el.showPopover();
    if (p) el.prepend(p.canvas); else el.dataset.flat = ""; // a plain cross-fade
    const far = (q: From) => Math.hypot(Math.max(q.x, innerWidth - q.x), Math.max(q.y, innerHeight - q.y)) + 140, start = performance.now(); let frame = 0, shut = 0;
    const leave = () => { if (!shut) { shut = Math.max(performance.now(), start + OPEN * 0.8); setLeaving(true); } };
    const paint = () => {
      const now = performance.now(); if (now - start > OPEN + HOLD) leave();
      const gone = shut ? Math.max(0, now - shut) / (p ? SHUT : 250) : 0;
      if (p) {
        const { gl, at } = p, scale = Math.min(devicePixelRatio || 1, 1.25), w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale), c = p.canvas;
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
        const closing = gone > 0, at0 = closing ? { x: innerWidth / 2, y: innerHeight / 2 } : from, open = Math.min(1, (now - start) / OPEN);
        gl.uniform2f(at("res"), w, h); gl.uniform1f(at("scale"), scale); gl.uniform2f(at("from"), at0.x, at0.y); gl.uniform1f(at("t"), (now - start) / 1000);
        gl.uniform1f(at("outer"), closing ? far(at0) * 3 : inOut(open) * far(from) * 1.25); gl.uniform1f(at("inner"), closing ? 1 + inOut(Math.min(1, gone)) * far(at0) * 1.15 : 0);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (gone >= 1) return end.current();
      frame = requestAnimationFrame(paint);
    };
    paint();
    const late = setTimeout(() => end.current(), OPEN + HOLD + SHUT + 1500); // if the browser stops drawing, the page still comes back
    addEventListener("keydown", leave); el.addEventListener("pointerdown", leave);
    return () => { cancelAnimationFrame(frame); clearTimeout(late); removeEventListener("keydown", leave); el.removeEventListener("pointerdown", leave); p?.gl.getExtension("WEBGL_lose_context")?.loseContext(); p?.canvas.remove(); };
  }, [from, calm]);
  return <div ref={box} className="waves" popover="manual" aria-hidden data-leaving={leaving || undefined} style={{ "--open": `${calm ? 0 : OPEN * 0.62}ms` } as CSSProperties}>
    <div className="waves-say">
      <svg className="waves-tick" width="88" height="88" viewBox="0 0 88 88"><circle cx="44" cy="44" r="40" /><path pathLength={1} d="m27 45.5 11.5 11.5L62 32.5" /></svg>
      {value && <p className="waves-value"><Odometer>{value}</Odometer></p>}<p className="waves-title">{title}</p>{note && <p className="waves-note">{note}</p>}</div>
  </div>;
}
