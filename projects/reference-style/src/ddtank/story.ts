// DD Swimming Tank — story timeline, physics and camera grammar.
// Fork-adapted from ../panama/story.ts (helpers + camera grammar copied).
// Beats from workers/dd-tank-script.md: 151-word narration, ~62 s, 22 shots.
// Reference spec: muted warm palette, simple bean characters inside the scene,
// continuous gliding camera, new angle every ~3 s, complete motion every
// frame, no logo/watermark, no game HUD. Tau = story seconds; every state
// function is a pure function of tau so any frame renders standalone.
//
// World layout (metres, stylised): sea surface y=0, shore toward -z (sand
// from z=-52 rising to a bluff), LCT landing craft astern at z=+38 with its
// ramp toward -z. Hero Sherman swims -z. Workshop flashback diorama at
// WORKSHOP_C (+x), displacement cross-section diorama at XRAY_C (-x).
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export const D0 = 0; // sea level (build.ts parity export)
export const SHORE_Z = -52;
export const WORKSHOP_C: V3 = [46, 0, 6];
export const XRAY_C: V3 = [-46, 2, -4];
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
/** hero tank centre z: down the LCT ramp, long swim, Utah sand, Omaha
 *  struggle (held offshore), survivor lands, screen-drop payoff, loop echo.
 *  Flashback / x-ray shots keep the swim position (dioramas are separate). */
export const tankZ = (tau: number) =>
  track([[0, 26], [3, 14], [9, 2], [21, -14], [30, -26], [33, -44], [36, -50],
    [39, -34], [45, -36], [48, -52], [54, -58], [57, -26], [60, -56], [62, -57]], tau);
/** sideways wander: steering almost blind, Omaha waves shove her +x */
export const tankX = (tau: number) =>
  track([[0, 0], [21, 0], [24, -1.6], [27, 1.4], [30, 0], [39, 0], [42, 2.6], [45, 1.2], [48, 0], [62, 0]], tau);
/** sea state 0..1: gentle swim, Utah calm, Omaha rough, payoff calm */
export const seaAmp = (tau: number) =>
  track([[0, 0.35], [21, 0.4], [27, 0.55], [30, 0.45], [33, 0.3], [36, 0.35],
    [39, 1], [45, 0.95], [48, 0.4], [54, 0.25], [62, 0.3]], tau);
/** hull base height: floating low (only turret + screen top above waves),
 *  riding up the sand after landing. Bob is added in world pose. */
export const tankY = (tau: number) =>
  track([[0, 1.6], [2.2, -0.9], [33, -0.9], [36, 0.4], [38, -0.9], [45, -0.9],
    [48, 0.2], [51, 0.9], [56, 1.1], [57, -0.9], [59.5, -0.9], [60.5, 1.0], [62, 1.0]], tau);
/** canvas screen raised 0..1: up before launch, workshop flashback raises a
 *  spare screen (hero stays up), quick-release drop at 48-49 s, loop echo up */
export const screenK = (tau: number) =>
  track([[0, 1], [47.8, 1], [48.7, 0.04], [56.5, 0.04], [57.2, 1], [59.4, 1], [60.2, 0.04], [62, 0.04]], tau);
/** workshop spare-screen raise during the flashback beats (9-18 s) */
export const workshopScreenK = (tau: number) =>
  track([[0, 0.08], [9.5, 0.08], [12, 1], [15, 1], [16.5, 0.75], [18, 1], [62, 1]], tau);
/** air-tube inflation pulse (compressed-air beat) */
export const airK = (tau: number) => 0.82 + 0.18 * smooth((tau - 15) / 2) + 0.05 * Math.sin(tau * 6) * smooth((tau - 15) / 1) * (1 - smooth((tau - 19) / 2));
/** propeller drive 0..1: swimming only, stops on land */
export const propK = (tau: number) =>
  track([[0, 0.4], [2, 1], [33, 1], [35, 0.15], [38, 0.9], [45, 0.9], [47, 0.3], [49, 0], [57, 0.9], [59.5, 0.9], [60.5, 0], [62, 0]], tau);
