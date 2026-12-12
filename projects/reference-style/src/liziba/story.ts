// Train in Building (Liziba, Chongqing) — timeline, physics, camera.
// Fork pattern from ../panama/story.ts. 21 beats from
// workers/train-building-script.md. Tau = voice seconds (154 words, ~62 s
// with tail; caption timings estimated until Kokoro word timings exist).
// World axes: monorail travels along x on a concrete guideway beam (y=BEAM_Y)
// through a 19-storey block centred at origin. Floors 6-8 = portal/station,
// floors 1-5 shops, 9-19 apartments. Pure functions of tau.
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export const FLOOR_H = 2.2;
export const FLOORS = 19;
export const BLD_W = 34; // x
export const BLD_D = 16; // z
export const BLD_H = FLOORS * FLOOR_H; // 41.8
export const BEAM_Y = 13.2; // guideway top, inside floors 6-8 band
export const TRAIN_Y = BEAM_Y + 2.6; // train body centre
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

/** train centre x. A pass in (almost) every beat; resets happen on shot cuts.
 *  Hook: already entering the portal. Station beat: stopped at platform.
 *  Payoff/loop: golden exit then hook echo re-entry. */
export const trainX = (tau: number) => track([
  [0, -34], [3, -6], [6, 30], [7.5, -46], [9, -18], [12, 16], [13.5, -40],
  [15, -10], [16.5, -30], [18, -4], [19.5, -52], [21, -38], [24, -30],
  [27, 44], [30, 58], [33, 66], [34.5, -44], [36, -16], [37.5, -34],
  [39, -8], [40.5, -26], [42, -6], [43.5, -30], [45, -9], [46.5, -28],
  [48, -7], [49.5, -26], [51, -6], [52.5, -24], [54, -4], [55.5, 8],
  [57, 26], [60, 48], [61, -36], [62, -22],
], tau);
/** train speed factor 0..1 (wheel spin, motion streaks, resident reaction) */
export const trainSpeed = (tau: number) =>
  Math.min(1, Math.abs(trainX(tau + 0.12) - trainX(tau - 0.12)) / 2.4);
/** front-facade cutaway 0=closed 1=open (cross-section beats) */
export const cutaway = (tau: number) =>
  Math.max(
    smooth((tau - 9.2) / 0.8) * (1 - smooth((tau - 17.6) / 0.8)),
    smooth((tau - 33.2) / 0.8) * (1 - smooth((tau - 44.6) / 0.8)),
    smooth((tau - 48.2) / 0.8) * (1 - smooth((tau - 53.6) / 0.8)),
  );
/** comedy hammer swing 18-21 s, red X stamps at 20.2 */
export const hammer = (tau: number) =>
  tau > 18 && tau < 21 ? Math.sin((tau - 18) * 2.6) * smooth((tau - 18) / 0.5) : 0;
export const redX = (tau: number) =>
  Math.max(smooth((tau - 20.2) / 0.3) * (1 - smooth((tau - 21) / 0.4)),
    smooth((tau - 29.2) / 0.3) * (1 - smooth((tau - 30) / 0.4)),
    smooth((tau - 32.2) / 0.3) * (1 - smooth((tau - 33) / 0.4)));
/** blueprint draw-on 21-24 s */
export const blueprint = (tau: number) => smooth((tau - 21.3) / 2.2);
/** bulldozer approach + price tag 27-30, tunnel drill + coins 30-33 */
export const dozerX = (tau: number) => track([[27, -58], [29, -34], [30, -30]], tau);
export const drillK = (tau: number) => smooth((tau - 30.3) / 1.6);
/** 20 cm gap glow + vibration waves dying at the gap, 33-42 s */
export const gapGlow = (tau: number) =>
  smooth((tau - 33.3) / 0.8) * (1 - smooth((tau - 44.5) / 1));
export const vibWave = (tau: number) =>
  Math.max(smooth((tau - 39.3) / 0.6) * (1 - smooth((tau - 42) / 0.6)),
    smooth((tau - 45.3) / 0.6) * (1 - smooth((tau - 48) / 0.6)));
/** lift cabin y: resident rides down to platform 51-54 s */
export const liftY = (tau: number) => track([[51, 24.2], [53.2, 13.4], [54, 13.4]], tau);
export const liftDoor = (tau: number) => smooth((tau - 53.2) / 0.6);

