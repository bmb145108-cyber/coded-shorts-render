// One Wing Left (F-15 Negev, 1983) — timeline, physics, camera.
// Fork pattern from ../panama/story.ts + ../boat/story.ts.
// 21 beats from workers/one-wing-script.md. Tau = voice seconds (~62 s).
// Jet flies toward -z; air shots keep the jet near origin and scroll the
// desert beneath it; runway shots move the jet along +z toward the barrier.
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

/** right wing present only in flashback (before collision ~11.6 s) and after
 *  the new wing is fitted in the hangar beat (~60.5 s). 0 = stub only. */
export const wingOn = (tau: number) =>
  tau < 11.6 ? 1 : smooth((tau - 60.2) / 1.2);
/** detached wing falls away after the collision */
export const wingFall = (tau: number) => smooth((tau - 11.6) / 2.2);
/** afterburner 0..1: slammed at 26 s, eases in cruise, full again 41 s */
export const burner = (tau: number) => track([
  [0, 0.25], [5, 0.2], [11, 0.35], [17, 0.1], [23, 0.05], [26, 0.1],
  [27.5, 1], [32, 0.75], [38, 0.15], [40.5, 0.1], [42, 1], [47, 0.55],
  [50, 0.2], [53, 0], [62, 0],
], tau);
/** fuel vapour trail intensity: heavy after collision, thinning later */
export const fuelTrail = (tau: number) => track([
  [0, 0.8], [5, 0.7], [11.5, 0], [12.5, 1], [20, 1], [29, 0.8],
  [38, 0.55], [47, 0.35], [53, 0.1], [56, 0], [62, 0],
], tau);
/** roll angle (rad): spiral 20-27 s, wobble when slow 38-42 s */
export const jetRoll = (tau: number) => {
  if (tau >= 20 && tau < 28) return Math.sin((tau - 20) * 2.4) * 0.9 * (1 - smooth((tau - 26.5) / 1.5));
  if (tau >= 38 && tau < 43) return Math.sin((tau - 38) * 2.0) * 0.55 * (1 - smooth((tau - 41.5) / 1.5));
  if (tau >= 11.6 && tau < 20) return Math.sin((tau - 11.6) * 1.6) * 0.28;
  return Math.sin(tau * 0.9) * 0.045; // gentle complete-motion bank
};
export const jetPitch = (tau: number) => track([
  [0, 0.02], [11, 0.05], [14, -0.12], [20, -0.3], [26, -0.18], [29, 0.08],
  [38, 0.02], [41, -0.1], [44, 0.05], [47, -0.06], [50, 0.1], [53, 0.02], [62, 0.02],
], tau);
/** jet position: air shots hover near origin (desert scrolls); from 44 s it
 *  races down the runway (+z), touches down ~48.5 s, stops ~55 s. */
export const jetPos = (tau: number): V3 => {
  const bob = Math.sin(tau * 1.7) * 0.35;
  if (tau < 44) return [Math.sin(tau * 0.5) * 1.2, 26 + bob, 0];
  if (tau < 59) {
    const z = track([[44, -95], [47, -55], [48.5, -28], [50, 2], [53, 26], [55, 38], [56, 40], [59, 40]], tau);
    const y = track([[44, 22], [47, 10], [48.5, 3.2], [49.5, 2.1], [59, 2.1]], tau);
    return [0, y, z];
  }
  return [0, 2.1, 40]; // parked by the barrier, then hangar dressing around it
};
/** desert scroll offset (world moves +z under the jet while airborne) */
export const groundScroll = (tau: number) => tau < 44 ? tau * 26 : 44 * 26 + Math.max(0, tau - 44) * 6;
/** arresting hook: down from 47 s, snaps off at ~51.5 s */
export const hookDown = (tau: number) => smooth((tau - 46.8) / 0.8) * (1 - smooth((tau - 51.4) / 0.3));
export const hookSnap = (tau: number) => smooth((tau - 51.4) / 1.4);
/** touchdown tyre smoke */
export const tyreSmoke = (tau: number) => smooth((tau - 48.4) / 0.3) * (1 - smooth((tau - 52) / 2));
/** brick-texture comedy flash 35-38 s */
export const brickFlash = (tau: number) => smooth((tau - 35.2) / 0.5) * (1 - smooth((tau - 37.4) / 0.6));
/** lift arrows (x-ray beat 32-35 s) */
export const liftArrows = (tau: number) => smooth((tau - 32.2) / 0.6) * (1 - smooth((tau - 34.6) / 0.4));
/** A-4 in flashback: climbs from below-right, crosses at collision, then
 *  drifts away small with a parachute (pilot ejected safely, stylized). */
