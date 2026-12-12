// One Stick Rule — timeline, physics, camera. Fork pattern from ../panama/story.ts.
// 20 beats from workers/one-stick-script.md. Tau = voice seconds (~60 s + tail).
// World axes: single track along z. South station z=+38, north z=-38, section
// between. Train A travels +z -> -z (needs the staff), train B waits at north.
// Every state function is a pure function of tau; complete motion every frame.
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

/** Train A (slate loco) centre z. Hook: held at south platform. Danger beat
 *  3-9 s is a what-if: both trains enter and freeze before meeting. Then the
 *  real run 15-27 s with the staff, handover, B goes 27-33 s, tablet era
 *  pouch pass 42-45 s, Abermule what-if 45-51 s (fade before contact),
 *  modern branch run 51-57 s, payoff + loop echo held at south. */
export const trainAZ = (tau: number) => track([
  [0, 34], [3, 34], [6, 16], [8.2, 7], [9, 7], [12, 34], [15, 34],
  [18, 22], [21, 2], [24, -20], [27, -34], [30, -40], [33, -44],
  [36, -44], [39, -40], [42, -34], [45, -16], [48, -34], [51, 34],
  [54, 6], [57, -30], [60, 34], [62, 34],
], tau);
/** Train B (rust loco) centre z, facing +z from the north end. */
export const trainBZ = (tau: number) => track([
  [0, -38], [3, -38], [6, -18], [8.2, -9], [9, -9], [12, -38], [27, -38],
  [30, -16], [33, 8], [36, 30], [39, 38], [42, 38], [45, 20], [48, 38],
  [51, -38], [62, -38],
], tau);
/** near-miss freeze shake 7.5-9 s (brake sparks in world) */
export const freezeK = (tau: number) => smooth((tau - 7.4) / 0.4) * (1 - smooth((tau - 8.8) / 0.4));
/** staff holder blend: 0 = signalman south, 1 = driver A cab, 2 = signalman
 *  north, 3 = driver B cab. Handover beats 15-18 and 24-27, comedy tug 33-36
 *  (staff stays mid-platform, both pull), loop echo back to signalman. */
export const staffHolder = (tau: number) => track([
  [0, 0], [9, 0], [12, 0], [15, 0.4], [16.5, 1], [24, 1], [25.5, 2],
  [27, 2.6], [28.5, 3], [33, 3], [34, 1.5], [36, 1.5], [37, 0],
  [45, 0], [51, 0], [52.5, 1], [57, 1], [59, 0], [62, 0],
], tau);
/** signal aspect south: 0 red (no staff), 1 green (staff in cab) */
export const signalK = (tau: number) =>
  Math.max(smooth((tau - 16) / 0.6) * (1 - smooth((tau - 27) / 0.6)),
    smooth((tau - 52) / 0.6) * (1 - smooth((tau - 57.5) / 0.6)));
/** Tyer tablet: 0 inside south machine, 1 out in signalman's hand (36-42 s);
 *  north machine lock ring glows while a tablet is out. */
export const tabletOut = (tau: number) =>
  smooth((tau - 37.5) / 1) * (1 - smooth((tau - 44.5) / 0.8));
/** pouch exchange swing 42-45 s */
export const pouchK = (tau: number) => smooth((tau - 42.5) / 1.2) * (1 - smooth((tau - 44.6) / 0.6));
/** Abermule sepia + fade: sepia 45-51, black fade 49.2-50.6 (no crash shown) */
export const sepiaK = (tau: number) => smooth((tau - 45) / 0.8) * (1 - smooth((tau - 50.8) / 0.8));
export const fadeK = (tau: number) => smooth((tau - 49.2) / 1.1) * (1 - smooth((tau - 50.6) / 0.7));

export const driverAPos = (tau: number): V3 => [2.6, 1.1, trainAZ(tau) + 4.5];
export const driverBPos = (tau: number): V3 => [-2.6, 1.1, trainBZ(tau) - 4.5];
export const signalmanPos = (tau: number): V3 =>
  tau > 23 && tau < 33 ? [4.2, 1.1, -34] : [4.2, 1.1, 34];
