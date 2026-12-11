// Train Loops Itself (Spiral Tunnels, Kicking Horse Pass) — timeline, route, camera.
// Fork pattern from ../panama/story.ts + ../boat/story.ts. 20 beats from
// workers/train-loop-script.md. Tau = voice seconds (160 words, ~62 s with tail).
// World axes: valley runs along x. Mountain A (lower spiral) centre x=-27,
// river + bridge at x=0, mountain B (upper spiral) centre x=+38. The route is
// a Catmull-Rom spline through both helices; the long freight train follows it
// by arc length so the head can exit a portal while the tail is still entering.
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const track = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + (y1 - y0) * smooth((x - x0) / (x1 - x0));
  }
  return pts[pts.length - 1][1];
};

// ---------------- route spline ----------------
const helix = (cx: number, r: number, y0: number, y1: number, dir: 1 | -1): V3[] => {
  const pts: V3[] = [];
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI + dir * (k / 8) * Math.PI * 2;
    pts.push([cx + r * Math.cos(a), y0 + (y1 - y0) * (k / 8), r * 0.72 * Math.sin(a)]);
  }
  return pts;
};
/** control points: approach -> spiral A (rise 8) -> over itself -> bridge ->
 *  spiral B opposite hand (rise 7) -> exit east. Portals at helix ends. */
export const ROUTE: V3[] = [
  [-104, 4.0, 16], [-78, 4.6, 9], [-56, 5.2, 3],
  ...helix(-27, 15, 5.8, 13.8, 1),
  [-50, 14.4, -9], [-38, 14.9, -19], [-20, 15.3, -18], [-6, 15.6, -10],
  [6, 15.9, -9], [16, 16.1, -5],
  ...helix(38, 15, 16.3, 23.3, -1),
  [16, 23.9, 9], [30, 24.4, 17], [52, 25.0, 18], [78, 25.6, 13], [104, 26.2, 7],
];
export const PORTALS: { pos: V3; yaw: number }[] = [
  { pos: [-42, 5.8, 0], yaw: Math.PI / 2 },   // A lower (in)
  { pos: [-42, 13.8, 0], yaw: Math.PI / 2 },  // A upper (out, above itself)
  { pos: [23, 16.3, 0], yaw: -Math.PI / 2 },  // B lower (in)
  { pos: [23, 23.3, 0], yaw: -Math.PI / 2 },  // B upper (out)
];
const catmull = (p0: V3, p1: V3, p2: V3, p3: V3, u: number): V3 => {
  const u2 = u * u, u3 = u2 * u;
  return [0, 1, 2].map((i) => 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * u +
    (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * u2 +
    (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * u3)) as V3;
};
const SAMPLES: { p: V3; s: number }[] = [];
{
  let s = 0; let prev: V3 | null = null;
  const ext = [ROUTE[0], ...ROUTE, ROUTE[ROUTE.length - 1]];
  for (let i = 1; i < ext.length - 2; i++) {
    for (let k = 0; k < 24; k++) {
      const p = catmull(ext[i - 1], ext[i], ext[i + 1], ext[i + 2], k / 24);
      if (prev) s += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
      SAMPLES.push({ p, s }); prev = p;
    }
  }
  const p = ROUTE[ROUTE.length - 1];
  if (prev) s += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
  SAMPLES.push({ p, s });
}
export const ROUTE_LEN = SAMPLES[SAMPLES.length - 1].s;
/** point + tangent at arc length s (clamped) */
export const routeAt = (s: number): { pos: V3; tan: V3 } => {
  const sc = Math.max(0, Math.min(ROUTE_LEN, s));
  let lo = 0, hi = SAMPLES.length - 1;
  while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (SAMPLES[mid].s <= sc) lo = mid; else hi = mid; }
  const a = SAMPLES[lo], b = SAMPLES[hi], span = Math.max(1e-6, b.s - a.s), u = (sc - a.s) / span;
  const pos = a.p.map((v, i) => v + (b.p[i] - v) * u) as V3;
  const d = b.p.map((v, i) => v - a.p[i]) as V3;
  const L = Math.hypot(...d) || 1;
  return { pos, tan: d.map((v) => v / L) as V3 };
};
/** arc length nearest a control-point index (for portal beats) */
export const sAtControl = (idx: number) => {
  const target = ROUTE[idx];
  let best = 0, bd = 1e9;
  for (const sm of SAMPLES) {
    const d = Math.hypot(sm.p[0] - target[0], sm.p[1] - target[1], sm.p[2] - target[2]);
    if (d < bd) { bd = d; best = sm.s; }
  }
  return best;
};
export const S_A_IN = sAtControl(3);        // lower portal A
export const S_A_OUT = sAtControl(11);      // upper portal A
export const S_BRIDGE = sAtControl(16);     // river bridge middle
export const S_B_IN = sAtControl(19);       // lower portal B
export const S_B_OUT = sAtControl(27);      // upper portal B

