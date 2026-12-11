// Tank Lays Bridge (M104 Wolverine AVLB) — timeline, physics, camera.
// Fork pattern from ../panama/story.ts via ../boat/story.ts.
// 21 beats from workers/bridge-tank-script.md. Tau = voice seconds
// (158 words, ~62 s with tail). Pure functions of tau.
// World axes: crossing runs along z. Near bank z>12, river gap z in
// [-12, 12] (water y=-2.2), far bank z<-12. Hero starts on near bank
// facing -z, launches a 26 m bridge across, crossing tanks roll over,
// hero crosses, turns on the far bank and retrieves the bridge.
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
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** hero AVLB centre z: approach, hold at the gap, cross, retrieve, drive on */
export const heroZ = (tau: number) => track([
  [0, 27], [3, 20.5], [6, 19.5], [42, 19.5], [45, 16], [48, -19],
  [54, -19.5], [57, -30], [60, -38], [62, -42],
], tau);
/** hero yaw: 0 = facing -z (near bank). Turns on far bank 48-51 s to face
 *  back (+z) for retrieval, turns again 54-56 s to drive on toward -z. */
export const heroYaw = (tau: number) =>
  Math.PI * smooth((tau - 48) / 3) * (1 - smooth((tau - 54) / 2));
/** deck height under a vehicle at z once the bridge is down (0 = bank) */
export const deckY = (z: number) =>
  z > 15 || z < -11 ? 0 : 0.85 * smooth((15 - z) / 3) * smooth((z + 14) / 3);
export const heroY = (tau: number) => (tau > 44 && tau < 49 ? deckY(heroZ(tau)) : 0);
/** bridge launch 0..1: lift+unfold 18-33 s, deployed, retrieve 48-54 s */
export const launch = (tau: number) =>
  smooth((tau - 18) / 15) * (1 - smooth((tau - 48) / 6));
/** rear spade dig-in 15-18 s, stays down while launching, lifts at 42 s */
export const spade = (tau: number) =>
  smooth((tau - 15) / 3) * (1 - smooth((tau - 42) / 2));
/** dust burst when the far end drops (~32.5 s) and spade bites (~16.5 s) */
export const dust = (tau: number) =>
  Math.max(smooth((tau - 32.2) / 0.4) * (1 - smooth((tau - 34) / 1.6)),
    smooth((tau - 16.2) / 0.4) * (1 - smooth((tau - 17.6) / 1.2)) * 0.7);
/** bridge flex under a crossing tank (33-45 s), gentle sag wave */
export const flex = (tau: number) =>
  tau > 33 && tau < 45 ? 0.12 * Math.sin((tau - 33) * 2.4) * smooth((tau - 33) / 2) : 0;

/** crossing tanks: queued behind hero, roll over one after another.
 *  Tank i starts crossing at 33 + i*3.2 s, takes ~9 s to the far bank. */
export const CROSSERS = 4;
export const crosserZ = (i: number, tau: number) => {
  const t0 = 33 + i * 3.2;
  const queue = 34 + i * 13;
  const far = -26 - i * 13;
  if (tau < 30) return queue + 6 * (1 - smooth(tau / 30)); // creep up to the gap
  return track([[30, queue], [t0, queue - 4], [t0 + 9, far], [62, far - 14]], tau);
};
export const crosserY = (i: number, tau: number) => deckY(crosserZ(i, tau));

/** bridge section pose. Sections are 13 m long, hinge at the middle.
 *  u=0 stacked on the hero hull, u=1 flat across the gap (z 15 -> -11,
 *  deck y~0.85). Retrieval runs the same curve backwards from the far
 *  bank, so the stack lands on the turned-around hero. */
export type SectionPose = { pos: V3; rotX: number };
export const bridgePose = (tau: number): { a: SectionPose; b: SectionPose } => {
  const u = launch(tau);
  const hz = heroZ(tau), hy = heroY(tau);
  const retrieving = tau >= 45;
  // stacked pose follows the hero; deployed pose is fixed across the gap
  const stackA: V3 = [0, hy + 3.1, hz + (retrieving ? -0.5 : 0.5)];
  const stackB: V3 = [0, hy + 3.85, hz + (retrieving ? -0.5 : 0.5)];
  const depA: V3 = [0, 0.62 + flex(tau), 8.5];
  const depB: V3 = [0, 0.62 + flex(tau) * 0.7, -4.5];
  // mid-launch: sections rise and scissor open like a pocketknife
  const lift = Math.sin(Math.PI * clamp01(u));
  const mid = (s: V3, d: V3, rise: number): V3 => [
    0,
    lerp(s[1], d[1], smooth(u)) + lift * rise,
    lerp(s[2], d[2], smooth(u)),
  ];
  return {
    a: { pos: mid(stackA, depA, 3.4), rotX: lift * (retrieving ? 0.85 : -0.85) },
    b: { pos: mid(stackB, depB, 5.2), rotX: lift * (retrieving ? -1.5 : 1.5) },
  };
};

