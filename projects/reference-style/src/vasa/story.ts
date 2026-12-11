// Vasa (Sank in 20 Minutes) — timeline, physics, camera.
// Fork pattern from ../panama/story.ts + ../boat/story.ts. 21 beats from
// workers/vasa-script.md. Tau = voice seconds (153 words, ~62 s with tail).
// Pure functions of tau so any frame renders standalone; complete motion.
// World axes: ship sails along z (bow -z), quay/town at +x, water y=0,
// seabed y=-18. Ship is stylised ~62 units long, masts to ~42 (69 m / 50 m+
// story numbers carried by labels, not literal scale vs characters).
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
const pulse = (tau: number, a: number, b: number, c: number, d: number) =>
  smooth((tau - a) / (b - a)) * (1 - smooth((tau - c) / (d - c)));

// ---------------- story physics ----------------
/** heel angle (rad, + = top falls toward -x/port). Hook is the sinking
 *  moment; flashback resets upright; test rolls grow; gust 1 recovers,
 *  gust 2 does not; salvage straightens her; loop returns to the hook. */
export const heel = (tau: number) => {
  if (tau < 3) return 0.05 + 0.30 * smooth(tau / 2.7); // hook: fell over
  if (tau < 24) return 0.018 * Math.sin(tau * 0.9); // gentle harbour roll
  if (tau < 30) { // 30-men stability test: each crossing rolls her further
    const u = (tau - 24) / 6;
    return (0.03 + 0.13 * u) * Math.sin((tau - 24) * 2.1);
  }
  if (tau < 36) return 0.02 * Math.sin(tau * 0.8) + 0.02 * smooth((tau - 33) / 3);
  if (tau < 42) return 0.03 + 0.20 * pulse(tau, 36, 38.2, 39.2, 41.6); // gust 1, recovered
  if (tau < 51) return 0.04 + 0.46 * smooth((tau - 42) / 5.2); // gust 2: gunports under
  if (tau < 57) return 0.50 - 0.04 * smooth((tau - 51) / 3); // on the seabed
  if (tau < 60) return 0.46 * (1 - smooth((tau - 57.4) / 2.2)); // salvage straightens
  return 0.05 + 0.28 * smooth((tau - 60) / 1.9); // loop frame = hook
};
/** ship centre z: at the quay, sails out 30-48, sinks, museum, loop back */
export const shipZ = (tau: number) => {
  if (tau < 3) return -24 + tau * 1.2;
  if (tau < 30) return 8;
  if (tau < 57) return track([[30, 8], [36, -4], [42, -16], [48, -26], [54, -30], [57, -30]], tau);
  if (tau < 60) return track([[57, -30], [59, -8], [60, 0]], tau); // raised, to museum
  return track([[60, 0], [61, -14], [62, -24]], tau);
};
/** waterline height of the hull origin: floating 0, sunk -15.5, raised,
 *  museum pedestal +2.5, loop back on the water */
export const shipY = (tau: number) => {
  if (tau < 45) return 0;
  if (tau < 57) return -15.5 * smooth((tau - 45.5) / 6.5);
  if (tau < 60) return -15.5 + 18 * smooth((tau - 57) / 2.6);
  return 2.5 * (1 - smooth((tau - 60) / 0.8));
};
/** four sails raised for the salute; furled in harbour / salvage / museum */
export const sailsOpen = (tau: number) => {
  if (tau < 3) return 1;
  if (tau < 33) return 0.12;
  if (tau < 54) return 0.12 + 0.88 * smooth((tau - 33) / 2.4);
  if (tau < 60) return 0.12;
  return 0.12 + 0.88 * smooth((tau - 60.4) / 1.2);
};
/** gunport lids open for the salute and never closed again in time */
export const gunportsOpen = (tau: number) => {
  if (tau < 3) return 1;
  if (tau < 33) return 0.15;
  if (tau < 57) return 0.15 + 0.85 * smooth((tau - 33) / 1.6);
  return 0.15;
};
export const gust = (tau: number) =>
  Math.max(pulse(tau, 35.6, 37.2, 38.4, 39.6), pulse(tau, 41.8, 43.6, 46.5, 49));