// ---------------- train motion ----------------
export const WAGONS = 12;
export const WAGON_GAP = 6.8;
export const TRAIN_LEN = WAGONS * WAGON_GAP;
/** head arc-length. Hook: head already out of A upper portal, tail still
 *  entering A lower. Flashback/diagram beats park it; then one continuous
 *  run enter A -> exit -> bridge -> B -> aerial -> loop echo. */
export const headS = (tau: number) => track([
  [0, S_A_OUT + 14], [6, S_A_OUT + 46],
  [9, S_A_IN - 30], [21, S_A_IN - 30],            // flashback: parked offstage west
  [24, S_A_IN - 46], [30, S_A_IN - 40],           // Schwitzer/diagram/construction
  [33, S_A_IN + 6], [36, S_A_IN + 34],            // cross-section + enter
  [39, S_A_OUT + 10], [42, S_BRIDGE + 6],         // exit high, river bridge
  [45, S_B_IN + 30], [48, S_B_OUT + 16],          // second spiral, grade payoff
  [51, S_BRIDGE + TRAIN_LEN * 0.55], [54, S_BRIDGE + TRAIN_LEN * 0.8], // aerial: 3 places at once
  [57, S_A_OUT + 8], [62, S_A_OUT + 38],          // loop echo = hook framing
], tau);
/** old-time steam train on the Big Hill straight (flashback shots 3-7):
 *  descends the steep grade, sparks, then fades before any crash. */
export const oldS = (tau: number) => track([
  [6, 0.08], [9, 0.34], [12, 0.72], [13.5, 0.86], [15, 0.9], [21, 0.9],
], tau); // 0..1 along the steep track
export const sparkAmt = (tau: number) =>
  tau > 9 && tau < 13.5 ? Math.min(1, (tau - 9) / 1.2) : 0;
export const livesGlow = (tau: number) => // three lights dimming, shot 5
  tau >= 12 && tau < 15 ? Math.max(0.08, 1 - (tau - 12) / 2.4) : 0;
export const constructionAmt = (tau: number) => smooth((tau - 27) / 2) * (1 - smooth((tau - 30) / 1));

export const driverPos = (tau: number): V3 => {
  const { pos } = routeAt(headS(tau));
  return [pos[0], pos[1] + 2.6, pos[2]];
};
export const engineerPos = (): V3 => [-14, 17.2, 14];   // viewpoint by the map table
export const signalmanPos = (): V3 => [-58, 7.4, 12];   // runaway spur switch
export const viewpointPos = (): V3 => [-6, 18.4, 26];   // tourist viewpoint

export type LoopState = {
  tau: number; head: number; old: number; spark: number; lives: number; build: number;
};
export const loopState = (id: number, t: number): LoopState => {
  const tau = SHOTS[id - 1].tau(t);
  return { tau, head: headS(tau), old: oldS(tau), spark: sparkAmt(tau),
    lives: livesGlow(tau), build: constructionAmt(tau) };
};