// character anchors
export const residentPos = (): V3 => [9.5, 10 * FLOOR_H, BLD_D / 2 + 0.4]; // balcony floor 11
export const familyPos = (): V3 => [-6, 11 * FLOOR_H, 2.5]; // dinner apartment
export const engineerPos = (tau: number): V3 =>
  tau >= 21 && tau < 24 ? [-13, 0, 26] : [13, BEAM_Y - 2.2, 5.5]; // blueprint table / platform
export const commuterPos = (tau: number): V3 => {
  if (tau >= 51 && tau < 54) return [-12.5, liftY(tau), 3.5];
  if (tau >= 54 && tau < 57) return [trainX(tau) + 4, TRAIN_Y - 1.6, 2.2]; // inside train, waving out
  return [-8, BEAM_Y - 2.2, 5.5]; // platform
};
export const shopkeeperPos = (): V3 => [-10, 0, BLD_D / 2 + 2.5];

export type LizibaState = {
  tau: number; trainX: number; speed: number; cutaway: number; hammer: number;
  redX: number; blueprint: number; dozerX: number; drillK: number;
  gapGlow: number; vibWave: number; liftY: number; liftDoor: number;
};
export const lizibaState = (id: number, t: number): LizibaState => {
  const tau = SHOTS[id - 1].tau(t);
  return {
    tau, trainX: trainX(tau), speed: trainSpeed(tau), cutaway: cutaway(tau),
    hammer: hammer(tau), redX: redX(tau), blueprint: blueprint(tau),
    dozerX: dozerX(tau), drillK: drillK(tau), gapGlow: gapGlow(tau),
    vibWave: vibWave(tau), liftY: liftY(tau), liftDoor: liftDoor(tau),
  };
};

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "wide" | "floors" | "apartments" | "shops" | "station" |
  "hammer" | "blueprint" | "city" | "dozer" | "tunnel" | "gap" | "pillars" |
  "gapcu" | "tyre" | "sound" | "dinner" | "lift" | "ride" | "payoff" | "loop";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