export const salute = (tau: number) => pulse(tau, 33.6, 34.2, 35.4, 36.4);
/** sea rushing through the lower gunports, then flooding the interior */
export const ingress = (tau: number) => smooth((tau - 45) / 2.4) * (1 - smooth((tau - 52) / 2));
export const flood = (tau: number) => smooth((tau - 45.5) / 4.5);
/** salvage pontoons + lift, 54-60 (time-lapse beat into museum) */
export const salvage = (tau: number) => smooth((tau - 55) / 3.4);
export const museumK = (tau: number) => (tau >= 58.6 && tau < 60.4 ? 1 : 0);
/** stability-test runners: side-to-side phase, -1..1 */
export const testRun = (tau: number) => Math.sin((tau - 24) * 2.1);

export const shipPos = (tau: number): V3 => [0, shipY(tau), shipZ(tau)];
/** captain on the sterncastle deck; heel lean approximated into x */
export const captainPos = (tau: number): V3 =>
  [-Math.sin(heel(tau)) * 13 + 2.4, shipY(tau) + 12.6, shipZ(tau) + 20];
export const kingPos = (): V3 => [24, 3.2, 16]; // quay / shipyard dais
export const admiralPos = (): V3 => [21, 3.2, 2]; // quay edge, stops the test
export const painterPos = (): V3 => [10.5, 7.5, 30]; // scaffold by the carved stern

export type VasaState = {
  tau: number; heel: number; shipZ: number; shipY: number; sails: number;
  gunports: number; gust: number; salute: number; ingress: number;
  flood: number; salvage: number; museum: number; testRun: number;
};
export const vasaState = (id: number, t: number): VasaState => {
  const tau = SHOTS[id - 1].tau(t);
  return {
    tau, heel: heel(tau), shipZ: shipZ(tau), shipY: shipY(tau),
    sails: sailsOpen(tau), gunports: gunportsOpen(tau), gust: gust(tau),
    salute: salute(tau), ingress: ingress(tau), flood: flood(tau),
    salvage: salvage(tau), museum: museumK(tau), testRun: testRun(tau),
  };
};

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "king" | "hero" | "scale" | "diagram" | "sculpture" |
  "test" | "admiral" | "sail" | "salute" | "gust" | "recover" | "gunport" |
  "seabed" | "salvage" | "museum" | "loop" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "king"], [6, 9, "hero"], [9, 12, "scale"],
  [12, 15, "diagram"], [15, 18, "sculpture"], [18, 21, "diagram"],
  [21, 24, "diagram"], [24, 27, "test"], [27, 30, "admiral"],
  [30, 33, "sail"], [33, 36, "salute"], [36, 39, "gust"], [39, 42, "recover"],
  [42, 45, "gust"], [45, 48, "gunport"], [48, 51, "diagram"],
  [51, 54, "seabed"], [54, 57, "salvage"], [57, 60, "museum"], [60, 62, "loop"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 17 ? "golden" : "day", mode, tau: (t) => t,
}));
/** crossfade into/out of the diagram dioramas (cannons 5, x-ray 7-8, interior 17) */
export const XFADE: Record<number, number> = { 5: 8, 6: 8, 7: 8, 9: 8, 17: 8, 18: 8 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** diagram diorama centre, away from the harbour scene */
export const DIAGRAM_C: V3 = [86, 12, 0];
export const diagramShot = (id: number) => id === 5 || id === 7 || id === 8 || id === 17;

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

// 1 hook: harbour wide, towering ship heels hard, crowd foreground
const C1 = (f: number) => { const t = T(f);
  return dolly([42, 13, shipZ(t) + 46], [-4, 14, shipZ(t)], pushK(f, 0, 0.002), { fov: 44, roll: 0.02 }); };
// 2 king on the quay pointing at the map / keel, ship behind
const C2 = (f: number) => { const k = kingPos();
  return dolly([k[0] + 9, k[1] + 3.2, k[2] - 12], [k[0] - 4, k[1] + 1.6, k[2] + 3], pushK(f, S(3), 0.0022), { fov: 40 }); };
// 3 low hero tilt-up: hull towers out of frame, carved stern
const C3 = (f: number) => { const t = T(f), u = glide((f - S(6)) / S(3));
  return { pos: [26, 2.5 + u * 7, shipZ(t) + 34] as V3, look: [0, 10 + u * 16, shipZ(t) + 6] as V3, fov: 44, roll: 0 }; };
// 4 scale: side dolly, tiny boats + 69 M label, mast to the sky
const C4 = (f: number) => { const t = T(f), u = glide((f - S(9)) / S(3));
  return { pos: [52 - u * 8, 16 + u * 10, shipZ(t) - 18 + u * 22] as V3, look: [0, 15, shipZ(t)] as V3, fov: 44, roll: 0 }; };
// 5 cannon decks diagram
const C5 = (f: number) => dolly([DIAGRAM_C[0] + 3, DIAGRAM_C[1] + 6, DIAGRAM_C[2] - 38],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 1, DIAGRAM_C[2]], pushK(f, S(12), 0.002), { fov: 40 });
// 6 stern carvings close-up, painters on the scaffold
const C6 = (f: number) => { const t = T(f), p = painterPos();
  return dolly([p[0] + 8, p[1] + 3, shipZ(t) + 44], [0, 11, shipZ(t) + 26], pushK(f, S(15), 0.0022), { fov: 40 }); };
