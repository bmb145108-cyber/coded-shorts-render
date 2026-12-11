// Panama Canal mules — story timeline, physics and camera grammar.
// Fork-adapted from ../bridge/story.ts (helpers copied, bridge story replaced).
// Reference spec (Ali's supplied Shorts): spacious muted warm scene (sand, soft
// sage green, slate), simple bean characters INSIDE the scene at large scale,
// continuous gliding camera, a new angle every 2-3 s, complete motion every
// frame, no game HUD. Tau = voice time in seconds (panama-words.json, 58.75 s
// voice + tail = 62 s). Every state function is a pure function of tau so any
// frame renders standalone.
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export const D0 = 14; // lock wall top / mule track level (m)
export const LOCK_HALF = 18; // chamber inner half-width (x = -18..18)
export const WALL_OUT = 24; // wall outer face
export const SHIP_HALF = 16; // ship beam half-width -> 2 m visual gap each side ("about two feet")
export const SHIP_LEN = 96;
export const TRACK_X = 21; // mule rack-rail centreline on each wall top
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
/** smoothstep-interpolated keyframe track (no velocity pops at keys) */
const track = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + (y1 - y0) * smooth((x - x0) / (x1 - x0));
  }
  return pts[pts.length - 1][1];
};

// ---------------- story physics ----------------
/** ship centre z: bow toward -z (exit gate), stern +z (entry gate, bridge tower) */
export const shipZ = (tau: number) =>
  track([[0, 6], [9, 3], [21, 0], [33, -2], [42, -3], [48, -4], [54, -20], [60, -38], [62, -44]], tau);
/** sideways drift: gust pushes +x toward the wall (gap 2 m, 0.45 m left), cables win;
 *  second drift -x, cables centre her again. The tension IS the story. */
export const driftX = (tau: number) =>
  track([[0, 0], [18, 0], [20.6, 1.55], [23, 0.25], [24.5, 0], [27, 0], [28.6, -1.5], [30.5, 0], [62, 0]], tau);
/** chamber water level: low at entry, gravity lift 42-48 s, ship rises with it */
export const waterY = (tau: number) => 2 + 9 * smooth((tau - 42) / 6);
export const deckY = (tau: number) => waterY(tau) + 9; // main deck height
/** mitre gates 0 = shut, 1 = open. Entry shuts for the lift, exit opens for payoff. */
export const gateIn = (tau: number) => 1 - smooth((tau - 41) / 1.5);
export const gateOut = (tau: number) => smooth((tau - 48.5) / 2.5);
/** wind gust strength 18-21 s (leaves, cap grab, drift cause) */
export const gust = (tau: number) => smooth((tau - 18) / 1) * (1 - smooth((tau - 20.8) / 1.2));
export const liftK = (tau: number) => smooth((tau - 42) / 6);

// mules: 3 per wall (bow / mid / stern). Hero = index 3 (+x wall, bow, camera side).
export type MuleDef = { side: -1 | 1; zOff: number };
export const MULES: MuleDef[] = [
  { side: -1, zOff: -34 }, { side: -1, zOff: 0 }, { side: -1, zOff: 34 },
  { side: 1, zOff: -34 }, { side: 1, zOff: 0 }, { side: 1, zOff: 34 },
];
export const HERO_MULE = 3;
/** mules travel with the ship on the wall-top rack, stopping at the track ends */
export const muleZ = (i: number, tau: number) =>
  Math.max(-52, Math.min(52, shipZ(tau) + MULES[i].zOff));
export const mulePos = (i: number, tau: number): V3 =>
  [MULES[i].side * TRACK_X, D0, muleZ(i, tau)];
/** cable tension 0..1 per mule: slack, staggered lock-on jerk 21-23 s, drift side
 *  loads up, bow pulls / stern brakes, staggered release at the exit. */
