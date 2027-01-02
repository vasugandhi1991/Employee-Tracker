"use client";
import { useEffect, useRef, type ComponentProps } from "react";
import { plain, program, still, type Program } from "./gl";

const PAD = 14, RIPPLES = 3; // room around the button for the metal to bulge into
const FRAG = `precision highp float;
uniform vec2 res, half_, ptr, lean; uniform float dpr, radius, pull, press; uniform vec3 base, rip[${RIPPLES}];
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float waves(vec2 p){ float w = 0.; for (int i = 0; i < ${RIPPLES}; i++) { float age = rip[i].z; if (age < 0.) continue;
  float d = length(p - rip[i].xy), front = age * 230.; w += sin((d - front) * .2) * exp(-abs(d - front) * .035) * exp(-age * 3.2); } return w; }
float shape(vec2 p, float w){ float d = box(p - lean, half_ - vec2(press * -1.5, press * 2.5), radius);
  if (pull > .01) d = smin(d, length(p - ptr) - 11. * pull, 16.); return d - w * 1.7; }
float high(vec2 p){ float w = waves(p), d = shape(p, w), rim = clamp(-d / 9., 0., 1.);
  return 7. * sqrt(1. - (1. - rim) * (1. - rim)) + w * 2.2 + 2.6 * pull * exp(-dot(p - ptr, p - ptr) / 420.) - 3. * press * exp(-dot(p - ptr, p - ptr) / 700.); }
void main(){ vec2 p = (gl_FragCoord.xy - res * .5) / dpr; float d = shape(p, waves(p)), a = smoothstep(.6, -.6, d * dpr);
  if (a <= 0.) { gl_FragColor = vec4(0.); return; }
  float e = .75, c = high(p); vec3 n = normalize(vec3(c - high(p + vec2(e, 0.)), c - high(p + vec2(0., e)), e * 1.5));
  /* A studio reflected in the surface: a broad light above, a dark horizon, a low bounce. */
  float up = n.y, sky = smoothstep(.15, .75, up), ground = smoothstep(-.2, -.8, up), line = exp(-pow((up - .42) * 7., 2.)), side = pow(abs(n.x), 3.);
  /* A long soft reflection lies across the face. It bends with the ripples and slides away from the pointer. */
  float flow = p.x * .62 + p.y * 1.5 + sin(p.y * .16 + p.x * .035) * 9. - lean.x * 9. + n.x * 46. + n.y * 20.;
  float span = half_.x * .62, streak = exp(-pow((flow + span * .72) / (9. + span * .12), 2.)) + .55 * exp(-pow((flow - span * .8) / (5. + span * .07), 2.)), trough = exp(-pow((flow + span * .2) / (span * .42), 2.));
  float lum = dot(base, vec3(.3, .59, .11)), dark = smoothstep(.5, .15, lum), pale = smoothstep(.75, .92, lum);
  vec3 lit = mix(vec3(1., .96, .86), vec3(1.), max(dark, pale)), col = base;
  col *= 1. + .05 * n.x; col = mix(col, lit, sky * mix(.62, .5, dark)); col = mix(col, lit, line * mix(.3, .24, dark));
  col = mix(col, lit, streak * mix(.42, .26, dark)); col *= 1. - trough * mix(.1, .0, dark) - pale * .1 * trough;
  col *= 1. - ground * mix(.34, .1, dark); col = mix(col, lit, side * mix(.22, .2, dark));
  col = mix(col, lit, mix(.16, .1, dark) * pull * exp(-dot(p - ptr, p - ptr) / 900.));
  col *= 1. - pale * .16 * smoothstep(.02, .5, abs(n.y) + abs(n.x)) * (1. - sky);
  gl_FragColor = vec4(clamp(col, 0., 1.) * a, a); }`;

