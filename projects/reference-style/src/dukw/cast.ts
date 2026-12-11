// DUKW cast: driver (cab), engineer + yacht designer + officer (workshop),
// seven Coast Guard sailors (storm boat -> cargo bed), beach crew.
// Infrastructure (Pool / Actor / Fx / person / blob / blink) is reused from
// ../panama/cast so the look chain stays identical; only outfits + acting
// arcs are new. Muted khaki/navy only, lighter outline via panama person().
// Decoupled from ./story: world passes anchors in.
import * as THREE from "three";
import { Expr, FrontOpts, Outfit, SideOpts } from "../bridge/toon";
import {
  Pool, Actor, Fx, Place, FxPlace, CamInfo, Stage, V3, Who,
  person, blob, viewOf, clamp01,
} from "../panama/cast";
export { Pool, Actor, Fx };
export type { Place, FxPlace, CamInfo, Stage, V3 };

const q = (v: number, n = 120) => Math.round(v * n) / n;
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------------- outfits: muted khaki / navy (reference spec v2) ----------------
export const DUKW_DRIVER: Outfit = {
  jacket: "#6e6248", pants: "#4c4638", boots: "#3a342c", hat: "cap", cap: "#5a5240",
  buttons: "#c8cdd4", belt: "#4a4238", skin: "#f5c9a0",
};
export const DUKW_ENGINEER: Outfit = {
  jacket: "#3c4a63", pants: "#a99a7c", boots: "#3a342c", hat: "cap", cap: "#e9e3d3",
  buttons: "#c8cdd4", belt: "#4a4238", skin: "#ffe2c2",
};
export const DESIGNER: Outfit = {
  jacket: "#e9e3d3", pants: "#3c4450", boots: "#3a342c", hat: "cap", cap: "#7d7460",
  buttons: "#9aa2ac", belt: "#4a4238", skin: "#ecd0b6",
};
export const OFFICER: Outfit = {
  jacket: "#454e59", pants: "#333a44", boots: "#2c2620", hat: "cap", cap: "#333a44",
  buttons: "#c8a84e", belt: "#2c2620", skin: "#c99067",
};
export const sailorVariant = (v = 0): Outfit => ({
  jacket: ["#3c4a63", "#d8d2c2", "#5d6570"][v % 3],
  pants: ["#333a44", "#3c4450", "#4c4638"][v % 3],
  boots: "#3a342c", hat: "cap", cap: ["#e9e3d3", "#3c4a63", "#6e6248"][v % 3],
  buttons: "#9aa2ac", skin: ["#f5c9a0", "#c99067", "#ecd0b6"][v % 3],
});
export const crewVariant = (v = 0): Outfit => ({
  jacket: ["#8a7d5f", "#5d6570", "#7d7460"][v % 3],
  pants: ["#4c4638", "#3c4450", "#5a5240"][v % 3],
  boots: "#3a342c", hat: "cap", cap: ["#6e6248", "#454e59", "#8f8268"][v % 3],
  buttons: "#9aa2ac", skin: ["#ecd0b6", "#c99067", "#f5c9a0"][v % 3],
});

