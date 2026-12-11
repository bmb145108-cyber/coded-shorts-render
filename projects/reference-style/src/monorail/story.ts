// One Rail Only (Brennan gyro monorail) — timeline, physics, camera.
// Fork pattern from ../panama/story.ts (via ../boat/story.ts). 21 beats from
// workers/monorail-script.md. Tau = voice seconds (151 words, ~62 s with tail).
// Pure functions of tau. World axes: single rail runs along z at x=0, car
// travels +z -> -z. Diagram dioramas (workshop / spinning-top / boardroom /
// modern-train comparison) live at DIAGRAM_C, away from the main scene.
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

/** car centre z. Hook (0-9 s) already rolling toward camera; workshop/gyro
 *  explanation beats (9-24 s) hold her near z=6; then exhibition running,
 *  a lonely standstill (51-54 s), golden payoff and the loop echo. */
export const carZ = (tau: number) => track([
  [0, 30], [3, 18], [6, 8], [9, 2], [12, 4], [18, 6], [21, 4], [24, -2],
  [27, -16], [30, -30], [33, -40], [36, -48], [39, -54], [42, -58],
  [45, -62], [48, -66], [51, -68], [54, -68], [57, -78], [60, -86], [62, -94],
], tau);
/** roll/lean in radians about the rail contact line. Danger beat grows then
 *  the gyros catch her; bend beat leans IN like a motorcyclist; otherwise a
 *  small living wobble so no frame is ever static. */
export const lean = (tau: number) => {
  const wobble = 0.018 * Math.sin(tau * 2.1) + 0.01 * Math.sin(tau * 3.7 + 1);
  let a = wobble;
  if (tau < 3) a += 0.05 * Math.sin((tau / 3) * Math.PI);            // hook: slight lean, recovers
  if (tau >= 6 && tau < 12) a += 0.16 * Math.sin(((tau - 6) / 6) * Math.PI); // danger: tips, gyro catches
  if (tau >= 18 && tau < 21) a += 0.13 * Math.sin(((tau - 18) / 3) * Math.PI); // lean test -> upright
  if (tau >= 24 && tau < 30) a += -0.14 * Math.sin(((tau - 24) / 6) * Math.PI); // bend: lean in
  if (tau >= 33 && tau < 36) a += 0.04 * Math.sin(((tau - 33) / 3) * Math.PI * 2); // passenger shifts side
  if (tau >= 54 && tau < 57) a += 0.06 * Math.sin(((tau - 54) / 3) * Math.PI); // last balance
  return a;
};
/** gyroscope spin angle; the pair counter-rotate (world uses +/- this) */
export const gyroAngle = (tau: number) => tau * 14;
/** gyro axis tilt: precession response, proportional to lean rate proxy */
export const gyroTilt = (tau: number) => lean(tau) * 2.4 + 0.12 * Math.sin(tau * 1.4);
/** x-ray reveal 0..1 (side panel fades, gyros glow) 12-21 s */
export const xray = (tau: number) =>
  smooth((tau - 11.5) / 1.2) * (1 - smooth((tau - 20.5) / 1.2));
/** falling leaves / dust in the lonely-prototype beat */
export const leaves = (tau: number) => smooth((tau - 50.5) / 1) * (1 - smooth((tau - 54.5) / 1));
/** the business-case paper drops at the punchline (57-60 s) */
export const paperFall = (tau: number) => smooth((tau - 57.6) / 1.4);

export const carPos = (tau: number): V3 => [0, 0, carZ(tau)];
/** driver stands in the open front cab (front = -z end) */
export const driverPos = (tau: number): V3 => [0, 3.1, carZ(tau) - 8.6];
/** Brennan beside the track for the reveal beats */
export const brennanPos = (tau: number): V3 => [7.5, 0, carZ(tau) + 4];
/** Churchill takes the driver's seat 36-42 s, else waits on the platform */
export const churchillPos = (tau: number): V3 =>
  tau >= 36 && tau < 42 ? [0, 3.1, carZ(tau) - 8.6] : [8.5, 0, carZ(tau) - 2];
export const pmPos = (tau: number): V3 => [10.5, 0, carZ(tau) + 1];
/** passengers visible in the windows, sliding sideways in the danger beat */
export const passengerPos = (tau: number, i: number): V3 => {
  const slide = tau >= 6 && tau < 12 ? Math.sin(((tau - 6) / 6) * Math.PI) * 1.1 : 0;
  const swap = i === 2 && tau >= 33 && tau < 36 ? Math.sin(((tau - 33) / 3) * Math.PI) * 2.4 : 0;
  return [-1.6 + slide + swap, 3.4, carZ(tau) - 5 + i * 3.4];
};