export const tension = (i: number, tau: number) => {
  const lock = smooth((tau - (21 + (i % 3) * 0.45 + (MULES[i].side > 0 ? 0.2 : 0))) / 0.35);
  const rel = smooth((tau - (54 + (i % 3) * 0.5)) / 0.6);
  let t = 0.16 + 0.62 * lock * (1 - rel) + 0.1 * rel;
  const d = driftX(tau);
  if (Math.sign(d) === -MULES[i].side) t += 0.22 * Math.abs(d) / 1.55; // far-side cables hold her off the wall
  if (tau > 24 && tau < 27) t += MULES[i].zOff < 0 ? 0.14 : 0.08; // pull / brake beat
  return Math.min(1, t);
};
/** ship bollard (cable ship-end) in world space; moves with drift + lift */
export const bollardPos = (i: number, tau: number): V3 => [
  driftX(tau) + MULES[i].side * (SHIP_HALF - 0.6),
  deckY(tau) + 0.7,
  shipZ(tau) + MULES[i].zOff * 0.92,
];
// hero character anchor points (cast.ts stages the acting around these)
export const captainPos = (tau: number): V3 =>
  [driftX(tau) + 11.5, deckY(tau) + 13.2, shipZ(tau) + 39]; // bridge wing, stern tower
export const driverPos = (tau: number): V3 => {
  const m = mulePos(HERO_MULE, tau);
  return [m[0] + 2.6, D0, m[2] + 1.5]; // beside hero mule cab, wall top
};
export const engineerPos = (tau: number): V3 => [TRACK_X + 1.8, D0, shipZ(tau) - 8];

export type PanamaState = {
  tau: number; shipZ: number; driftX: number; waterY: number; deckY: number;
  gateIn: number; gateOut: number; gust: number; lift: number;
};
export const panamaState = (id: number, t: number): PanamaState => {
  const tau = SHOTS[id - 1].tau(t);
  return {
    tau, shipZ: shipZ(tau), driftX: driftX(tau), waterY: waterY(tau), deckY: deckY(tau),
    gateIn: gateIn(tau), gateOut: gateOut(tau), gust: gust(tau), lift: liftK(tau),
  };
};

// ---------------- shots (22, timed to the voice beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "cables" | "mule" | "numbers" | "gap" | "drift" | "lockon" |
  "pullbrake" | "centered" | "tons" | "force" | "wide" | "lift" | "culvert" | "exit" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
export const SHOTS: ShotDef[] = [
  { id: 1, a: S(0), b: S(2.5), light: "day", mode: "hook", tau: (t) => t },
  { id: 2, a: S(2.5), b: S(4.5), light: "day", mode: "hook", tau: (t) => t },
  { id: 3, a: S(4.5), b: S(6.5), light: "day", mode: "cables", tau: (t) => t },
  { id: 4, a: S(6.5), b: S(9), light: "day", mode: "mule", tau: (t) => t },
  { id: 5, a: S(9), b: S(12), light: "day", mode: "numbers", tau: (t) => t },
  { id: 6, a: S(12), b: S(15), light: "day", mode: "numbers", tau: (t) => t },
  { id: 7, a: S(15), b: S(18), light: "day", mode: "gap", tau: (t) => t },
  { id: 8, a: S(18), b: S(21), light: "day", mode: "drift", tau: (t) => t },
  { id: 9, a: S(21), b: S(24), light: "day", mode: "lockon", tau: (t) => t },
  { id: 10, a: S(24), b: S(27), light: "day", mode: "pullbrake", tau: (t) => t },
  { id: 11, a: S(27), b: S(30), light: "day", mode: "drift", tau: (t) => t },
  { id: 12, a: S(30), b: S(33), light: "day", mode: "centered", tau: (t) => t },
  { id: 13, a: S(33), b: S(36), light: "day", mode: "centered", tau: (t) => t },
  { id: 14, a: S(36), b: S(39), light: "day", mode: "tons", tau: (t) => t },
  { id: 15, a: S(39), b: S(42), light: "day", mode: "force", tau: (t) => t },
  { id: 16, a: S(42), b: S(45), light: "day", mode: "wide", tau: (t) => t },
  { id: 17, a: S(45), b: S(48), light: "day", mode: "lift", tau: (t) => t },
  { id: 18, a: S(48), b: S(51), light: "day", mode: "culvert", tau: (t) => t },
  { id: 19, a: S(51), b: S(54), light: "golden", mode: "exit", tau: (t) => t },
  { id: 20, a: S(54), b: S(57), light: "golden", mode: "exit", tau: (t) => t },
  { id: 21, a: S(57), b: S(60), light: "golden", mode: "hook", tau: (t) => t },
  { id: 22, a: S(60), b: TOTAL, light: "golden", mode: "wide", tau: (t) => t },
];
/** crossfade only into/out of the culvert cross-section diorama */
export const XFADE: Record<number, number> = { 18: 8, 19: 8 };
export const FLASH_AT = -100; // no flash in this story (kept for Bridge.tsx fork parity)

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera (grammar copied from bridge story.ts) ----------------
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
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });

