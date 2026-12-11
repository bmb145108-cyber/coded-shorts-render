// Tsar cast: engineer Lebedenko, mechanic, test-day officers, scrap crew.
// Infrastructure (Pool / Actor / Fx / person / blob) reused from
// ../panama/cast so the look chain stays identical; only outfits + acting
// arcs are new. Muted khaki/navy/slate only, lighter outline via panama
// person(). Decoupled from ./story: world passes anchors in.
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

// ---------------- outfits: muted khaki / navy / slate (spec v2) ----------------
export const LEBEDENKO: Outfit = {
  jacket: "#3c4a63", pants: "#a99a7c", boots: "#3a342c", hat: "cap", cap: "#2e3a50",
  buttons: "#c8cdd4", belt: "#4a4238", skin: "#ffe2c2",
};
export const MECHANIC: Outfit = {
  jacket: "#5d6570", pants: "#3c4450", boots: "#3a342c", hat: "cap", cap: "#454e59",
  buttons: "#9aa2ac", belt: "#4a4238", skin: "#c99067",
};
export const officerVariant = (v = 0): Outfit => ({
  jacket: ["#55604c", "#4c5546", "#5d6570"][v % 3],
  pants: ["#3f4638", "#383f33", "#3c4450"][v % 3],
  boots: "#3a342c", hat: "cap", cap: ["#454e3c", "#3d4538", "#454e59"][v % 3],
  buttons: "#c8cdd4", belt: "#4a4238", skin: ["#ecd0b6", "#f5c9a0", "#c99067"][v % 3],
});
export const crewVariant = (v = 0): Outfit => ({
  jacket: ["#8a7d5f", "#7d7460", "#5d6570"][v % 3],
  pants: ["#4c4638", "#5a5240", "#3c4450"][v % 3],
  boots: "#3a342c", hat: "cap", cap: ["#6e6248", "#8f8268", "#454e59"][v % 3],
  buttons: "#9aa2ac", skin: ["#f5c9a0", "#ecd0b6", "#c99067"][v % 3],
});