export type MonoState = {
  tau: number; carZ: number; lean: number; gyro: number; gyroTilt: number;
  xray: number; leaves: number; paperFall: number;
};
export const monoState = (id: number, t: number): MonoState => {
  const tau = SHOTS[id - 1].tau(t);
  return { tau, carZ: carZ(tau), lean: lean(tau), gyro: gyroAngle(tau),
    gyroTilt: gyroTilt(tau), xray: xray(tau), leaves: leaves(tau), paperFall: paperFall(tau) };
};

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "wheels" | "danger" | "workshop" | "gyro" | "spin" |
  "lean" | "diagram" | "bend" | "speed" | "exhibition" | "passengers" |
  "churchill" | "pm" | "modern" | "weight" | "investors" | "alone" |
  "payoff" | "punchline" | "loop" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "wheels"], [6, 9, "danger"], [9, 12, "workshop"],
  [12, 15, "gyro"], [15, 18, "spin"], [18, 21, "lean"], [21, 24, "diagram"],
  [24, 27, "bend"], [27, 30, "speed"], [30, 33, "exhibition"], [33, 36, "passengers"],
  [36, 39, "churchill"], [39, 42, "pm"], [42, 45, "modern"], [45, 48, "weight"],
  [48, 51, "investors"], [51, 54, "alone"], [54, 57, "payoff"], [57, 60, "punchline"],
  [60, 62, "loop"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 18 ? "golden" : "day", mode, tau: (t) => t,
}));
/** crossfade into/out of diorama panels (workshop 4, top diagram 8, modern 15, investors 17) */
export const XFADE: Record<number, number> = { 4: 8, 5: 8, 8: 8, 9: 8, 15: 8, 16: 8, 17: 8, 18: 8 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** diorama centre (world builds panels here, away from the main scene) */
export const DIAGRAM_C: V3 = [72, 10, 0];
export const diagramShot = (id: number) => id === 4 || id === 8 || id === 15 || id === 17;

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

// 1 hook: low angle, 22-ton car balanced on one rail, driver sweating
const C1 = (f: number) => { const t = T(f), z = carZ(t);
  return dolly([13, 1.6, z - 17], [0, 3.4, z], pushK(f, 0, 0.0022), { fov: 44 }); };
// 2 under-tracking: one line of wheels, second rail missing, ground rushing
const C2 = (f: number) => { const t = T(f);
  return { pos: [6.5, 0.7, carZ(t) + 9] as V3, look: [0, 0.9, carZ(t) - 8] as V3, fov: 44, roll: 0.02 }; };
// 3 side view: car tips, passengers slide, shock
const C3 = (f: number) => { const t = T(f);
  return dolly([24, 4.5, carZ(t) + 4], [0, 3.2, carZ(t)], pushK(f, S(6), 0.0018), { fov: 42, roll: lean(t) * 0.35 }); };
// 4 workshop diorama: Brennan, blueprint, balancing model
const C4 = (f: number) => dolly([DIAGRAM_C[0] + 3, DIAGRAM_C[1] + 5, DIAGRAM_C[2] - 34],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 0.5, DIAGRAM_C[2]], pushK(f, S(9), 0.002), { fov: 40 });
// 5 x-ray cross-section: two glowing gyroscopes inside
const C5 = (f: number) => { const t = T(f);
  return dolly([17, 3.6, carZ(t) + 3], [0, 2.6, carZ(t)], pushK(f, S(12), 0.0022), { fov: 40 }); };
// 6 gyro close-up: counter-rotating pair, servo arm
const C6 = (f: number) => { const t = T(f);
  return dolly([8.5, 2.8, carZ(t) - 6], [0, 2.2, carZ(t) + 1], pushK(f, S(15), 0.0026), { fov: 38, roll: -0.02 }); };
// 7 lean test: tips, axes tilt, servo pushes her upright
const C7 = (f: number) => { const t = T(f);
  return dolly([21, 5, carZ(t) - 10], [0, 3, carZ(t)], pushK(f, S(18), 0.0018), { fov: 42, roll: lean(t) * 0.3 }); };
// 8 spinning-top diagram diorama
const C8 = (f: number) => dolly([DIAGRAM_C[0] - 4, DIAGRAM_C[1] + 6, DIAGRAM_C[2] - 33],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 0.5, DIAGRAM_C[2]], pushK(f, S(21), 0.002), { fov: 40 });
// 9 bend lean: orbit as she leans in like a motorcyclist
const C9 = (f: number) => { const t = T(f), u = glide((f - S(24)) / S(3)), a = 0.9 - u * 0.8;
  return { pos: [Math.sin(a) * 26, 6 + u * 3, carZ(t) + Math.cos(a) * 26] as V3,
    look: [0, 3, carZ(t)] as V3, fov: 44, roll: lean(t) * 0.4 }; };
