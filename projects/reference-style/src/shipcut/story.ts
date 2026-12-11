// Ship Cut in Two (Enchantment of the Seas, Rotterdam 2005) — timeline,
// physics, camera. Fork pattern from ../panama/story.ts + ../boat/story.ts.
// 21 beats from workers/ship-cut-script.md. Tau = voice seconds (155 words,
// ~62 s with tail). Pure functions of tau; update() is a pure function of f.
// World axes: ship runs along z, bow toward -z (dock gate / exit at -z),
// stern +z. Dry dock basin centred on origin, dock floor y=0, keel blocks
// lift the hull to y=2. Sections (stylised, 73 ft midsection = 16 units):
//   stern centre z=+26 (len 36: 8..44), mid centre z=0 (len 16: -8..8),
//   bow centre z=-26 final (len 36: -44..-8). Intact ship: bow shifted
//   +16 (centre -10) so it meets the stern at z=8 — original ship is
//   16 units shorter, which IS the story.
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

/** bow z offset from final position: +16 intact, 0 separated/final.
 *  Hook (0-3 s) already cut apart; 3 s reset to intact arrival (shot cut);
 *  18-21 s bow slides 80 ft on skids; stays at final after midsection fit. */
export const bowOff = (tau: number) => track([
  [0, 0], [2.99, 0], [3, 16], [18, 16], [21, 0], [62, 0],
], tau);
/** whole-ship z: arrival glide-in (3-6 s), sail-away exit (54-60 s),
 *  loop reset at 60 s back to the hook frame. */
export const shipZ = (tau: number) => track([
  [0, 0], [2.99, 0], [3, -26], [5.2, 0], [54, 0], [60, -58], [60.01, 0], [62, 0],
], tau);
/** hull lift: floating while entering/leaving, resting on keel blocks dry.
 *  Hook + loop frames are dry (cut apart in the dock). */
export const shipY = (tau: number) => track([
  [0, 0], [2.99, 0], [3, 2.6], [4.6, 2.6], [6, 0], [53, 0], [55, 2.6],
  [60, 2.6], [60.01, 0], [62, 0],
], tau);
/** dock water level: full for arrival/exit, drained while cut/welded. */
export const dockWaterY = (tau: number) => track([
  [0, -1.2], [2.99, -1.2], [3, 3.4], [4.6, 3.4], [6, -1.2], [53, -1.2],
  [55, 3.4], [60, 3.4], [60.01, -1.2], [62, -1.2],
], tau);
/** chalk/laser mark line progress around the hull (6-9 s) */
export const markProg = (tau: number) => smooth((tau - 6) / 2.6);
/** cut progress: torch/saw glow travels the seam (9-15 s), done by calendar */
export const cutProg = (tau: number) => smooth((tau - 9) / 5.6);
/** torch + saw spark intensity (cut 9-15 s, weld stitch 39-42 s) */
export const sparkAmt = (tau: number) =>
  Math.max(smooth((tau - 9) / 0.5) * (1 - smooth((tau - 14.6) / 0.8)),
    smooth((tau - 39) / 0.5) * (1 - smooth((tau - 41.6) / 0.8)));
/** calendar page-flip amount (six days 15-18 s, 31 days 51-54 s) */
export const calendarAmt = (tau: number) =>
  Math.max(smooth((tau - 15) / 0.4) * (1 - smooth((tau - 17.6) / 0.4)),
    smooth((tau - 51) / 0.4) * (1 - smooth((tau - 53.6) / 0.4)));
/** midsection x: absent far +x, barge arrival 24-27 s to x=30 beside dock,
 *  crane swing 30-33 s over the gap, centred from 33 s. */