/** turret yaw: scans while blind, swings to camera for the payoff */
export const turretYaw = (tau: number) =>
  track([[0, 0], [21, 0], [24, -0.5], [27, 0.45], [30, 0], [48, 0], [52, 0.7], [54, 0.25], [62, 0.25]], tau);
/** LCT ramp: down for launch, stays down astern */
export const rampK = (tau: number) => smooth(tau / 1.2);
/** Omaha sinking progress for the background tanks (42-45 s, respectful:
 *  slow settle, turrets slip under, no graphic detail) */
export const sinkK = (tau: number) => smooth((tau - 41.5) / 3.2);
/** Utah line advance (30-36 s) */
export const utahK = (tau: number) => smooth((tau - 30) / 5);

export const tankPos = (tau: number): V3 => [tankX(tau), tankY(tau), tankZ(tau)];
/** commander anchor: turret hatch, head above the screen top */
export const commanderPos = (tau: number): V3 => {
  const [x, y, z] = tankPos(tau);
  return [x + 0.4, y + 2.55, z + 0.6];
};
/** driver anchor: front hatch, mostly a head above the hull */
export const driverPos = (tau: number): V3 => {
  const [x, y, z] = tankPos(tau);
  return [x - 0.85, y + 1.95, z - 1.7];
};
/** engineer anchor: workshop flashback, then the dropped canvas on the sand */
export const engineerPos = (tau: number): V3 =>
  tau < 48 ? [WORKSHOP_C[0] + 3.4, 0.4, WORKSHOP_C[2] + 2.5]
           : [tankX(tau) + 3.6, 1.0, tankZ(tau) + 3.2];

export type DDState = {
  tau: number; tank: V3; sea: number; screen: number; workshopScreen: number;
  air: number; prop: number; turret: number; ramp: number; sink: number; utah: number;
};
export const ddState = (id: number, t: number): DDState => {
  const tau = SHOTS[id - 1].tau(t);
  return {
    tau, tank: tankPos(tau), sea: seaAmp(tau), screen: screenK(tau),
    workshopScreen: workshopScreenK(tau), air: airK(tau), prop: propK(tau),
    turret: turretYaw(tau), ramp: rampK(tau), sink: sinkK(tau), utah: utahK(tau),
  };
};

// ---------------- shots (22, ~3 s each, timed to the script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "swim" | "props" | "workshop" | "xray" | "air" |
  "blind" | "utah" | "omaha" | "sinking" | "landing" | "drop" | "payoff" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