export const SHOTS: ShotDef[] = [
  { id: 1, a: S(0), b: S(3), light: "day", mode: "hook", tau: (t) => t },
  { id: 2, a: S(3), b: S(6), light: "day", mode: "wide", tau: (t) => t },
  { id: 3, a: S(6), b: S(9), light: "day", mode: "floors", tau: (t) => t },
  { id: 4, a: S(9), b: S(12), light: "day", mode: "apartments", tau: (t) => t },
  { id: 5, a: S(12), b: S(15), light: "day", mode: "shops", tau: (t) => t },
  { id: 6, a: S(15), b: S(18), light: "day", mode: "station", tau: (t) => t },
  { id: 7, a: S(18), b: S(21), light: "day", mode: "hammer", tau: (t) => t },
  { id: 8, a: S(21), b: S(24), light: "day", mode: "blueprint", tau: (t) => t },
  { id: 9, a: S(24), b: S(27), light: "day", mode: "city", tau: (t) => t },
  { id: 10, a: S(27), b: S(30), light: "day", mode: "dozer", tau: (t) => t },
  { id: 11, a: S(30), b: S(33), light: "day", mode: "tunnel", tau: (t) => t },
  { id: 12, a: S(33), b: S(36), light: "day", mode: "gap", tau: (t) => t },
  { id: 13, a: S(36), b: S(39), light: "day", mode: "pillars", tau: (t) => t },
  { id: 14, a: S(39), b: S(42), light: "day", mode: "gapcu", tau: (t) => t },
  { id: 15, a: S(42), b: S(45), light: "day", mode: "tyre", tau: (t) => t },
  { id: 16, a: S(45), b: S(48), light: "day", mode: "sound", tau: (t) => t },
  { id: 17, a: S(48), b: S(51), light: "day", mode: "dinner", tau: (t) => t },
  { id: 18, a: S(51), b: S(54), light: "day", mode: "lift", tau: (t) => t },
  { id: 19, a: S(54), b: S(57), light: "golden", mode: "ride", tau: (t) => t },
  { id: 20, a: S(57), b: S(60), light: "golden", mode: "payoff", tau: (t) => t },
  { id: 21, a: S(60), b: TOTAL, light: "day", mode: "loop", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 8: 8, 9: 8 };
export const FLASH_AT = -100;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera (grammar copied from panama story.ts) ----------------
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

// 1 hook: low angle, train dives into the portal, resident shocked on balcony
const C1 = (f: number) => dolly([-30, 5, 34], [-6, 15, 0], pushK(f, 0, 0.0025, 0.005, 30), { fov: 44, roll: 0.02 });
// 2 wide pull-back: whole 19-storey block, train exits the far side
const C2 = (f: number) => { const u = glide((f - S(3)) / S(3));
  return { pos: [26 + u * 22, 16 + u * 14, 58 + u * 34] as V3, look: [0, 19, 0] as V3, fov: 44, roll: 0 }; };
// 3 floors count: tilt up the facade, 6-7-8 rings
const C3 = (f: number) => { const u = glide((f - S(6)) / S(3));
  return { pos: [20, 6 + u * 12, 40] as V3, look: [2, 10 + u * 9, 0] as V3, fov: 42, roll: -0.02 }; };
// 4 cross-section apartments: family dinner above, train passes below
const C4 = (f: number) => dolly([4, 26, 46], [-3, 21, 0], pushK(f, S(9), 0.002), { fov: 42 });
// 5 shops below: street level, shopkeeper, train shadow overhead
const C5 = (f: number) => dolly([-24, 3.2, 32], [-4, 7, 4], pushK(f, S(12), 0.0022), { fov: 44, roll: 0.025 });
// 6 platform inside the building, commuters board
const C6 = (f: number) => dolly([16, BEAM_Y + 1.5, 26], [-4, BEAM_Y + 1, 2], pushK(f, S(15), 0.0022), { fov: 42 });
// 7 comedy hammer + red X
const C7 = (f: number) => dolly([-34, 14, 42], [-8, 15, 0], pushK(f, S(18), 0.002), { fov: 44, roll: -0.03 });
// 8 blueprint table diorama, engineer proud
const C8 = (f: number) => dolly([-4, 7, 44], [-11, 3.4, 24], pushK(f, S(21), 0.0024, 0.0045, 30), { fov: 40 });
// 9 Chongqing aerial: mountains, river, squeezed city
const C9 = (f: number) => { const u = glide((f - S(24)) / S(3));
  return { pos: [-70 + u * 46, 64 - u * 14, 118 - u * 26] as V3, look: [0, 14, -10] as V3, fov: 44, roll: 0 }; };
// 10 bulldozer + price tag, red X
const C10 = (f: number) => dolly([-14, 6, 40], [-30, 8, 6], pushK(f, S(27), 0.002), { fov: 44 });
// 11 tunnel drill into the hill, coins, red X
const C11 = (f: number) => dolly([30, 12, 46], [46, 12, -6], pushK(f, S(30), 0.002), { fov: 42, roll: 0.02 });
// 12 the solution: two structures apart, gap glows (cross-section wide)
const C12 = (f: number) => dolly([18, 22, 58], [0, 17, 0], pushK(f, S(33), 0.0018), { fov: 44 });
// 13 x-ray pillars: track pillars vs building pillars to the ground
const C13 = (f: number) => { const u = glide((f - S(36)) / S(3));
  return { pos: [10, 20 - u * 13, 44] as V3, look: [0, 13 - u * 8, 0] as V3, fov: 42, roll: 0 }; };
// 14 20 cm gap ECU with ruler, vibration waves stop
const C14 = (f: number) => dolly([7.5, BEAM_Y + 3.4, 17], [3.4, BEAM_Y + 2.2, 4.6], pushK(f, S(39), 0.003), { fov: 36 });
// 15 rubber tyre close-up hugging the beam (tracks the train)
const C15 = (f: number) => { const x = trainX(T(f));
  return { pos: [x + 6.5, BEAM_Y + 0.6, 11] as V3, look: [x + 1, BEAM_Y + 0.8, 0] as V3, fov: 38, roll: 0.02 }; };
// 16 apartment sound: meter 60 dB, dishwasher beside
const C16 = (f: number) => dolly([8, 26.5, 34], [-4, 24.5, 2], pushK(f, S(45), 0.0022), { fov: 40 });
// 17 dinner table: water glass perfectly still
const C17 = (f: number) => dolly([2.5, 25.6, 19], [-5.5, 24.6, 2.5], pushK(f, S(48), 0.0028, 0.0045, 30), { fov: 38 });
// 18 lift down to the platform
const C18 = (f: number) => { const y = liftY(T(f));
  return { pos: [-2, y + 3.4, 30] as V3, look: [-11, y + 1.6, 3.5] as V3, fov: 42, roll: 0 }; };
// 19 ride: commuter in train, home slides past the window (tracks train)
const C19 = (f: number) => { const x = trainX(T(f));
  return { pos: [x + 13, TRAIN_Y + 2.6, 17] as V3, look: [x + 2, TRAIN_Y + 0.6, 0] as V3, fov: 42, roll: -0.02 }; };
// 20 golden payoff wide: train exits, balconies wave
const C20 = (f: number) => { const u = glide((f - S(57)) / S(3));
  return { pos: [34 + u * 20, 18 + u * 12, 66 + u * 26] as V3, look: [4, 18, 0] as V3, fov: 44, roll: 0 }; };
// 21 loop frame = hook framing again
const C21 = (f: number) => dolly([-30, 5, 34], [-6, 15, 0], pushK(f, S(60), 0.0025), { fov: 44, roll: 0.02 });

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: C1 }], 2: [{ f: S(3), s: C2 }], 3: [{ f: S(6), s: C3 }],
  4: [{ f: S(9), s: C4 }], 5: [{ f: S(12), s: C5 }], 6: [{ f: S(15), s: C6 }],
  7: [{ f: S(18), s: C7 }], 8: [{ f: S(21), s: C8 }], 9: [{ f: S(24), s: C9 }],
  10: [{ f: S(27), s: C10 }], 11: [{ f: S(30), s: C11 }], 12: [{ f: S(33), s: C12 }],
  13: [{ f: S(36), s: C13 }], 14: [{ f: S(39), s: C14 }], 15: [{ f: S(42), s: C15 }],
  16: [{ f: S(45), s: C16 }], 17: [{ f: S(48), s: C17 }], 18: [{ f: S(51), s: C18 }],
  19: [{ f: S(54), s: C19 }], 20: [{ f: S(57), s: C20 }], 21: [{ f: S(60), s: C21 }],
};

