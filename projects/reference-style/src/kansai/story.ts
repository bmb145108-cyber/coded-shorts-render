// Kansai Airport Sinking — timeline, physics, camera.
// Fork pattern from ../panama/story.ts (via boat). 21 beats from
// workers/kansai-script.md. Tau = voice seconds (152 words, ~62 s with tail).
// Pure functions of tau. World axes: island/runway/terminal run along z,
// sea level y=0, island deck y~=3. Terminal x=-15, runway x=11.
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

/** island deck sink offset (visual, exaggerated): hook already sinking,
 *  explanation beats reset, then a slow continuous settle to the payoff. */
export const sinkY = (tau: number) => track([
  [0, 0], [3, -0.55], [6, -0.8], [9, -0.25], [12, 0], [24, -0.3],
  [27, -0.9], [33, -1.15], [39, -1.3], [48, -1.05], [54, -0.95],
  [57, -1.0], [60, -1.25], [62, -0.55],
], tau);
/** uneven tilt (rad, around z axis of terminal): coffee-cup beat 36-39 s,
 *  jacked back to level 45-54 s. */
export const tilt = (tau: number) =>
  0.035 * smooth((tau - 35) / 2.5) * (1 - smooth((tau - 46) / 5));
/** plane along runway: lands in bay beat, takes off ruler + payoff beats */
export const planeZ = (tau: number) => track([
  [0, 55], [6, 30], [9, -5], [12, -45], [30, 60], [33, 25], [36, -30],
  [39, -80], [54, 55], [57, 18], [60, -45], [62, -75],
], tau);
export const planeY = (tau: number) => track([
  [0, 14], [6, 7], [9, 3.6], [12, 3.6], [30, 3.6], [33, 4.2], [36, 12],
  [39, 26], [54, 3.6], [57, 5], [60, 16], [62, 24],
], tau);
/** cross-section beats */
export const claySqueeze = (tau: number) => smooth((tau - 12) / 5); // 12-17 s
export const fillDrop = (tau: number) => smooth((tau - 15) / 3); // 15-18 s
export const drainGrow = (tau: number) => smooth((tau - 18) / 3); // 18-21 s
export const calendarSpin = (tau: number) =>
  tau < 21 ? 0 : tau < 27 ? (tau - 21) * 2.4 : 14.4 + (tau - 27) * 0.8;
export const scaleMarker = (tau: number) => smooth((tau - 27) / 3); // 0..13.72 m
export const jackLift = (tau: number) => smooth((tau - 45) / 3); // 45-48 s
export const plateSlide = (tau: number) => smooth((tau - 48) / 3); // 48-51 s
export const sensorBlink = (tau: number) => (tau >= 42 && tau < 45 ? (Math.sin(tau * 9) > 0 ? 1 : 0.15) : 0.4);
export const seawallRaise = (tau: number) => smooth((tau - 54) / 3); // 54-57 s
export const waveHit = (tau: number) =>
  Math.max(smooth((tau - 1.2) / 0.8) * (1 - smooth((tau - 3) / 1)),
    smooth((tau - 55.5) / 0.8) * (1 - smooth((tau - 57.5) / 1)));

export const deckY = (tau: number) => 3 + sinkY(tau);
export const engineerPos = (tau: number): V3 => [-6, deckY(tau), 6];
export const crewPos = (tau: number): V3 => [-9, deckY(tau), -8];
export const passengerPos = (tau: number): V3 => [-13, deckY(tau) + 2.2, 14];
export const pilotPos = (tau: number): V3 => [4, deckY(tau), -20];

