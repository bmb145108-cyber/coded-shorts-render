// Bomb Skipped (Operation Chastise) — story timeline, physics, camera.
// Fork-adapted from ../ddtank/story.ts (helpers + camera grammar copied).
// Beats from workers/bomb-skipped-script.md: 160-word narration, ~62 s,
// 22 shots. Moonlit night, muted blue-grey palette, bean characters inside
// the scene, continuous gliding camera, new angle every ~3 s, complete
// motion every frame, no logo/watermark, no game HUD. Tau = story seconds;
// every state function is a pure function of tau so any frame renders alone.
//
// World layout (metres, stylised): reservoir surface y=0, curved dam wall
// at DAM_Z with crest y=24 and two towers, torpedo nets at z=-46. Hero
// Lancaster flies -z toward the dam. Dioramas: airfield + workshop at +x,
// underwater cross-section at -x. Dawn (golden) only for the empty-spots
// beat; everything else is night (world.ts overrides the day preset).
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export const D0 = 0; // water level (build.ts parity export)
export const DAM_Z = -72;
export const NET_Z = -46;
export const AIRFIELD_C: V3 = [78, 0, 16];
export const WORKSHOP_C: V3 = [78, 0, -46];
export const XRAY_C: V3 = [-68, 5, -12];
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
const track3 = (pts: [number, V3][], x: number): V3 => [0, 1, 2].map((i) =>
  track(pts.map(([t, p]) => [t, p[i]] as [number, number]), x)) as V3;

// ---------------- story physics ----------------
/** hero Lancaster centre. Jumps at shot cuts are hidden by the cut;
 *  parked on the airfield / in the workshop for the ground beats. */
export const planePos = (tau: number): V3 => track3([
  [0, [0, 13, 20]], [3, [0, 13, -16]], [6, [-6, 16, -48]],
  [6.01, [AIRFIELD_C[0], 3.4, AIRFIELD_C[2]]], [9, [AIRFIELD_C[0], 3.4, AIRFIELD_C[2]]],
  [9.01, [-34, 21, -6]], [12, [6, 23, -30]], [15, [26, 24, -44]],
  [15.01, [0, 27, 26]], [21, [0, 27, -34]],
  [21.01, [WORKSHOP_C[0] - 4, 3.4, WORKSHOP_C[2]]], [30, [WORKSHOP_C[0] - 4, 3.4, WORKSHOP_C[2]]],
  [30.01, [0, 13, 34]], [36, [0, 13, -28]],
  [36.01, [0, 17, 16]], [39, [0, 17, -20]],
  [39.01, [0, 13, 28]], [45, [0, 13, -52]], [48, [-10, 22, -84]], [54, [-26, 30, -110]],
  [54.01, [AIRFIELD_C[0], 3.4, AIRFIELD_C[2]]], [57, [AIRFIELD_C[0], 3.4, AIRFIELD_C[2]]],
  [57.01, [0, 13, 2]], [60, [0, 13, -34]],
  [60.01, [WORKSHOP_C[0] - 4, 3.4, WORKSHOP_C[2]]], [62, [WORKSHOP_C[0] - 4, 3.4, WORKSHOP_C[2]]],
], tau);
/** plane bank/pitch feel: gentle weave in flight, climb after release */
export const planeRoll = (tau: number) => Math.sin(tau * 0.9) * 0.045;
export const planePitch = (tau: number) =>
  tau >= 45 && tau < 54 ? -0.16 * smooth((tau - 45) / 3) : Math.sin(tau * 1.3) * 0.015;
export const planeParked = (tau: number) =>
  (tau >= 6 && tau < 9) || (tau >= 21 && tau < 30) || (tau >= 54 && tau < 57) || tau >= 60;

/** decaying skip curve: each bounce smaller than the last, spray at touches */
const skip = (u: number, z0: number, z1: number, bounces: number, amp: number): V3 => {
  const k = clamp01(u);
  const y = 1.0 + amp * (1 - k * 0.78) * Math.abs(Math.sin(Math.PI * bounces * k));
  return [Math.sin(k * 9) * 0.7, y, z0 + (z1 - z0) * k];
};
/** Upkeep drum centre: skipping (hook / release / loop), hugging the dam
 *  wall as it sinks (45-48 s), otherwise slung under the Lancaster. */
