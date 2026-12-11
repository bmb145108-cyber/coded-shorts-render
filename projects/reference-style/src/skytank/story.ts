// Tank From Sky (Kentavr BMD-1 crewed drop, 5 Jan 1973) — timeline, physics, camera.
// Fork pattern from ../panama/story.ts + ../boat/story.ts. 21 beats from
// workers/sky-tank-script.md. Tau = voice seconds (159 words, ~62 s with tail).
// Pure functions of tau. World: snow airfield y=0, runway along z, drop zone z~0.
// Vehicle travels -z in the air, lands near origin, drives -z at the end.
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

/** Hero BMD+platform centre. Hook already sliding out of the ramp; explanation
 *  beats reset it (airfield / separate drop / workshop); the real drop is one
 *  continuous fall 36-48 s, then hatch, drive-off, rocket variant, loop echo. */
export const vehY = (tau: number) => track([
  [0, 26], [3, 21], [6, 1.6], [9, 17], [12, 12], [15, 1.6], [18, 2.2], [21, 2.2],
  [24, 2.2], [27, 2.2], [30, 24], [33, 24], [36, 24], [39, 22.5], [42, 14],
  [45, 6.5], [47.2, 1.7], [48, 1.35], [51, 1.6], [54, 1.6], [57, 1.6],
  [59, 9], [60, 2.2], [62, 21],
], tau);
export const vehZ = (tau: number) => track([
  [0, 16], [3, 4], [6, 26], [9, 10], [12, -2], [15, -14], [18, -8], [21, 14],
  [24, 26], [27, 10], [30, 22], [36, 20], [39, 12], [42, 4], [45, -2],
  [48, -6], [54, -6], [57, -22], [59, 8], [60, -4], [62, 4],
], tau);
export const vehX = (tau: number) => track([
  [0, 0], [15, -6], [18, 4], [24, 0], [62, 0],
], tau);
/** An-12 centre: hook overhead, parked/takeoff beats, drop run, flies away. */
export const planeY = (tau: number) => track([
  [0, 28], [3, 30], [6, 3.4], [9, 26], [15, 3.4], [24, 3.4], [27, 12],
  [30, 27], [42, 30], [48, 34], [57, 40], [62, 32],
], tau);
export const planeZ = (tau: number) => track([
  [0, 34], [3, 18], [6, 44], [9, 30], [15, 52], [24, 40], [27, 6],
  [30, 38], [36, 34], [42, 2], [48, -46], [57, -90], [62, 24],
], tau);
/** ramp door open 0..1 */
export const ramp = (tau: number) =>
  Math.max(smooth(tau / 0.8) * (1 - smooth((tau - 4) / 1)),
    smooth((tau - 35) / 1.5) * (1 - smooth((tau - 44) / 2)),
    smooth((tau - 60.5) / 1));
/** multi-dome canopy bloom 0..1 (separate-drop beat, hook, real drop, rocket) */
export const bloom = (tau: number) => Math.max(
  smooth((tau - 0.6) / 1.6) * (1 - smooth((tau - 4.5) / 1)),
  smooth((tau - 7) / 2) * (1 - smooth((tau - 14) / 1.5)),
  smooth((tau - 41) / 2.2) * (1 - smooth((tau - 47.5) / 1.2)),
  smooth((tau - 57.3) / 1) * (1 - smooth((tau - 60.3) / 0.8)),
);
/** canopy-fear imagination beat 33-36: one dome tears, then snap back */
export const tear = (tau: number) => smooth((tau - 33.6) / 0.8) * (1 - smooth((tau - 35.4) / 0.5));
/** landing squash + snow burst envelope */
export const slam = (tau: number) => Math.max(
  smooth((tau - 47.1) / 0.25) * (1 - smooth((tau - 48.6) / 1.2)),
  smooth((tau - 59.7) / 0.25) * (1 - smooth((tau - 60.6) / 0.8)),
);
export const hatch = (tau: number) => smooth((tau - 49.6) / 1.2) * (1 - smooth((tau - 55.5) / 1));
/** rocket brake flame (Reaktavr beat) */
export const rocket = (tau: number) => smooth((tau - 58.6) / 0.5) * (1 - smooth((tau - 59.9) / 0.4));
/** cosmonaut-seat x-ray reveal */
export const xray = (tau: number) => smooth((tau - 18.4) / 1) * (1 - smooth((tau - 32.8) / 0.8));
/** separate paratroopers drift apart (comedy) 9-15 s, positions for cast anchors */
export const jumperA = (tau: number): V3 => [-7 - 6 * smooth((tau - 9) / 5),
  track([[9, 15], [12, 8], [15, 1.4], [62, 1.4]], tau), 6 - 8 * smooth((tau - 9) / 5)];
export const jumperB = (tau: number): V3 => [7 + 7 * smooth((tau - 9) / 5),
  track([[9, 16], [12, 9], [15, 1.4], [62, 1.4]], tau), -2 + 9 * smooth((tau - 9) / 5)];