export const heroPos = (tau: number): V3 => [0, heroY(tau), heroZ(tau)];
/** commander in the hatch (hero-local offset rotated by yaw) */
export const commanderPos = (tau: number): V3 => {
  const yaw = heroYaw(tau), hz = heroZ(tau);
  // hatch sits rear-left of the hull top; bridge stack passes overhead
  return [-1.5 * Math.cos(yaw), heroY(tau) + 2.15, hz + 2.6 * Math.cos(yaw)];
};
export const driverPos = (tau: number): V3 => {
  const yaw = heroYaw(tau), hz = heroZ(tau);
  return [1.4 * Math.cos(yaw), heroY(tau) + 1.95, hz - 2.9 * Math.cos(yaw)];
};
/** engineer: workshop diorama during flashback, near bank after that */
export const WORKSHOP_C: V3 = [80, 0, 0];
export const engineerPos = (tau: number): V3 =>
  tau < 12 ? [WORKSHOP_C[0] - 7, 0, 6] : [8.5, 0, 17];
/** turret crane lift in the workshop flashback (6-9 s) */
export const turretLift = (tau: number) => smooth((tau - 6.5) / 2.2);
/** bridge sections lowered onto the hull in the workshop (9-12 s) */
export const stackDrop = (tau: number) => smooth((tau - 9.3) / 2.2);

