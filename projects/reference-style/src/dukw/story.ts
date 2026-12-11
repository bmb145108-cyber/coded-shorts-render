// DUKW "Truck Became Boat" — story timeline, physics and camera grammar.
// Fork-adapted from ../ddtank/story.ts (helpers + camera grammar copied).
// Beats from workers/dukw-script.md: 155-word narration, ~62 s, 21 shots.
// Reference spec: muted warm palette, bean characters inside the scene,
// continuous gliding camera, new angle every ~3 s, complete motion every
// frame, no logo/watermark, no game HUD. Tau = story seconds; every state
// function is a pure function of tau so any frame renders standalone.
//
// World layout (metres, stylised): sea surface y=0, shore toward -z (sand
// from z=-52 rising to a bluff), LCT astern at z=+44 ramp toward -z. Hero
// DUKW swims -z. Workshop/designer/calendar/reject diorama at WORKSHOP_C
// (+x), hull cross-section diorama at XRAY_C (-x), factory line at
// FACTORY_C (+x, -z). Storm boat floats off the hero's port side.
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export const D0 = 0; // sea level (build.ts parity export)
export const SHORE_Z = -52;
export const WORKSHOP_C: V3 = [46, 0, 6];
export const XRAY_C: V3 = [-46, 2, -4];
export const FACTORY_C: V3 = [52, 0, -52];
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
/** hero DUKW centre z: down the ramp, swim, beach run (15-18 s), back to
 *  sea for lever/propeller, storm rescue, Normandy run-in, beach exit,
 *  loop echo down the ramp again. Diorama shots hold position. */
export const dukwZ = (tau: number) =>
  track([[0, 27], [3, 15], [9, 1], [15, -9], [15.15, -46], [18, -60],
    [18.15, -12], [27, -20], [33, -24], [36, -29], [39, -33],
    [42, -20], [45, -34], [48, -50], [51, -56], [54, -60], [57, -66],
    [60, -72], [60.15, 24], [62, 13]], tau);
export const dukwX = (tau: number) =>
  track([[0, 0], [15, 0], [18, 2], [18.15, 0], [33, 0], [36, -3.5],
    [39, -4], [42, 0], [62, 0]], tau);
/** hull base height: floating with wheels awash, up the sand on land beats */
export const dukwY = (tau: number) =>
  track([[0, 1.7], [2.2, -0.55], [15, -0.55], [15.15, 0.5], [18, 1.5],
    [18.15, -0.55], [45, -0.55], [48, 0.3], [51, 1.0], [54, 1.2],
    [57, 1.7], [60, 2.6], [60.15, 1.7], [62, 0.2]], tau);
/** sea state 0..1: gentle swim, storm peak 33-39 s, golden calm payoff */
export const seaAmp = (tau: number) =>
  track([[0, 0.35], [9, 0.4], [21, 0.45], [27, 0.5], [33, 0.85],
    [36, 1], [39, 0.8], [42, 0.45], [48, 0.35], [54, 0.25], [62, 0.35]], tau);
/** propeller drive 0..1: swimming only, lever shift spins it up 18-21 s */
export const propK = (tau: number) =>
  track([[0, 0.3], [2, 1], [15, 1], [15.15, 0], [18, 0], [19.5, 0.25],
    [21, 1], [45, 1], [47.5, 0.3], [49, 0], [60, 0], [60.15, 0.4], [62, 1]], tau);
/** wheel drive 0..1: land beats + beach exit (wheels churn in water too) */
export const wheelK = (tau: number) =>
  track([[0, 0.6], [3, 0.35], [15, 0.35], [15.15, 1], [18, 1],
    [18.15, 0.3], [45, 0.3], [47.5, 1], [60, 1], [60.15, 0.6], [62, 0.5]], tau);
/** cab lever pull 0..1 (18-21 s comedy clunk, resets after) */
export const leverK = (tau: number) =>
  track([[0, 0], [18.6, 0], [19.4, 1], [20.2, 0.85], [21, 1], [62, 1]], tau);
/** rudder yaw: lazy S-turns while swimming, hard over in the storm */
export const rudderYaw = (tau: number) =>
  track([[0, 0], [6, 0.3], [9, -0.25], [21, 0], [24, 0.45], [27, -0.3],
    [33, 0.5], [36, -0.55], [39, 0.2], [45, 0], [62, 0]], tau);
/** workshop hull assembly 0..1: steel plates close around the truck */
export const hullK = (tau: number) =>
  track([[0, 0.15], [9.4, 0.15], [12, 0.75], [15, 1], [27, 1],
    [28.5, 0.4], [30, 1], [62, 1]], tau);