export const engineerPos = (): V3 => [-5.5, 1.1, 30]; // workshop bench, south yard

export type StickState = {
  tau: number; aZ: number; bZ: number; holder: number; signal: number;
  tablet: number; pouch: number; freeze: number; sepia: number; fade: number;
};
export const stickState = (id: number, t: number): StickState => {
  const tau = SHOTS[id - 1].tau(t);
  return { tau, aZ: trainAZ(tau), bZ: trainBZ(tau), holder: staffHolder(tau),
    signal: signalK(tau), tablet: tabletOut(tau), pouch: pouchK(tau),
    freeze: freezeK(tau), sepia: sepiaK(tau), fade: fadeK(tau) };
};

// ---------------- shots (20, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "aerial" | "danger" | "workshop" | "rule" | "wait" |
  "run" | "handover" | "diagram" | "comedy" | "tablet" | "abermule" | "modern" |
  "payoff" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "aerial"], [6, 9, "danger"], [9, 12, "workshop"],
  [12, 15, "workshop"], [15, 18, "rule"], [18, 21, "wait"], [21, 24, "run"],
  [24, 27, "handover"], [27, 30, "run"], [30, 33, "diagram"], [33, 36, "comedy"],
  [36, 39, "tablet"], [39, 42, "tablet"], [42, 45, "tablet"], [45, 48, "abermule"],
  [48, 51, "abermule"], [51, 54, "modern"], [54, 57, "payoff"], [57, 62, "hook"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 17 ? "golden" : "day", mode, tau: (t) => t,
}));
export const XFADE: Record<number, number> = { 11: 8, 12: 8 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
export const DIAGRAM_C: V3 = [72, 10, 0];
export const diagramShot = (id: number) => id === 11;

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

// 1 hook: cab close-up, signalman holds the staff up, train held
const C1 = (f: number) => dolly([16.5, 5.2, 15], [-1.2, 2.6, 34], pushK(f, 0, 0.0022), { fov: 46 });
// 2 aerial: one track through the valley, both trains approaching
const C2 = (f: number) => { const u = glide((f - S(3)) / S(3));
  return { pos: [30 + u * 22, 30 + u * 20, 44 + u * 26] as V3, look: [0, 1, -2] as V3, fov: 44, roll: 0 }; };
// 3 danger: head-on near-miss freeze, low between the locos
const C3 = (f: number) => dolly([11, 3.2, -1], [0, 2.4, 0], pushK(f, S(6), 0.0026, 0.005, 30), { fov: 44 });
// 4 workshop: engineer planes the one staff at the bench
const C4 = (f: number) => { const e = engineerPos();
  return dolly([e[0] + 8, e[1] + 3, e[2] - 10], [e[0] + 1, e[1] + 1.2, e[2] + 1], pushK(f, S(9), 0.0022), { fov: 40 }); };
// 5 staff close-up: brass plate turns to camera on the bench
const C5 = (f: number) => dolly([0.5, 4.6, 19], [-4.4, 2.3, 30.5], pushK(f, S(12), 0.0028), { fov: 42 });
// 6 rule: signalman hands staff to driver A, train starts
const C6 = (f: number) => { const t = T(f);
  return dolly([14, 4.2, trainAZ(t) - 12], [1.5, 2.6, trainAZ(t) + 3], pushK(f, S(15), 0.0018), { fov: 42 }); };
// 7 wait: driver B checks his watch under a red signal
const C7 = (f: number) => dolly([-13, 4.4, -24], [-1.5, 2.6, -38], pushK(f, S(18), 0.0022), { fov: 42 });
// 8 run: side tracking through the section, bridge + tunnel mouth
const C8 = (f: number) => { const t = T(f);
  return { pos: [17, 5.5, trainAZ(t) + 13] as V3, look: [0, 2.4, trainAZ(t) - 3] as V3, fov: 42, roll: 0 }; };
// 9 handover: slow push on hands at the north platform
const C9 = (f: number) => dolly([11, 3.8, -24], [2.4, 2.6, -34], pushK(f, S(24), 0.0026), { fov: 40 });
// 10 B goes: low tracking as the second train finally moves
const C10 = (f: number) => { const t = T(f);
  return { pos: [-15, 4.6, trainBZ(t) - 13] as V3, look: [0, 2.4, trainBZ(t) + 3] as V3, fov: 42, roll: 0 }; };
// 11 map diagram diorama
const C11 = (f: number) => dolly([DIAGRAM_C[0] + 2, DIAGRAM_C[1] + 7, DIAGRAM_C[2] - 34],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 0.5, DIAGRAM_C[2]], pushK(f, S(30), 0.002), { fov: 40 });
// 12 comedy tug: both drivers pull one staff on the south platform
const C12 = (f: number) => dolly([12.5, 4, 24], [0.5, 2.4, 34], pushK(f, S(33), 0.0022), { fov: 42, roll: 0.02 });
// 13 tablet machine: signalman works the Tyer machine, tablet slides out
const C13 = (f: number) => dolly([10.5, 3.8, 27], [4.6, 2.4, 34.5], pushK(f, S(36), 0.0024), { fov: 40 });
// 14 locked together: cross-section pair, glowing lock ring on far machine
const C14 = (f: number) => dolly([16, 6.5, 18], [3, 2.6, 35], pushK(f, S(39), 0.0018), { fov: 42 });
// 15 pouch pass: slow train, pouch loop exchange at the platform
const C15 = (f: number) => { const t = T(f);
  return { pos: [14, 4.4, trainAZ(t) + 12] as V3, look: [2, 2.8, trainAZ(t) + 2] as V3, fov: 42, roll: 0 }; };