// framings: spacious reference compositions — subject large, environment breathing
// around it, long soft shadows. Hero mule on +x wall; ship fills the background.
// 1 hook: low over the bank, hero mule foreground, cable diagonal up to the giant hull
const C1 = (f: number) => { const t = T(f), m = mulePos(HERO_MULE, t);
  return dolly([m[0] + 17, D0 + 5.5, m[2] - 23], [m[0] - 5, D0 + 3.2, m[2] + 7], pushK(f, 0, 0.0025), { fov: 44 }); };
// 2 captain MS on the bridge wing, tiny mule far below behind him
const C2 = (f: number) => { const t = T(f), c = captainPos(t);
  return dolly([c[0] + 9, c[1] + 2.4, c[2] - 11], [c[0] - 1, c[1] + 1.6, c[2] + 2], pushK(f, S(2.5), 0.002, 0.005, 30), { fov: 40 }); };
// 3 glide along the hero cable, winch -> bollard
const C3 = (f: number) => { const t = T(f), u = glide((f - S(4.5)) / S(2));
  const m = mulePos(HERO_MULE, t), b = bollardPos(HERO_MULE, t);
  const px = m[0] + (b[0] - m[0]) * u, py = D0 + 3.4 + (b[1] - D0) * u * 0.55, pz = m[2] + (b[2] - m[2]) * u;
  return { pos: [px + 5.5, py + 1.6, pz - 6] as V3, look: [px - 2, py - 0.6, pz + 3] as V3, fov: 42, roll: 0.02 }; };
// 4 hero mule 3/4 front, driver beside cab (character ~30% frame height)
const C4 = (f: number) => { const t = T(f), m = mulePos(HERO_MULE, t);
  return dolly([m[0] + 8.5, D0 + 3.1, m[2] - 10.5], [m[0] + 0.5, D0 + 2.2, m[2] + 1], pushK(f, S(6.5), 0.0022), { fov: 40, roll: -0.025 }); };
// 5 aerial: ship entering the chamber, beam reads against the walls
const C5 = (f: number) => { const t = T(f);
  return dolly([34, 58, shipZ(t) - 52], [0, 8, shipZ(t) + 6], pushK(f, S(9), 0.0016), { fov: 44 }); };
// 6 between the walls, dolly toward the hull — walls squeeze the frame
const C6 = (f: number) => { const t = T(f);
  return dolly([0, D0 + 7, shipZ(t) - 74], [0, D0 + 3, shipZ(t) - 20], pushK(f, S(12), 0.0028), { fov: 42 }); };
// 7 gap close-up: hull vs wall, thin line of light, engineer at the rail
const C7 = (f: number) => { const t = T(f), e = engineerPos(t);
  return dolly([e[0] + 7.5, D0 + 4.2, e[2] - 11], [e[0] - 3.5, D0 + 2.4, e[2] + 3], pushK(f, S(15), 0.0022), { fov: 40 }); };