export const SHOTS: ShotDef[] = [
  { id: 1, a: S(0), b: S(3), light: "day", mode: "hook", tau: (t) => t },
  { id: 2, a: S(3), b: S(6), light: "day", mode: "swim", tau: (t) => t },
  { id: 3, a: S(6), b: S(9), light: "day", mode: "props", tau: (t) => t },
  { id: 4, a: S(9), b: S(12), light: "day", mode: "workshop", tau: (t) => t },
  { id: 5, a: S(12), b: S(15), light: "day", mode: "xray", tau: (t) => t },
  { id: 6, a: S(15), b: S(18), light: "day", mode: "air", tau: (t) => t },
  { id: 7, a: S(18), b: S(21), light: "day", mode: "props", tau: (t) => t },
  { id: 8, a: S(21), b: S(24), light: "day", mode: "blind", tau: (t) => t },
  { id: 9, a: S(24), b: S(27), light: "day", mode: "blind", tau: (t) => t },
  { id: 10, a: S(27), b: S(30), light: "day", mode: "swim", tau: (t) => t },
  { id: 11, a: S(30), b: S(33), light: "golden", mode: "utah", tau: (t) => t },
  { id: 12, a: S(33), b: S(36), light: "golden", mode: "landing", tau: (t) => t },
  { id: 13, a: S(36), b: S(39), light: "day", mode: "omaha", tau: (t) => t },
  { id: 14, a: S(39), b: S(42), light: "day", mode: "omaha", tau: (t) => t },
  { id: 15, a: S(42), b: S(45), light: "day", mode: "sinking", tau: (t) => t },
  { id: 16, a: S(45), b: S(48), light: "day", mode: "landing", tau: (t) => t },
  { id: 17, a: S(48), b: S(51), light: "golden", mode: "drop", tau: (t) => t },
  { id: 18, a: S(51), b: S(54), light: "golden", mode: "payoff", tau: (t) => t },
  { id: 19, a: S(54), b: S(57), light: "golden", mode: "payoff", tau: (t) => t },
  { id: 20, a: S(57), b: S(60), light: "day", mode: "hook", tau: (t) => t },
  { id: 21, a: S(60), b: S(61), light: "golden", mode: "payoff", tau: (t) => t },
  { id: 22, a: S(61), b: TOTAL, light: "golden", mode: "payoff", tau: (t) => t },
];
/** crossfade into/out of the two dioramas (workshop + x-ray) */
export const XFADE: Record<number, number> = { 4: 8, 5: 8, 6: 8, 7: 8 };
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
// Hero tank ~6 m long; characters staged at heroScale ~1.35 in world.ts.
// 1 hook: low at the waterline, tank coming down the ramp toward camera-left
const C1 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] + 10.5, 2.2, p[2] - 13], [p[0] - 1, 2.4, p[2] + 3], pushK(f, 0, 0.0026, 0.005, 30), { fov: 44 }); };
// 2 side tracking swim, commander reaction in frame
const C2 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] + 11, 3.4, p[2] - 4], [p[0], 2.2, p[2] + 1], pushK(f, S(3), 0.002), { fov: 42, roll: 0.02 }); };
// 3 rear glide: propellers + wake
const C3 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] + 5.5, 2.6, p[2] + 12], [p[0], 1.2, p[2] - 2], pushK(f, S(6), 0.0022), { fov: 42 }); };
// 4 workshop flashback: spare screen rising, engineer beside it
const C4 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx + 11, 4.6, cz - 13], [cx - 1, 2.4, cz + 1], pushK(f, S(9), 0.002), { fov: 42 }); };
// 5 x-ray cross-section diorama
const C5 = (f: number) => { const [cx, cy, cz] = XRAY_C;
  return dolly([cx + 3, cy + 4.5, cz - 26], [cx, cy + 0.8, cz], pushK(f, S(12), 0.002), { fov: 40 }); };
// 6 air tubes close: screen corner + struts, engineer pointing (workshop)
const C6 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx + 6.5, 4.2, cz - 8], [cx + 1.5, 3.0, cz + 1], pushK(f, S(15), 0.0026), { fov: 40, roll: -0.02 }); };
// 7 underwater-ish rear: propellers churn, bubbles (camera just above surface)
const C7 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] - 6, 1.1, p[2] + 10.5], [p[0] + 0.5, 0.6, p[2] - 1], pushK(f, S(18), 0.0024), { fov: 44 }); };
// 8 waterline: only turret + commander above the waves
const C8 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] + 8.5, 1.0, p[2] - 9], [p[0], 2.6, p[2]], pushK(f, S(21), 0.0022), { fov: 42, roll: 0.03 }); };
// 9 blind steering close: commander tiller + sweat, second tank blurred behind
const C9 = (f: number) => { const t = T(f), c = commanderPos(t);
  return dolly([c[0] + 5.2, c[1] + 1.8, c[2] - 6.4], [c[0] - 0.4, c[1] + 1.4, c[2]], pushK(f, S(24), 0.0024, 0.004, 26), { fov: 40 }); };
// 10 wave slaps the screen rim, commander ducks (comedy)
const C10 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] - 10, 3.0, p[2] - 7], [p[0], 2.4, p[2]], pushK(f, S(27), 0.002), { fov: 42, roll: -0.03 }); };
// 11 Utah aerial wide: line of tanks reaching the sand
const C11 = (f: number) => { const t = T(f), u = glide((f - S(30)) / S(3));
  return { pos: [30 - u * 8, 24 + u * 6, -8 - u * 14] as V3, look: [0, 1, -44] as V3, fov: 44, roll: 0 }; };