export const vehPos = (tau: number): V3 => [vehX(tau), vehY(tau), vehZ(tau)];
/** crew heads poking from hatches (visible in hook/fall/hatch beats) */
export const zuevPos = (tau: number): V3 => { const v = vehPos(tau); return [v[0] - 0.9, v[1] + 1.55, v[2] - 1.2]; };
export const alexPos = (tau: number): V3 => { const v = vehPos(tau); return [v[0] + 0.9, v[1] + 1.55, v[2] + 0.6]; };
export const generalPos = (): V3 => [9, 0.2, 18];
export const searcherPos = (tau: number): V3 => [-10 + 5 * Math.sin(tau * 0.9), 0.2, -8 + 4 * Math.cos(tau * 0.7)];

export type SkyState = {
  tau: number; veh: V3; planeY: number; planeZ: number; ramp: number;
  bloom: number; tear: number; slam: number; hatch: number; rocket: number; xray: number;
};
export const skyState = (id: number, t: number): SkyState => {
  const tau = SHOTS[id - 1].tau(t);
  return { tau, veh: vehPos(tau), planeY: planeY(tau), planeZ: planeZ(tau),
    ramp: ramp(tau), bloom: bloom(tau), tear: tear(tau), slam: slam(tau),
    hatch: hatch(tau), rocket: rocket(tau), xray: xray(tau) };
};

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "airfield" | "separate" | "search" | "general" |
  "seats" | "platform" | "takeoff" | "crew" | "nopara" | "fear" | "ramp" |
  "fall" | "bloom" | "land" | "hatch" | "alive" | "drive" | "rocket" | "loop" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "airfield"], [6, 9, "separate"], [9, 12, "separate"],
  [12, 15, "search"], [15, 18, "general"], [18, 21, "seats"], [21, 24, "platform"],
  [24, 27, "takeoff"], [27, 30, "crew"], [30, 33, "nopara"], [33, 36, "fear"],
  [36, 39, "ramp"], [39, 42, "fall"], [42, 45, "bloom"], [45, 48, "land"],
  [48, 51, "hatch"], [51, 54, "alive"], [54, 57, "drive"], [57, 60, "rocket"],
  [60, 62, "loop"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 17 ? "golden" : "day", mode, tau: (t) => t,
}));
export const XFADE: Record<number, number> = { 7: 8, 8: 8, 11: 8, 12: 8 };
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
export const diagramShot = (_id: number) => false;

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

// 1 hook: ramp POV side tracking, vehicle sliding out, crew shocked
const C1 = (f: number) => { const t = T(f), v = vehPos(t);
  return dolly([v[0] + 17, v[1] + 3, v[2] + 14], [v[0], v[1] + 1.5, v[2] - 2], pushK(f, 0, 0.0022), { fov: 44 }); };
// 2 snowy airfield wide: paratroopers march, plane parked, 1973 label
const C2 = (f: number) => dolly([30, 9, 58], [0, 3, 30], pushK(f, S(3), 0.0016), { fov: 42 });
// 3 separate drop: vehicle under canopies alone
const C3 = (f: number) => { const t = T(f), v = vehPos(t);
  return { pos: [v[0] + 24, v[1] + 6, v[2] + 20] as V3, look: [v[0], v[1] + 3, v[2]] as V3, fov: 42, roll: 0 }; };
// 4 crew jumps separately, drifting apart
const C4 = (f: number) => { const t = T(f), a = jumperA(t), b = jumperB(t);
  return { pos: [0, 13, 30] as V3, look: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 2, 0] as V3, fov: 44, roll: 0.02 }; };
// 5 search in snow, clock beat, vehicle far away
const C5 = (f: number) => { const t = T(f), s = searcherPos(t);
  return dolly([s[0] + 10, 4.5, s[2] + 13], [s[0], 2, s[2]], pushK(f, S(12), 0.002), { fov: 42 }); };
// 6 general points: crew inside!
const C6 = (f: number) => { const g = generalPos();
  return dolly([g[0] + 9, 4.5, g[2] + 12], [g[0] - 3, 2.2, g[2] - 2], pushK(f, S(15), 0.0024), { fov: 40 }); };
// 7 x-ray hull: cosmonaut seats bolted in
const C7 = (f: number) => { const t = T(f), v = vehPos(t);
  return dolly([v[0] + 13, v[1] + 4, v[2] - 13], [v[0], v[1] + 1.2, v[2]], pushK(f, S(18), 0.002), { fov: 40 }); };
// 8 platform + canopy pack close
const C8 = (f: number) => { const t = T(f), v = vehPos(t);
  return dolly([v[0] - 14, v[1] + 5, v[2] + 14], [v[0], v[1] + 2, v[2]], pushK(f, S(21), 0.002), { fov: 42 }); };
// 9 takeoff: An-12 lifts off snowy runway
const C9 = (f: number) => { const t = T(f);
  return { pos: [26, 5, 34] as V3, look: [0, planeY(t) + 2, planeZ(t)] as V3, fov: 44, roll: 0 }; };
