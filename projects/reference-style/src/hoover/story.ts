// Hoover Dam "125 Years Hot" — timeline, physics, camera.
// Fork pattern from ../boat/story.ts. 21 beats from workers/hoover-script.md.
// Tau = voice seconds (152 words, ~62 s with tail). Pure functions of tau.
// World axes: dam wall spans x, height y, lake behind at z<0, downstream z>0.
// Dam crest y=34, base y=0, half-width x=+-26 (stylised, characters readable).
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export type V3 = [number, number, number];
export const DAM_H = 34;
export const DAM_W = 26; // half width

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

/** arch curve: centre bows upstream (toward lake, -z) */
export const archZ = (x: number) => -4.5 * (1 - (x / DAM_W) ** 2);

/** heat trapped in the concrete 0..1: hook already glowing, rises to crack
 *  beat, drains block-by-block once pipes/ice water run (33-48 s). */
export const heat = (tau: number) => track([
  [0, 0.85], [6, 0.9], [12, 0.55], [15, 0.8], [21, 1], [24, 0.75],
  [33, 0.7], [36, 0.5], [42, 0.38], [45, 0.22], [48, 0.06], [62, 0.05],
], tau);
/** built height fraction: full dam in hook/wide, rebuilds lift by lift 21-48 s */
export const built = (tau: number) => track([
  [0, 1], [8, 1], [21, 0.35], [24, 0.42], [30, 0.58], [36, 0.72],
  [42, 0.85], [48, 1], [62, 1],
], tau);
/** crack spread on the ghost dam (18-24 s) */
export const crack = (tau: number) => smooth((tau - 17.5) / 3) * (1 - smooth((tau - 23) / 1.5));
/** pipe network reveal / flow (27 s on) */
export const pipes = (tau: number) => smooth((tau - 26.5) / 2.5);
export const flow = (tau: number) => smooth((tau - 32.5) / 2); // river then ice water
export const ice = (tau: number) => smooth((tau - 35.5) / 2); // ice plant beat
/** grout filling the gaps (48-54 s) */
export const grout = (tau: number) => smooth((tau - 47.5) / 3);
/** lake level behind the dam: low during build, full for the payoff */
export const lakeY = (tau: number) => track([
  [0, 26], [8, 26], [21, 4], [42, 6], [48, 14], [54, 27], [62, 27],
], tau);
/** concrete bucket on the cableway: cycles across the canyon, drops at centre */
export const bucketU = (tau: number) => ((tau * 0.22) % 1 + 1) % 1;
export const bucketPos = (tau: number): V3 => {
  const u = bucketU(tau);
  const x = -34 + u * 68;
  const sag = Math.sin(u * Math.PI) * 5;
  const drop = smooth((u - 0.44) / 0.06) * (1 - smooth((u - 0.56) / 0.06));
  return [x, 44 - sag - drop * (44 - DAM_H * built(tau) - 4), 6];
};
/** calendar pages flying (3-6 s and 45-48 s) */
export const calendar = (tau: number) =>
  Math.max(smooth((tau - 2.8) / 0.6) * (1 - smooth((tau - 5.8) / 0.8)),
    smooth((tau - 44.8) / 0.6) * (1 - smooth((tau - 47.8) / 0.8)));

export const engineerPos = (): V3 => [7.5, DAM_H + 0.4, 3.5]; // on the crest
export const foremanPos = (): V3 => [-9, 12.5, 9]; // scaffold platform, downstream face
export const workerPos = (i: number): V3 =>
  [[-16, DAM_H + 0.4, 2], [16, DAM_H + 0.4, 2], [-20, 20, 10]][i % 3] as V3;
export const iceWorkerPos = (): V3 => [30, 2.2, 26]; // at the refrigeration plant