// 7 x-ray top-heavy diagram
const C7 = (f: number) => dolly([DIAGRAM_C[0] - 6, DIAGRAM_C[1] + 7, DIAGRAM_C[2] - 36],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 1, DIAGRAM_C[2]], pushK(f, S(18), 0.002), { fov: 40, roll: 0.02 });
// 8 underwater hull diagram
const C8 = (f: number) => dolly([DIAGRAM_C[0] + 8, DIAGRAM_C[1] + 2, DIAGRAM_C[2] - 36],
  [DIAGRAM_C[0], DIAGRAM_C[1] - 1, DIAGRAM_C[2]], pushK(f, S(21), 0.0022), { fov: 40, roll: -0.02 });
// 9 deck-level tracking: thirty men run side to side, roll grows
const C9 = (f: number) => { const t = T(f);
  return { pos: [19, 15.5, shipZ(t) - 6 + testRun(t) * 3] as V3, look: [-2, 12.5, shipZ(t) + 8] as V3, fov: 42, roll: heel(t) * 0.35 }; };
// 10 admiral stops the test, ship leaning behind him
const C10 = (f: number) => { const a = admiralPos();
  return dolly([a[0] + 8, a[1] + 3, a[2] - 11], [a[0] - 5, a[1] + 2.2, a[2] + 5], pushK(f, S(27), 0.0024, 0.004, 30), { fov: 40 }); };
// 11 ropes cast off, she glides out past the crowd
const C11 = (f: number) => { const t = T(f);
  return dolly([40, 10, shipZ(t) + 38], [0, 13, shipZ(t)], pushK(f, S(30), 0.0018), { fov: 44 }); };
// 12 four sails open + salute smoke from the gunports
const C12 = (f: number) => { const t = T(f);
  return dolly([-38, 18, shipZ(t) + 30], [0, 16, shipZ(t)], pushK(f, S(33), 0.002), { fov: 44, roll: -0.02 }); };
