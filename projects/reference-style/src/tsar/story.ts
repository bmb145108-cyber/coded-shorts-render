// Tsar Tank (Giant Wheel Tank) — story timeline, physics, camera grammar.
// Fork-adapted from ../ddtank/story.ts (helpers + camera grammar copied).
// Beats from workers/tsar-tank-script.md: 159-word narration, ~62 s, 22 shots.
// Muted warm palette, bean characters inside scene, continuous glide, new
// angle every ~3 s, complete motion, no logo/watermark, no game HUD.
// Tau = story seconds; pure functions of tau so any frame renders standalone.
//
// Layout (metres, stylised): forest clearing, ground y=0, tank faces -z.
// Two spoked wheels Ø9 m, centres x=±6, hull hung between them (12 m wide),
// tail frame to +z ending in the tiny Ø1.5 m rear roller at z≈+10.
// Workshop flashback diorama at WORKSHOP_C (+x). Trench fantasy at z=-20.
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export const D0 = 0;
export const WORKSHOP_C: V3 = [52, 0, 4];
export const WHEEL_R = 4.5;
export const ROLLER_R = 0.75;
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

// ---------------- story physics ----------------
/** tank centre z: hook still, trench fantasy roll, speed fantasy dash,
 *  real test crawl then stuck for good, rust/scrap in place, loop echo.
 *  Flashback/diagram shots keep position (diorama is separate). */
export const tankZ = (tau: number) =>
  track([[0, 6], [6, 6], [9, 4], [15, 2], [18, -8], [21, -2], [27, 2],
    [30, -16], [33, 4], [36, 4], [39, 0], [42, -1.2], [45, -1.4],
    [57, -1.4], [60, 6], [62, 6]], tau);
/** wheel spin (radians): rolling from travel + furious spin while stuck
 *  (42-48 s wheels churn, machine goes nowhere — the comedy beat) */
export const wheelSpin = (tau: number) => {
  const roll = (6 - tankZ(tau)) / WHEEL_R;
  const churn = track([[0, 0], [42, 0], [45, 5.5], [48, 8.5], [51, 8.5], [62, 8.5]], tau);
  const hookCreep = 0.12 * smooth(tau / 3);
  return roll + churn + hookCreep;
};
/** rear roller sink 0..1: preview at 3-6 s (payoff first), reset for the
 *  story, real sink 39-42 s, stays buried through rust + loop echo */
export const sinkK = (tau: number) =>
  track([[0, 0], [3.4, 0], [5.2, 1], [6, 1], [6.8, 0], [39, 0],
    [41.4, 1], [57, 1], [58, 0.85], [62, 0.85]], tau);
/** engine strain 0..1: idle rumble, speed fantasy, stuck roar, then dead */
export const engineK = (tau: number) =>
  track([[0, 0.25], [24, 0.3], [27, 0.85], [30, 1], [33, 0.35], [39, 0.6],
    [42, 1], [48, 1], [49.5, 0.15], [51, 0], [62, 0]], tau);
/** hull shudder while engines strain against the buried roller */
export const shudderK = (tau: number) =>
  track([[0, 0], [41.5, 0], [43, 1], [48, 1], [49.5, 0], [62, 0]], tau);
/** fantasy glow 0..1: trench + speed dream beats (designer's hope) */
export const dreamK = (tau: number) =>
  track([[0, 0], [15, 0], [16, 1], [20, 1], [21, 0], [27, 0], [28, 1],
    [32, 1], [33, 0], [62, 0]], tau);
/** cancellation stamp slam 48-51 s */
export const stampK = (tau: number) => smooth((tau - 48.6) / 0.5);
/** rust + seasons time-lapse 51-57 s (0 fresh -> 1 rusted, snow/leaves) */
export const rustK = (tau: number) => smooth((tau - 51) / 4.5);
/** scrap cutting 54-57 s: spoke sawn through and falls */
export const scrapK = (tau: number) => smooth((tau - 54.6) / 2.2);
/** workshop drawing: wheel sketch circle closes 9-12 s */
export const sketchK = (tau: number) => smooth((tau - 9.6) / 2);

export const tankPos = (tau: number): V3 => [0, 0, tankZ(tau)];
/** engineer anchor: tiny under the wheel, beside roller for scale gag,
 *  workshop flashback, pushing during stuck, waving at subscribe */
