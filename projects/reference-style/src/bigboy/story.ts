// Train That Bends (Union Pacific Big Boy 4-8-8-4) — story timeline, physics
// and camera grammar. Fork pattern from ../panama/story.ts + ../boat/story.ts.
// Reference spec: spacious muted warm scene, bean characters INSIDE the scene,
// continuous gliding camera, new angle every ~3 s, complete motion every
// frame, no logo/watermark, no game HUD. Tau = voice time in seconds
// (narration 155 words, estimated timings until Kokoro voice + words.json).
// Every state function is a pure function of tau so any frame renders alone.
//
// Track geometry: a gentle S-curve. trackPoint(s) gives the centreline at arc
// distance s; the front engine group and the rear engine+boiler group are
// oriented from tangents at DIFFERENT s values, so the locomotive visibly
// bends (front engine pivots under the boiler) exactly as the real one does.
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

// ---------------- track spline ----------------
/** centreline: x = 26*sin(s/46), z = -s, gentle Wasatch grade rising to -z */
export const trackPoint = (s: number): V3 =>
  [26 * Math.sin(s / 46), Math.max(0, (s - 40) * 0.045), -s];
/** yaw for a group whose local forward is -Z, from the tangent at s */
export const trackYaw = (s: number) => {
  const a = trackPoint(s - 1.5), b = trackPoint(s + 1.5);
  return Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
};
/** local offset (right, up, back) -> world, for anchors on the moving loco */
export const locoLocal = (s: number, right: number, up: number, back: number): V3 => {
  const p = trackPoint(s), yaw = trackYaw(s);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw); // forward (-Z local)
  const rx = Math.cos(yaw), rz = -Math.sin(yaw); // right (+X local)
  return [p[0] + rx * right - fx * back, p[1] + up, p[2] + rz * right - fz * back];
};

// ---------------- story physics ----------------
/** locomotive centre arc distance: rolls through curves, pauses for the
 *  scale / house / chalk beats, then hauls away golden. */
export const locoS = (tau: number) => track([
  [0, 6], [9, 34], [12, 44], [15, 52], [18, 58], [21, 66], [27, 78],
  [33, 92], [42, 112], [45, 118], [48, 122], [51, 124], [54, 132],
  [57, 146], [60, 164], [62, 178],
], tau);
/** speed factor 0..1 (wheel/rod/steam rate), from locoS slope */
export const speedK = (tau: number) =>
  Math.min(1, Math.abs(locoS(tau + 0.25) - locoS(tau - 0.25)) / 3.2);
