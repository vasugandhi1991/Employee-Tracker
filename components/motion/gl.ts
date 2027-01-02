/** Small helpers shared by the two shaders: the liquid metal in buttons, and the waves after a big action. */
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const plain = () => matchMedia("(forced-colors: active)").matches;

export type Program = { canvas: HTMLCanvasElement; gl: WebGLRenderingContext; at: (name: string) => WebGLUniformLocation | null };
/** One full-screen shader. Returns null where WebGL isn't there, and the plain CSS look stays. */
export function program(frag: string, canvas = document.createElement("canvas")): Program | null {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const p = gl.createProgram(), add = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); };
  add(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"); add(gl.FRAGMENT_SHADER, frag);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn("Shader:", gl.getProgramInfoLog(p), gl.getAttachedShaders(p)?.map((s) => gl.getShaderInfoLog(s)).join("")); return null; }
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const found = new Map<string, WebGLUniformLocation | null>();
  return { canvas, gl, at: (n) => { if (!found.has(n)) found.set(n, gl.getUniformLocation(p, n)); return found.get(n)!; } };
}