export const midX = (tau: number) => track([
  [0, 120], [24, 120], [27, 31], [30, 31], [33, 0], [62, 0],
], tau);
/** midsection y lift: on barge, crane hoist 30-31.5 s, lower into gap 33-36 s */
export const midY = (tau: number) => track([
  [0, 1.2], [30, 1.2], [31.5, 9], [33, 9], [36, 0], [62, 0],
], tau);
export const midVisible = (tau: number) => tau >= 23.5 && tau < 60.01;
/** laser alignment lines on (36-39 s) */
export const laserAmt = (tau: number) => smooth((tau - 36) / 0.4) * (1 - smooth((tau - 38.6) / 0.4));
/** 1,300 cables/pipes reconnect glow (42-45 s), stays faint after */
export const cableAmt = (tau: number) => smooth((tau - 42) / 1.2);
/** weld seam glow cooling after stitch (39-48 s) */
export const weldGlow = (tau: number) => smooth((tau - 39) / 0.6) * (1 - smooth((tau - 45) / 3));

export type ShipState = {
  tau: number; bowOff: number; shipZ: number; shipY: number; dockWaterY: number;
  mark: number; cut: number; sparks: number; calendar: number;
  midX: number; midY: number; midVis: boolean; laser: number; cables: number; weld: number;
};
export const shipState = (id: number, t: number): ShipState => {
  const tau = SHOTS[id - 1].tau(t);
  return {
    tau, bowOff: bowOff(tau), shipZ: shipZ(tau), shipY: shipY(tau),
    dockWaterY: dockWaterY(tau), mark: markProg(tau), cut: cutProg(tau),
    sparks: sparkAmt(tau), calendar: calendarAmt(tau),
    midX: midX(tau), midY: midY(tau), midVis: midVisible(tau),
    laser: laserAmt(tau), cables: cableAmt(tau), weld: weldGlow(tau),
  };
};

// cast anchors (world units; heroScale ~1.6 in world.ts)
export const captainPos = (tau: number): V3 =>
  tau < 3 || tau >= 60 ? [13.5, 0, -2]            // dockside, staring at the gap (hook/loop)
  : tau >= 54 ? [4.5, 17.5 + shipY(tau), shipZ(tau) - 30] // bridge wing, sail away
  : [13.5, 0, 14];
export const engineerPos = (tau: number): V3 =>
  tau >= 36 && tau < 39 ? [12, 8.5, 0]            // scaffold, laser check
  : [12.5, 0, tau >= 24 && tau < 36 ? -14 : 6];
export const welderPos = (i: number): V3 => [i ? -11.5 : 11.5, 6.2, i ? 8 : -8];
export const craneOpPos = (): V3 => [17.5, 24.5, -16]; // gantry cab
export const guidePos = (i: number): V3 => [[-13, 0, -20], [13, 0, -24], [-13, 0, 18]][i] as V3;
export const passengerPos = (i: number): V3 =>
  [[-4, 15.6, 34], [0, 15.6, 38], [4, 15.6, 34], [-3, 15.6, -36]][i] as V3;

// ---------------- shots (21, script beats) ----------------
export type Light = "day" | "golden";
export type Mode = "hook" | "dock" | "mark" | "cut" | "xray" | "calendar" |
  "slide" | "gap" | "arrive" | "cabins" | "crane" | "fit" | "laser" |
  "weld" | "cables" | "why" | "lock" | "days" | "sail" | "passengers" | "loop";