// 8 gust + drift: side tracking, wall closing in
const C8 = (f: number) => { const t = T(f);
  return dolly([38, D0 + 6, shipZ(t) - 26], [4, D0 + 2, shipZ(t) + 4], pushK(f, S(18), 0.0018), { fov: 44, roll: 0.03 }); };
// 9 lock-on: side tracking along the +x wall as cables jerk tight
const C9 = (f: number) => { const t = T(f), u = glide((f - S(21)) / S(3));
  return { pos: [36, D0 + 5.5, shipZ(t) - 38 + u * 30] as V3, look: [8, D0 + 1, shipZ(t) - 16 + u * 26] as V3, fov: 44, roll: 0 }; };
// 10 pull / brake: long side view, bow mules lean in, stern mules hold back
const C10 = (f: number) => { const t = T(f);
  return dolly([52, D0 + 9, shipZ(t) - 4], [0, D0 + 1, shipZ(t)], pushK(f, S(24), 0.0016), { fov: 42 }); };
// 11 second drift, opposite wall side
const C11 = (f: number) => { const t = T(f);
  return dolly([-38, D0 + 6.5, shipZ(t) - 24], [-4, D0 + 2, shipZ(t) + 6], pushK(f, S(27), 0.0018), { fov: 44, roll: -0.03 }); };
// 12 waterline creep: hull, bow wave, mules pacing on the wall top
const C12 = (f: number) => { const t = T(f);
  return dolly([50, D0 + 24, shipZ(t) - 72], [0, D0 - 1, shipZ(t) + 2], pushK(f, S(30), 0.002), { fov: 42 }); };
// 13 symmetrical front: ship centred, equal gaps, mules both sides
const C13 = (f: number) => { const t = T(f);
  return dolly([0, D0 + 10, shipZ(t) - 82], [0, D0 + 4, shipZ(t) - 24], pushK(f, S(33), 0.0022), { fov: 40 }); };
// 14 fifty tons: hero mule low and large, driver proud
const C14 = (f: number) => { const t = T(f), m = mulePos(HERO_MULE, t);
  return dolly([m[0] + 7.5, D0 + 1.4, m[2] - 10], [m[0], D0 + 2.6, m[2] + 1], pushK(f, S(36), 0.0024, 0.0045, 30), { fov: 40, roll: 0.02 }); };
// 15 cable extreme close-up: strands, vibration, winch drum
const C15 = (f: number) => { const t = T(f), m = mulePos(HERO_MULE, t);
  return dolly([m[0] + 3.4, D0 + 3.6, m[2] - 4.6], [m[0] - 1.6, D0 + 2.9, m[2] + 0.6], pushK(f, S(39), 0.003), { fov: 36 }); };
// 16 ants vs whale wide: whole lock, six mules, jungle behind (spacious)
const C16 = (f: number) => { const t = T(f), u = glide((f - S(42)) / S(3));
  return { pos: [64 - u * 10, 40 + u * 8, shipZ(t) - 78] as V3, look: [0, 10, shipZ(t) + 4] as V3, fov: 44, roll: 0 }; };
// 17 lift: camera rises with the ship, foam at the walls
const C17 = (f: number) => { const t = T(f);
  return { pos: [40, D0 + 2 + liftK(t) * 9, shipZ(t) - 40] as V3, look: [0, deckY(t) + 2, shipZ(t) + 2] as V3, fov: 44, roll: 0 }; };
// 18 culvert cross-section diorama (world builds it at CULVERT_C, cut into the +x wall)
export const CULVERT_C: V3 = [46, 8, -6];
const C18 = (f: number) => dolly([CULVERT_C[0] + 4, CULVERT_C[1] + 5, CULVERT_C[2] - 34],
  [CULVERT_C[0], CULVERT_C[1] + 1, CULVERT_C[2]], pushK(f, S(48), 0.002), { fov: 40 });
// 19 exit gates open, ship glides out into golden light
const C19 = (f: number) => { const t = T(f);
  return dolly([36, D0 + 8, shipZ(t) - 56], [0, D0 + 5, shipZ(t) - 6], pushK(f, S(51), 0.0018), { fov: 44 }); };