// ---------------- shots (20, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "paradox" | "bighill" | "danger" | "lives" | "pusher" |
  "runaway" | "schwitzer" | "diagram" | "construction" | "xsection" | "enter" |
  "exit" | "river" | "second" | "grade" | "aerial" | "today" | "loop" | "punch" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "paradox"], [6, 9, "bighill"], [9, 12, "danger"],
  [12, 15, "lives"], [15, 18, "pusher"], [18, 21, "runaway"], [21, 24, "schwitzer"],
  [24, 27, "diagram"], [27, 30, "construction"], [30, 33, "xsection"], [33, 36, "enter"],
  [36, 39, "exit"], [39, 42, "river"], [42, 45, "second"], [45, 48, "grade"],
  [48, 51, "aerial"], [51, 54, "today"], [54, 57, "loop"], [57, 62, "punch"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 17 ? "golden" : "day", mode, tau: (t) => t,
}));
export const XFADE: Record<number, number> = { 9: 8, 10: 8, 16: 8, 17: 8 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
export const DIAGRAM_C: V3 = [86, 14, 0];
export const diagramShot = (id: number) => id === 9 || id === 16;
export const flashbackShot = (id: number) => id >= 3 && id <= 7;

// ---------------- camera (panama grammar) ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const headPos = (f: number) => routeAt(headS(T(f))).pos;

// 1 hook wide: both portals of mountain A, train over itself
const C1 = (f: number) => dolly([-30, 17, 58], [-34, 10, 0], pushK(f, 0, 0.0016), { fov: 44 });
// 2 paradox: rise above, train passing over its own tail
const C2 = (f: number) => { const u = glide((f - S(3)) / S(3));
  return { pos: [-34 + u * 10, 22 + u * 26, 52 + u * 30] as V3, look: [-32, 9, 0] as V3, fov: 44, roll: 0 }; };
// 3 Big Hill 1884: steep straight track, 4.5% label
const C3 = (f: number) => dolly([-52, 20, 44], [-40, 11, 2], pushK(f, S(6), 0.0018), { fov: 42 });
// 4 danger: trackside low, old train rushing down with sparks
const C4 = (f: number) => { const u = oldS(T(f));
  const p: V3 = [-58 + u * 34, 17.5 - u * 9.5, 14 - u * 8];
  return { pos: [p[0] + 13, p[1] + 2.5, p[2] + 17] as V3, look: p, fov: 44, roll: 0.02 }; };
// 5 lives: quiet track, three lights
const C5 = (f: number) => dolly([-30, 12, 40], [-36, 8, 4], pushK(f, S(12), 0.0012), { fov: 40 });
// 6 pusher engines + brake-test crew at the approach
const C6 = (f: number) => dolly([-66, 11, 30], [-54, 6.5, 4], pushK(f, S(15), 0.002), { fov: 42 });
// 7 runaway spur + signalman
const C7 = (f: number) => { const p = signalmanPos();
  return dolly([p[0] + 11, p[1] + 4.5, p[2] + 16], [p[0] - 4, p[1] + 2, p[2] - 4], pushK(f, S(18), 0.0022), { fov: 40 }); };
// 8 Schwitzer at the map table, spiral drawn by finger
const C8 = (f: number) => { const e = engineerPos();
  return dolly([e[0] + 7.5, e[1] + 4.6, e[2] + 11], [e[0] - 1, e[1] + 1.6, e[2] - 1], pushK(f, S(21), 0.0024, 0.004, 30), { fov: 40 }); };
// 9 diagram: straight vs looping line, same height
const C9 = (f: number) => dolly([DIAGRAM_C[0] + 3, DIAGRAM_C[1] + 6, DIAGRAM_C[2] - 38],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 1, DIAGRAM_C[2]], pushK(f, S(24), 0.002), { fov: 40 });
// 10 construction 1909 at portal A, workers + drill
const C10 = (f: number) => dolly([-52, 12, 30], [-41, 7.5, 0], pushK(f, S(27), 0.002), { fov: 42 });
// 11 cross-section: glowing corkscrew inside mountain A
const C11 = (f: number) => { const u = glide((f - S(30)) / S(3));
  return { pos: [-27 + u * 8, 16 + u * 6, 54 - u * 8] as V3, look: [-27, 10, 0] as V3, fov: 42, roll: 0 }; };