/** calendar flip progress 27-30 s (42 days fly past) */
export const calendarK = (tau: number) => smooth((tau - 27.2) / 2.6);
/** red X stamp: slams on at rejection, cracks/fades after the rescue */
export const stampK = (tau: number) =>
  track([[0, 0], [30.7, 0], [31.1, 1], [36.5, 1], [38.5, 0.25], [39.5, 0], [62, 0]], tau);
/** sailors climb aboard 36-39 s */
export const rescueK = (tau: number) => smooth((tau - 36.3) / 2.4);
/** Normandy fleet advance 39-48 s */
export const fleetK = (tau: number) => smooth((tau - 39) / 8);
/** factory line advance 48-51 s */
export const factoryK = (tau: number) => smooth((tau - 48) / 3);
/** cargo label pops 42-45 s */
export const labelK = (tau: number) => smooth((tau - 42.3) / 2.2);
/** crane/dock X marks 51-54 s */
export const noCraneK = (tau: number) => smooth((tau - 51.3) / 1.4);
/** LCT ramp: down for launch, stays down astern */
export const rampK = (tau: number) => smooth(tau / 1.2);

export const dukwPos = (tau: number): V3 => [dukwX(tau), dukwY(tau), dukwZ(tau)];
/** driver anchor: cab seat, head + shoulders above the coaming */
export const driverPos = (tau: number): V3 => {
  const [x, y, z] = dukwPos(tau);
  return [x - 0.62, y + 1.55, z - 1.55];
};
/** engineer: workshop beats, then the beach payoff beside the hero */
export const engineerPos = (tau: number): V3 =>
  tau < 48 ? [WORKSHOP_C[0] + 3.6, 0.4, WORKSHOP_C[2] + 2.6]
           : [dukwX(tau) + 3.8, 1.2, dukwZ(tau) + 3.4];
/** officer: rejection in the workshop, shocked at the rescue */
export const officerPos = (tau: number): V3 =>
  tau < 33 ? [WORKSHOP_C[0] - 4.2, 0.4, WORKSHOP_C[2] - 2.2]
           : [dukwX(tau) + 4.6, 0.2, dukwZ(tau) - 4.5];
/** yacht designer at his drawing board in the workshop diorama */
export const designerPos = (): V3 => [WORKSHOP_C[0] - 5.4, 0.4, WORKSHOP_C[2] + 3.8];
/** stranded boat centre (storm/rescue), sailors start here */
export const boatPos = (tau: number): V3 => [-11, Math.sin(tau * 1.9) * 0.35, -33];
export const sailorPos = (tau: number, i: number): V3 => {
  const k = rescueK(tau), [bx, by, bz] = boatPos(tau), [hx, hy, hz] = dukwPos(tau);
  const sx = bx + (i % 3 - 1) * 1.1, sz = bz + Math.floor(i / 3) * 1.4 - 0.7;
  const tx = hx + (i % 3 - 1) * 0.85, tz = hz + 1.6 + Math.floor(i / 3) * 1.1;
  const hop = Math.sin(Math.min(1, Math.max(0, k * 1.15 - i * 0.03)) * Math.PI) * 0.8;
  return [sx + (tx - sx) * k, (by + 1.1) + (hy + 1.75 - by - 1.1) * k + hop, sz + (tz - sz) * k];
};

export type DukwState = {
  tau: number; dukw: V3; sea: number; prop: number; wheel: number;
  lever: number; rudder: number; hull: number; calendar: number;
  stamp: number; rescue: number; fleet: number; factory: number;
  label: number; noCrane: number; ramp: number;
};
export const dukwState = (id: number, t: number): DukwState => {
  const tau = SHOTS[id - 1].tau(t);
  return {
    tau, dukw: dukwPos(tau), sea: seaAmp(tau), prop: propK(tau),
    wheel: wheelK(tau), lever: leverK(tau), rudder: rudderYaw(tau),
    hull: hullK(tau), calendar: calendarK(tau), stamp: stampK(tau),
    rescue: rescueK(tau), fleet: fleetK(tau), factory: factoryK(tau),
    label: labelK(tau), noCrane: noCraneK(tau), ramp: rampK(tau),
  };
};

// ---------------- shots (21, ~3 s each, timed to the script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "swim" | "orbit" | "workshop" | "xray" | "land" |
  "lever" | "prop" | "designer" | "calendar" | "reject" | "storm" | "rescue" |
  "normandy" | "cargo" | "beach" | "factory" | "nocrane" | "hero" | "drive" |
  "subscribe" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
