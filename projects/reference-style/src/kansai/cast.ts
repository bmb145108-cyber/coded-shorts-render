// Kansai cast: reuses panama/cast primitives (person/blob/outfits, light
// outline ol=7) with acting arcs from kansai-script.md. Chief engineer
// proud->shock->sweat->determined->relief; jack crew strain->relief;
// passenger coffee-cup comedy; pilot wave. Muted white/navy/khaki only.
import { Expr, FrontOpts, SideOpts } from "../bridge/toon";
import {
  CAPTAIN, DRIVER, ENGINEER, crewVariant, person, blob, viewOf,
  CamInfo, Stage, V3, Who,
} from "../panama/cast";
import { Mode, SECTION_C } from "./story";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const q = (v: number, n = 120) => Math.round(v * n) / n;
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const engineerAct = (t: number): Act => {
  if (t < 9) return { expr: "grin", look: 0, wave: q(0.3 + 0.15 * Math.sin(t * 5), 30), tilt: 1, headTilt: 2, hop: 0.03, sweat: false }; // proud of the island
  if (t < 15) return { expr: "shock", look: 1, tilt: -4, headTilt: 6, hop: 0.05, sweat: true }; // clay is mostly water
  if (t < 21) return { expr: "nervous", look: 1, tilt: 3, headTilt: -4, hop: 0, sweat: true }; // drains going in
  if (t < 24) return { expr: "grin", look: 0, wave: q(0.45, 30), tilt: 0, headTilt: 0, hop: 0.04, sweat: false }; // thumbs-up, hope
  if (t < 33) return { expr: "shock", look: 1, tilt: -3, headTilt: 5, hop: 0.04, sweat: true }; // it never stopped
  if (t < 45) return { expr: "pained", look: 1, tilt: 4, headTilt: -5, hop: 0, sweat: true }; // tilt + sensors
  if (t < 51) return { expr: "nervous", look: 1, tilt: 5, headTilt: -4, hop: 0, sweat: true }; // jacking, plate sliding
  return { expr: "relief", look: 0, wave: q(Math.sin(t * 8), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false }; // level again / payoff
};
const crewAct = (t: number): Act => {
  if (t >= 45 && t < 51) return { expr: "pained", look: 1, tilt: 8, headTilt: -6, hop: 0.02, sweat: true }; // hydraulic jack strain
  if (t >= 51 && t < 57) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0.03, sweat: false };
  if (t >= 18 && t < 24) return { expr: "smile", look: 1, tilt: 2, headTilt: 0, hop: 0, sweat: false };
  return { expr: "neutral", look: 1, tilt: 1, headTilt: 0, hop: 0, sweat: false };
};
const passengerAct = (t: number): Act =>
  t >= 36 && t < 39
    ? { expr: "shock", look: 1, tilt: -5, headTilt: 7, hop: 0.06, sweat: true } // coffee cup sliding
    : t >= 51
      ? { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false }
      : { expr: "neutral", look: 0, tilt: 0, headTilt: 0, hop: 0, sweat: false };
const pilotAct = (t: number): Act =>
  t >= 57
    ? { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + 1), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false }
    : { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };

/** sweat drops beside the head, looping fall (panama recipe) */
const sweatFx = (out: Stage, x: number, y: number, z: number, t: number, sc: number, seed: number) => {
  for (let n = 0; n < 3; n++) {
    const age = (t * 1.4 + n / 3 + seed * 0.13) % 1;
    const side = n % 2 ? 1 : -1;
    out.fx.push({
      key: `sweat${q(age, 30)}`, cw: 120, ch: 160,
      draw: (p) => { p.ol = 4; p.poly([[60, 8], [92, 78], [80, 128], [40, 128], [28, 78]], "#bcd9ea", 5); },
      x: x + side * 0.42 * sc, y: y + (1.72 - 0.5 * age) * sc, z,
      w: 0.16 * sc * (1 - age * 0.4), h: 0.22 * sc * (1 - age * 0.4), rot: side * 0.5, soft: age > 0.8,
    });
  }
};

export type KansaiAnchors = {
  engineer: V3; crew: V3; passenger: V3; pilot: V3;
  extras?: V3[]; heroScale?: number;
};

const hero = (cam: CamInfo, out: Stage, t: number, who: Who, at: V3, act: Act, sc: number, faceDir: [number, number]) => {
  const [x, y0, z] = at;
  const bob = 0.02 * sc * Math.sin(t * 2.6 + who.i) + act.hop * sc * Math.abs(Math.sin(t * 7));
  const y = y0 + bob;
  const view = viewOf(cam, x, z, faceDir[0], faceDir[1]);
  const fo: FrontOpts = { mode: "stand", expr: act.expr, look: act.look, blink: 0, wave: act.wave, tilt: act.tilt, headTilt: act.headTilt };
  const so: SideOpts = { mode: "stand", expr: act.expr, blink: 0, pose: clamp01(Math.abs(act.tilt) / 8), stride: view.fs };
  out.places.push(person(cam, who, x, y, z, view, fo, so, sc));
  blob(out, x, y0, z, sc, bob > 0.05 ? 0.75 : 1);
  if (act.sweat) sweatFx(out, x, y, z, t, sc, who.i);
};

/** section-diorama figures stand on the cutaway deck */
const sectionAnchor = (dx: number, dy: number): V3 =>
  [SECTION_C[0] + dx, SECTION_C[1] + dy, SECTION_C[2] - 2];

export const stageKansai = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: KansaiAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "none") return out;
  const sc = a.heroScale ?? 1.6;
  const inSection = ["section", "clay", "weight", "drains", "hope", "never", "scale",
    "timelapse", "columns", "sensors", "jack", "plate"].includes(mode);
  if (inSection) {
    // engineer on the cutaway deck, crew by the columns/jack
    hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" },
      sectionAnchor(-9, 6.4), engineerAct(t), sc * 1.15, [0, -1]);
    if (mode === "jack" || mode === "plate" || mode === "columns" || mode === "drains")
      hero(cam, out, t, { i: 23, o: DRIVER, okey: "crew" },
        sectionAnchor(3, -1.6), crewAct(t), sc * 1.15, [0, -1]);
    return out;
  }
  hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [1, 0]);
  hero(cam, out, t, { i: 23, o: DRIVER, okey: "crew" }, a.crew, crewAct(t), sc, [1, 0]);
  if (mode === "tilt" || mode === "level" || mode === "payoff" || mode === "hook")
    hero(cam, out, t, { i: 43, o: crewVariant(1), okey: "passenger" }, a.passenger, passengerAct(t), sc * 0.95, [1, 0]);
  if (mode === "payoff" || mode === "seawall" || mode === "bay")
    hero(cam, out, t, { i: 11, o: CAPTAIN, okey: "pilot" }, a.pilot, pilotAct(t), sc, [1, 0]);
  (a.extras ?? []).forEach((at, i) => {
    const act: Act = { expr: i % 2 ? "smile" : "grin", look: 0,
      wave: t >= 57 ? q(Math.sin(t * 9 + i * 1.7), 30) : undefined, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
    hero(cam, out, t, { i: 61 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` }, at, act, sc * 0.9, [1, 0]);
  });
  return out;
};
export const stage = stageKansai;
