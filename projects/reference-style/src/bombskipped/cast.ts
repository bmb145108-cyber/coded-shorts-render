// Bomb cast: Barnes Wallis (workshop), pilot + bomb-aimer (Lancaster), engineer.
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
export const WALLIS: Outfit = {
  jacket: "#3c4a63", pants: "#5a5240", boots: "#3a342c", hat: "cap", cap: "#e9e3d3",
  buttons: "#c8cdd4", belt: "#4a4238", skin: "#ffe2c2",
};
export const PILOT: Outfit = {
  jacket: "#5d6570", pants: "#3c4450", boots: "#3a342c", hat: "cap", cap: "#454e59",
  buttons: "#9aa2ac", belt: "#4a4238", skin: "#f5c9a0",
};
export const AIMER: Outfit = {
  jacket: "#8a7d5f", pants: "#4c4638", boots: "#3a342c", hat: "cap", cap: "#6e6248",
  buttons: "#c8cdd4", belt: "#4a4238", skin: "#c99067",
};
export const BOMB_ENGINEER: Outfit = {
  jacket: "#7d7460", pants: "#a99a7c", boots: "#3a342c", hat: "cap", cap: "#8f8268",
  buttons: "#9aa2ac", belt: "#4a4238", skin: "#ecd0b6",
};
export const crewVariant = (v = 0): Outfit => ({
  jacket: ["#5d6570", "#8a7d5f", "#7d7460"][v % 3],
  pants: ["#3c4450", "#4c4638", "#5a5240"][v % 3],
  boots: "#3a342c", hat: "cap", cap: ["#454e59", "#6e6248", "#8f8268"][v % 3],
  buttons: "#9aa2ac", skin: ["#f5c9a0", "#c99067", "#ecd0b6"][v % 3],
});