// 16 Abermule sepia: wrong tablet handed over, never checked
const C16 = (f: number) => dolly([12, 4.2, 24], [2, 2.6, 34], pushK(f, S(45), 0.0016), { fov: 42 });
// 17 nateeja: distant two trains, fade before contact (respectful)
const C17 = (f: number) => { const u = glide((f - S(48)) / S(3));
  return { pos: [26 + u * 14, 16 + u * 10, 30 + u * 16] as V3, look: [0, 2, 0] as V3, fov: 44, roll: 0 }; };
// 18 modern branch line: driver takes the staff, smile
const C18 = (f: number) => { const t = T(f);
  return dolly([13.5, 4.4, trainAZ(t) - 11], [1.5, 2.6, trainAZ(t) + 3], pushK(f, S(51), 0.002), { fov: 42 }); };
// 19 payoff wide: huge loco held by the staff in the foreground
const C19 = (f: number) => dolly([6.5, 2.2, 22], [0, 3.2, 34], pushK(f, S(54), 0.0018), { fov: 44 });
// 20 loop echo: hook framing returns
const C20 = (f: number) => dolly([16.5, 5.2, 15], [-1.2, 2.6, 34], pushK(f, S(57), 0.0016), { fov: 46 });

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[7.6, 0.7], [16.4, 0.4], [25.4, 0.4], [43.4, 0.5]];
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
const aFocus = (f: number): V3 => [0, 2.6, trainAZ(T(f))];
export const DOF: Dof[] = [
  { f: 0, cInf: 12 },
  { f: S(3), cInf: 0 },
  { f: S(6), cInf: 10 },
  { f: S(9), cInf: 12 },
  { f: S(12), cInf: 16 },
  { f: S(15), cInf: 10, focus: aFocus },
  { f: S(18), cInf: 12 },
  { f: S(21), cInf: 8, focus: aFocus },
  { f: S(24), cInf: 14 },
  { f: S(30), cInf: 6 },
  { f: S(36), cInf: 12 },
  { f: S(45), cInf: 8 },
  { f: S(51), cInf: 10, focus: aFocus },
  { f: S(54), cInf: 12 },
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