export const drumPos = (tau: number): V3 => {
  if (tau < 6) return skip(tau / 6, 10, DAM_Z + 3, 7, 5.2);
  if (tau >= 39 && tau < 45) return skip((tau - 39) / 6, 20, DAM_Z + 3, 7, 5.2);
  if (tau >= 45 && tau < 48.4) return [0, 0.6 - (tau - 45) * 2.4, DAM_Z + 2.6];
  if (tau >= 57 && tau < 60) return skip((tau - 57) / 3, -6, DAM_Z + 14, 5, 4.6);
  const p = planePos(tau);
  return [p[0], p[1] - 2.9, p[2] + 0.6];
};
export const drumVisible = (tau: number) => !(tau >= 48.4 && tau < 54);
/** backspin: belt spins it up in the workshop / on the run-in (500 rpm
 *  stylised), keeps spinning through the skips and the wall-hug */
export const drumSpin = (tau: number) => {
  const rate = tau >= 27 && tau < 48.4 ? 26 : tau < 6 || tau >= 57 ? 26 : 2.5;
  return -tau * rate;
};
/** spray burst strength at each water touch of the skipping drum */
export const sprayK = (tau: number) => {
  const seg = tau < 6 ? tau / 6 : tau >= 39 && tau < 45 ? (tau - 39) / 6
    : tau >= 57 && tau < 60 ? (tau - 57) / 3 : -1;
  if (seg < 0) return 0;
  const ph = (seg * 7) % 1;
  return Math.max(0, 1 - Math.min(ph, 1 - ph) * 7) * (1 - seg * 0.55);
};
/** converging-spotlight height trick on the run-in (30-36 s) */
export const spotK = (tau: number) => smooth((tau - 30.2) / 1.2) * (1 - smooth((tau - 35.4) / 0.8));
/** fantasy fail 1: normal bomb falls short and bursts (15-18 s) */
export const bombFallK = (tau: number) => smooth((tau - 15.4) / 1.6);
export const bombBurstK = (tau: number) => smooth((tau - 17) / 0.5) * (1 - smooth((tau - 17.9) / 0.6));
/** fantasy fail 2: torpedo runs into the net and sticks (18-21 s) */
export const torpK = (tau: number) => smooth((tau - 18.3) / 1.7);
/** too-high / too-low demo drums (36-39 s): one sinks, one leaps at the plane */
export const demoK = (tau: number) => clamp01((tau - 36.2) / 2.4);
/** workshop: marble skip in the tub (21-24 s, again 60-62 s), crane load (24-27 s) */
export const marbleK = (tau: number) => tau >= 60 ? (tau - 60) / 2 : clamp01((tau - 21.2) / 2.4);
export const craneK = (tau: number) => smooth((tau - 24.2) / 2.3);
/** explosion column, dam crack, flood (48-54 s) */
export const boomK = (tau: number) => smooth((tau - 48.4) / 0.7) * (1 - smooth((tau - 50.6) / 1.6));
export const crackK = (tau: number) => smooth((tau - 48.8) / 1.8);
export const floodK = (tau: number) => smooth((tau - 50.8) / 2.2);
/** searchlight sweep on the dam crest */
export const searchAng = (tau: number) => Math.sin(tau * 0.55) * 0.85;
/** AA gun tracking wobble */
export const gunYaw = (tau: number) => Math.sin(tau * 0.8 + 1.2) * 0.6;

export const pilotPos = (tau: number): V3 => {
  const p = planePos(tau);
  return planeParked(tau) ? [p[0] + 4.6, 0.4, p[2] - 6.5] : [p[0], p[1] + 1.15, p[2] - 5.6];
};
export const aimerPos = (tau: number): V3 => {
  const p = planePos(tau);
  return planeParked(tau) ? [p[0] - 4.4, 0.4, p[2] - 6.8] : [p[0], p[1] + 0.2, p[2] - 7.6];
};
export const wallisPos = (tau: number): V3 =>
  tau >= 54 && tau < 57 ? [AIRFIELD_C[0] - 6, 0.4, AIRFIELD_C[2] - 8]
    : [WORKSHOP_C[0] + 3.6, 0.4, WORKSHOP_C[2] + 4.6];