// ---------------- acting arcs on the script timeline ----------------
export type BombMode = "hook" | "damhit" | "airfield" | "aerial" | "nets" | "failbomb" | "failtorp" |
  "workshop" | "crane" | "spin" | "cockpit" | "speed" | "toohighlow" | "release" |
  "skipnets" | "hug" | "boom" | "flood" | "dawn" | "loop" | "subscribe" | "none";
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const wallisAct = (t: number): Act => {
  // workshop: marble-skip grin, crane pride, spin pointing; dawn: cap off, quiet
  if (t >= 21 && t < 24) return { expr: "grin", look: -1, wave: q(0.35 + 0.2 * Math.sin(t * 7), 30), tilt: -3, headTilt: 2, hop: 0.04, sweat: false };
  if (t >= 24 && t < 30) return { expr: "grin", look: -1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: -2, headTilt: 0, hop: 0.02, sweat: false };
  if (t >= 54 && t < 57) return { expr: "relief", look: 0, tilt: 5, headTilt: -6, hop: 0, sweat: false }; // empty spots, head bowed
  if (t >= 60) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // subscribe wave
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const pilotAct = (t: number): Act => {
  if (t < 6) return { expr: "nervous", look: 0, tilt: 3, headTilt: -3, hop: 0, sweat: true }; // low over the water
  if (t >= 30 && t < 36) return { expr: "nervous", look: 1, tilt: 4, headTilt: -4, hop: 0, sweat: true }; // height trick
  if (t >= 36 && t < 39) return { expr: "shock", look: 0, tilt: -5, headTilt: 6, hop: 0.08, sweat: true }; // too low!
  if (t >= 39 && t < 45) return { expr: "nervous", look: 0, tilt: 3, headTilt: -3, hop: 0, sweat: true }; // release run
  if (t >= 45 && t < 54) return { expr: "shock", look: -1, tilt: -3, headTilt: 4, hop: 0.04, sweat: true }; // pull up, dam breaks
  if (t >= 54 && t < 57) return { expr: "relief", look: 0, tilt: 4, headTilt: -5, hop: 0, sweat: false };
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const aimerAct = (t: number): Act => {
  if (t < 6) return { expr: "nervous", look: 0, tilt: 5, headTilt: -5, hop: 0, sweat: true }; // watching the drum
  if (t >= 30 && t < 39) return { expr: "nervous", look: 0, tilt: 6, headTilt: -6, hop: 0, sweat: true }; // trembling hand on lever
  if (t >= 39 && t < 42) return { expr: "shock", look: 0, tilt: -4, headTilt: 5, hop: 0.07, sweat: true }; // released!
  if (t >= 42 && t < 48) return { expr: "nervous", look: -1, tilt: 4, headTilt: -4, hop: 0, sweat: true }; // counting skips
  if (t >= 48 && t < 54) return { expr: "grin", look: 0, wave: q(0.3 * Math.sin(t * 5), 30), tilt: 0, headTilt: 2, hop: 0.05, sweat: false };
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const engineerAct = (t: number): Act => {
  if (t >= 15 && t < 21) return { expr: "nervous", look: -1, tilt: 3, headTilt: -3, hop: 0, sweat: true }; // fantasy fails
  if (t >= 24 && t < 30) return { expr: "pained", look: -1, tilt: 6, headTilt: -4, hop: 0, sweat: true }; // crane / belt strain
  if (t >= 54 && t < 57) return { expr: "relief", look: 0, tilt: 4, headTilt: -5, hop: 0, sweat: false };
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

export type BombAnchors = {
  wallis: V3;    // workshop tub / dawn airfield / subscribe
  pilot: V3;     // cockpit in flight, beside the plane when parked
  aimer: V3;     // nose in flight, beside the plane when parked
  engineer: V3;  // workshop crane / airfield
  crew?: V3[];   // airfield ground crew / dam crest spots (world moves them)
  heroScale?: number;
  /** pilot/aimer sit in the fuselage: upper body only, world occludes legs */
  hatchScale?: number;
  parked?: boolean;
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

/** everything with a face in the Bomb short at story time t */
export const stageBomb = (t: number, mode: BombMode, light: "day" | "golden", cam: CamInfo, a: BombAnchors): Stage => {
  void light;
  const out: Stage = { places: [], fx: [] };
  if (mode === "none") return out;
  const sc = a.heroScale ?? 1.35;
  const hatch = a.hatchScale ?? sc * 0.82;
  const ground = mode === "workshop" || mode === "crane" || mode === "spin" || mode === "subscribe";
  const diorama = mode === "nets" || mode === "hug";
  if (!diorama && !ground) {
    // pilot + bomb-aimer ride the Lancaster, facing travel direction (-z);
    // on the airfield/dawn beats they stand beside it at full scale
    const s2 = a.parked ? sc : hatch;
    hero(cam, out, t, { i: 13, o: PILOT, okey: "pilot" }, a.pilot, pilotAct(t), s2, [0, -1], a.parked ? a.pilot[1] : null);
    hero(cam, out, t, { i: 29, o: AIMER, okey: "aimer" }, a.aimer, aimerAct(t), s2 * 0.92, [0, -1], a.parked ? a.aimer[1] : null);
  }
  // Wallis: workshop beats, dawn empty spots, subscribe wave
  if (ground || mode === "dawn") {
    hero(cam, out, t, { i: 41, o: WALLIS, okey: "wallis" }, a.wallis, wallisAct(t), sc, [-1, 0], a.wallis[1]);
  }
  // engineer: airfield + workshop + fantasy-fail reaction (dam crest spot)
  if (ground || mode === "airfield" || mode === "dawn" || mode === "failbomb" || mode === "failtorp") {
    hero(cam, out, t, { i: 53, o: BOMB_ENGINEER, okey: "bombengineer" }, a.engineer, engineerAct(t), sc, [-1, 0], a.engineer[1]);
  }
  (a.crew ?? []).forEach((at, i) => {
    const [x, y, z] = at;
    const phase = q((t * 0.45 + hh(i, 5)) % 1, 120);
    const view = viewOf(cam, x, z, 0, -1);
    const who: Who = { i: 67 + i * 7, o: crewVariant(i), okey: `bombcrew${i % 3}` };
    const expr: Expr = t >= 54 && t < 57 ? "relief" : i % 2 ? "smile" : "grin";
    const fo: FrontOpts = { mode: "stroll", phase, expr, blink: 0 };
    const so: SideOpts = { mode: "march", phase, expr, stomp: 0.6, stride: 0.8 * view.fs };
    out.places.push(person(cam, who, x, y, z, view, fo, so, sc * 0.9));
    blob(out, x, y, z, sc * 0.9);
  });
  return out;
};

export const stage = stageBomb;
// THREE re-export parity for world fork convenience
export { THREE };