// ---------------- acting arcs on the script timeline ----------------
export type DukwMode = "hook" | "swim" | "orbit" | "workshop" | "xray" | "land" |
  "lever" | "prop" | "designer" | "calendar" | "reject" | "storm" | "rescue" |
  "normandy" | "cargo" | "beach" | "factory" | "nocrane" | "hero" | "drive" |
  "subscribe" | "none";
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const driverAct = (t: number): Act => {
  if (t < 3) return { expr: "shock", look: 0, tilt: 3, headTilt: -3, hop: 0.04, sweat: true }; // off the ramp!
  if (t < 9) return { expr: "grin", look: 0, tilt: -2, headTilt: 3, hop: 0.04, sweat: false }; // it swims!
  if (t < 18) return { expr: "grin", look: 1, tilt: 0, headTilt: 2, hop: 0.03, sweat: false }; // land run
  if (t < 21) return { expr: "pained", look: 1, tilt: 7, headTilt: -5, hop: 0.02, sweat: true }; // lever strain
  if (t < 33) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0.03, sweat: false };
  if (t < 36) return { expr: "nervous", look: -1, tilt: 5, headTilt: -4, hop: 0, sweat: true }; // storm
  if (t < 39) return { expr: "relief_open", look: -1, wave: q(0.5 + 0.2 * Math.sin(t * 7), 30), tilt: -2, headTilt: 2, hop: 0.05, sweat: true }; // come aboard!
  if (t < 54) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0.03, sweat: false };
  if (t < 57) return { expr: "grin", look: 0, wave: q(0.85, 30), tilt: -2, headTilt: 3, hop: 0.06, sweat: false }; // thumbs-up hero
  if (t < 60) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0.03, sweat: false };
  return { expr: "shock", look: 0, tilt: 3, headTilt: -3, hop: 0.04, sweat: true }; // loop echo
};
const engineerAct = (t: number): Act => {
  if (t >= 9 && t < 15) return { expr: "grin", look: -1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: -2, headTilt: 0, hop: 0.03, sweat: false }; // hull tap
  if (t >= 27 && t < 30) return { expr: "shock", look: 1, tilt: 3, headTilt: -3, hop: 0.05, sweat: true }; // calendar flying
  if (t >= 30 && t < 33) return { expr: "dazed", look: 0, tilt: 4, headTilt: 4, hop: 0, sweat: false }; // rejected
  if (t >= 48) return { expr: "relief", look: -1, wave: q(0.3 * Math.sin(t * 4), 30), tilt: 0, headTilt: 2, hop: 0.03, sweat: false };
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const designerAct = (t: number): Act => {
  if (t >= 24 && t < 27) return { expr: "grin", look: 1, wave: q(0.25 + 0.3 * Math.sin(t * 5.2), 30), tilt: 4, headTilt: -4, hop: 0.02, sweat: false }; // drawing the curve
  if (t >= 27 && t < 30) return { expr: "nervous", look: 0, tilt: 3, headTilt: -3, hop: 0, sweat: true };
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const officerAct = (t: number): Act => {
  if (t >= 30 && t < 33) return { expr: "stern", look: 1, tilt: -3, headTilt: Math.sin(t * 6) * 7, hop: 0, sweat: false }; // head shake, no
  if (t >= 36 && t < 39) return { expr: "shock", look: -1, tilt: -5, headTilt: 6, hop: 0.09, sweat: true }; // rescue?!
  if (t >= 39) return { expr: "relief", look: 0, wave: q(0.2 * Math.sin(t * 3), 30), tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
  return { expr: "stern", look: 0, tilt: 0, headTilt: 0, hop: 0, sweat: false };
};
const sailorAct = (t: number, i: number): Act => {
  if (t < 36) return { expr: "nervous", look: 1, wave: q(0.6 + 0.35 * Math.sin(t * 8 + i * 1.7), 30), tilt: 4, headTilt: -4, hop: 0.04, sweat: true }; // waving for help
  if (t < 39) return { expr: "relief_open", look: 0, tilt: -2, headTilt: 3, hop: 0.08, sweat: false }; // climbing aboard
  return { expr: "grin", look: 0, wave: q(0.4 * Math.sin(t * 5 + i), 30), tilt: 0, headTilt: 2, hop: 0.03, sweat: false };
};

const sweatFx = (out: Stage, x: number, y: number, z: number, t: number, sc: number, seed: number) => {
  for (let n = 0; n < 3; n++) {
    const age = (t * 1.4 + n / 3 + hh(seed, n)) % 1;
    const side = n % 2 ? 1 : -1;
    const u = q(age, 30);
    out.fx.push({
      key: `sweat${u}`, cw: 120, ch: 160,
      draw: (p) => { p.ol = 4; p.poly([[60, 8], [92, 78], [80, 128], [40, 128], [28, 78]], "#bcd9ea", 5); },
      x: x + side * 0.42 * sc, y: y + (1.72 - 0.5 * age) * sc, z,
      w: 0.16 * sc * (1 - age * 0.4), h: 0.22 * sc * (1 - age * 0.4), rot: side * 0.5, soft: age > 0.8,
    });
  }
};

export type DukwAnchors = {
  driver: V3;      // cab seat (moves with hero DUKW)
  engineer: V3;    // workshop, later the beach payoff
  officer: V3;     // workshop rejection, later rescue shock
  designer: V3;    // drawing board in the workshop diorama
  sailors?: V3[];  // seven Coast Guardsmen (boat -> cargo bed)
  crew?: V3[];     // LCT deck / beach supply spots (world moves them)
  heroScale?: number;
  /** driver sits in the cab: upper body only via lower anchor + world
   *  occludes legs behind the coaming; scale a touch smaller */
  cabScale?: number;
};

const hero = (cam: CamInfo, out: Stage, t: number, who: Who, at: V3, act: Act, sc: number,
  faceDir: [number, number], groundY: number | null) => {
  const [x, y0, z] = at;
  const bob = 0.02 * sc * Math.sin(t * 2.6 + who.i) + act.hop * sc * Math.abs(Math.sin(t * 7));
  const y = y0 + bob;
  const view = viewOf(cam, x, z, faceDir[0], faceDir[1]);
  const fo: FrontOpts = { mode: "stand", expr: act.expr, look: act.look, blink: 0, wave: act.wave, tilt: act.tilt, headTilt: act.headTilt };
  const so: SideOpts = { mode: "stand", expr: act.expr, blink: 0, pose: clamp01(Math.abs(act.tilt) / 8), stride: view.fs };
  out.places.push(person(cam, who, x, y, z, view, fo, so, sc));
  if (groundY !== null) blob(out, x, groundY, z, sc, bob > 0.05 ? 0.75 : 1);
  if (act.sweat) sweatFx(out, x, y, z, t, sc, who.i);
};

/** everything with a face in the DUKW short at story time t */
export const stageDukw = (t: number, mode: DukwMode, light: "day" | "golden", cam: CamInfo, a: DukwAnchors): Stage => {
  void light;
  const out: Stage = { places: [], fx: [] };
  if (mode === "none") return out;
  const sc = a.heroScale ?? 1.35;
  const cab = a.cabScale ?? sc * 0.82;
  const diorama = mode === "workshop" || mode === "xray" || mode === "designer" ||
    mode === "calendar" || mode === "reject" || mode === "factory";
  if (!diorama) {
    // driver rides the hero DUKW, facing travel direction (-z)
    hero(cam, out, t, { i: 17, o: DUKW_DRIVER, okey: "dukwdriver" }, a.driver, driverAct(t), cab, [0, -1], null);
  }
  // engineer + designer + officer live in the workshop diorama;
  // engineer returns for the beach payoff, officer for the rescue shock
  if (diorama || t >= 48) {
    const groundY = t >= 48 && !diorama ? a.engineer[1] : 0.4;
    hero(cam, out, t, { i: 41, o: DUKW_ENGINEER, okey: "dukwengineer" }, a.engineer, engineerAct(t), sc, [-1, 0], groundY);
  }
  if (mode === "designer" || mode === "calendar" || mode === "workshop") {
    hero(cam, out, t, { i: 53, o: DESIGNER, okey: "designer" }, a.designer, designerAct(t), sc, [1, 0], 0.4);
  }
  if (mode === "reject" || mode === "rescue" || mode === "calendar") {
    const groundY = mode === "rescue" ? null : 0.4;
    hero(cam, out, t, { i: 71, o: OFFICER, okey: "officer" }, a.officer, officerAct(t), sc, [1, 0], groundY);
  }
  // seven sailors: storm boat, climb aboard, ride the cargo bed briefly
  if (mode === "storm" || mode === "rescue") {
    (a.sailors ?? []).forEach((at, i) => {
      hero(cam, out, t, { i: 83 + i * 7, o: sailorVariant(i), okey: `sailor${i % 3}` },
        at, sailorAct(t, i), sc * 0.9, [1, 0], null);
    });
  }
  (a.crew ?? []).forEach((at, i) => {
    const [x, y, z] = at;
    const phase = q((t * 0.45 + hh(i, 5)) % 1, 120);
    const view = viewOf(cam, x, z, 0, -1);
    const who: Who = { i: 67 + i * 7, o: crewVariant(i), okey: `dukwcrew${i % 3}` };
    const expr: Expr = mode === "storm" ? "nervous" : i % 2 ? "smile" : "grin";
    const fo: FrontOpts = { mode: "stroll", phase, expr, blink: 0 };
    const so: SideOpts = { mode: "march", phase, expr, stomp: 0.6, stride: 0.8 * view.fs };
    out.places.push(person(cam, who, x, y, z, view, fo, so, sc * 0.9));
    blob(out, x, y, z, sc * 0.9);
  });
  return out;
};

export const stage = stageDukw;
// THREE re-export parity for world fork convenience
export { THREE };