export const engineerPos = (tau: number): V3 =>
  tau >= 6 && tau < 9 ? [AIRFIELD_C[0] - 5.5, 0.4, AIRFIELD_C[2] + 3]
    : [WORKSHOP_C[0] - 8.5, 0.4, WORKSHOP_C[2] + 5.5];

export type BombState = {
  tau: number; plane: V3; drum: V3; parked: boolean; spray: number;
  spot: number; boom: number; crack: number; flood: number;
};
export const bombState = (id: number, t: number): BombState => {
  const tau = SHOTS[id - 1].tau(t);
  return {
    tau, plane: planePos(tau), drum: drumPos(tau), parked: planeParked(tau),
    spray: sprayK(tau), spot: spotK(tau), boom: boomK(tau),
    crack: crackK(tau), flood: floodK(tau),
  };
};

// ---------------- shots (22, ~3 s each, timed to the script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "damhit" | "airfield" | "aerial" | "nets" |
  "failbomb" | "failtorp" | "workshop" | "crane" | "spin" | "cockpit" |
  "speed" | "toohighlow" | "release" | "skipnets" | "hug" | "boom" |
  "flood" | "dawn" | "loop" | "subscribe" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
export const SHOTS: ShotDef[] = [
  { id: 1, a: S(0), b: S(3), light: "day", mode: "hook", tau: (t) => t },
  { id: 2, a: S(3), b: S(6), light: "day", mode: "damhit", tau: (t) => t },
  { id: 3, a: S(6), b: S(9), light: "day", mode: "airfield", tau: (t) => t },
  { id: 4, a: S(9), b: S(12), light: "day", mode: "aerial", tau: (t) => t },
  { id: 5, a: S(12), b: S(15), light: "day", mode: "nets", tau: (t) => t },
  { id: 6, a: S(15), b: S(18), light: "day", mode: "failbomb", tau: (t) => t },
  { id: 7, a: S(18), b: S(21), light: "day", mode: "failtorp", tau: (t) => t },
  { id: 8, a: S(21), b: S(24), light: "day", mode: "workshop", tau: (t) => t },
  { id: 9, a: S(24), b: S(27), light: "day", mode: "crane", tau: (t) => t },
  { id: 10, a: S(27), b: S(30), light: "day", mode: "spin", tau: (t) => t },
  { id: 11, a: S(30), b: S(33), light: "day", mode: "cockpit", tau: (t) => t },
  { id: 12, a: S(33), b: S(36), light: "day", mode: "speed", tau: (t) => t },
  { id: 13, a: S(36), b: S(39), light: "day", mode: "toohighlow", tau: (t) => t },
  { id: 14, a: S(39), b: S(42), light: "day", mode: "release", tau: (t) => t },
  { id: 15, a: S(42), b: S(45), light: "day", mode: "skipnets", tau: (t) => t },
  { id: 16, a: S(45), b: S(48), light: "day", mode: "hug", tau: (t) => t },
  { id: 17, a: S(48), b: S(51), light: "day", mode: "boom", tau: (t) => t },
  { id: 18, a: S(51), b: S(54), light: "day", mode: "flood", tau: (t) => t },
  { id: 19, a: S(54), b: S(57), light: "golden", mode: "dawn", tau: (t) => t },
  { id: 20, a: S(57), b: S(60), light: "day", mode: "loop", tau: (t) => t },
  { id: 21, a: S(60), b: S(61), light: "day", mode: "subscribe", tau: (t) => t },
  { id: 22, a: S(61), b: TOTAL, light: "day", mode: "subscribe", tau: (t) => t },
];
/** crossfade into/out of the ground dioramas */
export const XFADE: Record<number, number> = { 3: 8, 4: 8, 8: 8, 11: 8, 19: 10, 20: 8, 21: 8 };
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

