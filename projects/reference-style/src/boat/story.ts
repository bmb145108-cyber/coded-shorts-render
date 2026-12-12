// Boat on Rails (Big Chute Marine Railway) — timeline, physics, camera.
// Fork pattern from ../panama/story.ts. 21 beats from workers/boat-rails-script.md.
// Tau = voice seconds (158 words, ~62 s with tail). Pure functions of tau.
// World axes: track runs along z. Low pool z>40 (y=0), high pool z<-40
// (y=17.7 = 58 ft), granite ridge between. Boat travels +z -> -z.
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export const D0 = 0; // low-pool water level (build.ts parity)
export const RISE = 17.7; // 58 ft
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

/** rail head height along the incline: submerged at both ends */
export const trackY = (z: number) => 6.85 - 0.1475 * z; // z=60 -> -2, z=-60 -> 15.7
export const SLOPE = Math.atan(0.1475);

/** boat centre z. Hook (0-5 s) is already mid-rise; 5-17 s explanation/diagram
 *  beats reset her to the low pool approach; then one continuous crossing. */
export const boatZ = (tau: number) => track([
  [0, 34], [5, 23], [8, 56], [14, 58], [17, 57], [20, 49], [23, 47], [26, 45],
  [29, 42], [32, 33], [35, 20], [38, 6], [41, -4], [44, -13], [47, -21],
  [50, -28], [53, -35], [56, -42], [59, -50], [62, -68],
], tau);
/** boat waterline height: floating, cradle lift (level platform), splash-in high pool */
export const boatY = (tau: number) => track([
  [0, 5.2], [5, 7.0], [8, 0.4], [17, 0.4], [20, 1.2], [23, 1.6], [26, 2.0],
  [29, 3.4], [32, 5.6], [35, 8.2], [38, 10.6], [41, 12.2], [44, 13.6],
  [47, 14.8], [50, 15.9], [53, 16.9], [56, 17.6], [59, 18.0], [62, 18.1],
], tau);
/** cradle engagement 0..1 (slings hug + cables load, 23-29 s) */
export const engage = (tau: number) =>
  tau < 8 ? 1 : smooth((tau - 21) / 5) * (1 - smooth((tau - 58.5) / 1.5));
export const cableTension = (tau: number) =>
  0.15 + 0.8 * engage(tau) * (tau > 29 && tau < 56 ? 1 : 0.75);
/** drip intensity while the hull leaves the water */
export const drip = (tau: number) =>
  Math.max(smooth((tau - 0) / 0.5) * (1 - smooth((tau - 5) / 1)),
    smooth((tau - 28) / 1.5) * (1 - smooth((tau - 36) / 3)));
export const splash = (tau: number) => smooth((tau - 58.6) / 0.7) * (1 - smooth((tau - 60.5) / 1.5));
/** lamprey: stuck to hull until it falls off mid-climb (56-59 s beat, falls ~57.5) */
export const lampreyFall = (tau: number) => smooth((tau - 56.8) / 1.6);

export const boatPos = (tau: number): V3 => [0, boatY(tau), boatZ(tau)];
export const captainPos = (tau: number): V3 => [2.2, boatY(tau) + 3.1, boatZ(tau) + 5.5];
export const operatorPos = (tau: number): V3 =>
  [8.5, Math.max(1.2, trackY(boatZ(tau)) + 1.2), boatZ(tau) + 10];
export const engineerPos = (): V3 => [11, 9.2, 2]; // on the ridge by the tracks
export const driverPos = (): V3 => [14.5, 11.4, -12]; // beside the stopped car at road crossing