let shared: Program | null | undefined; // one renderer for every button, however many are on the page
const renderer = () => { if (shared?.gl.isContextLost()) shared = undefined; return shared === undefined ? (shared = program(FRAG)) : shared; };
type Spring = { x: number; v: number; to: number };
const spring = (x = 0): Spring => ({ x, v: 0, to: x });
const step = (s: Spring, k: number, c: number, dt: number) => { s.v += ((s.to - s.x) * k - s.v * c) * dt; s.x += s.v * dt; return Math.abs(s.v) > 0.02 || Math.abs(s.to - s.x) > 0.004; };
const rgb = (hex: string) => { const n = parseInt(hex.trim().slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((x) => x / 255); };

/** Runs the metal for one button. It only draws while something moves. */
function pour(button: HTMLButtonElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !renderer()) return;
  const px = spring(), py = spring(), pull = spring(), press = spring(), lx = spring(), ly = spring(), ripples: { x: number; y: number; at: number }[] = [];
  let frame = 0, last = 0, w = 0, h = 0, base: number[] = [], radius = 8;
  const measure = () => { const s = getComputedStyle(button); w = button.offsetWidth; h = button.offsetHeight; base = rgb(s.getPropertyValue("--metal")); radius = Math.min(parseFloat(s.borderTopLeftRadius) || 0, h / 2); };
  const draw = (now: number) => {
    const r = renderer(); if (!r || !w || !h) return;
    const { gl, at } = r, dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round((w + PAD * 2) * dpr), H = Math.round((h + PAD * 2) * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    if (r.canvas.width < W || r.canvas.height < H) { r.canvas.width = Math.max(W, r.canvas.width); r.canvas.height = Math.max(H, r.canvas.height); }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at("res"), W, H); gl.uniform1f(at("dpr"), dpr); gl.uniform2f(at("half_"), w / 2, h / 2); gl.uniform1f(at("radius"), radius);
    gl.uniform2f(at("ptr"), px.x, py.x); gl.uniform2f(at("lean"), lx.x, ly.x); gl.uniform1f(at("pull"), Math.max(0, pull.x)); gl.uniform1f(at("press"), press.x);
    gl.uniform3f(at("base"), base[0], base[1], base[2]);
    gl.uniform3fv(at("rip"), Array.from({ length: RIPPLES }, (_, i) => { const x = ripples[i]; return x ? [x.x, x.y, (now - x.at) / 1000] : [0, 0, -1]; }).flat());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.clearRect(0, 0, W, H); ctx.drawImage(r.canvas, 0, r.canvas.height - H, W, H, 0, 0, W, H);
    button.dataset.poured = "";
  };
  const tick = (now: number) => {
    const dt = Math.min(0.032, (now - last) / 1000 || 0.016) / 2; last = now;
    let on = false;
    for (let i = 0; i < 2; i++) on = [step(px, 190, 17, dt), step(py, 190, 17, dt), step(pull, 150, 9, dt), step(press, 480, 17, dt), step(lx, 130, 8, dt), step(ly, 130, 8, dt)].some(Boolean);
    while (ripples.length && now - ripples[0].at > 1500) ripples.shift();
    draw(now); frame = on || ripples.length ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const where = (e: PointerEvent) => { const r = button.getBoundingClientRect(); return [e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY]; };
  const ripple = (x: number, y: number) => { ripples.push({ x, y, at: performance.now() }); if (ripples.length > RIPPLES) ripples.shift(); };
  const move = (e: PointerEvent) => { const [x, y] = where(e); px.to = x; py.to = y; lx.to = (x / w) * 5; ly.to = (y / h) * 4; pull.to = 1; wake(); };
  const enter = (e: PointerEvent) => { const [x, y] = where(e); px.x = x; py.x = y; if (e.pointerType === "mouse") ripple(x, y); move(e); };
  const leave = () => { pull.to = press.to = lx.to = ly.to = 0; wake(); };
  const down = (e: PointerEvent) => { const [x, y] = where(e); px.x = x; py.x = y; press.to = 1; ripple(x, y); move(e); };
  const up = (e: PointerEvent) => { press.to = 0; if (e.pointerType !== "mouse") leave(); wake(); };
  const key = (e: KeyboardEvent) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { ripple(0, 0); press.v = 14; wake(); } };
  const again = () => { measure(); if (!frame) draw(performance.now()); };
  const size = new ResizeObserver(again), look = new MutationObserver(again);
  size.observe(button); look.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); look.observe(button, { attributes: true, attributeFilter: ["class"] });
  const on: [string, (e: never) => void][] = [["pointerenter", enter], ["pointermove", move], ["pointerleave", leave], ["pointercancel", leave], ["pointerdown", down], ["pointerup", up], ["keydown", key]];
  for (const [n, f] of on) button.addEventListener(n, f as EventListener);
  again();
  return () => { cancelAnimationFrame(frame); size.disconnect(); look.disconnect(); delete button.dataset.poured; for (const [n, f] of on) button.removeEventListener(n, f as EventListener); };
}

/** The button for the main action on a screen, in liquid metal: it follows the pointer, dents when pressed and settles again.
    Without WebGL, or with reduced motion, it is the same button in flat colour. */
export default function Metal({ stop, className = "", children, ...rest }: ComponentProps<"button"> & { /** The dark one, for ending something. */ stop?: boolean }) {
  const button = useRef<HTMLButtonElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)"); let end: (() => void) | undefined;
    const start = () => { end?.(); end = still() || plain() ? undefined : pour(button.current!, canvas.current!); };
    start(); calm.addEventListener("change", start);
    return () => { calm.removeEventListener("change", start); end?.(); };
  }, []);
  return <button ref={button} className={`btn metal ${stop ? "btn-stop" : "btn-main"} ${className}`} {...rest}><canvas ref={canvas} aria-hidden />{children}</button>;
}