// framings: Lancaster ~19 m long, dam crest 24 m; subject large, moonlit
// reservoir breathing around it. 1 hook: low side-track with the skipping drum
const C1 = (f: number) => { const t = T(f), d = drumPos(t), p = planePos(t);
  return dolly([d[0] + 17, 4.5, d[2] + 9], [(d[0] + p[0]) / 2, 7.5, d[2] - 8], pushK(f, 0, 0.0022, 0.005, 30), { fov: 44 }); };
// 2 dam wall close: drum strikes, searchlights sweep
const C2 = (f: number) => { const d = drumPos(T(f));
  return dolly([16, 9, DAM_Z + 34], [d[0], 5, DAM_Z + 2], pushK(f, S(3), 0.002), { fov: 42, roll: 0.02 }); };
// 3 night airfield: Lancaster line, crew running to board
const C3 = (f: number) => { const [cx, , cz] = AIRFIELD_C;
  return dolly([cx + 19, 6.5, cz - 22], [cx - 2, 3.4, cz + 2], pushK(f, S(6), 0.002), { fov: 42 }); };
// 4 aerial push-in over the reservoir toward the dam
const C4 = (f: number) => { const u = glide((f - S(9)) / S(3));
  return { pos: [34 - u * 14, 42 - u * 10, 26 - u * 34] as V3, look: [0, 10, DAM_Z] as V3, fov: 44, roll: 0 }; };
// 5 cross-section diorama: torpedo nets under the surface, guns above
const C5 = (f: number) => { const [cx, cy, cz] = XRAY_C;
  return dolly([cx + 4, cy + 5, cz - 30], [cx, cy + 0.5, cz], pushK(f, S(12), 0.002), { fov: 40 }); };
// 6 fantasy fail 1: normal bomb bursts short of the wall
const C6 = (f: number) => { const p = planePos(T(f));
  return dolly([19, 10, -18], [0, 8, DAM_Z + 16], pushK(f, S(15), 0.002), { fov: 42, roll: -0.02 }); };
// 7 fantasy fail 2: torpedo sticks in the net (low, near waterline)
const C7 = (f: number) => dolly([-15, 3.2, NET_Z + 17], [2, 0.5, NET_Z], pushK(f, S(18), 0.0024), { fov: 42 });
// 8 workshop: Wallis skips a marble in the tub, bounce arcs on the board
const C8 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx + 10.5, 4.8, cz - 12], [cx + 1.5, 2.2, cz + 3.5], pushK(f, S(21), 0.0024), { fov: 40 }); };
// 9 crane lowers the four-ton drum under the Lancaster
const C9 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx + 15, 6.5, cz - 17], [cx - 4, 3, cz], pushK(f, S(24), 0.002), { fov: 42 }); };
// 10 backspin close-up: belt + drum, engineer with a watch
const C10 = (f: number) => { const [cx, , cz] = WORKSHOP_C;
  return dolly([cx - 1, 3.6, cz - 10.5], [cx - 4.5, 1.8, cz + 0.6], pushK(f, S(27), 0.0026), { fov: 40, roll: 0.02 }); };
// 11 cockpit-side: spotlight beams converge on the water, aimer's hand
const C11 = (f: number) => { const p = planePos(T(f));
  return dolly([p[0] + 13.5, p[1] + 2.5, p[2] - 6], [p[0] - 1, p[1] - 4.5, p[2] - 9], pushK(f, S(30), 0.0022), { fov: 42 }); };
// 12 speed side shot: Lancaster tears past, wake of air on the water
const C12 = (f: number) => { const p = planePos(T(f));
  return dolly([p[0] - 16, 8.5, p[2] + 4], [p[0], 11, p[2] - 6], pushK(f, S(33), 0.0018), { fov: 44, roll: -0.03 }); };
// 13 too high sinks / too low leaps: two demo drums
const C13 = (f: number) => { const p = planePos(T(f));
  return dolly([p[0] + 17, 9, p[2] - 8], [p[0], 8, p[2] - 14], pushK(f, S(36), 0.002), { fov: 42 }); };