export const a4Pos = (tau: number): V3 => {
  if (tau < 11.6) {
    const u = smooth((tau - 5) / 6.6);
    return [26 - u * 17, 14 + u * 11.5, -14 + u * 12];
  }
  const u = smooth((tau - 11.6) / 5);
  return [9 + u * 34, 25.5 - u * 9, -2 - u * 30];
};
export const pilotPos = (tau: number): V3 => {
  const j = jetPos(tau);
  if (tau >= 56 && tau < 59) return [j[0] + 4.6, 0, j[2] + 3]; // climbed out, looking back
  if (tau >= 59) return [j[0] + 6.5, 0, j[2] + 6];
  return [j[0], j[1] + 1.15, j[2] - 3.4]; // front cockpit
};
export const instructorPos = (tau: number): V3 => {
  const j = jetPos(tau);
  if (tau >= 56) return [j[0] + 6.2, 0, j[2] + 1.2];
  return [j[0], j[1] + 1.35, j[2] - 1.4]; // rear cockpit
};
export const engineerPos = (): V3 => [9.5, 0, 46]; // by the barrier / hangar

export type JetState = {
  tau: number; pos: V3; roll: number; pitch: number; burner: number;
  fuel: number; wingOn: number; wingFall: number; hookDown: number;
  hookSnap: number; smoke: number; brick: number; lift: number; scroll: number;
};
export const jetState = (id: number, t: number): JetState => {
  const tau = SHOTS[id - 1].tau(t), pos = jetPos(tau);
  return { tau, pos, roll: jetRoll(tau), pitch: jetPitch(tau), burner: burner(tau),
    fuel: fuelTrail(tau), wingOn: wingOn(tau), wingFall: wingFall(tau),
    hookDown: hookDown(tau), hookSnap: hookSnap(tau), smoke: tyreSmoke(tau),
    brick: brickFlash(tau), lift: liftArrows(tau), scroll: groundScroll(tau) };
};

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "cockpit" | "flash" | "collision" | "stub" | "fuel" |
  "spiral" | "eject" | "burner" | "level" | "xray" | "brick" | "slow" | "fast" |
  "race" | "touch" | "hook2" | "stop" | "reveal" | "hangar";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 5, "cockpit"], [5, 8, "flash"], [8, 11, "flash"],
  [11, 14, "collision"], [14, 17, "stub"], [17, 20, "fuel"], [20, 23, "spiral"],
  [23, 26, "eject"], [26, 29, "burner"], [29, 32, "level"], [32, 35, "xray"],
  [35, 38, "brick"], [38, 41, "slow"], [41, 44, "fast"], [44, 47, "race"],
  [47, 50, "touch"], [50, 53, "hook2"], [53, 56, "stop"], [56, 59, "reveal"],
  [59, 62, "hangar"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 19 ? "golden" : "day", mode, tau: (t) => t,
}));
export const FLASH_AT = S(11.6); // collision flash frame
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => [{ id: shotAt(f).id, alpha: 1 }];

// ---------------- camera (panama grammar) ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const T = (f: number) => f / FPS;
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const push = (f: number, f0: number, rate = 0.0022) => Math.exp(-rate * Math.max(0, f - f0));

// 1 hook: head-on, jet coming at camera, right wing missing
const C1 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] + 3, j[1] + 2.5, j[2] - 34], [j[0], j[1] + 0.5, j[2]], push(f, 0, 0.003), { fov: 44 }); };
// 2 cockpit close-up, pilot thumbs-up, empty wing root behind
const C2 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] + 7.5, j[1] + 3.2, j[2] - 11], [j[0], j[1] + 1.2, j[2] - 2.4], push(f, S(3), 0.0026), { fov: 40 }); };
// 3 flashback aerial orbit, two jets over the Negev
const C3 = (f: number) => { const u = glide((f - S(5)) / S(3)), a = 0.8 + u * 0.7;
  return { pos: [Math.sin(a) * 42, 44 + u * 8, Math.cos(a) * 42] as V3, look: [2, 24, 0] as V3, fov: 44, roll: 0 }; };
// 4 side tracking, A-4 climbing into frame
const C4 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] + 34, j[1] + 4, j[2] + 6], [j[0] + 3, j[1], j[2]], push(f, S(8), 0.0018), { fov: 44 }); };
// 5 collision: whip toward the falling wing, back to the jet
const C5 = (f: number) => { const t = T(f), j = jetPos(t), u = Math.sin(clamp01((t - 11) / 3) * Math.PI);
  return { pos: [j[0] + 20 + u * 12, j[1] + 5 - u * 7, j[2] - 22] as V3,
    look: [j[0] + 4 + u * 9, j[1] - u * 8, j[2]] as V3, fov: 44, roll: u * 0.06 }; };
// 6 stub ECU push-in, 2 FT label
const C6 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] + 13, j[1] + 2.6, j[2] - 9], [j[0] + 3.2, j[1] + 0.2, j[2] + 0.5], push(f, S(14), 0.0032), { fov: 38 }); };
// 7 rear tracking, fuel trail crossing the lens
const C7 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] - 9, j[1] + 4.5, j[2] + 30], [j[0] + 1, j[1], j[2] - 4], push(f, S(17), 0.002), { fov: 44 }); };
// 8 spiral: rolling camera with the jet
const C8 = (f: number) => { const t = T(f), j = jetPos(t);
  return { pos: [j[0] + 26, j[1] + 6, j[2] - 18] as V3, look: [j[0], j[1], j[2]] as V3,
    fov: 44, roll: jetRoll(t) * 0.55 }; };