const KICKS: [number, number][] = [[2.2, 0.7], [20.2, 1.0], [29.2, 0.8], [32.2, 0.8], [53.4, 0.5]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const raw = run(CAMS[id], f);
  // vertical frame: horizontal FOV is narrow, pull cameras back so building/train/labels fit
  const pull: Record<number, number> = {1:1.9,2:1.5,3:1.9,4:1.7,5:1.7,6:1.6,7:1.8,8:1.5,9:1.3,10:1.7,11:1.7,12:1.6,13:1.7,14:2.3,15:1.5,16:1.7,17:1.5,18:1.6,19:2.2,20:1.5,21:1.9};
  const k = pull[id] ?? 1.6;
  const c: Cam = { ...raw, pos: raw.pos.map((v,i)=> raw.look[i] + (v-raw.look[i])*k) as V3 };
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
export const DOF: Dof[] = [
  { f: 0, cInf: 10 },                       // hook portal
  { f: S(3), cInf: 0 },                     // wide / floors readable
  { f: S(9), cInf: 8 },                     // cross-section apartments
  { f: S(12), cInf: 10 },                   // shops
  { f: S(15), cInf: 8 },                    // platform
  { f: S(18), cInf: 0 },                    // hammer / blueprint / city
  { f: S(33), cInf: 0 },                    // gap + pillars readable
  { f: S(39), cInf: 16 },                   // 20 cm ECU
  { f: S(42), cInf: 14, focus: (f) => [trainX(T(f)) + 1, BEAM_Y + 0.8, 0] },
  { f: S(45), cInf: 10 },                   // sound / dinner
  { f: S(51), cInf: 8 },                    // lift
  { f: S(54), cInf: 10, focus: (f) => [trainX(T(f)) + 4, TRAIN_Y, 0] },
  { f: S(57), cInf: 0 },                    // golden payoff
  { f: S(60), cInf: 10 },                   // loop hook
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