// 10 crew close: belts, general salutes below (cutaway feel)
const C10 = (f: number) => { const t = T(f), v = vehPos(t);
  return dolly([v[0] + 8, v[1] + 3.4, v[2] - 9], [v[0], v[1] + 1.8, v[2]], pushK(f, S(27), 0.0026, 0.004, 30), { fov: 40 }); };
// 11 no personal parachute cross-section
const C11 = (f: number) => { const t = T(f), v = vehPos(t);
  return dolly([v[0] + 15, v[1] + 3, v[2] + 4], [v[0], v[1] + 1.6, v[2]], pushK(f, S(30), 0.0018), { fov: 40, roll: -0.02 }); };
// 12 fear: canopy tear imagination
const C12 = (f: number) => { const t = T(f), v = vehPos(t);
  return { pos: [v[0] + 12, v[1] - 5, v[2] + 15] as V3, look: [v[0], v[1] + 6, v[2]] as V3, fov: 44, roll: 0.03 }; };
// 13 ramp opens, platform slides back
const C13 = (f: number) => { const t = T(f), v = vehPos(t);
  return dolly([v[0] - 16, v[1] + 4, v[2] + 16], [v[0], v[1] + 2, v[2] + 4], pushK(f, S(36), 0.002), { fov: 42 }); };
// 14 free fall, camera falls alongside, wind streaks
const C14 = (f: number) => { const t = T(f), v = vehPos(t), u = glide((f - S(39)) / S(3));
  return { pos: [v[0] + 15 - u * 4, v[1] + 2 + u * 3, v[2] + 13] as V3,
    look: [v[0], v[1] + 1.5, v[2]] as V3, fov: 46, roll: 0.04 }; };
// 15 canopies bloom one by one, jerk
const C15 = (f: number) => { const t = T(f), v = vehPos(t);
  return { pos: [v[0] + 20, v[1] - 3, v[2] + 18] as V3, look: [v[0], v[1] + 6, v[2]] as V3, fov: 44, roll: 0 }; };
// 16 seven tons slam into snow, ground level
const C16 = (f: number) => { const t = T(f), v = vehPos(t);
  return dolly([v[0] + 18, 3.2, v[2] + 16], [v[0], Math.max(2, v[1]), v[2]], pushK(f, S(45), 0.0016), { fov: 44 }); };
// 17 stillness, slow push, hatch opens
const C17 = (f: number) => { const t = T(f), v = vehPos(t);
  return dolly([v[0] + 11, 3.6, v[2] - 11], [v[0], v[1] + 1.6, v[2]], pushK(f, S(48), 0.0028), { fov: 40 }); };
// 18 both alive, thumbs-up
const C18 = (f: number) => { const t = T(f), v = vehPos(t);
  return dolly([v[0] + 12, 4.4, v[2] + 13], [v[0], v[1] + 2, v[2]], pushK(f, S(51), 0.0022), { fov: 42 }); };
// 19 drive off through snow, golden
const C19 = (f: number) => { const t = T(f), v = vehPos(t);
  return { pos: [v[0] + 17, 5, v[2] + 15] as V3, look: [v[0], v[1] + 1.5, v[2] - 4] as V3, fov: 44, roll: 0 }; };
// 20 rocket-brake variant
const C20 = (f: number) => { const t = T(f), v = vehPos(t);
  return { pos: [v[0] - 18, 4, v[2] + 16] as V3, look: [v[0], Math.max(2.5, v[1]), v[2]] as V3, fov: 44, roll: -0.02 }; };
// 21 loop echo: falling vehicle wide, hook frame again
const C21 = (f: number) => { const t = T(f), v = vehPos(t), u = glide((f - S(60)) / S(2));
  return { pos: [v[0] + 22 + u * 10, v[1] + 5, v[2] + 20 + u * 8] as V3,
    look: [v[0], v[1] + 2, v[2]] as V3, fov: 44, roll: 0 }; };

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C21]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[41.4, 0.6], [47.2, 1.0], [49.8, 0.4], [58.8, 0.5], [59.8, 0.8]];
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
const vehFocus = (f: number): V3 => { const v = vehPos(T(f)); return [v[0], v[1] + 2, v[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: vehFocus },
  { f: S(3), cInf: 0 },
  { f: S(6), cInf: 8, focus: vehFocus },
  { f: S(12), cInf: 12 },
  { f: S(15), cInf: 12 },
  { f: S(18), cInf: 6 },
  { f: S(24), cInf: 0 },
  { f: S(27), cInf: 12, focus: vehFocus },
  { f: S(36), cInf: 8, focus: vehFocus },
  { f: S(42), cInf: 0 },
  { f: S(45), cInf: 8, focus: vehFocus },
  { f: S(48), cInf: 12, focus: vehFocus },
  { f: S(54), cInf: 0 },
  { f: S(57), cInf: 8, focus: vehFocus },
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