export type HooverState = {
  tau: number; heat: number; built: number; crack: number; pipes: number;
  flow: number; ice: number; grout: number; lakeY: number; calendar: number;
};
export const hooverState = (id: number, t: number): HooverState => {
  const tau = SHOTS[id - 1].tau(t);
  return { tau, heat: heat(tau), built: built(tau), crack: crack(tau),
    pipes: pipes(tau), flow: flow(tau), ice: ice(tau), grout: grout(tau),
    lakeY: lakeY(tau), calendar: calendar(tau) };
};

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "calendar" | "wide" | "buckets" | "block" | "xray" |
  "crack" | "grid" | "columns" | "pipes" | "rule" | "flow" | "iceplant" |
  "cooling" | "grout" | "solid" | "payoff" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "calendar"], [6, 9, "wide"], [9, 12, "buckets"],
  [12, 15, "block"], [15, 18, "xray"], [18, 21, "crack"], [21, 24, "grid"],
  [24, 27, "columns"], [27, 30, "pipes"], [30, 33, "rule"], [33, 36, "flow"],
  [36, 39, "iceplant"], [39, 42, "iceplant"], [42, 45, "cooling"],
  [45, 48, "calendar"], [48, 51, "grout"], [51, 54, "solid"],
  [54, 57, "payoff"], [57, 60, "payoff"], [60, 62, "wide"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 18 ? "golden" : "day", mode, tau: (t) => t,
}));
export const XFADE: Record<number, number> = { 6: 8, 7: 8, 15: 8, 16: 8 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera (panama/boat grammar) ----------------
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

// 1 hook: low push-in on glowing cross-section face, engineer on crest
const C1 = (f: number) => dolly([16, 7, 44], [2, 17, 0], pushK(f, 0, 0.0026, 0.005, 40), { fov: 44 });
// 2 calendar whip: pages fly past, dam behind
const C2 = (f: number) => { const u = glide((f - S(3)) / S(3));
  return { pos: [-26 + u * 40, 20 + u * 8, 52] as V3, look: [0, 16, 0] as V3, fov: 44, roll: 0.02 * Math.sin(u * 6) }; };
// 3 aerial orbit wide: whole dam in canyon, river below
const C3 = (f: number) => { const u = glide((f - S(6)) / S(3)), a = 0.55 + u * 0.4;
  return { pos: [Math.sin(a) * 78, 46 + u * 10, Math.cos(a) * 78] as V3, look: [0, 14, 0] as V3, fov: 44, roll: 0 }; };
// 4 bucket tracking along the cableway
const C4 = (f: number) => { const b = bucketPos(T(f));
  return dolly([b[0] + 13, b[1] + 3, b[2] + 19], [b[0], b[1] - 2, b[2]], pushK(f, S(9), 0.0016), { fov: 42 }); };
// 5 block ECU: one fresh block heating up, foreman beside it
const C5 = (f: number) => dolly([-2, 16, 27], [-9, 13.5, 6], pushK(f, S(12), 0.0026), { fov: 40 });
// 6 x-ray side: hot core inside, cool shell outside
const C6 = (f: number) => dolly([52, 19, 20], [0, 16, 0], pushK(f, S(15), 0.0018), { fov: 42 });
// 7 crack close-up on ghost dam
const C7 = (f: number) => dolly([-14, 24, 38], [-3, 19, 0], pushK(f, S(18), 0.0024, 0.004, 30), { fov: 42, roll: -0.02 });
// 8 top-down grid reveal: blocks separate
const C8 = (f: number) => { const u = glide((f - S(21)) / S(3));
  return { pos: [6, 62 - u * 10, 34 + u * 10] as V3, look: [0, 10, 0] as V3, fov: 44, roll: 0 }; };
// 9 side tracking time-lapse: columns rising lift by lift
const C9 = (f: number) => { const u = glide((f - S(24)) / S(3));
  return { pos: [-38 + u * 30, 18, 46] as V3, look: [-6 + u * 10, 14, 0] as V3, fov: 42, roll: 0 }; };
// 10 pipe x-ray glide across the face
const C10 = (f: number) => { const u = glide((f - S(27)) / S(3));
  return { pos: [30 - u * 52, 20, 40] as V3, look: [8 - u * 16, 15, 0] as V3, fov: 42, roll: 0 }; };
// 11 rule close-up: 5 FT marker, foreman stop hand
const C11 = (f: number) => dolly([-19, 17, 26], [-9, 13.8, 7], pushK(f, S(30), 0.0024), { fov: 40 });
// 12 pipe interior tracking: blue water flowing
const C12 = (f: number) => { const u = glide((f - S(33)) / S(3));
  return { pos: [-16 + u * 30, 15.5, 17] as V3, look: [-8 + u * 30, 14.5, 2] as V3, fov: 40, roll: 0.015 }; };
// 13 ice plant wide
const C13 = (f: number) => dolly([46, 10, 52], [28, 5, 24], pushK(f, S(36), 0.002), { fov: 42 });
// 14 aerial plant orbit, ice block line
const C14 = (f: number) => { const u = glide((f - S(39)) / S(3)), a = 0.6 + u * 0.6;
  return { pos: [28 + Math.sin(a) * 42, 26 + u * 8, 24 + Math.cos(a) * 42] as V3, look: [28, 4, 24] as V3, fov: 44, roll: 0 }; };
// 15 cooling cross-section time-lapse: glow dying block by block
const C15 = (f: number) => dolly([20, 20, 52], [0, 16, 0], pushK(f, S(42), 0.0016), { fov: 44 });
// 16 crane-up reveal with calendar pages
const C16 = (f: number) => { const u = glide((f - S(45)) / S(3));
  return { pos: [-30, 12 + u * 30, 58] as V3, look: [0, 16, 0] as V3, fov: 44, roll: 0 }; };
// 17 grout gap close-up
const C17 = (f: number) => dolly([4, 22, 24], [-2, 18, 2], pushK(f, S(48), 0.0028), { fov: 40 });
// 18 front symmetrical push-in: one solid wall
const C18 = (f: number) => dolly([0, 18, 66], [0, 16, 0], pushK(f, S(51), 0.0022), { fov: 44 });
// 19 waterline low angle: lake pressing, spray downstream
const C19 = (f: number) => dolly([24, 4, 48], [0, 18, 0], pushK(f, S(54), 0.0018), { fov: 44 });
// 20 engineer close-up on crest: hand on pipe, grin, thumbs-up
const C20 = (f: number) => { const e = engineerPos();
  return dolly([e[0] + 7, e[1] + 2.6, e[2] + 10], [e[0] - 0.6, e[1] + 1.4, e[2]], pushK(f, S(57), 0.0024, 0.004, 30), { fov: 40 }); };
// 21 crane-out golden wide, loop echo of hook
const C21 = (f: number) => { const u = glide((f - S(60)) / S(2));
  return { pos: [18 + u * 22, 10 + u * 26, 46 + u * 34] as V3, look: [0, 15, 0] as V3, fov: 44, roll: 0 }; };

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C21]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[17.8, 0.7], [26.8, 0.5], [47.8, 0.5], [53.8, 0.8]];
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
export const DOF: Dof[] = [
  { f: 0, cInf: 10 },
  { f: S(3), cInf: 0 },                    // calendar + label readable
  { f: S(6), cInf: 0 },                    // aerial wide
  { f: S(9), cInf: 10, focus: (f) => bucketPos(T(f)) },
  { f: S(12), cInf: 14 },                  // block ECU
  { f: S(15), cInf: 6 },                   // x-ray
  { f: S(18), cInf: 12 },
  { f: S(21), cInf: 0 },                   // grid top-down
  { f: S(27), cInf: 6 },                   // pipes
  { f: S(30), cInf: 14 },
  { f: S(33), cInf: 12 },
  { f: S(36), cInf: 8 },
  { f: S(42), cInf: 0 },                   // cooling wide
  { f: S(48), cInf: 14 },
  { f: S(51), cInf: 0 },
  { f: S(57), cInf: 12, focus: () => { const e = engineerPos(); return [e[0], e[1] + 1.6, e[2]]; } },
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