export type KansaiState = {
  tau: number; sink: number; tilt: number; planeZ: number; planeY: number;
  clay: number; fill: number; drains: number; calendar: number; scale: number;
  jack: number; plate: number; blink: number; seawall: number; wave: number;
};
export const kansaiState = (id: number, t: number): KansaiState => {
  const tau = SHOTS[id - 1].tau(t);
  return { tau, sink: sinkY(tau), tilt: tilt(tau), planeZ: planeZ(tau), planeY: planeY(tau),
    clay: claySqueeze(tau), fill: fillDrop(tau), drains: drainGrow(tau),
    calendar: calendarSpin(tau), scale: scaleMarker(tau), jack: jackLift(tau),
    plate: plateSlide(tau), blink: sensorBlink(tau), seawall: seawallRaise(tau),
    wave: waveHit(tau) };
};

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "waterline" | "bay" | "section" | "clay" | "weight" |
  "drains" | "hope" | "never" | "scale" | "timelapse" | "ruler" | "tilt" |
  "columns" | "sensors" | "jack" | "plate" | "level" | "seawall" | "payoff" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "waterline"], [6, 9, "bay"], [9, 12, "section"],
  [12, 15, "clay"], [15, 18, "weight"], [18, 21, "drains"], [21, 24, "hope"],
  [24, 27, "never"], [27, 30, "scale"], [30, 33, "timelapse"], [33, 36, "ruler"],
  [36, 39, "tilt"], [39, 42, "columns"], [42, 45, "sensors"], [45, 48, "jack"],
  [48, 51, "plate"], [51, 54, "level"], [54, 57, "seawall"], [57, 60, "payoff"],
  [60, 62, "hook"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 19 ? "golden" : "day", mode, tau: (t) => t,
}));
/** crossfade into/out of the cross-section diorama (shots 4-11, 14-17) */
export const XFADE: Record<number, number> = { 4: 8, 12: 8, 14: 8, 18: 8 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** cross-section diorama centre (world builds the cutaway here) */
export const SECTION_C: V3 = [86, 4, 0];
export const sectionShot = (id: number) => (id >= 4 && id <= 11) || (id >= 14 && id <= 17);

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

// 1 hook: aerial island airport, waves on seawall, island sinking
const C1 = (f: number) => { const u = glide((f - S(0)) / S(3));
  return { pos: [52 - u * 10, 34 - u * 8, 58 - u * 12] as V3, look: [-2, 2, -4] as V3, fov: 44, roll: 0 }; };
// 2 waterline close-up along the runway edge, sea climbing
const C2 = (f: number) => { const t = T(f);
  return { pos: [30, 1.6, 26 - (t - 3) * 5] as V3, look: [8, 2.6, -6] as V3, fov: 44, roll: 0.01 }; };
// 3 Osaka Bay pull-back: shore far away, plane landing
const C3 = (f: number) => { const u = glide((f - S(6)) / S(3));
  return { pos: [40 + u * 55, 30 + u * 38, 70 + u * 60] as V3, look: [0, 2, 0] as V3, fov: 44, roll: 0 }; };
// 4-11 cross-section diorama, angles vary per beat
const sec = (dx: number, dy: number, dz: number, lx: number, ly: number, f0: number, roll = 0) =>
  (f: number) => dolly([SECTION_C[0] + dx, SECTION_C[1] + dy, SECTION_C[2] + dz],
    [SECTION_C[0] + lx, SECTION_C[1] + ly, SECTION_C[2]], pushK(f, S(f0), 0.002), { fov: 42, roll });
const C4 = sec(4, 7, -44, 0, 0, 9);
const C5 = sec(-13, 3, -34, -3, -4, 12, 0.02);       // clay squeeze low
const C6 = sec(12, 10, -38, 0, 2, 15);              // fill dropping from above
const C7 = sec(2, 2, -40, 0, -3, 18);               // sand drains time-lapse
const C8 = sec(-11, 6, -33, -6, 1, 21);             // engineer + calendar
const C9 = sec(10, 4, -36, 2, -2, 24, -0.02);       // never stopped, sweat
const C10 = sec(16, 5, -42, 4, -1, 27);             // 13.72 m scale bar
const C11 = sec(0, 12, -50, 0, -1, 30);             // timelapse wide
// 12 ruler close-up, plane takes off behind
const C12 = (f: number) => { const t = T(f);
  return dolly([24, 5.5, 18], [2, 4.5, -8], pushK(f, S(33), 0.0022, 0.004, 30), { fov: 42 });
  void t; };
// 13 terminal tilt + coffee cup slide (comedy)
const C13 = (f: number) => { const p = passengerPos(T(f));
  return dolly([p[0] + 11, p[1] + 3.4, p[2] - 12], [p[0] - 1, p[1] + 1.2, p[2] + 1],
    pushK(f, S(36), 0.0024), { fov: 40, roll: 0.035 }); };
// 14-17 column grid / sensors / jack / plate in the section diorama
const C14 = sec(-6, -1, -40, -4, -2, 39);           // columns glide
const C15 = sec(-14, 1, -28, -8, -2, 42);           // sensor blink ECU
const C16 = sec(8, 0, -30, 2, -3, 45);              // hydraulic jack crew
const C17 = sec(13, -2, -24, 6, -4, 48, -0.02);     // steel plate slide ECU
// 18 level again: terminal floor, passengers, relief
const C18 = (f: number) => dolly([16, 9, 34], [-12, 5, 2], pushK(f, S(51), 0.0018), { fov: 42 });
// 19 seawall raised, wave breaks and stops
const C19 = (f: number) => { const u = glide((f - S(54)) / S(3));
  return { pos: [38 - u * 8, 7 + u * 3, 30 - u * 10] as V3, look: [14, 3.5, -4] as V3, fov: 44, roll: 0 }; };
// 20 golden payoff wide, plane take-off, island still settling
const C20 = (f: number) => { const u = glide((f - S(57)) / S(3)), a = 0.75 + u * 0.4;
  return { pos: [Math.sin(a) * 78, 36 + u * 10, Math.cos(a) * 78] as V3,
    look: [0, 3, -4] as V3, fov: 44, roll: 0 }; };
// 21 loop frame = hook aerial again
const C21 = C1;

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C21]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[1.6, 0.5], [15.4, 0.6], [24.3, 0.5], [45.4, 0.5], [55.9, 0.9]];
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
const engFocus = (f: number): V3 => { const e = engineerPos(T(f)); return [e[0], e[1] + 2, e[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 0 },                       // hook aerial readable
  { f: S(3), cInf: 10 },
  { f: S(6), cInf: 0 },                    // bay pull-back
  { f: S(9), cInf: 5 },                    // section diorama
  { f: S(33), cInf: 12 },                  // ruler ECU
  { f: S(36), cInf: 12, focus: (f) => { const p = passengerPos(T(f)); return [p[0], p[1] + 1.6, p[2]]; } },
  { f: S(39), cInf: 5 },
  { f: S(42), cInf: 14 },                  // sensor / plate ECU
  { f: S(51), cInf: 8, focus: engFocus },
  { f: S(54), cInf: 6 },
  { f: S(57), cInf: 0 },                   // golden payoff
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