export type ShotDef = { id: number; a: number; b: number; light: Light; mode: Mode; tau: (t: number) => number };
const S = (sec: number) => Math.round(sec * FPS);
const BEATS: [number, number, Mode][] = [
  [0, 3, "hook"], [3, 6, "dock"], [6, 9, "mark"], [9, 12, "cut"],
  [12, 15, "xray"], [15, 18, "calendar"], [18, 21, "slide"], [21, 24, "gap"],
  [24, 27, "arrive"], [27, 30, "cabins"], [30, 33, "crane"], [33, 36, "fit"],
  [36, 39, "laser"], [39, 42, "weld"], [42, 45, "cables"], [45, 48, "why"],
  [48, 51, "lock"], [51, 54, "days"], [54, 57, "sail"], [57, 60, "passengers"],
  [60, 62, "loop"],
];
export const SHOTS: ShotDef[] = BEATS.map(([a, b, mode], i) => ({
  id: i + 1, a: S(a), b: i === BEATS.length - 1 ? TOTAL : S(b),
  // weld time-lapse dips golden; exit + passengers golden; loop back to day hook
  light: (i === 13 || i === 18 || i === 19) ? "golden" : "day",
  mode, tau: (t) => t,
}));
/** crossfade into/out of the x-ray diorama (shot 5) and lock diagram (16) */
export const XFADE: Record<number, number> = { 5: 8, 6: 8, 16: 8, 17: 8 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** diagram diorama centre (x-ray decks shot 5, Panama lock shot 16) */
export const DIAGRAM_C: V3 = [86, 11, 0];
export const diagramShot = (id: number) => id === 5 || id === 16;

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

// 1 hook: wide dry dock, ship in two halves, sky through the gap
const C1 = (f: number) => dolly([52, 17, -34], [0, 9, 2], pushK(f, 0, 0.002), { fov: 44 });
// 2 arrival: ship glides into dock, gates, water draining
const C2 = (f: number) => { const t = T(f);
  return dolly([44, 13, -52], [0, 8, shipZ(t) + 6], pushK(f, S(3), 0.0018), { fov: 44 }); };
// 3 mark line: low tracking along hull as chalk line grows
const C3 = (f: number) => { const u = glide((f - S(6)) / S(3));
  return { pos: [26, 5.5, 20 - u * 26] as V3, look: [6, 8, 8 - u * 4] as V3, fov: 42, roll: 0 }; };
// 4 torch/saw close-up at the seam, sparks
const C4 = (f: number) => dolly([19, 10.5, -6], [8.6, 8.5, 6], pushK(f, S(9), 0.0026, 0.004, 30), { fov: 40 });
// 5 x-ray diorama: decks/cabins/pipes cut, glowing rings
const C5 = (f: number) => dolly([DIAGRAM_C[0] + 3, DIAGRAM_C[1] + 6, DIAGRAM_C[2] - 38],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 1, DIAGRAM_C[2]], pushK(f, S(12), 0.002), { fov: 40 });
// 6 calendar flip + whole ship, cut seam complete
const C6 = (f: number) => dolly([-48, 20, -30], [0, 9, 4], pushK(f, S(15), 0.0016), { fov: 44 });
// 7 bow slides on skids, cables taut, guides
const C7 = (f: number) => { const t = T(f);
  return dolly([34, 8, -34], [0, 7, -18 - (16 - bowOff(t)) * 0.4], pushK(f, S(18), 0.0018), { fov: 42 }); };
// 8 gap fly-through between open deck faces
const C8 = (f: number) => { const u = glide((f - S(21)) / S(3));
  return { pos: [30 - u * 46, 10.5, -2 + u * 3] as V3, look: [-30 + u * 10, 9, 0] as V3, fov: 46, roll: 0.02 }; };
// 9 midsection arrives on barge, tugs alongside
const C9 = (f: number) => { const t = T(f);
  return dolly([midX(t) + 30, 15, -34], [midX(t), 8, 0], pushK(f, S(24), 0.0018), { fov: 44 }); };
// 10 cabins x-ray read: midsection side, window rows glow, label
const C10 = (f: number) => dolly([52, 12, -20], [31, 8.5, 0], pushK(f, S(27), 0.0022), { fov: 42 });
// 11 crane lift aerial: section swings over the dock
const C11 = (f: number) => { const t = T(f), u = glide((f - S(30)) / S(3));
  return { pos: [44 + u * 14, 34 + u * 10, -44 - u * 8] as V3,
    look: [midX(t) * 0.7, 9, 0] as V3, fov: 44, roll: 0 }; };
