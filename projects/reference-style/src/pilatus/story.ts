// Pilatus 48% Climb — timeline, physics, camera.
// Fork pattern from ../panama/story.ts (via boat). 20 beats from
// workers/pilatus-script.md. Tau = voice seconds (158 words, ~62 s with tail).
// Pure functions of tau. World axes: track runs along z on a 48% slope.
// Low station z=+62 (y=-29.8), summit z=-72 (y=+34.6). Car travels +z -> -z,
// climbing. trackY(z) = -0.48*z is the rail-head height; slope ~25.6 deg.
export const FPS = 30;
export const TOTAL = 1860; // 62 s
export const D0 = 0;
export const GRADE = 0.48;
export const SLOPE = Math.atan(GRADE); // ~0.447 rad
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

export const trackY = (z: number) => -GRADE * z;
/** point on the slope surface offset sideways x and up (normal) h */
export const slopePt = (x: number, z: number, h = 0): V3 =>
  [x, trackY(z) + h * Math.cos(SLOPE), z - h * Math.sin(SLOPE)];

/** hero railcar centre z. Hook already mid-face; explanation beats reset her
 *  lower, then one continuous climb to the summit, loop echo at the end. */
export const carZ = (tau: number) => track([
  [0, 18], [3, 10], [6, 2], [9, -4], [12, 26], [16, 24], [19, 22],
  [22, 20], [26, 16], [30, 10], [34, 2], [37, -6], [41, -16], [44, -24],
  [47, -34], [50, -44], [53, -50], [56, -58], [59, -66], [62, 17],
], tau);
export const carPos = (tau: number): V3 => slopePt(0, carZ(tau), 1.15);
/** cogwheel spin synced to travel (radians, pure function of position) */
export const cogSpin = (tau: number) => -carZ(tau) / 0.85;
/** normal-train comedy: tries to climb 9-12 s, slides back down */
export const normalZ = (tau: number) => track([
  [0, 30], [9, 22], [10.2, 18], [11, 24], [12, 33], [62, 33],
], tau);
export const normalWheelSpin = (tau: number) =>
  tau > 9 && tau < 12 ? (tau - 9) * 14 : 0;
/** vertical gear pop-out in the x-ray diorama (12-16 s): 0 seated, 1 popped */
export const gearPop = (tau: number) =>
  smooth((tau - 13.2) / 1.1) * (1 - smooth((tau - 15.6) / 0.8));
/** rollback shudder after pop-out (16-19 s) */
export const rollback = (tau: number) =>
  smooth((tau - 16) / 0.7) * (1 - smooth((tau - 18.6) / 0.9));
/** Locher rotates his model gear sideways (19-22 s): 0 vertical, 1 horizontal */
export const locherTurn = (tau: number) => smooth((tau - 19.6) / 1.6);
/** wind gust envelope (34-37 s): trees bend, hat flies, car locked */
export const gust = (tau: number) =>
  smooth((tau - 34.2) / 0.8) * (1 - smooth((tau - 36.6) / 0.9)) *
  (0.75 + 0.25 * Math.sin(tau * 7));
/** hat flight during the gust */
export const hatFly = (tau: number) => smooth((tau - 34.8) / 2.2);
/** cloud-layer pass on the numbers climb (37-41 s) */
export const cloudPass = (tau: number) => smooth((tau - 37.5) / 3);
/** sepia flashback weight (44-47 s steam, match-cut at 47) */
export const flashback = (tau: number) =>
  smooth((tau - 44) / 0.6) * (1 - smooth((tau - 46.8) / 0.5));

export const driverPos = (tau: number): V3 => {
  const c = carPos(tau); return [c[0] + 1.5, c[1] + 1.9, c[2] - 4.6];
};
export const passengerPos = (tau: number, i: number): V3 => {
  const c = carPos(tau);
  return [c[0] + (i % 2 ? 1.6 : -1.6), c[1] + 1.7, c[2] + 0.5 + Math.floor(i / 2) * 2.6];
};
export const locherPos = (): V3 => [10.5, trackY(14) + 0.4, 14]; // lineside workshop ledge
export const normalDriverPos = (tau: number): V3 => {
  const p = slopePt(0, normalZ(tau), 2.6); return [p[0] + 1.4, p[1] + 1.2, p[2] + 2.5];
};

export type PilatusState = {
  tau: number; carZ: number; cogSpin: number; normalZ: number; gearPop: number;
  rollback: number; locherTurn: number; gust: number; hatFly: number;
  cloudPass: number; flashback: number;
};
export const pilatusState = (id: number, t: number): PilatusState => {
  const tau = SHOTS[id - 1].tau(t);
  return { tau, carZ: carZ(tau), cogSpin: cogSpin(tau), normalZ: normalZ(tau),
    gearPop: gearPop(tau), rollback: rollback(tau), locherTurn: locherTurn(tau),
    gust: gust(tau), hatFly: hatFly(tau), cloudPass: cloudPass(tau),
    flashback: flashback(tau) };
};