// ---------------- acting arcs on the script timeline ----------------
export type TsarMode = "hook" | "stuck" | "reveal" | "workshop" | "wheel" |
  "trench" | "hull" | "engine" | "speed" | "roller" | "test" | "sink" |
  "spin" | "strain" | "cancel" | "rust" | "scrap" | "loop" | "none";
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const engineerAct = (t: number): Act => {
  if (t < 3) return { expr: "grin", look: 1, wave: q(0.35 + 0.15 * Math.sin(t * 5), 30), tilt: -3, headTilt: -6, hop: 0.02, sweat: false }; // proud under wheel
  if (t < 6) return { expr: "shock", look: 0, tilt: -4, headTilt: 5, hop: 0.06, sweat: true }; // stuck preview
  if (t < 9) return { expr: "grin", look: 0, wave: q(0.3 * Math.sin(t * 4), 30), tilt: -2, headTilt: -3, hop: 0.03, sweat: false }; // reveal pride
  if (t < 12) return { expr: "grin", look: -1, wave: q(0.45 + 0.2 * Math.sin(t * 7), 30), tilt: -3, headTilt: 0, hop: 0.03, sweat: false }; // sketching wheel
  if (t < 21) return { expr: "grin", look: 1, tilt: -2, headTilt: -4, hop: 0.02, sweat: false }; // dream beats
  if (t < 27) return { expr: "grin", look: 0, wave: q(0.4, 30), tilt: 0, headTilt: 2, hop: 0.04, sweat: false }; // hull pat, proud
  if (t < 33) return { expr: "nervous", look: 1, tilt: 3, headTilt: 4, hop: 0, sweat: true }; // roller revealed
  if (t < 39) return { expr: "nervous", look: 0, tilt: 2, headTilt: -2, hop: 0, sweat: true }; // test day nerves
  if (t < 42) return { expr: "shock", look: 1, tilt: -5, headTilt: 6, hop: 0.05, sweat: true }; // roller sinks
  if (t < 48) return { expr: "pained", look: 0, tilt: 8, headTilt: -6, hop: 0, sweat: true }; // pushing, straining
  if (t < 51) return { expr: "nervous", look: -1, tilt: 4, headTilt: 5, hop: 0, sweat: false }; // cancelled, rolls drawing
  if (t < 57) return { expr: "nervous", look: 0, tilt: 3, headTilt: 4, hop: 0, sweat: false }; // rust + scrap, sad
  if (t < 60) return { expr: "relief", look: 1, tilt: -2, headTilt: -4, hop: 0.02, sweat: false }; // loop: understood
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // subscribe wave
};
const mechanicAct = (t: number): Act => {
  if (t < 24) return { expr: "smile", look: 0, tilt: 2, headTilt: 2, hop: 0, sweat: false };
  if (t < 27) return { expr: "grin", look: 0, wave: q(0.5, 30), tilt: 0, headTilt: 2, hop: 0.04, sweat: false }; // thumbs-up engines
  if (t < 33) return { expr: "shock", look: 0, wave: q(0.6 + 0.2 * Math.sin(t * 11), 30), tilt: -4, headTilt: -3, hop: 0.05, sweat: true }; // holding hat, speed
  if (t < 42) return { expr: "nervous", look: 1, tilt: 3, headTilt: 3, hop: 0, sweat: true };
  if (t < 48) return { expr: "pained", look: 0, tilt: 6, headTilt: -4, hop: 0, sweat: true }; // engines strain
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const officerAct = (t: number, i: number): Act => {
  if (t < 39) return { expr: i % 2 ? "smile" : "grin", look: 1, tilt: -1, headTilt: -3, hop: 0.01, sweat: false }; // hopeful
  if (t < 42) return { expr: "shock", look: 1, tilt: -3, headTilt: 4, hop: 0.03, sweat: true }; // sink
  if (t < 48) return { expr: "pained", look: 0, wave: q(0.55 + 0.1 * Math.sin(t * 6 + i), 30), tilt: 5, headTilt: 6, hop: 0, sweat: true }; // heads in hands
  return { expr: "nervous", look: 0, tilt: 3, headTilt: 4, hop: 0, sweat: false };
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

export type TsarAnchors = {
  engineer: V3;   // moves: under wheel / roller / workshop / pushing
  mechanic: V3;   // amidships by the engines (rides the hull)
  officers: V3[]; // test-day commission line
  crew?: V3[];    // scrap workers (world places them)
  heroScale?: number;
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

/** everything with a face in the Tsar short at story time t */
export const stageTsar = (t: number, mode: TsarMode, light: "day" | "golden", cam: CamInfo, a: TsarAnchors): Stage => {
  void light;
  const out: Stage = { places: [], fx: [] };
  if (mode === "none") return out;
  const sc = a.heroScale ?? 1.15; // smaller than Panama: wheel must dwarf him
  const workshop = mode === "workshop" || mode === "cancel";
  // engineer everywhere (anchor already placed by story)
  hero(cam, out, t, { i: 17, o: LEBEDENKO, okey: "lebedev" }, a.engineer, engineerAct(t), sc,
    workshop ? [-1, 0] : [0, -1], a.engineer[1]);
  if (!workshop) {
    // mechanic rides the hull by the engines; gone once she rusts/scraps
    if (t < 51) hero(cam, out, t, { i: 31, o: MECHANIC, okey: "tsarmech" }, a.mechanic, mechanicAct(t), sc * 0.95, [1, 0], null);
    // officers: test day through the strain, then they leave
    if (t >= 33 && t < 51) a.officers.forEach((at, i) =>
      hero(cam, out, t, { i: 53 + i * 7, o: officerVariant(i), okey: `officer${i % 3}` }, at, officerAct(t, i), sc, [0, 1], at[1]));
    // scrap crew sawing during 54-57
    if (t >= 54 && t < 57) (a.crew ?? []).forEach((at, i) => {
      const [x, y, z] = at;
      const phase = q((t * 0.9 + hh(i, 5)) % 1, 120);
      const view = viewOf(cam, x, z, -1, 0);
      const who: Who = { i: 83 + i * 7, o: crewVariant(i), okey: `scrapcrew${i % 3}` };
      const fo: FrontOpts = { mode: "stand", expr: "pained", blink: 0, wave: q(0.3 + 0.35 * Math.sin(t * 10 + i * 2), 30), tilt: 6, headTilt: -3 };
      const so: SideOpts = { mode: "stand", expr: "pained", blink: 0, pose: 0.7, stride: phase };
      out.places.push(person(cam, who, x, y, z, view, fo, so, sc));
      blob(out, x, y, z, sc);
    });
  }
  return out;
};

export const stage = stageTsar;
// THREE re-export parity for world fork convenience
export { THREE };