// 12 first tank climbs the sand, tracks throwing spray
const C12 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] + 10, 3.2, p[2] - 10], [p[0], 1.8, p[2] + 1], pushK(f, S(33), 0.002), { fov: 42 }); };
// 13 Omaha: rough sea, tank pitching hard, grey mood
const C13 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] + 12, 4.2, p[2] - 11], [p[0], 2.0, p[2]], pushK(f, S(36), 0.0018), { fov: 44, roll: 0.05 }); };
// 14 wave breaks over the screen, tank lists
const C14 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] - 9.5, 2.4, p[2] - 9.5], [p[0] + 0.5, 2.4, p[2]], pushK(f, S(39), 0.0022), { fov: 42, roll: -0.05 }); };
// 15 distant sinking line, quiet wide (respectful, no close detail)
const C15 = (f: number) => { const u = glide((f - S(42)) / S(3));
  return { pos: [26 - u * 6, 10 + u * 5, -6] as V3, look: [-4, 0.5, -38] as V3, fov: 44, roll: 0 }; };
// 16 survivor touches land, water pouring off the screen
const C16 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] + 10.5, 3.0, p[2] - 11], [p[0], 2.0, p[2] + 1], pushK(f, S(45), 0.002), { fov: 42 }); };
// 17 screen drop quick-release
const C17 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] - 9, 3.6, p[2] - 10], [p[0], 2.2, p[2]], pushK(f, S(48), 0.0024, 0.005, 26), { fov: 42, roll: 0.02 }); };
// 18 boat becomes a tank: turret swings, advances on the sand
const C18 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] + 9.5, 3.4, p[2] - 11], [p[0], 2.4, p[2]], pushK(f, S(51), 0.002), { fov: 42 }); };
// 19 wet canvas close: engineer lifts the dropped screen edge
const C19 = (f: number) => { const t = T(f), e = engineerPos(t);
  return dolly([e[0] + 6, 3.2, e[2] - 7.5], [e[0] - 1.5, 1.6, e[2]], pushK(f, S(54), 0.0022), { fov: 40 }); };
// 20 loop echo: hook framing again, tank in the waves
const C20 = (f: number) => { const t = T(f), p = tankPos(t);
  return dolly([p[0] + 10.5, 2.4, p[2] - 13], [p[0] - 1, 2.4, p[2] + 3], pushK(f, S(57), 0.002), { fov: 44 }); };
// 21/22 subscribe: commander wave on the sand, gentle crane out
const C21 = (f: number) => { const t = T(f), p = tankPos(t), u = glide((f - S(60)) / S(2));
  return { pos: [p[0] + 8 + u * 7, 3.4 + u * 5, p[2] - 10 - u * 9] as V3,
    look: [p[0], 2.6, p[2]] as V3, fov: 42, roll: 0 }; };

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

// impact kicks: ramp splash, wave slap, screen drop (bridge grammar)
const KICKS: [number, number][] = [[1.9, 0.8], [28.4, 0.7], [40.6, 0.9], [48.6, 1.0]];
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
const commanderEyes = (f: number): V3 => { const c = commanderPos(T(f)); return [c[0], c[1] + 2.2, c[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: (f) => { const p = tankPos(T(f)); return [p[0], 2.4, p[2]]; } },
  { f: S(3), cInf: 12, focus: commanderEyes },
  { f: S(6), cInf: 10 },
  { f: S(9), cInf: 10 },
  { f: S(12), cInf: 6 },
  { f: S(15), cInf: 12 },
  { f: S(18), cInf: 10 },
  { f: S(21), cInf: 12, focus: commanderEyes },
  { f: S(24), cInf: 14, focus: commanderEyes },
  { f: S(27), cInf: 10 },
  { f: S(30), cInf: 0 },
  { f: S(33), cInf: 10 },
  { f: S(36), cInf: 6 },
  { f: S(42), cInf: 0 },
  { f: S(45), cInf: 10 },
  { f: S(48), cInf: 10, focus: commanderEyes },
  { f: S(54), cInf: 12 },
  { f: S(57), cInf: 10 },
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