// 20 cables release, driver + captain payoff
const C20 = (f: number) => { const t = T(f), m = mulePos(HERO_MULE, t);
  return dolly([m[0] + 10, D0 + 3.6, m[2] - 12], [m[0] - 2, D0 + 3, m[2] + 4], pushK(f, S(54), 0.002), { fov: 42, roll: -0.02 }); };
// 21 hook echo: hero mule foreground, ship leaving, loop point
const C21 = (f: number) => { const t = T(f), m = mulePos(HERO_MULE, t);
  return dolly([m[0] + 11, D0 + 2.4, m[2] - 15], [2, D0 + 5, m[2] - 26], pushK(f, S(57), 0.0022), { fov: 44 }); };
// 22 crane out wide golden
const C22 = (f: number) => { const t = T(f), u = glide((f - S(60)) / S(2));
  return { pos: [44 + u * 34, 30 + u * 26, shipZ(t) - 66 - u * 30] as V3,
    look: [0, 10, shipZ(t)] as V3, fov: 44, roll: 0 }; };

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: C1 }], 2: [{ f: S(2.5), s: C2 }], 3: [{ f: S(4.5), s: C3 }],
  4: [{ f: S(6.5), s: C4 }], 5: [{ f: S(9), s: C5 }], 6: [{ f: S(12), s: C6 }],
  7: [{ f: S(15), s: C7 }], 8: [{ f: S(18), s: C8 }], 9: [{ f: S(21), s: C9 }],
  10: [{ f: S(24), s: C10 }], 11: [{ f: S(27), s: C11 }], 12: [{ f: S(30), s: C12 }],
  13: [{ f: S(33), s: C13 }], 14: [{ f: S(36), s: C14 }], 15: [{ f: S(39), s: C15 }],
  16: [{ f: S(42), s: C16 }], 17: [{ f: S(45), s: C17 }], 18: [{ f: S(48), s: C18 }],
  19: [{ f: S(51), s: C19 }], 20: [{ f: S(54), s: C20 }], 21: [{ f: S(57), s: C21 }],
  22: [{ f: S(60), s: C22 }],
};

// impact kicks: gate slam, lock-on clanks, drift alarm (7-frame sign-flip, bridge grammar)
const KICKS: [number, number][] = [[20.6, 0.8], [21.2, 0.6], [21.65, 0.6], [22.1, 0.6], [41.4, 1.0], [48.6, 0.7]];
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
const heroEyes = (f: number): V3 => { const d = driverPos(T(f)); return [d[0], d[1] + 3.1, d[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 8, focus: (f) => { const m = mulePos(HERO_MULE, T(f)); return [m[0], D0 + 2.5, m[2]]; } }, // hook: mule sharp
  { f: S(2.5), cInf: 12, focus: (f) => { const c = captainPos(T(f)); return [c[0], c[1] + 3, c[2]]; } },
  { f: S(4.5), cInf: 10 },                  // cable glide
  { f: S(6.5), cInf: 12, focus: heroEyes }, // mule + driver
  { f: S(9), cInf: 0 },                     // aerial / numbers: readable
  { f: S(15), cInf: 14 },                   // gap close-up
  { f: S(18), cInf: 0 },                    // drift / lock-on / pull-brake wides
  { f: S(33), cInf: 0 },                    // centred front
  { f: S(36), cInf: 12, focus: heroEyes },  // fifty tons
  { f: S(39), cInf: 16 },                   // cable ECU
  { f: S(42), cInf: 0 },                    // wide + lift
  { f: S(48), cInf: 8 },                    // culvert diorama
  { f: S(51), cInf: 0 },                    // golden exit
  { f: S(54), cInf: 10, focus: heroEyes },  // release payoff
  { f: S(57), cInf: 12 },                   // hook echo
  { f: S(60), cInf: 0 },                    // crane out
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

/** near framing props (bridge parity; Panama keeps the frame spacious, none for now) */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