export const engineerPos = (tau: number): V3 => {
  const z = tankZ(tau);
  if (tau >= 9 && tau < 12) return [WORKSHOP_C[0] - 2.6, 0.4, WORKSHOP_C[2] + 1.5];
  if (tau >= 48 && tau < 51) return [WORKSHOP_C[0] - 2.6, 0.4, WORKSHOP_C[2] + 1.5];
  if (tau >= 33 && tau < 39) return [3.4, 0, z + 10.6]; // beside tiny roller
  if (tau >= 42 && tau < 48) return [-7.6, 0, z + 4.5]; // straining by wheel
  if (tau >= 54 && tau < 57) return [8.2, 0, z - 2]; // watching scrap
  return [-3.2, 0, z - 5.6]; // hook: small under the giant wheel
};
/** mechanic anchor: engines amidships, hat held in speed fantasy */
export const mechanicPos = (tau: number): V3 => [2.2, 4.35, tankZ(tau) + 1.2];
/** officers line: test-day commission, watching from the clearing edge */
export const officerPos = (i: number): V3 => [-11 + i * 3.4, 0, -13.5 + (i % 2) * 1.2];

export type TsarState = {
  tau: number; tank: V3; spin: number; sink: number; engine: number;
  shudder: number; dream: number; stamp: number; rust: number;
  scrap: number; sketch: number;
};
export const tsarState = (id: number, t: number): TsarState => {
  const tau = SHOTS[id - 1].tau(t);
  return {
    tau, tank: tankPos(tau), spin: wheelSpin(tau), sink: sinkK(tau),
    engine: engineK(tau), shudder: shudderK(tau), dream: dreamK(tau),
    stamp: stampK(tau), rust: rustK(tau), scrap: scrapK(tau), sketch: sketchK(tau),
  };
};

// ---------------- shots (22, ~3 s each, timed to the script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "stuck" | "reveal" | "workshop" | "wheel" |
  "trench" | "hull" | "engine" | "speed" | "roller" | "test" | "sink" |
  "spin" | "strain" | "cancel" | "rust" | "scrap" | "loop" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
export const SHOTS: ShotDef[] = [
  { id: 1, a: S(0), b: S(3), light: "golden", mode: "hook", tau: (t) => t },
  { id: 2, a: S(3), b: S(6), light: "day", mode: "stuck", tau: (t) => t },
  { id: 3, a: S(6), b: S(9), light: "golden", mode: "reveal", tau: (t) => t },
  { id: 4, a: S(9), b: S(12), light: "day", mode: "workshop", tau: (t) => t },
  { id: 5, a: S(12), b: S(15), light: "day", mode: "wheel", tau: (t) => t },
  { id: 6, a: S(15), b: S(18), light: "golden", mode: "trench", tau: (t) => t },
  { id: 7, a: S(18), b: S(21), light: "day", mode: "hull", tau: (t) => t },
  { id: 8, a: S(21), b: S(24), light: "day", mode: "hull", tau: (t) => t },
  { id: 9, a: S(24), b: S(27), light: "day", mode: "engine", tau: (t) => t },
  { id: 10, a: S(27), b: S(30), light: "golden", mode: "speed", tau: (t) => t },
  { id: 11, a: S(30), b: S(33), light: "day", mode: "roller", tau: (t) => t },
  { id: 12, a: S(33), b: S(36), light: "day", mode: "roller", tau: (t) => t },
  { id: 13, a: S(36), b: S(39), light: "golden", mode: "test", tau: (t) => t },
  { id: 14, a: S(39), b: S(42), light: "day", mode: "sink", tau: (t) => t },
  { id: 15, a: S(42), b: S(45), light: "day", mode: "spin", tau: (t) => t },
  { id: 16, a: S(45), b: S(48), light: "day", mode: "strain", tau: (t) => t },
  { id: 17, a: S(48), b: S(51), light: "day", mode: "cancel", tau: (t) => t },
  { id: 18, a: S(51), b: S(54), light: "golden", mode: "rust", tau: (t) => t },
  { id: 19, a: S(54), b: S(57), light: "day", mode: "scrap", tau: (t) => t },
  { id: 20, a: S(57), b: S(60), light: "golden", mode: "loop", tau: (t) => t },
  { id: 21, a: S(60), b: S(61), light: "golden", mode: "loop", tau: (t) => t },
  { id: 22, a: S(61), b: TOTAL, light: "golden", mode: "loop", tau: (t) => t },
];
/** crossfade into/out of the workshop diorama */
export const XFADE: Record<number, number> = { 4: 8, 5: 8, 17: 8, 18: 8 };
export const FLASH_AT = -100; // no flash in this story (Panama parity)

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera (grammar copied from ddtank/story.ts) ----------------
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

