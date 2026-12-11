// DD cast: commander (turret), driver (hatch), engineer (workshop / sand).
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
export const COMMANDER: Outfit = {
  jacket: "#8a7d5f", pants: "#4c4638", boots: "#3a342c", hat: "cap", cap: "#6e6248",
  buttons: "#c8cdd4", belt: "#4a4238", skin: "#f5c9a0",
};
export const TANK_DRIVER: Outfit = {
  jacket: "#5d6570", pants: "#3c4450", boots: "#3a342c", hat: "cap", cap: "#454e59",
  buttons: "#9aa2ac", belt: "#4a4238", skin: "#c99067",
};
export const DD_ENGINEER: Outfit = {
  jacket: "#3c4a63", pants: "#a99a7c", boots: "#3a342c", hat: "cap", cap: "#e9e3d3",
  buttons: "#c8cdd4", belt: "#4a4238", skin: "#ffe2c2",
};
export const crewVariant = (v = 0): Outfit => ({
  jacket: ["#8a7d5f", "#5d6570", "#7d7460"][v % 3],
  pants: ["#4c4638", "#3c4450", "#5a5240"][v % 3],
  boots: "#3a342c", hat: "cap", cap: ["#6e6248", "#454e59", "#8f8268"][v % 3],
  buttons: "#9aa2ac", skin: ["#ecd0b6", "#c99067", "#f5c9a0"][v % 3],
});

// ---------------- acting arcs on the script timeline ----------------
export type DDMode = "hook" | "swim" | "props" | "workshop" | "xray" | "air" |
  "blind" | "utah" | "omaha" | "sinking" | "landing" | "drop" | "payoff" | "none";
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const commanderAct = (t: number): Act => {
  if (t < 3) return { expr: "nervous", look: 0, tilt: 3, headTilt: -3, hop: 0, sweat: true }; // launch nerves
  if (t < 6) return { expr: "shock", look: 0, tilt: -3, headTilt: 4, hop: 0.05, sweat: true }; // it floats?!
  if (t < 21) return { expr: "nervous", look: 1, tilt: 2, headTilt: -2, hop: 0, sweat: true }; // swim watch
  if (t < 27) return { expr: "nervous", look: -1, tilt: 5, headTilt: -5, hop: 0, sweat: true }; // blind steering
  if (t < 30) return { expr: "shock", look: 0, tilt: -5, headTilt: 6, hop: 0.08, sweat: true }; // wave slap duck
  if (t < 36) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0.03, sweat: false }; // Utah sand
  if (t < 45) return { expr: "shock", look: 1, tilt: 4, headTilt: -4, hop: 0, sweat: true }; // Omaha
  if (t < 48) return { expr: "relief_open", look: 0, tilt: 0, headTilt: -2, hop: 0.04, sweat: true }; // survivor lands
  if (t < 54) return { expr: "grin", look: 0, wave: q(0.25 * Math.sin(t * 3), 30), tilt: 0, headTilt: 0, hop: 0.03, sweat: false }; // salute
  if (t < 60) return { expr: "nervous", look: 0, tilt: 2, headTilt: -2, hop: 0, sweat: true }; // loop echo
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // subscribe wave
};
const driverAct = (t: number): Act => {
  if (t < 21) return { expr: "nervous", look: 0, tilt: 2, headTilt: -2, hop: 0, sweat: t > 3 };
  if (t < 30) return { expr: "pained", look: 1, tilt: 6, headTilt: -4, hop: 0, sweat: true }; // tiller strain
  if (t < 36) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  if (t < 45) return { expr: "pained", look: -1, tilt: 7, headTilt: -5, hop: 0, sweat: true };
  if (t >= 51) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0.03, sweat: false };
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const engineerAct = (t: number): Act => {
  // workshop: screen raise pride, air-tube pointing, x-ray explain
  if (t >= 9 && t < 12) return { expr: "grin", look: -1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: -2, headTilt: 0, hop: 0.03, sweat: false };
  if (t >= 12 && t < 18) return { expr: "grin", look: -1, wave: q(0.4 + 0.15 * Math.sin(t * 7), 30), tilt: -3, headTilt: 2, hop: 0, sweat: false };
  if (t >= 48 && t < 57) return { expr: "relief", look: -1, tilt: 4, headTilt: -3, hop: 0, sweat: false }; // lifts wet canvas
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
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

export type DDAnchors = {
  commander: V3;   // turret hatch (moves with hero tank)
  driver: V3;      // front hatch
  engineer: V3;    // workshop, later the dropped canvas
  crew?: V3[];     // LCT deck crew / shore spots (world moves them)
  heroScale?: number;
  /** commander/driver sit in hatches: draw upper body only via lower anchor +
   *  world occludes legs behind turret/screen; scale a touch smaller */
  hatchScale?: number;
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

/** everything with a face in the DD short at story time t */
export const stageDD = (t: number, mode: DDMode, light: "day" | "golden", cam: CamInfo, a: DDAnchors): Stage => {
  void light;
  const out: Stage = { places: [], fx: [] };
  if (mode === "none") return out;
  const sc = a.heroScale ?? 1.35;
  const hatch = a.hatchScale ?? sc * 0.82;
  const diorama = mode === "workshop" || mode === "xray" || mode === "air";
  if (!diorama) {
    // commander + driver ride the hero tank, facing travel direction (-z)
    hero(cam, out, t, { i: 13, o: COMMANDER, okey: "commander" }, a.commander, commanderAct(t), hatch, [0, -1], null);
    hero(cam, out, t, { i: 29, o: TANK_DRIVER, okey: "tankdriver" }, a.driver, driverAct(t), hatch * 0.92, [0, -1], null);
  }
  // engineer: workshop beats + canvas payoff; hidden during pure swim shots
  if (diorama || t >= 48) {
    const groundY = t >= 48 ? a.engineer[1] : 0.4;
    hero(cam, out, t, { i: 41, o: DD_ENGINEER, okey: "ddengineer" }, a.engineer, engineerAct(t), sc, [-1, 0], groundY);
  }
  (a.crew ?? []).forEach((at, i) => {
    const [x, y, z] = at;
    const phase = q((t * 0.45 + hh(i, 5)) % 1, 120);
    const view = viewOf(cam, x, z, 0, -1);
    const who: Who = { i: 67 + i * 7, o: crewVariant(i), okey: `ddcrew${i % 3}` };
    const expr: Expr = t >= 36 && t < 45 ? "nervous" : i % 2 ? "smile" : "grin";
    const fo: FrontOpts = { mode: "stroll", phase, expr, blink: 0 };
    const so: SideOpts = { mode: "march", phase, expr, stomp: 0.6, stride: 0.8 * view.fs };
    out.places.push(person(cam, who, x, y, z, view, fo, so, sc * 0.9));
    blob(out, x, y, z, sc * 0.9);
  });
  return out;
};

export const stage = stageDD;
// THREE re-export parity for world fork convenience
export { THREE };