// 12 fit: section lowers into gap, seams meet
const C12 = (f: number) => dolly([36, 14, 26], [0, 9, 0], pushK(f, S(33), 0.002), { fov: 42 });
// 13 laser alignment close: beams along decks, engineer thumbs-up
const C13 = (f: number) => dolly([24, 12, -18], [9, 9, 0], pushK(f, S(36), 0.0024), { fov: 40 });
// 14 weld stitch time-lapse, sparks both seams, golden dip
const C14 = (f: number) => { const u = glide((f - S(39)) / S(3));
  return { pos: [-34 + u * 12, 13, 30 - u * 10] as V3, look: [0, 9, 0] as V3, fov: 42, roll: 0 }; };
// 15 cables/pipes cross-section reconnect, comedy tangle
const C15 = (f: number) => dolly([27, 10, 14], [8.5, 8, 8], pushK(f, S(42), 0.0024), { fov: 40 });
// 16 why 73 ft: Panama lock diagram diorama
const C16 = (f: number) => dolly([DIAGRAM_C[0] - 4, DIAGRAM_C[1] + 6, DIAGRAM_C[2] - 38],
  [DIAGRAM_C[0], DIAGRAM_C[1] + 1, DIAGRAM_C[2]], pushK(f, S(45), 0.002), { fov: 40 });
// 17 lock squeeze: whole ship in lock walls, tiny clearance
const C17 = (f: number) => dolly([30, 16, -40], [0, 9, -4], pushK(f, S(48), 0.002), { fov: 42 });
// 18 31 days: calendar fast flip, fresh paint, whole ship
const C18 = (f: number) => dolly([54, 22, 36], [0, 9, 0], pushK(f, S(51), 0.0016), { fov: 44 });
// 19 sail away golden: dock flooded, ship exits gate
const C19 = (f: number) => { const t = T(f);
  return dolly([46, 15, -58], [0, 9, shipZ(t) - 6], pushK(f, S(54), 0.0016), { fov: 44 }); };
// 20 passengers deck + captain salute, golden tracking
const C20 = (f: number) => { const t = T(f);
  return { pos: [24, 19, shipZ(t) + 16] as V3, look: [0, 14.5, shipZ(t) + 30] as V3, fov: 42, roll: 0 }; };
// 21 loop frame: same as hook framing, cut ship again
const C21 = (f: number) => dolly([52, 17, -34], [0, 9, 2], pushK(f, S(60), 0.002), { fov: 44 });

const CAMS: Record<number, Key[]> = Object.fromEntries(
  [C1, C2, C3, C4, C5, C6, C7, C8, C9, C10, C11, C12, C13, C14, C15, C16, C17, C18, C19, C20, C21]
    .map((s, i) => [i + 1, [{ f: SHOTS[i].a, s }]]));

const KICKS: [number, number][] = [[9.2, 0.5], [18.4, 0.6], [21.2, 0.5], [33.2, 0.5], [36.2, 0.7], [54.4, 0.6]];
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
const seamFocus = (): V3 => [8, 9, 0];
export const DOF: Dof[] = [
  { f: 0, cInf: 6 },                       // hook wide readable
  { f: S(3), cInf: 8 },
  { f: S(6), cInf: 12 },
  { f: S(9), cInf: 14, focus: seamFocus }, // torch ECU
  { f: S(12), cInf: 6 },                   // x-ray diagram
  { f: S(15), cInf: 0 },                   // calendar + ship
  { f: S(18), cInf: 8 },
  { f: S(21), cInf: 10 },                  // gap fly-through
  { f: S(24), cInf: 8 },
  { f: S(30), cInf: 0 },                   // crane aerial
  { f: S(33), cInf: 8 },
  { f: S(36), cInf: 12, focus: seamFocus },
  { f: S(39), cInf: 8 },
  { f: S(42), cInf: 12 },
  { f: S(45), cInf: 6 },                   // lock diagram
  { f: S(48), cInf: 8 },
  { f: S(51), cInf: 0 },
  { f: S(54), cInf: 6 },
  { f: S(57), cInf: 12 },
  { f: S(60), cInf: 6 },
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