/** bend angle between front engine and boiler (radians, signed) */
export const bendAngle = (tau: number) => {
  const s = locoS(tau);
  let d = trackYaw(s + 9) - trackYaw(s - 6);
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
/** ghost rigid frame jam amount 18-24 s */
export const jamK = (tau: number) =>
  smooth((tau - 18.5) / 1.2) * (1 - smooth((tau - 23.4) / 1.2));
/** chalk writing progress 48-51 s */
export const chalkK = (tau: number) => smooth((tau - 48.4) / 2.2);
/** ground squash comedy on the scale beat 12-15 s */
export const squashK = (tau: number) =>
  smooth((tau - 12.4) / 0.8) * (1 - smooth((tau - 14.6) / 0.8));

// anchors (cast.ts stages acting around these)
export const engineerPos = (tau: number): V3 => locoLocal(locoS(tau), 2.6, 3.4, 10.5);
export const firemanPos = (tau: number): V3 => locoLocal(locoS(tau), -2.6, 3.4, 12);
export const workerPos = (tau: number): V3 =>
  tau >= 46 && tau < 53
    ? locoLocal(locoS(tau), 3.4, 0.6, -13.5) // on a crate by the smokebox, chalk in hand
    : locoLocal(locoS(tau), 7.5, 0, -6); // trackside
export const officerPos = (tau: number): V3 => locoLocal(locoS(tau), 8.5, 0, 2);
export const crowdPos = (tau: number): V3[] => [
  locoLocal(locoS(tau), 10, 0, -14), locoLocal(locoS(tau), 11, 0, -8),
  locoLocal(locoS(tau), -10, 0, -10), locoLocal(locoS(tau), -11, 0, -2),
];

export type BigBoyState = {
  tau: number; s: number; speed: number; bend: number;
  jam: number; chalk: number; squash: number;
};
export const bigboyState = (id: number, t: number): BigBoyState => {
  const tau = SHOTS[id - 1].tau(t);
  return {
    tau, s: locoS(tau), speed: speedK(tau), bend: bendAngle(tau),
    jam: jamK(tau), chalk: chalkK(tau), squash: squashK(tau),
  };
};

// ---------------- shots (21, script beats, ~3 s each) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "hinge" | "mountain" | "tons" | "scale" | "house" |
  "jam" | "xray" | "pivot" | "wheels" | "numbers" | "hero" | "chalk" |
  "workshop" | "freight" | "modern" | "snake" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
export const SHOTS: ShotDef[] = [
  { id: 1, a: S(0), b: S(3), light: "day", mode: "hook", tau: (t) => t },
  { id: 2, a: S(3), b: S(6), light: "day", mode: "hinge", tau: (t) => t },
  { id: 3, a: S(6), b: S(9), light: "day", mode: "mountain", tau: (t) => t },
  { id: 4, a: S(9), b: S(12), light: "day", mode: "tons", tau: (t) => t },
  { id: 5, a: S(12), b: S(15), light: "day", mode: "scale", tau: (t) => t },
  { id: 6, a: S(15), b: S(18), light: "day", mode: "house", tau: (t) => t },
  { id: 7, a: S(18), b: S(21), light: "day", mode: "jam", tau: (t) => t },
  { id: 8, a: S(21), b: S(24), light: "day", mode: "jam", tau: (t) => t },
  { id: 9, a: S(24), b: S(27), light: "day", mode: "xray", tau: (t) => t },
  { id: 10, a: S(27), b: S(30), light: "day", mode: "pivot", tau: (t) => t },
  { id: 11, a: S(30), b: S(33), light: "day", mode: "wheels", tau: (t) => t },
  { id: 12, a: S(33), b: S(36), light: "day", mode: "wheels", tau: (t) => t },
  { id: 13, a: S(36), b: S(39), light: "day", mode: "wheels", tau: (t) => t },
  { id: 14, a: S(39), b: S(42), light: "day", mode: "wheels", tau: (t) => t },
  { id: 15, a: S(42), b: S(45), light: "day", mode: "numbers", tau: (t) => t },
  { id: 16, a: S(45), b: S(48), light: "day", mode: "hero", tau: (t) => t },
  { id: 17, a: S(48), b: S(51), light: "day", mode: "chalk", tau: (t) => t },
  { id: 18, a: S(51), b: S(54), light: "day", mode: "workshop", tau: (t) => t },
  { id: 19, a: S(54), b: S(57), light: "golden", mode: "freight", tau: (t) => t },
  { id: 20, a: S(57), b: S(60), light: "golden", mode: "modern", tau: (t) => t },
  { id: 21, a: S(60), b: TOTAL, light: "golden", mode: "snake", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 9: 8, 10: 8 };
export const FLASH_AT = -100;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera (grammar copied from panama story.ts) ----------------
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
/** camera offset in loco space: right / up / back from a point on the loco */
const at = (tau: number, right: number, up: number, back: number, lookRight: number, lookUp: number, lookBack: number) => ({
  pos: locoLocal(locoS(tau), right, up, back),
  look: locoLocal(locoS(tau), lookRight, lookUp, lookBack),
});

// 1 hook: low tracking on the curve, whole bending loco in frame
const C1 = (f: number) => { const t = T(f); const c = at(t, 17, 3.2, -16, 0, 2.6, 2);
  return dolly(c.pos, c.look, pushK(f, 0, 0.0022), { fov: 44 }); };
// 2 hinge ECU: front engine pivoting under the boiler, glow ring in world
const C2 = (f: number) => { const t = T(f); const c = at(t, 8.5, 2.0, -7, 0, 1.6, -3);
  return dolly(c.pos, c.look, pushK(f, S(3), 0.0026, 0.005, 30), { fov: 40, roll: 0.02 }); };
// 3 aerial Wasatch: long freight on the grade, helpers behind
const C3 = (f: number) => { const t = T(f); const c = at(t, 42, 34, 30, 0, 2, 10);
  return dolly(c.pos, c.look, pushK(f, S(6), 0.0016), { fov: 44 }); };
// 4 wagons counting past, one loco hauling alone
const C4 = (f: number) => { const t = T(f); const u = glide((f - S(9)) / S(3));
  const c = at(t, 20, 7, 34 - u * 44, 0, 2.4, 16 - u * 30);
  return { pos: c.pos, look: c.look, fov: 42, roll: 0 }; };
// 5 scale: low and large, ground squash comedy
const C5 = (f: number) => { const t = T(f); const c = at(t, 15, 2.2, -10, 0, 2.8, 2);
  return dolly(c.pos, c.look, pushK(f, S(12), 0.0024, 0.0045, 30), { fov: 42, roll: -0.02 }); };
// 6 house comparison side view
const C6 = (f: number) => { const t = T(f); const c = at(t, 26, 5.5, 0, 0, 2.6, 0);
  return dolly(c.pos, c.look, pushK(f, S(15), 0.0018), { fov: 42 }); };
// 7 ghost rigid frame jams on the curve
const C7 = (f: number) => { const t = T(f); const c = at(t, 19, 6, -18, 0, 2.2, 0);
  return dolly(c.pos, c.look, pushK(f, S(18), 0.002), { fov: 44, roll: 0.03 }); };
// 8 rail bending, engineer sweat close
const C8 = (f: number) => { const t = T(f); const c = at(t, 9, 3.4, 4, 0, 1.4, -2);
  return dolly(c.pos, c.look, pushK(f, S(21), 0.0024), { fov: 40 }); };
// 9 x-ray: two glowing engine units under one boiler, side view
const C9 = (f: number) => { const t = T(f); const c = at(t, 24, 4.5, 0, 0, 2.4, 0);
  return dolly(c.pos, c.look, pushK(f, S(24), 0.0018), { fov: 42 }); };
// 10 top-down pivot diagram
const C10 = (f: number) => { const t = T(f); const c = at(t, 2, 42, 4, 0, 0, 0);
  return dolly(c.pos, c.look, pushK(f, S(27), 0.0016), { fov: 44 }); };
// 11 rear engine + cab tracking, firebox glow
const C11 = (f: number) => { const t = T(f); const c = at(t, 13, 3.6, 16, 0, 2.6, 8);
  return dolly(c.pos, c.look, pushK(f, S(30), 0.0022), { fov: 42, roll: -0.02 }); };
// 12 pilot truck close-up entering the curve
const C12 = (f: number) => { const t = T(f); const c = at(t, 7, 1.4, -19, 0, 1.1, -13);
  return dolly(c.pos, c.look, pushK(f, S(33), 0.0026), { fov: 40 }); };
// 13 drivers + rods motion, steam, ground shake (kick)
const C13 = (f: number) => { const t = T(f); const c = at(t, 8, 1.6, 2, 0, 1.3, -2);
  return dolly(c.pos, c.look, pushK(f, S(36), 0.0024), { fov: 40, roll: 0.015 }); };
// 14 trailing truck + firebox, fireman beat
const C14 = (f: number) => { const t = T(f); const c = at(t, -11, 3.2, 18, 0, 2.4, 10);
  return dolly(c.pos, c.look, pushK(f, S(39), 0.0022), { fov: 42 }); };
// 15 4-8-8-4 numbers reveal, slow side glide
const C15 = (f: number) => { const t = T(f); const u = glide((f - S(42)) / S(3));
  const c = at(t, 21, 4.2, -12 + u * 24, 0, 2.2, -8 + u * 18);
  return { pos: c.pos, look: c.look, fov: 42, roll: 0 }; };
// 16 hero: other locos small in silhouette, Big Boy centre
const C16 = (f: number) => { const t = T(f); const c = at(t, 18, 5, -22, 0, 3, 0);
  return dolly(c.pos, c.look, pushK(f, S(45), 0.002), { fov: 44 }); };
// 17 chalk on the smokebox
const C17 = (f: number) => { const t = T(f); const c = at(t, 8, 3.4, -21, 1.2, 3.2, -13);
  return dolly(c.pos, c.look, pushK(f, S(48), 0.0024, 0.004, 30), { fov: 40 }); };
// 18 workshop: Big Boys rolling out one by one
const C18 = (f: number) => { const t = T(f); const c = at(t, 24, 8, -26, 0, 3, 4);
  return dolly(c.pos, c.look, pushK(f, S(51), 0.0018), { fov: 44 }); };
// 19 golden freight climbing the Wasatch
const C19 = (f: number) => { const t = T(f); const c = at(t, 34, 13, -30, 0, 3, 8);
  return dolly(c.pos, c.look, pushK(f, S(54), 0.0016), { fov: 44 }); };
// 20 modern excursion, crowd waving, bend echo
const C20 = (f: number) => { const t = T(f); const c = at(t, 16, 3.4, -18, 0, 2.8, 0);
  return dolly(c.pos, c.look, pushK(f, S(57), 0.002), { fov: 44, roll: -0.02 }); };
// 21 aerial S-curve steel snake payoff + loop
const C21 = (f: number) => { const t = T(f); const u = glide((f - S(60)) / S(2));
  const c = at(t, 26 + u * 22, 30 + u * 26, 18 + u * 20, 0, 1, 14);
  return { pos: c.pos, look: c.look, fov: 44, roll: 0 }; };

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: C1 }], 2: [{ f: S(3), s: C2 }], 3: [{ f: S(6), s: C3 }],
  4: [{ f: S(9), s: C4 }], 5: [{ f: S(12), s: C5 }], 6: [{ f: S(15), s: C6 }],
  7: [{ f: S(18), s: C7 }], 8: [{ f: S(21), s: C8 }], 9: [{ f: S(24), s: C9 }],
  10: [{ f: S(27), s: C10 }], 11: [{ f: S(30), s: C11 }], 12: [{ f: S(33), s: C12 }],
  13: [{ f: S(36), s: C13 }], 14: [{ f: S(39), s: C14 }], 15: [{ f: S(42), s: C15 }],
  16: [{ f: S(45), s: C16 }], 17: [{ f: S(48), s: C17 }], 18: [{ f: S(51), s: C18 }],
  19: [{ f: S(54), s: C19 }], 20: [{ f: S(57), s: C20 }], 21: [{ f: S(60), s: C21 }],
};

const KICKS: [number, number][] = [[19.2, 0.9], [22.4, 0.7], [37.5, 0.5], [49.8, 0.6]];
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
const locoFocus = (f: number): V3 => locoLocal(locoS(T(f)), 0, 2.6, 0);
export const DOF: Dof[] = [
  { f: 0, cInf: 8, focus: locoFocus },        // hook
  { f: S(3), cInf: 14 },                      // hinge ECU
  { f: S(6), cInf: 0 },                       // aerial / tons readable
  { f: S(12), cInf: 10, focus: locoFocus },   // scale
  { f: S(15), cInf: 0 },                      // house / jam wides
  { f: S(24), cInf: 8 },                      // x-ray / pivot diagram
  { f: S(30), cInf: 12 },                     // wheel close-ups
  { f: S(42), cInf: 0 },                      // numbers / hero readable
  { f: S(48), cInf: 12, focus: (f) => workerPos(T(f)) }, // chalk
  { f: S(51), cInf: 0 },                      // workshop / golden wides
  { f: S(57), cInf: 10, focus: locoFocus },   // modern payoff
  { f: S(60), cInf: 0 },                      // snake crane-out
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