// 9 eject order: cockpit close, instructor shouting
const C9 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] - 7, j[1] + 3.4, j[2] - 10], [j[0], j[1] + 1.3, j[2] - 2], push(f, S(23), 0.0028),
    { fov: 40, roll: jetRoll(T(f)) * 0.3 }); };
// 10 afterburner rear low angle, flames fill the frame
const C10 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] + 2, j[1] - 3.5, j[2] + 26], [j[0], j[1] + 0.5, j[2]], push(f, S(26), 0.003), { fov: 44 }); };
// 11 level again, fast side tracking
const C11 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] - 32, j[1] + 3, j[2] - 8], [j[0], j[1], j[2]], push(f, S(29), 0.002), { fov: 44 }); };
// 12 x-ray top-down, lift arrows under the flat fuselage
const C12 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] + 4, j[1] + 38, j[2] + 10], [j[0], j[1], j[2]], push(f, S(32), 0.002), { fov: 42 }); };
// 13 brick comedy front three-quarter
const C13 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] - 18, j[1] + 5, j[2] - 24], [j[0], j[1] + 0.5, j[2]], push(f, S(35), 0.0024), { fov: 42 }); };
// 14 slow = spin, rolling camera again
const C14 = (f: number) => { const t = T(f), j = jetPos(t);
  return { pos: [j[0] - 24, j[1] + 7, j[2] - 16] as V3, look: [j[0], j[1], j[2]] as V3,
    fov: 44, roll: jetRoll(t) * 0.5 }; };
// 15 stay fast: stable side tracking, burner full
const C15 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] + 30, j[1] + 2, j[2] - 10], [j[0], j[1], j[2]], push(f, S(41), 0.002), { fov: 44 }); };
// 16 race: aerial pull-back, runway far ahead, 10 MILES label
const C16 = (f: number) => { const t = T(f), j = jetPos(t), u = glide((f - S(44)) / S(3));
  return { pos: [j[0] + 30 + u * 26, j[1] + 18 + u * 22, j[2] - 30 - u * 20] as V3,
    look: [0, 6, 30] as V3, fov: 44, roll: 0 }; };
// 17 touchdown side tracking low, tyre smoke, 2x SPEED label
const C17 = (f: number) => { const j = jetPos(T(f));
  return { pos: [j[0] + 24, 4.5, j[2] - 6] as V3, look: [j[0], 2.4, j[2] + 2] as V3, fov: 44, roll: 0 }; };
// 18 hook ECU slow-motion snap
const C18 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] + 9, 2.2, j[2] + 12], [j[0], 1.2, j[2] + 5.5], push(f, S(50), 0.0026), { fov: 38 }); };
// 19 stop: front tracking until halt, 20 FT label, dust
const C19 = (f: number) => { const j = jetPos(T(f));
  return dolly([j[0] - 14, 6, j[2] + 34], [j[0], 3, j[2]], push(f, S(53), 0.0022), { fov: 42 }); };
// 20 reveal orbit around the pilot looking back at the stub
const C20 = (f: number) => { const t = T(f), p = pilotPos(t), u = glide((f - S(56)) / S(3)), a = -0.6 + u * 1.1;
  return { pos: [p[0] + Math.sin(a) * 15, 5.5, p[2] + Math.cos(a) * 15] as V3,
    look: [2, 3.4, 41] as V3, fov: 42, roll: 0 }; };
// 21 hangar crane-out golden, new wing on, loop echo of the hook
const C21 = (f: number) => { const u = glide((f - S(59)) / S(3));
  return { pos: [16 + u * 22, 9 + u * 20, 40 - 34 - u * 26] as V3,
    look: [0, 4, 40] as V3, fov: 44, roll: 0 }; };

const CAMS: ((f: number) => Shot)[] = [
  C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C21,
];
const KICKS: [number, number][] = [[11.6, 0.9], [26.8, 0.5], [48.5, 0.8], [51.4, 0.7]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const s = CAMS[id - 1](f), c: Cam = { fov: 40, roll: 0, ...s }, a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};

// ---------------- lens ----------------
export type Dof = { f: number; cInf: number; focus?: (f: number) => V3 };
const jetFocus = (f: number): V3 => { const j = jetPos(T(f)); return [j[0], j[1] + 1, j[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: jetFocus },
  { f: S(3), cInf: 12, focus: jetFocus },
  { f: S(5), cInf: 0 },                    // aerial two jets readable
  { f: S(11), cInf: 8, focus: jetFocus },
  { f: S(14), cInf: 14, focus: jetFocus }, // stub ECU
  { f: S(20), cInf: 8, focus: jetFocus },
  { f: S(26), cInf: 10, focus: jetFocus },
  { f: S(32), cInf: 6 },                   // x-ray diagram
  { f: S(41), cInf: 8, focus: jetFocus },
  { f: S(44), cInf: 0 },                   // runway wide
  { f: S(50), cInf: 14, focus: jetFocus }, // hook ECU
  { f: S(53), cInf: 8, focus: jetFocus },
  { f: S(59), cInf: 0 },                   // golden crane-out
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  return DOF[i];
};