export const SHOTS: ShotDef[] = [
  { id: 1, a: S(0), b: S(3), light: "day", mode: "hook", tau: (t) => t },
  { id: 2, a: S(3), b: S(6), light: "day", mode: "swim", tau: (t) => t },
  { id: 3, a: S(6), b: S(9), light: "day", mode: "orbit", tau: (t) => t },
  { id: 4, a: S(9), b: S(12), light: "day", mode: "workshop", tau: (t) => t },
  { id: 5, a: S(12), b: S(15), light: "day", mode: "xray", tau: (t) => t },
  { id: 6, a: S(15), b: S(18), light: "day", mode: "land", tau: (t) => t },
  { id: 7, a: S(18), b: S(21), light: "day", mode: "lever", tau: (t) => t },
  { id: 8, a: S(21), b: S(24), light: "day", mode: "prop", tau: (t) => t },
  { id: 9, a: S(24), b: S(27), light: "day", mode: "designer", tau: (t) => t },
  { id: 10, a: S(27), b: S(30), light: "day", mode: "calendar", tau: (t) => t },
  { id: 11, a: S(30), b: S(33), light: "day", mode: "reject", tau: (t) => t },
  { id: 12, a: S(33), b: S(36), light: "day", mode: "storm", tau: (t) => t },
  { id: 13, a: S(36), b: S(39), light: "golden", mode: "rescue", tau: (t) => t },
  { id: 14, a: S(39), b: S(42), light: "golden", mode: "normandy", tau: (t) => t },
  { id: 15, a: S(42), b: S(45), light: "day", mode: "cargo", tau: (t) => t },
  { id: 16, a: S(45), b: S(48), light: "day", mode: "beach", tau: (t) => t },
  { id: 17, a: S(48), b: S(51), light: "day", mode: "factory", tau: (t) => t },
  { id: 18, a: S(51), b: S(54), light: "golden", mode: "nocrane", tau: (t) => t },
  { id: 19, a: S(54), b: S(57), light: "golden", mode: "hero", tau: (t) => t },
  { id: 20, a: S(57), b: S(60), light: "golden", mode: "drive", tau: (t) => t },
  { id: 21, a: S(60), b: TOTAL, light: "day", mode: "subscribe", tau: (t) => t },
];
/** crossfade into/out of the dioramas (workshop / x-ray / factory) */
export const XFADE: Record<number, number> = { 4: 8, 5: 8, 6: 8, 9: 8, 12: 8, 17: 8, 18: 8 };
export const FLASH_AT = -100; // no flash in this story (Panama parity)

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera (grammar copied from panama/story.ts) ----------------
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

// framings: subject large, sea/shore breathing around it, long soft shadows.
// Hero DUKW ~7 m long; characters staged at heroScale ~1.35 in world.ts.
const C1 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] + 10, 2.0, p[2] - 13], [p[0] - 1, 2.2, p[2] + 3], pushK(f, 0, 0.0026, 0.005, 30), { fov: 44 }); };
const C2 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] + 10.5, 3.2, p[2] - 4], [p[0], 2.0, p[2] + 0.5], pushK(f, S(3), 0.002), { fov: 42, roll: 0.02 }); };
const C3 = (f: number) => { const t = T(f), p = dukwPos(t), a = 0.7 + glide((f - S(6)) / S(3)) * 1.5;
  return { pos: [p[0] + Math.sin(a) * 14, 5.5, p[2] - Math.cos(a) * 14] as V3,
    look: [p[0], 1.8, p[2]] as V3, fov: 42, roll: 0 }; };
const C4 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx + 11, 4.6, cz - 13], [cx - 1, 2.4, cz + 1], pushK(f, S(9), 0.002), { fov: 42 }); };
const C5 = (f: number) => { const [cx, cy, cz] = XRAY_C;
  return dolly([cx + 3, cy + 4.5, cz - 26], [cx, cy + 0.8, cz], pushK(f, S(12), 0.002), { fov: 40 }); };
const C6 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] + 10.5, 3.4, p[2] - 6], [p[0], 2.2, p[2] + 1], pushK(f, S(15), 0.0022), { fov: 42, roll: -0.02 }); };
const C7 = (f: number) => { const t = T(f), d = driverPos(t);
  return dolly([d[0] + 5.4, d[1] + 2.0, d[2] - 6.6], [d[0] - 0.3, d[1] + 1.5, d[2] + 0.6], pushK(f, S(18), 0.0024, 0.004, 26), { fov: 40 }); };
const C8 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] - 5.5, 1.0, p[2] + 10.5], [p[0] + 0.5, 0.4, p[2] - 1], pushK(f, S(21), 0.0024), { fov: 44 }); };
const C9 = (f: number) => { const d = designerPos();
  return dolly([d[0] + 6.4, 3.6, d[2] - 8], [d[0] + 0.8, 2.2, d[2] + 0.5], pushK(f, S(24), 0.0022), { fov: 40, roll: 0.02 }); };
