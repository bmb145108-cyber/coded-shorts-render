// One Rail Only cast: reuses panama/cast primitives (person/blob/outfits, light
// outline ol=7, blink system) with acting arcs from monorail-script.md.
// Brennan proud->crestfallen; driver sweat->confidence->salute; Churchill
// excited; passengers shock->delight; investors head-shake. Muted palette only.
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
  if (t < 9) return { expr: "nervous", look: 1, tilt: 3, headTilt: -4, hop: 0.03, sweat: true }; // hook/danger sweat
  if (t < 21) return { expr: "shock", look: 1, tilt: -3, headTilt: 5, hop: 0.04, sweat: true }; // lean test
  if (t < 36) return { expr: "grin", look: 0, tilt: 0, headTilt: 0, hop: 0.03, sweat: false }; // bend/speed confidence
  if (t < 48) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  if (t >= 54) return { expr: "grin", look: 0, wave: q(0.6 + 0.1 * Math.sin(t * 6), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false }; // salute/wave payoff
  return { expr: "neutral", look: 0, tilt: 1, headTilt: 2, hop: 0, sweat: false };
};
const brennanAct = (t: number): Act => {
  if (t >= 12 && t < 24) return { expr: "grin", look: 1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // pointing at gyros
  if (t >= 45 && t < 54) return { expr: "nervous", look: 0, tilt: 4, headTilt: 7, hop: 0, sweat: true }; // weight/investors crestfallen
  if (t >= 54) return { expr: "relief", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 2, hop: 0.04, sweat: false };
  return { expr: "smile", look: 1, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const churchillAct = (t: number): Act => {
  if (t >= 36 && t < 42) return { expr: "grin", look: 0, wave: q(0.3 * Math.sin(t * 5), 30), tilt: -2, headTilt: -3, hop: 0.05, sweat: false }; // driving, delighted
  return { expr: "smile", look: 1, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
};
const passengerAct = (t: number, i: number): Act => {
  if (t >= 6 && t < 12) return { expr: "shock", look: 1, tilt: 6, headTilt: -7, hop: 0.05, sweat: true }; // sliding sideways
  if (t >= 30 && t < 39) return { expr: i % 2 ? "grin" : "smile", look: 1, wave: q(Math.sin(t * 8 + i * 1.9), 30), tilt: 0, headTilt: 2, hop: 0.03, sweat: false };
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0.01, sweat: false };
};
const crowdAct = (t: number, i: number): Act => ({
  expr: i % 2 ? "grin" : "smile", look: 1,
  wave: t >= 30 && t < 42 ? q(Math.sin(t * 9 + i * 1.7), 30) : undefined,
  tilt: 0, headTilt: 2, hop: 0.03, sweat: false,
});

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

export type MonoAnchors = {
  driver: V3; brennan: V3; churchill: V3; pm: V3;
  passengers: V3[]; crowd?: V3[]; heroScale?: number;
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

export const stageMonorail = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: MonoAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "none" || mode === "workshop" || mode === "diagram" || mode === "modern" || mode === "investors")
    return out; // diorama panels carry their own figures
  const sc = a.heroScale ?? 1.6;
  const churchillDriving = t >= 36 && t < 42;
  if (!churchillDriving) hero(cam, out, t, { i: 11, o: DRIVER, okey: "driver" }, a.driver, driverAct(t), sc, [1, 0]);
  hero(cam, out, t, { i: 23, o: ENGINEER, okey: "brennan" }, a.brennan, brennanAct(t), sc, [-1, 0]);
  if (t >= 30) hero(cam, out, t, { i: 37, o: CAPTAIN, okey: "churchill" }, a.churchill, churchillAct(t), sc * 1.02, [1, 0]);
  if (t >= 39 && t < 45) hero(cam, out, t, { i: 43, o: crewVariant(2), okey: "pm" }, a.pm,
    { expr: "nervous", look: 1, tilt: 2, headTilt: -3, hop: 0.02, sweat: t < 42 }, sc, [-1, 0]);
  a.passengers.forEach((at, i) =>
    hero(cam, out, t, { i: 51 + i * 7, o: crewVariant(i), okey: `pass${i % 3}` }, at, passengerAct(t, i), sc * 0.92, [1, 0]));
  (a.crowd ?? []).forEach((at, i) => {
    if (t < 27 || t >= 45) return; // exhibition crowd only
    hero(cam, out, t, { i: 83 + i * 7, o: crewVariant(i + 1), okey: `crowd${i % 3}` }, at, crowdAct(t, i), sc * 0.9, [-1, 0]);
  });
  return out;
};
export const stage = stageMonorail;