// 12 enter: follow head into the lower portal darkness
const C12 = (f: number) => { const p = headPos(f);
  return { pos: [p[0] - 14, p[1] + 4.5, p[2] + 17] as V3, look: [p[0] + 4, p[1] + 1.5, p[2]] as V3, fov: 44, roll: 0 }; };
// 13 exit 15 m higher, opposite heading, driver thumbs-up
const C13 = (f: number) => { const p = headPos(f);
  return dolly([p[0] - 12, p[1] + 5, p[2] + 19], [p[0] + 2, p[1] + 1.8, p[2]], pushK(f, S(36), 0.0022), { fov: 42 }); };
// 14 river bridge tracking, fast water below
const C14 = (f: number) => { const p = headPos(f);
  return { pos: [p[0] + 16, p[1] + 3, p[2] + 24] as V3, look: [p[0], p[1] + 1, p[2] - 4] as V3, fov: 44, roll: 0 }; };
// 15 second mountain cross-section, opposite hand
const C15 = (f: number) => dolly([38, 27, 54], [38, 20, 0], pushK(f, S(42), 0.0016), { fov: 42 });
// 16 grade diagram 4.5% -> 2.2%
const C16 = (f: number) => dolly([DIAGRAM_C[0] - 4, DIAGRAM_C[1] + 7, DIAGRAM_C[2] - 38],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 1, DIAGRAM_C[2]], pushK(f, S(45), 0.0022), { fov: 40 });
// 17 aerial: one train in tunnel, on bridge, above itself
const C17 = (f: number) => { const u = glide((f - S(48)) / S(3)), a = 0.25 + u * 0.4;
  return { pos: [Math.sin(a) * 95, 62 + u * 18, Math.cos(a) * 95] as V3,
    look: [2, 13, 0] as V3, fov: 44, roll: 0 }; };
// 18 today: viewpoint tourists, whip-pan feel via fast glide
const C18 = (f: number) => { const u = glide((f - S(51)) / S(1.6));
  return { pos: [-16 + u * 22, 23, 44] as V3, look: [-34 + u * 40, 12, 0] as V3, fov: 42, roll: 0.015 * (1 - u) }; };
// 19 loop echo = hook framing, golden
const C19 = (f: number) => dolly([-30, 17, 58], [-34, 10, 0], pushK(f, S(54), 0.0016), { fov: 44 });
// 20 punchline: driver close-up on the upper track
const C20 = (f: number) => { const d = driverPos(T(f));
  return dolly([d[0] - 7.5, d[1] + 2.6, d[2] + 10.5], [d[0] + 0.5, d[1] + 1.4, d[2]], pushK(f, S(57), 0.0018, 0.0035, 30), { fov: 40 }); };

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[11.8, 0.5], [29.2, 0.7], [35.4, 0.5], [41.6, 0.4]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const headFocus = (f: number): V3 => { const p = headPos(f); return [p[0], p[1] + 2.2, p[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 0 },                       // hook wide readable
  { f: S(6), cInf: 6 },
  { f: S(9), cInf: 10, focus: headFocus },
  { f: S(12), cInf: 8 },
  { f: S(18), cInf: 12 },
  { f: S(21), cInf: 12, focus: (f) => { const e = engineerPos(); return [e[0], e[1] + 2, e[2]]; } },
  { f: S(24), cInf: 6 },                   // diagrams
  { f: S(30), cInf: 0 },                   // cross-section
  { f: S(33), cInf: 10, focus: headFocus },
  { f: S(39), cInf: 8, focus: headFocus },
  { f: S(42), cInf: 0 },
  { f: S(48), cInf: 0 },                   // aerial
  { f: S(51), cInf: 8 },
  { f: S(57), cInf: 12, focus: (f) => { const d = driverPos(T(f)); return [d[0], d[1] + 1.6, d[2]]; } },
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