const C10 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx - 8.5, 4.8, cz - 12], [cx + 1, 2.6, cz + 1], pushK(f, S(27), 0.002), { fov: 42 }); };
const C11 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx + 10, 4.0, cz - 12.5], [cx - 1.5, 2.4, cz], pushK(f, S(30), 0.0024, 0.005, 24), { fov: 42, roll: -0.02 }); };
const C12 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] + 13, 4.6, p[2] - 12], [p[0] - 4, 1.6, p[2] - 4], pushK(f, S(33), 0.0018), { fov: 44, roll: 0.05 }); };
const C13 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] - 10.5, 3.4, p[2] - 10], [p[0] - 1, 2.2, p[2] + 1], pushK(f, S(36), 0.0022), { fov: 42, roll: -0.03 }); };
const C14 = (f: number) => { const u = glide((f - S(39)) / S(3));
  return { pos: [32 - u * 9, 26 + u * 7, -2 - u * 16] as V3, look: [0, 1, -42] as V3, fov: 44, roll: 0 }; };
const C15 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] + 7.5, 4.6, p[2] - 8], [p[0], 2.4, p[2] + 1.6], pushK(f, S(42), 0.0024), { fov: 40 }); };
const C16 = (f: number) => { const u = glide((f - S(45)) / S(3));
  return { pos: [-30 + u * 8, 15 + u * 5, -26] as V3, look: [0, 1.5, -52] as V3, fov: 44, roll: 0 }; };
const C17 = (f: number) => { const [cx, , cz] = FACTORY_C, u = glide((f - S(48)) / S(3));
  return { pos: [cx + 16 - u * 10, 6.5, cz - 17] as V3, look: [cx - 4 + u * 6, 2.2, cz + 1] as V3, fov: 42, roll: 0 }; };
const C18 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] + 11, 3.6, p[2] - 11], [p[0], 2.2, p[2] + 1], pushK(f, S(51), 0.002), { fov: 42 }); };
const C19 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] - 9.5, 3.2, p[2] - 10.5], [p[0], 2.4, p[2]], pushK(f, S(54), 0.0022, 0.004, 26), { fov: 42, roll: 0.02 }); };
const C20 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] + 6, 4.2, p[2] + 13], [p[0], 2.4, p[2] - 3], pushK(f, S(57), 0.002), { fov: 42 }); };
const C21 = (f: number) => { const t = T(f), p = dukwPos(t);
  return dolly([p[0] + 10, 2.2, p[2] - 13], [p[0] - 1, 2.2, p[2] + 3], pushK(f, S(60), 0.002), { fov: 44 }); };

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: C1 }], 2: [{ f: S(3), s: C2 }], 3: [{ f: S(6), s: C3 }],
  4: [{ f: S(9), s: C4 }], 5: [{ f: S(12), s: C5 }], 6: [{ f: S(15), s: C6 }],
  7: [{ f: S(18), s: C7 }], 8: [{ f: S(21), s: C8 }], 9: [{ f: S(24), s: C9 }],
  10: [{ f: S(27), s: C10 }], 11: [{ f: S(30), s: C11 }], 12: [{ f: S(33), s: C12 }],
  13: [{ f: S(36), s: C13 }], 14: [{ f: S(39), s: C14 }], 15: [{ f: S(42), s: C15 }],
  16: [{ f: S(45), s: C16 }], 17: [{ f: S(48), s: C17 }], 18: [{ f: S(51), s: C18 }],
  19: [{ f: S(54), s: C19 }], 20: [{ f: S(57), s: C20 }], 21: [{ f: S(60), s: C21 }],
};

// impact kicks: ramp splash, lever clunk, stamp slam, beach bite
const KICKS: [number, number][] = [[1.9, 0.8], [19.4, 0.7], [31.1, 1.0], [47.8, 0.8]];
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
const driverEyes = (f: number): V3 => { const d = driverPos(T(f)); return [d[0], d[1] + 2.0, d[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: (f) => { const p = dukwPos(T(f)); return [p[0], 2.2, p[2]]; } },
  { f: S(3), cInf: 12, focus: driverEyes },
  { f: S(6), cInf: 8 },
  { f: S(9), cInf: 10 },
  { f: S(12), cInf: 6 },
  { f: S(15), cInf: 10 },
  { f: S(18), cInf: 14, focus: driverEyes },
  { f: S(21), cInf: 10 },
  { f: S(24), cInf: 12 },
  { f: S(27), cInf: 10 },
  { f: S(30), cInf: 10 },
  { f: S(33), cInf: 6 },
  { f: S(36), cInf: 10 },
  { f: S(39), cInf: 0 },
  { f: S(42), cInf: 12 },
  { f: S(45), cInf: 0 },
  { f: S(48), cInf: 8 },
  { f: S(51), cInf: 10 },
  { f: S(54), cInf: 12, focus: driverEyes },
  { f: S(57), cInf: 10 },
  { f: S(60), cInf: 10 },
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