// 10 speed side-tracking, trees rushing, driver grinning
const C10 = (f: number) => { const t = T(f);
  return { pos: [16, 3.4, carZ(t) + 2] as V3, look: [0, 3.2, carZ(t) - 3] as V3, fov: 44, roll: 0 }; };
// 11 White City exhibition: circular track, crowd, flags, 50 passengers
const C11 = (f: number) => { const t = T(f), u = glide((f - S(30)) / S(3));
  return { pos: [34 + u * 14, 18 + u * 10, carZ(t) + 30] as V3, look: [0, 3, carZ(t) - 6] as V3, fov: 44, roll: 0 }; };
// 12 passengers at the windows, one swaps sides, still balanced
const C12 = (f: number) => { const t = T(f);
  return dolly([11, 4.6, carZ(t) - 4], [0, 3.6, carZ(t) + 1], pushK(f, S(33), 0.0024, 0.004, 30), { fov: 40 }); };
// 13 Churchill in the driver's seat, hand on the lever
const C13 = (f: number) => { const t = T(f), c = churchillPos(t);
  return dolly([c[0] + 7, c[1] + 2.4, c[2] - 8], [c[0], c[1] + 1.4, c[2] + 1], pushK(f, S(36), 0.0022), { fov: 40 }); };
// 14 Churchill beckons the PM, dolly with them toward the car
const C14 = (f: number) => { const t = T(f);
  return dolly([19, 4, carZ(t) - 12], [4, 2.6, carZ(t) - 2], pushK(f, S(39), 0.0018), { fov: 42 }); };
// 15 modern two-rail train vs one-rail car diorama
const C15 = (f: number) => dolly([DIAGRAM_C[0] + 2, DIAGRAM_C[1] + 5, DIAGRAM_C[2] - 36],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 0.5, DIAGRAM_C[2]], pushK(f, S(42), 0.002), { fov: 40 });
// 16 weight problem: gyros eat the cargo space, scale climbs
const C16 = (f: number) => { const t = T(f);
  return dolly([18, 4.2, carZ(t) + 6], [0, 2.8, carZ(t)], pushK(f, S(45), 0.002), { fov: 42 }); };
// 17 boardroom diorama: investors shake heads, money bag pulled back
const C17 = (f: number) => dolly([DIAGRAM_C[0] - 3, DIAGRAM_C[1] + 5, DIAGRAM_C[2] - 34],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 0.5, DIAGRAM_C[2]], pushK(f, S(48), 0.002), { fov: 40 });
// 18 lonely prototype: empty track, leaves, mist, time passing
const C18 = (f: number) => { const t = T(f), u = glide((f - S(51)) / S(3));
  return { pos: [22 + u * 10, 5 + u * 4, carZ(t) + 20 + u * 8] as V3, look: [0, 3, carZ(t)] as V3, fov: 42, roll: 0 }; };
// 19 golden payoff: one last balanced run, driver salute
const C19 = (f: number) => { const t = T(f);
  return dolly([17, 2.4, carZ(t) - 15], [0, 3.4, carZ(t)], pushK(f, S(54), 0.002), { fov: 44 }); };
// 20 punchline: business-case paper falls, train stays upright
const C20 = (f: number) => { const t = T(f);
  return dolly([14, 3.2, carZ(t) - 13], [2, 2.8, carZ(t)], pushK(f, S(57), 0.0024), { fov: 42 }); };
// 21 loop echo: hook low-angle frame returns
const C21 = (f: number) => { const t = T(f);
  return dolly([13, 1.6, carZ(t) - 17], [0, 3.4, carZ(t)], pushK(f, S(60), 0.0022), { fov: 44 }); };

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C21]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[8.6, 0.5], [20.4, 0.5], [35.2, 0.4], [57.8, 0.6]];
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
const carFocus = (f: number): V3 => [0, 3.2, carZ(T(f))];
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: carFocus },
  { f: S(3), cInf: 12 },
  { f: S(6), cInf: 8, focus: carFocus },
  { f: S(9), cInf: 6 },                    // dioramas
  { f: S(12), cInf: 10, focus: carFocus },  // x-ray gyros
  { f: S(15), cInf: 14 },
  { f: S(21), cInf: 6 },
  { f: S(24), cInf: 8, focus: carFocus },
  { f: S(30), cInf: 0 },                   // exhibition wide readable
  { f: S(33), cInf: 12 },
  { f: S(42), cInf: 6 },
  { f: S(45), cInf: 10, focus: carFocus },
  { f: S(48), cInf: 6 },
  { f: S(51), cInf: 8, focus: carFocus },
  { f: S(60), cInf: 10, focus: carFocus },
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