// framings: machine is huge (9 m wheels, 18 m long) — camera stays low and
// wide enough for scale gags; engineer tiny against wheel, normal vs roller.
// 1 hook: ground level, wheels fill frame, engineer small beneath
const C1 = (f: number) => { const z = tankZ(T(f));
  return dolly([-9.5, 1.1, z - 17], [-1, 4.6, z], pushK(f, 0, 0.0024, 0.005, 30), { fov: 46 }); };
// 2 stuck preview: buried roller + shocked engineer close
const C2 = (f: number) => { const z = tankZ(T(f));
  return dolly([6.5, 1.6, z + 16.5], [0.5, 1.0, z + 10], pushK(f, S(3), 0.0026, 0.005, 26), { fov: 42, roll: 0.02 }); };
// 3 wide reveal orbit: whole machine in the clearing, morning light
const C3 = (f: number) => { const z = tankZ(T(f)), u = glide((f - S(6)) / S(3));
  const a = 0.65 + u * 0.55;
  return { pos: [Math.sin(a) * 27, 8 + u * 3, z - Math.cos(a) * 27] as V3, look: [0, 4.2, z + 2] as V3, fov: 44, roll: 0 }; };
// 4 workshop flashback: drawing board, tracks crossed out, wheel sketch
const C4 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx + 7.5, 3.6, cz - 11], [cx - 1.5, 2.2, cz + 1], pushK(f, S(9), 0.0022), { fov: 42 }); };
// 5 camera climbs the wheel, spokes sweeping past, engineer on ladder scale
const C5 = (f: number) => { const z = tankZ(T(f)), u = glide((f - S(12)) / S(3));
  return { pos: [-13.5, 1.2 + u * 8.5, z - 9 + u * 3] as V3, look: [-6, 1.5 + u * 6.5, z] as V3, fov: 44, roll: -0.02 }; };
// 6 trench fantasy: wheel rolls over trench + wire, low side tracking
const C6 = (f: number) => { const z = tankZ(T(f));
  return dolly([-16, 3.2, z - 6], [-2, 3.4, z + 1], pushK(f, S(15), 0.0018), { fov: 44 }); };
// 7 front symmetrical: hull hung between wheels, pull back
const C7 = (f: number) => { const z = tankZ(T(f)), u = glide((f - S(18)) / S(3));
  return { pos: [0, 4.6 + u * 1.5, z - 19 - u * 7] as V3, look: [0, 4.8, z] as V3, fov: 44, roll: 0 }; };
// 8 under-hull glide: deep rut in mud, engineer pats the hull proud
const C8 = (f: number) => { const z = tankZ(T(f));
  return dolly([8.5, 1.3, z - 12], [0, 3.2, z + 2], pushK(f, S(21), 0.002), { fov: 44, roll: 0.02 }); };
// 9 engines close: twin Maybachs shaking, exhaust, mechanic thumbs-up
const C9 = (f: number) => { const z = tankZ(T(f));
  return dolly([7.5, 6.2, z - 8.5], [1.2, 5.2, z + 1], pushK(f, S(24), 0.0024), { fov: 42 }); };
// 10 speed fantasy: clearing streaks past, hat held on
const C10 = (f: number) => { const z = tankZ(T(f));
  return dolly([-15, 4.5, z - 13], [0, 4.4, z + 2], pushK(f, S(27), 0.0016), { fov: 46, roll: -0.03 }); };
// 11 mood shift: camera drifts aft, tiny roller revealed at tail end
const C11 = (f: number) => { const z = tankZ(T(f)), u = glide((f - S(30)) / S(3));
  return { pos: [13 - u * 5, 5.5 - u * 2.5, z - 8 + u * 17] as V3, look: [0, 2.2, z + 6 + u * 4] as V3, fov: 44, roll: 0 }; };
// 12 size comparison: giant wheel + tiny roller + engineer in one frame
const C12 = (f: number) => { const z = tankZ(T(f));
  return dolly([17, 3.4, z + 13], [0, 3.6, z + 4], pushK(f, S(33), 0.0018), { fov: 46 }); };
// 13 test day: officers line, ribbon, machine starts forward
const C13 = (f: number) => { const z = tankZ(T(f));
  return dolly([-15, 4.2, z - 16], [-1, 4.0, z + 2], pushK(f, S(36), 0.0018), { fov: 44 }); };
// 14 slow-motion sink close: roller buries, mud heaves up
const C14 = (f: number) => { const z = tankZ(T(f));
  return dolly([5.8, 1.5, z + 16], [0, 0.7, z + 10], pushK(f, S(39), 0.0022, 0.004, 30), { fov: 42, roll: 0.02 }); };