export type BoatState = {
  tau: number; boatZ: number; boatY: number; engage: number; tension: number;
  drip: number; splash: number; lampreyFall: number;
};
export const boatState = (id: number, t: number): BoatState => {
  const tau = SHOTS[id - 1].tau(t);
  return { tau, boatZ: boatZ(tau), boatY: boatY(tau), engage: engage(tau),
    tension: cableTension(tau), drip: drip(tau), splash: splash(tau), lampreyFall: lampreyFall(tau) };
};

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "ridge" | "diagram" | "cradle" | "rise" | "road" |
  "level" | "capacity" | "lamprey" | "exit" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 5, "hook"], [5, 8, "ridge"], [8, 11, "ridge"],
  [11, 14, "diagram"], [14, 17, "diagram"], [17, 20, "cradle"], [20, 23, "cradle"],
  [23, 26, "cradle"], [26, 29, "rise"], [29, 32, "rise"], [32, 35, "rise"],
  [35, 38, "road"], [38, 41, "road"], [41, 44, "level"], [44, 47, "level"],
  [47, 50, "level"], [50, 53, "capacity"], [53, 56, "lamprey"], [56, 59, "lamprey"],
  [59, 62, "exit"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 19 ? "golden" : "day", mode, tau: (t) => t,
}));
/** crossfade into/out of diagram dioramas (shots 5, 15, 19) */
export const XFADE: Record<number, number> = { 5: 8, 7: 8, 15: 8, 16: 8, 19: 8, 20: 8 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** diagram diorama centre (world builds panels here, away from the main scene) */
export const DIAGRAM_C: V3 = [72, 10, 0];
export const diagramShot = (id: number) => id === 5 || id === 6 || id === 15 || id === 19;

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

// 1 hook: low side tracking, boat dripping out of the water on rails
const C1 = (f: number) => { const t = T(f), b = boatPos(t);
  return dolly([b[0] + 19, b[1] + 2.5, b[2] + 15], [b[0], b[1] + 2.8, b[2] - 2], pushK(f, 0, 0.0022), { fov: 44 }); };
// 2 aerial pull-back: whole paradox, boat climbing the ridge
const C2 = (f: number) => { const t = T(f), u = glide((f - S(3)) / S(2));
  return { pos: [34 + u * 26, 26 + u * 22, boatZ(t) + 34 + u * 30] as V3,
    look: [0, 9, boatZ(t) - 8] as V3, fov: 44, roll: 0 }; };
// 3 cross-section side dolly along the ridge, both water levels + 58 FT label
const C3 = (f: number) => dolly([46, 15, 26], [0, 8, -4], pushK(f, S(5), 0.0016), { fov: 42 });
// 4 granite close-up, engineer at the rock
const C4 = (f: number) => { const e = engineerPos();
  return dolly([e[0] + 9, e[1] + 3.4, e[2] + 12], [e[0] - 3, e[1] + 1.4, e[2] - 2], pushK(f, S(8), 0.0024), { fov: 40 }); };
// 5-6 lock diagram diorama (ghost chamber fills, then X)
const C5 = (f: number) => dolly([DIAGRAM_C[0] + 3, DIAGRAM_C[1] + 6, DIAGRAM_C[2] - 36],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 1, DIAGRAM_C[2]], pushK(f, S(11), 0.002), { fov: 40 });
const C6 = (f: number) => dolly([DIAGRAM_C[0] - 10, DIAGRAM_C[1] + 9, DIAGRAM_C[2] - 30],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 1, DIAGRAM_C[2]], pushK(f, S(14), 0.0026), { fov: 40, roll: 0.03 });
// 7 waterline: boat noses into the submerged cradle
const C7 = (f: number) => { const t = T(f), b = boatPos(t);
  return dolly([b[0] + 15, 2.2, b[2] - 17], [b[0], 2.2, b[2] + 2], pushK(f, S(17), 0.002), { fov: 42 }); };
// 8 half-underwater tracking along the submerged rails
const C8 = (f: number) => { const t = T(f), u = glide((f - S(20)) / S(3));
  return { pos: [13, 0.6, boatZ(t) + 14 - u * 20] as V3, look: [0, 0.4, boatZ(t) - 4] as V3, fov: 44, roll: 0 }; };
// 9 slings close-up, operator lever
const C9 = (f: number) => { const t = T(f), b = boatPos(t), o = operatorPos(t);
  return dolly([o[0] + 7, o[1] + 3, o[2] - 10], [b[0] + 2, b[1] + 0.8, b[2] + 3], pushK(f, S(23), 0.0024), { fov: 40 }); };
// 10 cable ECU: taut strands up the incline to the winch house
const C10 = (f: number) => { const t = T(f), b = boatPos(t);
  return dolly([b[0] + 4.2, b[1] + 1.2, b[2] + 9], [b[0] + 1.5, b[1] + 3.4, b[2] - 14], pushK(f, S(26), 0.0028), { fov: 38, roll: -0.02 }); };
// 11 low angle tilt-up as the boat rises dripping into the air
const C11 = (f: number) => { const t = T(f), b = boatPos(t);
  return { pos: [b[0] + 17, 1.6, b[2] + 16] as V3, look: [b[0], b[1] + 2.6, b[2]] as V3, fov: 44, roll: 0 }; };
// 12 wide side: three-storey carriage scale vs tiny operator
const C12 = (f: number) => { const t = T(f), b = boatPos(t);
  return dolly([b[0] + 30, b[1] + 4, b[2] + 6], [b[0], b[1] + 1, b[2]], pushK(f, S(32), 0.0016), { fov: 42 }); };
// 13 road level: boat crosses the road, car stopped, driver shocked
const C13 = (f: number) => { const t = T(f), b = boatPos(t);
  return dolly([24, 12.6, -2], [b[0], b[1] + 2, b[2]], pushK(f, S(35), 0.0018), { fov: 42 }); };
// 14 under-boat: only rails and grass below, captain peeks down
const C14 = (f: number) => { const t = T(f), b = boatPos(t);
  return { pos: [b[0] + 10, b[1] - 6.5, b[2] + 13] as V3, look: [b[0], b[1] + 1.5, b[2]] as V3, fov: 44, roll: 0.02 }; };