export type BridgeState = {
  tau: number; heroZ: number; heroY: number; heroYaw: number;
  launch: number; spade: number; dust: number; flex: number;
};
export const bridgeState = (id: number, t: number): BridgeState => {
  const tau = SHOTS[id - 1].tau(t);
  return { tau, heroZ: heroZ(tau), heroY: heroY(tau), heroYaw: heroYaw(tau),
    launch: launch(tau), spade: spade(tau), dust: dust(tau), flex: flex(tau) };
};

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "side" | "workshop" | "interior" | "spade" |
  "lift" | "unfold" | "span" | "drop" | "cross" | "wide" | "retrieve" |
  "exit" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "side"], [6, 9, "workshop"], [9, 12, "workshop"],
  [12, 15, "interior"], [15, 18, "spade"], [18, 21, "lift"], [21, 24, "unfold"],
  [24, 27, "unfold"], [27, 30, "span"], [30, 33, "drop"], [33, 36, "cross"],
  [36, 39, "cross"], [39, 42, "cross"], [42, 45, "wide"], [45, 48, "cross"],
  [48, 51, "retrieve"], [51, 54, "retrieve"], [54, 57, "exit"], [57, 60, "exit"],
  [60, 62, "exit"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 19 ? "golden" : "day", mode, tau: (t) => t,
}));
/** crossfade into/out of the workshop flashback (shots 3-4) */
export const XFADE: Record<number, number> = { 3: 8, 5: 8 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
export const workshopShot = (id: number) => id === 3 || id === 4;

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

// 1 hook: low at the riverbank, hero stops, folded bridge starts to rise
const C1 = (f: number) => { const t = T(f), h = heroPos(t);
  return dolly([h[0] + 15, 2.0, h[2] - 17], [h[0], 2.6, h[2] + 2], pushK(f, 0, 0.0024), { fov: 44 }); };
// 2 side tracking: turret-less hull, bridge stack on top, queue behind
const C2 = (f: number) => { const t = T(f), h = heroPos(t);
  return dolly([h[0] + 24, 5.5, h[2] + 10], [h[0], 2.4, h[2] + 4], pushK(f, S(3), 0.0018), { fov: 42 }); };
// 3 workshop: crane lifts the turret off
const C3 = (f: number) => dolly([WORKSHOP_C[0] + 17, 8, 20], [WORKSHOP_C[0], 3.2, 0], pushK(f, S(6), 0.002), { fov: 42 });
// 4 workshop: bridge sections lowered onto the hull
const C4 = (f: number) => dolly([WORKSHOP_C[0] - 16, 9.5, 18], [WORKSHOP_C[0], 3.4, 0], pushK(f, S(9), 0.0022), { fov: 42, roll: -0.02 });
// 5 interior beat: hatch close-up, crew inside the armour
const C5 = (f: number) => { const t = T(f), c = commanderPos(t);
  return dolly([c[0] + 6.5, c[1] + 2.4, c[2] - 8.5], [c[0] + 0.6, c[1] + 1.1, c[2] + 0.5], pushK(f, S(12), 0.0026, 0.005, 30), { fov: 40 }); };
// 6 spade close-up at the rear, dirt bites
const C6 = (f: number) => { const t = T(f), h = heroPos(t);
  return dolly([h[0] + 10, 2.2, h[2] + 13], [h[0], 1.2, h[2] + 5.5], pushK(f, S(15), 0.0026), { fov: 42 }); };
// 7 low tilt-up: hydraulics lift the stack
const C7 = (f: number) => { const t = T(f), h = heroPos(t);
  return { pos: [h[0] + 17, 1.6, h[2] - 8] as V3, look: [h[0], 5.5 + launch(t) * 3, h[2] - 2] as V3, fov: 44, roll: 0 }; };
// 8 hinge close-up: sections scissor open like a pocketknife
const C8 = (f: number) => { const t = T(f), p = bridgePose(t);
  const m: V3 = [0, (p.a.pos[1] + p.b.pos[1]) / 2, (p.a.pos[2] + p.b.pos[2]) / 2];
  return dolly([m[0] + 15, m[1] + 3, m[2] + 9], m, pushK(f, S(21), 0.0024), { fov: 42, roll: 0.02 }); };
// 9 side wide: bridge reaching out over the water
const C9 = (f: number) => dolly([38, 11, 16], [0, 3.4, 2], pushK(f, S(24), 0.0016), { fov: 42 });
// 10 aerial: 26 m span over the gap, label beat
const C10 = (f: number) => { const u = glide((f - S(27)) / S(3));
  return { pos: [30 + u * 18, 34 + u * 14, 26 + u * 14] as V3, look: [0, 0.5, 1] as V3, fov: 44, roll: 0 }; };
// 11 far-bank low: the far end drops, dust burst
const C11 = (f: number) => dolly([14, 2.4, -22], [0, 1.4, -10], pushK(f, S(30), 0.0024), { fov: 44 });
// 12 side tracking: first 70-ton tank climbs onto the bridge
const C12 = (f: number) => { const t = T(f), z = crosserZ(0, t);
  return dolly([19, 4.5, z + 8], [0, 2.2, z - 2], pushK(f, S(33), 0.002), { fov: 42 }); };
// 13 wide side: the line rolls over, water below
const C13 = (f: number) => dolly([42, 13, 4], [0, 1.6, 0], pushK(f, S(36), 0.0015), { fov: 42 });
// 14 treadway close-up: tracks on the deck, bridge steady
const C14 = (f: number) => { const t = T(f), z = crosserZ(1, t);
  return dolly([8.5, 2.6, z + 7], [0, 1.3, z - 3], pushK(f, S(39), 0.0028), { fov: 40, roll: -0.02 }); };
// 15 wide: army across, hero alone on the near bank
const C15 = (f: number) => { const u = glide((f - S(42)) / S(3));
  return { pos: [36 + u * 16, 20 + u * 10, 34 + u * 12] as V3, look: [0, 1.5, -4] as V3, fov: 44, roll: 0 }; };
// 16 front low: hero drives over its own bridge
const C16 = (f: number) => { const t = T(f), h = heroPos(t);
  return dolly([h[0] + 11, 2.0, h[2] - 16], [h[0], 2.4, h[2]], pushK(f, S(45), 0.0022), { fov: 44 }); };
// 17 far bank side: retrieval lift begins
const C17 = (f: number) => dolly([-24, 7, -6], [0, 3.6, -12], pushK(f, S(48), 0.0018), { fov: 42 });
// 18 gap wide: bridge folds back, the road is gone
const C18 = (f: number) => dolly([36, 12, -2], [0, 2.2, -6], pushK(f, S(51), 0.0016), { fov: 42 });
// 19 tracking: hero drives on, second river in the distance
const C19 = (f: number) => { const t = T(f), h = heroPos(t);
  return dolly([h[0] + 18, 5, h[2] + 12], [h[0], 2.6, h[2] - 6], pushK(f, S(54), 0.002), { fov: 42 }); };
// 20 commander wave, bridge stack where the turret should be
const C20 = (f: number) => { const t = T(f), c = commanderPos(t);
  return dolly([c[0] + 9, c[1] + 2.6, c[2] - 12], [c[0], c[1] + 1.2, c[2]], pushK(f, S(57), 0.0024, 0.004, 30), { fov: 42 }); };
// 21 golden crane-out: hero by the bank, loop echo of the hook
const C21 = (f: number) => { const t = T(f), h = heroPos(t), u = glide((f - S(60)) / S(2));
  return { pos: [h[0] + 22 + u * 14, 9 + u * 9, h[2] - 20 - u * 10] as V3,
    look: [h[0], 2.8, h[2]] as V3, fov: 44, roll: 0 }; };

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C21]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[16.4, 0.5], [32.5, 0.9], [35.5, 0.4], [48.4, 0.4]];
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
const heroFocus = (f: number): V3 => { const h = heroPos(T(f)); return [h[0], h[1] + 2.6, h[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: heroFocus },
  { f: S(3), cInf: 8 },
  { f: S(6), cInf: 6 },                    // workshop
  { f: S(12), cInf: 14, focus: (f) => { const c = commanderPos(T(f)); return [c[0], c[1] + 1.6, c[2]]; } },
  { f: S(15), cInf: 12 },
  { f: S(18), cInf: 10, focus: heroFocus },
  { f: S(21), cInf: 12 },
  { f: S(24), cInf: 0 },                   // span readable
  { f: S(30), cInf: 10 },
  { f: S(33), cInf: 8 },
  { f: S(39), cInf: 14 },
  { f: S(42), cInf: 0 },                   // wide
  { f: S(45), cInf: 10, focus: heroFocus },
  { f: S(48), cInf: 8 },
  { f: S(54), cInf: 8, focus: heroFocus },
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