// 15 wheels churn, mud flies, machine stays put
const C15 = (f: number) => { const z = tankZ(T(f));
  return dolly([-14.5, 2.6, z - 10], [-3, 3.6, z + 1], pushK(f, S(42), 0.0018), { fov: 44, roll: -0.03 }); };
// 16 strain: hull shudders, smoke thickens, officers hold heads
const C16 = (f: number) => { const z = tankZ(T(f));
  return dolly([13, 5.2, z - 14], [0, 4.6, z + 2], pushK(f, S(45), 0.002), { fov: 44 }); };
// 17 cancellation stamp on the drawing, workshop light dies
const C17 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx + 5.5, 3.2, cz - 9], [cx - 1.2, 2.1, cz + 1], pushK(f, S(48), 0.0024, 0.005, 24), { fov: 42 }); };
// 18 time-lapse wide: seasons turn, rust spreads, trees grow round her
const C18 = (f: number) => { const z = tankZ(T(f)), u = glide((f - S(51)) / S(3));
  const a = -0.7 + u * 0.8;
  return { pos: [Math.sin(a) * 29, 9 + u * 4, z - Math.cos(a) * 29] as V3, look: [0, 4.2, z + 2] as V3, fov: 44, roll: 0 }; };
// 19 scrap: saw bites a spoke, it falls, clearing empties
const C19 = (f: number) => { const z = tankZ(T(f));
  return dolly([14, 3.8, z - 11], [4, 3.8, z], pushK(f, S(54), 0.002), { fov: 44 }); };
// 20 loop echo: hook framing again, buried roller now understood
const C20 = (f: number) => { const z = tankZ(T(f));
  return dolly([-9.5, 1.3, z - 17], [-1, 4.4, z], pushK(f, S(57), 0.002), { fov: 46 }); };
// 21/22 subscribe: engineer wave, gentle crane out, roller in mud behind
const C21 = (f: number) => { const z = tankZ(T(f)), u = glide((f - S(60)) / S(2));
  return { pos: [-8 - u * 8, 2.2 + u * 6, z - 14 - u * 10] as V3,
    look: [-1, 3.6, z + 2] as V3, fov: 44, roll: 0 }; };

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: C1 }], 2: [{ f: S(3), s: C2 }], 3: [{ f: S(6), s: C3 }],
  4: [{ f: S(9), s: C4 }], 5: [{ f: S(12), s: C5 }], 6: [{ f: S(15), s: C6 }],
  7: [{ f: S(18), s: C7 }], 8: [{ f: S(21), s: C8 }], 9: [{ f: S(24), s: C9 }],
  10: [{ f: S(27), s: C10 }], 11: [{ f: S(30), s: C11 }], 12: [{ f: S(33), s: C12 }],
  13: [{ f: S(36), s: C13 }], 14: [{ f: S(39), s: C14 }], 15: [{ f: S(42), s: C15 }],
  16: [{ f: S(45), s: C16 }], 17: [{ f: S(48), s: C17 }], 18: [{ f: S(51), s: C18 }],
  19: [{ f: S(54), s: C19 }], 20: [{ f: S(57), s: C20 }], 21: [{ f: S(60), s: C21 }],
  22: [{ f: S(61), s: C21 }],
};

// impact kicks: roller sink thud, stamp slam, spoke fall (bridge grammar)
const KICKS: [number, number][] = [[5.0, 0.7], [41.2, 1.0], [48.9, 0.9], [56.2, 0.8]];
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

// ---------------- lens (halka DOF, reference spec v2) ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const engineerEyes = (f: number): V3 => { const e = engineerPos(T(f)); return [e[0], e[1] + 2.0, e[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: engineerEyes },
  { f: S(3), cInf: 12 },
  { f: S(6), cInf: 0 },
  { f: S(9), cInf: 12, focus: engineerEyes },
  { f: S(12), cInf: 10 },
  { f: S(15), cInf: 8 },
  { f: S(18), cInf: 6 },
  { f: S(21), cInf: 10 },
  { f: S(24), cInf: 12 },
  { f: S(27), cInf: 8 },
  { f: S(30), cInf: 10 },
  { f: S(33), cInf: 8 },
  { f: S(36), cInf: 6 },
  { f: S(39), cInf: 14 },
  { f: S(42), cInf: 10 },
  { f: S(45), cInf: 10 },
  { f: S(48), cInf: 12, focus: engineerEyes },
  { f: S(51), cInf: 0 },
  { f: S(54), cInf: 10 },
  { f: S(57), cInf: 10, focus: engineerEyes },
  { f: S(60), cInf: 0 },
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