// 15 dual-track x-ray diorama
const C15 = (f: number) => dolly([DIAGRAM_C[0] + 2, DIAGRAM_C[1] + 5, DIAGRAM_C[2] - 34],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 0.5, DIAGRAM_C[2]], pushK(f, S(41), 0.002), { fov: 40 });
// 16 wheel close-up tracking: bogies on different rails, platform level
const C16 = (f: number) => { const t = T(f), b = boatPos(t);
  return { pos: [b[0] + 9.5, b[1] - 3.4, b[2] + 8] as V3, look: [b[0] + 2.5, b[1] - 4.2, b[2] - 6] as V3, fov: 40, roll: 0 }; };
// 17 deck close-up: coffee cup stays level, captain grin
const C17 = (f: number) => { const t = T(f), c = captainPos(t);
  return dolly([c[0] + 6.5, c[1] + 2.2, c[2] - 8], [c[0] - 0.8, c[1] + 1.2, c[2] + 1], pushK(f, S(47), 0.0022, 0.004, 30), { fov: 40 }); };
// 18 aerial orbit: capacity labels, small boats queueing below
const C18 = (f: number) => { const t = T(f), u = glide((f - S(50)) / S(3)), a = 0.7 + u * 0.55;
  return { pos: [Math.sin(a) * 46, 34 + u * 8, boatZ(t) + Math.cos(a) * 46] as V3,
    look: [0, boatY(t) + 1, boatZ(t)] as V3, fov: 44, roll: 0 }; };
// 19 lamprey lock-highway diagram
const C19 = (f: number) => dolly([DIAGRAM_C[0] - 4, DIAGRAM_C[1] + 6, DIAGRAM_C[2] - 35],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 1, DIAGRAM_C[2]], pushK(f, S(53), 0.002), { fov: 40 });
// 20 tracking the hull as the lamprey drops off
const C20 = (f: number) => { const t = T(f), b = boatPos(t);
  return { pos: [b[0] + 14, b[1] + 1, b[2] + 11] as V3, look: [b[0] + 2, b[1] - 0.6, b[2] - 2] as V3, fov: 42, roll: 0 }; };
// 21 crane-out golden: splash-in on the high pool, sail away, loop echo
const C21 = (f: number) => { const t = T(f), u = glide((f - S(59)) / S(3));
  return { pos: [30 + u * 26, 26 + u * 20, boatZ(t) + 40 + u * 26] as V3,
    look: [0, RISE + 2, boatZ(t) - 6] as V3, fov: 44, roll: 0 }; };

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C21]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[23.2, 0.5], [26.2, 0.6], [35.4, 0.5], [57.0, 0.4], [58.8, 0.9]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
// framing fix 2026-12-12: per-shot pull-back (labels cropped, wall shots)
const PULL: Record<number, number> = { 1: 1.35, 2: 1.15, 3: 1.45, 4: 1.4, 5: 1.3, 6: 1.3, 7: 1.45, 8: 1.45, 9: 1.4, 10: 1.45, 11: 1.4, 12: 1.25, 13: 1.4, 14: 1.4, 15: 1.3, 16: 1.4, 17: 1.3, 18: 1.2, 19: 1.35, 20: 1.4, 21: 1.2 };
export const camAt = (id: number, f: number): Cam => {
  const raw = run(CAMS[id], f), k = PULL[id] ?? 1.35;
  const p = raw.pos.map((v, i) => raw.look[i] + (v - raw.look[i]) * k) as V3;
  p[1] += 5; // lift above foreground trees/walls
  const c: Cam = { ...raw, pos: p };
  const a = kickAt(T(f));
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
const boatFocus = (f: number): V3 => { const b = boatPos(T(f)); return [b[0], b[1] + 2.4, b[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: boatFocus },
  { f: S(3), cInf: 0 },                    // aerial paradox readable
  { f: S(5), cInf: 0 },                    // cross-section + label
  { f: S(8), cInf: 12 },
  { f: S(11), cInf: 6 },                   // diagrams
  { f: S(17), cInf: 10, focus: boatFocus },
  { f: S(23), cInf: 12 },
  { f: S(26), cInf: 16 },                  // cable ECU
  { f: S(29), cInf: 8, focus: boatFocus },
  { f: S(35), cInf: 0 },                   // road wide
  { f: S(41), cInf: 6 },
  { f: S(44), cInf: 14 },
  { f: S(47), cInf: 12, focus: (f) => { const c = captainPos(T(f)); return [c[0], c[1] + 2, c[2]]; } },
  { f: S(50), cInf: 0 },
  { f: S(53), cInf: 6 },
  { f: S(56), cInf: 10, focus: boatFocus },
  { f: S(59), cInf: 0 },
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
