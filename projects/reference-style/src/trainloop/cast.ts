// Train Loops Itself cast: reuses panama/cast primitives (person/blob/outfits,
// light outline ol=7, blink system) with acting arcs from train-loop-script.md.
// Driver shock->sweat->relief->thumbs-up->grin; Schwitzer pointing at map;
// signalman at runaway switch; brake-test crew; construction workers; tourists.
// Muted white/navy/khaki only.
import { Expr, FrontOpts, SideOpts } from "../bridge/toon";
import {
  CAPTAIN, DRIVER, ENGINEER, crewVariant, person, blob, viewOf,
  CamInfo, Stage, V3, Who,
} from "../panama/cast";
import { Mode } from "./story";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const q = (v: number, n = 120) => Math.round(v * n) / n;
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const driverAct = (t: number): Act => {
  if (t < 6) return { expr: "shock", look: 1, tilt: -3, headTilt: 6, hop: 0.05, sweat: true }; // hook: over himself
  if (t < 12) return { expr: "pained", look: 1, tilt: 6, headTilt: -5, hop: 0, sweat: true }; // flashback strain
  if (t < 33) return { expr: "nervous", look: 1, tilt: 2, headTilt: -3, hop: 0, sweat: true };
  if (t < 36) return { expr: "shock", look: 1, tilt: -4, headTilt: 5, hop: 0.05, sweat: true }; // into darkness
  if (t < 42) return { expr: "grin", look: 0, wave: q(0.45 + 0.15 * Math.sin(t * 6), 30), tilt: 0, headTilt: 2, hop: 0.04, sweat: false }; // thumbs-up exit
  if (t < 54) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // punchline wave
};
const engineerAct = (t: number): Act => {
  if (t >= 21 && t < 27)
    return { expr: "grin", look: 1, wave: q(0.35 + 0.3 * Math.sin(t * 2.4), 30), tilt: 3, headTilt: -2, hop: 0.02, sweat: false }; // finger spirals on map
  if (t >= 45 && t < 51)
    return { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + 1), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false };
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const signalmanAct = (t: number): Act =>
  t >= 18 && t < 21
    ? { expr: "pained", look: 1, tilt: 8, headTilt: -6, hop: 0, sweat: true } // lever pull
    : { expr: "neutral", look: 1, tilt: 1, headTilt: 0, hop: 0, sweat: false };
const crewAct = (t: number, i: number): Act => {
  if (t >= 15 && t < 18) return { expr: "nervous", look: 1, tilt: 5, headTilt: -4, hop: 0.02, sweat: true }; // brake test
  if (t >= 27 && t < 30) return { expr: "pained", look: 1, tilt: 7, headTilt: -5, hop: 0.03, sweat: true }; // drilling
  return { expr: i % 2 ? "smile" : "grin", look: 0,
    wave: t >= 51 ? q(Math.sin(t * 9 + i * 1.7), 30) : undefined, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
};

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

export type LoopAnchors = {
  driver: V3; engineer: V3; signalman: V3;
  crew?: V3[]; tourists?: V3[]; heroScale?: number;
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

export const stageLoop = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: LoopAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "none" || mode === "diagram" || mode === "grade") return out;
  const sc = a.heroScale ?? 1.6;
  const flashback = t >= 6 && t < 21;
  if (!flashback || mode === "danger")
    hero(cam, out, t, { i: 11, o: DRIVER, okey: "driver" }, a.driver, driverAct(t), sc, [1, 0]);
  if (mode === "schwitzer" || mode === "aerial" || mode === "today" || (t >= 21 && t < 27))
    hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [-1, 0]);
  if (mode === "runaway" || mode === "pusher")
    hero(cam, out, t, { i: 23, o: CAPTAIN, okey: "signalman" }, a.signalman, signalmanAct(t), sc, [1, 0]);
  (a.crew ?? []).forEach((at, i) =>
    hero(cam, out, t, { i: 61 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` }, at, crewAct(t, i), sc * 0.92, [1, 0]));
  if (mode === "today" || mode === "aerial")
    (a.tourists ?? []).forEach((at, i) =>
      hero(cam, out, t, { i: 91 + i * 7, o: crewVariant(i + 1), okey: `tourist${i % 3}` }, at, crewAct(t, i + 2), sc * 0.9, [-1, 0]));
  return out;
};
export const stage = stageLoop;