// 13 first gust: wind streaks fill the sails, crew grab rails
const C13 = (f: number) => { const t = T(f);
  return dolly([36, 14, shipZ(t) - 30], [-3, 15, shipZ(t) + 4], pushK(f, S(36), 0.002), { fov: 44, roll: 0.03 }); };
// 14 she recovers: captain relief close, crowd cheers again
const C14 = (f: number) => { const t = T(f), c = captainPos(t);
  return dolly([c[0] + 10, c[1] + 3, c[2] - 12], [c[0] - 2, c[1] + 1.6, c[2] + 2], pushK(f, S(39), 0.0022), { fov: 40 }); };
// 15 stronger gust: wide, she does not stop this time
const C15 = (f: number) => { const t = T(f), u = glide((f - S(42)) / S(3));
  return { pos: [46 - u * 8, 16 + u * 6, shipZ(t) + 40] as V3, look: [-4, 13, shipZ(t)] as V3, fov: 44, roll: 0.03 }; };
// 16 gunport ECU: lower ports dip under, sea rushes in
const C16 = (f: number) => { const t = T(f);
  return dolly([-17, 3.2, shipZ(t) + 14], [-6, 2.2, shipZ(t) - 2], pushK(f, S(45), 0.0026), { fov: 38, roll: 0.04 }); };
// 17 interior flooding diagram
const C17 = (f: number) => dolly([DIAGRAM_C[0] + 2, DIAGRAM_C[1] + 5, DIAGRAM_C[2] - 37],
  [DIAGRAM_C[0], DIAGRAM_C[1], DIAGRAM_C[2]], pushK(f, S(48), 0.002), { fov: 40 });
// 18 somber wide: masts above the harbour, rescue boats, 32 M label
const C18 = (f: number) => { const t = T(f), u = glide((f - S(51)) / S(3));
  return { pos: [44 + u * 16, 20 + u * 12, shipZ(t) + 48] as V3, look: [0, 6, shipZ(t)] as V3, fov: 44, roll: 0 }; };
// 19 time-lapse salvage: pontoons, divers' boats, she rises
const C19 = (f: number) => { const t = T(f);
  return dolly([42, 15, shipZ(t) + 42], [0, 8 + shipY(t) * 0.4, shipZ(t)], pushK(f, S(54), 0.0018), { fov: 44 }); };
// 20 museum hall crane-out: visitors tiny below the hull
const C20 = (f: number) => { const u = glide((f - S(57)) / S(3));
  return { pos: [34 + u * 20, 18 + u * 14, 44 + u * 18] as V3, look: [0, 16, 0] as V3, fov: 44, roll: 0 }; };
// 21 loop frame: hook framing again, heel returning
const C21 = (f: number) => { const t = T(f);
  return dolly([42, 13, shipZ(t) + 46], [-4, 14, shipZ(t)], pushK(f, S(60), 0.002), { fov: 44, roll: 0.02 }); };

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C21]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[2.2, 0.7], [27.2, 0.5], [34.0, 0.8], [37.4, 0.6], [44.2, 0.7], [46.0, 0.9]];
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
const shipFocus = (f: number): V3 => [0, shipY(T(f)) + 14, shipZ(T(f))];
export const DOF: Dof[] = [
  { f: 0, cInf: 8, focus: shipFocus },
  { f: S(3), cInf: 12 },
  { f: S(6), cInf: 0 },                    // hero / scale readable
  { f: S(12), cInf: 6 },                   // diagrams
  { f: S(15), cInf: 12 },
  { f: S(18), cInf: 6 },
  { f: S(24), cInf: 10, focus: shipFocus },
  { f: S(27), cInf: 12 },
  { f: S(30), cInf: 0 },                   // sail-out / salute wides
  { f: S(39), cInf: 12 },
  { f: S(42), cInf: 0 },
  { f: S(45), cInf: 16 },                  // gunport ECU
  { f: S(48), cInf: 6 },
  { f: S(51), cInf: 0 },                   // seabed / salvage / museum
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
