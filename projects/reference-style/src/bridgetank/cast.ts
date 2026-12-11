// Bridge Tank cast: reuses panama/cast primitives (person/blob/outfits,
// light outline ol=7, blink system) with acting arcs from
// bridge-tank-script.md. Commander proud->nervous->thumbs-up->wave;
// driver strain at the controls; engineer pointing in the workshop and
// relaxed grin while tanks cross. Muted khaki/navy only.
import { Expr, FrontOpts, SideOpts } from "../bridge/toon";
import {
  CAPTAIN, DRIVER, ENGINEER, person, blob, viewOf,
  CamInfo, Stage, V3, Who,
} from "../panama/cast";
import { Mode } from "./story";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const q = (v: number, n = 120) => Math.round(v * n) / n;
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const commanderAct = (t: number): Act => {
  if (t < 3) return { expr: "grin", look: 1, wave: q(0.55 + 0.1 * Math.sin(t * 5), 30), tilt: 2, headTilt: 2, hop: 0.02, sweat: false }; // hook: "wait" hand up
  if (t < 12) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  if (t < 18) return { expr: "nervous", look: 1, tilt: 3, headTilt: -4, hop: 0, sweat: true }; // inside the armour, spade bites
  if (t < 27) return { expr: "pained", look: 1, tilt: 5, headTilt: -5, hop: 0, sweat: true }; // hydraulics strain
  if (t < 33) return { expr: "shock", look: 1, tilt: -3, headTilt: 5, hop: 0.04, sweat: true }; // span reaching out
  if (t < 36) return { expr: "grin", look: 0, wave: q(0.5 + 0.18 * Math.sin(t * 7), 30), tilt: 0, headTilt: 0, hop: 0.06, sweat: false }; // far end down: thumbs-up
  if (t < 48) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false }; // tanks rolling over
  if (t < 54) return { expr: "nervous", look: 1, tilt: 3, headTilt: -3, hop: 0, sweat: true }; // retrieval
  if (t < 57) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0.03, sweat: false }; // road gone, next river
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // wave / subscribe
};
const driverAct = (t: number): Act => {
  if (t >= 12 && t < 18) return { expr: "pained", look: 1, tilt: 7, headTilt: -5, hop: 0, sweat: true }; // controls close-up
  if (t >= 45 && t < 48) return { expr: "nervous", look: 1, tilt: 4, headTilt: -4, hop: 0, sweat: true }; // crossing own bridge
  if (t >= 57) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + 1.2), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false };
  return { expr: "smile", look: 1, tilt: 1, headTilt: 0, hop: 0, sweat: false };
};
const engineerAct = (t: number): Act => {
  if (t >= 6 && t < 12)
    return { expr: "grin", look: 1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // workshop pointing
  if (t >= 33 && t < 45)
    return { expr: "grin", look: 0, tilt: -2, headTilt: 3, hop: 0.03, sweat: false }; // relaxed: bridge just takes it
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};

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

export type BridgeAnchors = {
  commander: V3; driver: V3; engineer: V3; heroScale?: number;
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

export const stageBridgeTank = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: BridgeAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "none") return out;
  const sc = a.heroScale ?? 1.55;
  if (mode === "workshop") {
    // flashback: engineer only, hero crew not built yet
    hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [1, 0]);
    return out;
  }
  hero(cam, out, t, { i: 11, o: CAPTAIN, okey: "commander" }, a.commander, commanderAct(t), sc, [1, 0]);
  hero(cam, out, t, { i: 23, o: DRIVER, okey: "driver" }, a.driver, driverAct(t), sc * 0.95, [1, 0]);
  // engineer watches from the near bank once the launch starts
  if (t >= 15 && t < 48)
    hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [-1, 0]);
  return out;
};
export const stage = stageBridgeTank;