// 14 the real release, slow feel: drum drops, first skip crown
const C14 = (f: number) => { const d = drumPos(T(f)), p = planePos(T(f));
  return dolly([d[0] + 16, 6, d[2] + 10], [(d[0] + p[0]) / 2, 7, d[2] - 8], pushK(f, S(39), 0.0022, 0.005, 28), { fov: 44 }); };
// 15 tracking behind the drum over the nets, dam growing
const C15 = (f: number) => { const d = drumPos(T(f));
  return dolly([d[0] + 9.5, 5.5, d[2] + 15], [d[0], 4.5, DAM_Z + 4], pushK(f, S(42), 0.0018), { fov: 42, roll: 0.02 }); };
// 16 underwater cross-section: backspin hugs the wall down to the base
const C16 = (f: number) => { const [cx, cy, cz] = XRAY_C;
  return dolly([cx + 3, cy + 4, cz - 27], [cx + 2, cy - 0.5, cz], pushK(f, S(45), 0.0022), { fov: 40 }); };
// 17 explosion column + crack spreading
const C17 = (f: number) => dolly([21, 12, DAM_Z + 42], [0, 10, DAM_Z], pushK(f, S(48), 0.002, 0.006, 24), { fov: 44 });
// 18 two dams flood, the third stands (wide)
const C18 = (f: number) => { const u = glide((f - S(51)) / S(3));
  return { pos: [44 - u * 12, 30 + u * 10, 6 - u * 16] as V3, look: [-6, 8, DAM_Z] as V3, fov: 46, roll: 0 }; };
// 19 dawn: empty parking spots, cap off (quiet wide)
const C19 = (f: number) => { const [cx, , cz] = AIRFIELD_C, u = glide((f - S(54)) / S(3));
  return { pos: [cx + 24 - u * 6, 8 + u * 6, cz - 30 - u * 8] as V3,
    look: [cx - 4, 3, cz + 4] as V3, fov: 44, roll: 0 }; };
// 20 loop echo: hook framing again, now it makes sense
const C20 = (f: number) => { const t = T(f), d = drumPos(t), p = planePos(t);
  return dolly([d[0] + 17, 4.5, d[2] + 9], [(d[0] + p[0]) / 2, 7.5, d[2] - 8], pushK(f, S(57), 0.002), { fov: 44 }); };
// 21/22 subscribe: Wallis tosses the marble, waves at camera
const C21 = (f: number) => { const w = wallisPos(T(f));
  return dolly([w[0] + 5.5, 3.4, w[2] - 8], [w[0] - 0.6, 2.2, w[2]], pushK(f, S(60), 0.0024), { fov: 40 }); };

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

// impact kicks: drum strikes dam, bomb burst, explosion
const KICKS: [number, number][] = [[5.4, 0.8], [17.1, 0.7], [39.8, 0.6], [48.5, 1.0]];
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
const drumFocus = (f: number): V3 => { const d = drumPos(T(f)); return [d[0], d[1] + 1, d[2]]; };
const wallisFocus = (f: number): V3 => { const w = wallisPos(T(f)); return [w[0], w[1] + 2.2, w[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: drumFocus },
  { f: S(3), cInf: 10 },
  { f: S(6), cInf: 10 },
  { f: S(9), cInf: 0 },
  { f: S(12), cInf: 6 },
  { f: S(15), cInf: 8 },
  { f: S(18), cInf: 12 },
  { f: S(21), cInf: 12, focus: wallisFocus },
  { f: S(24), cInf: 10 },
  { f: S(27), cInf: 14 },
  { f: S(30), cInf: 12 },
  { f: S(33), cInf: 10 },
  { f: S(36), cInf: 10 },
  { f: S(39), cInf: 10, focus: drumFocus },
  { f: S(42), cInf: 10, focus: drumFocus },
  { f: S(45), cInf: 8 },
  { f: S(48), cInf: 6 },
  { f: S(51), cInf: 0 },
  { f: S(54), cInf: 8 },
  { f: S(57), cInf: 10, focus: drumFocus },
  { f: S(60), cInf: 12, focus: wallisFocus },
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