// ---------------- shots (20, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "face" | "fail" | "xray" | "locher" | "rack" |
  "grip" | "wind" | "numbers" | "history" | "passengers" | "payoff" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "face"], [6, 9, "face"], [9, 12, "fail"],
  [12, 16, "xray"], [16, 19, "xray"], [19, 22, "locher"], [22, 26, "rack"],
  [26, 30, "grip"], [30, 34, "grip"], [34, 37, "wind"], [37, 41, "numbers"],
  [41, 44, "numbers"], [44, 47, "history"], [47, 50, "history"],
  [50, 53, "passengers"], [53, 56, "face"], [56, 59, "payoff"],
  [59, 62, "hook"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  light: i >= 13 ? "golden" : "day", mode, tau: (t) => t,
}));
/** crossfade into/out of the x-ray diorama (shots 5-6) and profile map (13) */
export const XFADE: Record<number, number> = { 5: 8, 7: 8, 13: 8, 14: 8 };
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
export const DIAGRAM_C: V3 = [84, 8, 0];
export const diagramShot = (id: number) => id === 5 || id === 6 || id === 13;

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

// 1 hook: low side angle, nose-up car on the near-wall slope, driver gripping
const C1 = (f: number) => { const t = T(f), c = carPos(t), d = driverPos(t);
  return dolly([c[0] + 15, c[1] - 2.5, c[2] + 13], [d[0] - 1, d[1] + 0.6, d[2] + 2], pushK(f, 0, 0.0022), { fov: 44, roll: -0.03 }); };
// 2 wide pull-back: tiny red car on the huge face, lake far below
const C2 = (f: number) => { const t = T(f), u = glide((f - S(3)) / S(3));
  return { pos: [38 + u * 42, 6 + u * 26, 52 + u * 46] as V3,
    look: [0, trackY(carZ(t)) + 2, carZ(t) - 6] as V3, fov: 44, roll: 0 }; };
// 3 side tracking up the slope past rock, meadow, tunnel mouth
const C3 = (f: number) => { const t = T(f), c = carPos(t);
  return { pos: [c[0] + 21, c[1] + 3.5, c[2] + 9] as V3, look: [c[0], c[1] + 1.4, c[2] - 3] as V3, fov: 42, roll: 0 }; };
// 4 comedy: normal locomotive spins and slides backwards
const C4 = (f: number) => { const t = T(f), p = slopePt(0, normalZ(t), 2.2);
  return dolly([p[0] + 16, p[1] + 2, p[2] + 14], [p[0], p[1] + 1.2, p[2]], pushK(f, S(9), 0.0018), { fov: 42 }); };
// 5-6 x-ray diorama: vertical gear pops out of the rack, rollback
const C5 = (f: number) => dolly([DIAGRAM_C[0] + 3, DIAGRAM_C[1] + 6, DIAGRAM_C[2] - 36],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 0.5, DIAGRAM_C[2]], pushK(f, S(12), 0.002), { fov: 40 });
const C6 = (f: number) => dolly([DIAGRAM_C[0] - 9, DIAGRAM_C[1] + 8, DIAGRAM_C[2] - 31],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 0.5, DIAGRAM_C[2]], pushK(f, S(16), 0.0026), { fov: 40, roll: 0.03 });
// 7 Locher rotates his model gear sideways at the lineside ledge
const C7 = (f: number) => { const l = locherPos();
  return dolly([l[0] + 6.5, l[1] + 3.2, l[2] - 9], [l[0] - 1.2, l[1] + 1.6, l[2]], pushK(f, S(19), 0.0024), { fov: 40 }); };
// 8 top-down glide along the flat rack, teeth left and right
const C8 = (f: number) => { const t = T(f), u = glide((f - S(22)) / S(4));
  const z = carZ(t) + 14 - u * 26, p = slopePt(0, z, 7.5);
  return { pos: [p[0] + 3.5, p[1], p[2] + 6] as V3,
    look: slopePt(0, z - 4, 0.2), fov: 42, roll: 0 }; };
// 9 under-car x-ray: horizontal cogwheels clamp the rack from both sides
const C9 = (f: number) => { const t = T(f), c = carPos(t);
  return { pos: [c[0] + 8.5, c[1] - 2.6, c[2] + 8] as V3, look: [c[0], c[1] - 1.1, c[2] - 2] as V3, fov: 40, roll: 0.02 }; };
// 10 side tracking climb, rack meshing visible in the cutaway sill
const C10 = (f: number) => { const t = T(f), c = carPos(t);
  return dolly([c[0] + 19, c[1] + 1.5, c[2] - 6], [c[0], c[1] + 1.2, c[2]], pushK(f, S(30), 0.0018), { fov: 42 }); };
// 11 wind gust: pines bend, hat flies, car locked
const C11 = (f: number) => { const t = T(f), c = carPos(t);
  return { pos: [c[0] + 17, c[1] + 4.5, c[2] + 13] as V3, look: [c[0], c[1] + 1.6, c[2]], fov: 42, roll: 0.025 }; };
// 12 aerial crane through the cloud layer, lake shrinking below
const C12 = (f: number) => { const t = T(f), u = glide((f - S(37)) / S(4));
  return { pos: [30 + u * 26, trackY(carZ(t)) + 14 + u * 22, carZ(t) + 38 + u * 26] as V3,
    look: [0, trackY(carZ(t)) + 2, carZ(t) - 8] as V3, fov: 44, roll: 0 }; };
// 13 profile map diorama: short steep line vs long zigzag ghost
const C13 = (f: number) => dolly([DIAGRAM_C[0] + 2, DIAGRAM_C[1] + 5, DIAGRAM_C[2] - 35],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 0.5, DIAGRAM_C[2]], pushK(f, S(41), 0.002), { fov: 40 });
// 14 sepia 1889 steam car, same slope
const C14 = (f: number) => { const t = T(f), c = carPos(t);
  return dolly([c[0] + 18, c[1] + 2.5, c[2] + 12], [c[0], c[1] + 1.5, c[2]], pushK(f, S(44), 0.002), { fov: 42 }); };
// 15 match-cut modern red car, same framing, golden
const C15 = (f: number) => { const t = T(f), c = carPos(t);
  return dolly([c[0] + 18, c[1] + 2.5, c[2] + 12], [c[0], c[1] + 1.5, c[2]], pushK(f, S(47), 0.0022, 0.004, 30), { fov: 42 }); };
// 16 passengers: rows of bean faces through the big windows
const C16 = (f: number) => { const t = T(f), c = carPos(t);
  return dolly([c[0] + 9.5, c[1] + 3.4, c[2] + 3], [c[0], c[1] + 2.2, c[2] + 1.5], pushK(f, S(50), 0.0024), { fov: 40 }); };
// 17 distant switchback train loops around the mountain, tiny and slow
const C17 = (f: number) => { const u = glide((f - S(53)) / S(3));
  return { pos: [64 + u * 18, 26 + u * 8, 58 + u * 16] as V3,
    look: [-24, 6, -8] as V3, fov: 44, roll: 0 }; };
// 18 hero low payoff: car bites up the face toward the summit station
const C18 = (f: number) => { const t = T(f), c = carPos(t);
  return { pos: [c[0] + 13, c[1] - 5.5, c[2] + 15] as V3,
    look: [c[0], c[1] + 3.2, c[2] - 9] as V3, fov: 44, roll: -0.02 }; };
// 19 loop echo: hook framing, car one metre higher
const C19 = (f: number) => { const t = T(f), c = carPos(Math.min(t, 61.4)), d = driverPos(Math.min(t, 61.4));
  return dolly([c[0] + 15, c[1] - 2.5, c[2] + 13], [d[0] - 1, d[1] + 0.6, d[2] + 2], pushK(f, S(59), 0.0022), { fov: 44, roll: -0.03 }); };

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[11.2, 0.55], [14.3, 0.7], [16.4, 0.5], [34.6, 0.45], [46.9, 0.5]];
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
const carFocus = (f: number): V3 => { const c = carPos(T(f)); return [c[0], c[1] + 1.8, c[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 11, focus: carFocus },
  { f: S(3), cInf: 0 },                    // whole face readable
  { f: S(6), cInf: 8, focus: carFocus },
  { f: S(9), cInf: 10 },
  { f: S(12), cInf: 6 },                   // x-ray diorama
  { f: S(19), cInf: 12 },
  { f: S(22), cInf: 13 },                  // rack glide ECU
  { f: S(26), cInf: 14 },                  // cogwheel grip ECU
  { f: S(30), cInf: 8, focus: carFocus },
  { f: S(34), cInf: 9, focus: carFocus },
  { f: S(37), cInf: 0 },                   // aerial numbers
  { f: S(41), cInf: 6 },                   // profile map
  { f: S(44), cInf: 10, focus: carFocus },
  { f: S(50), cInf: 12 },
  { f: S(53), cInf: 0 },
  { f: S(56), cInf: 9, focus: carFocus },
  { f: S(59), cInf: 11, focus: carFocus },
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
