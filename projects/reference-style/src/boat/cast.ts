// Boat on Rails cast: reuses panama/cast primitives (person/blob/outfits, light
// outline ol=7, blink system) with acting arcs from boat-rails-script.md.
// Captain proud->shock->sweat->grin; operator lever/wave; engineer pointing;
// car driver shocked at the road crossing. Muted white/navy/khaki only.
import { Expr, FrontOpts, SideOpts } from "../bridge/toon";
import {
  CAPTAIN, DRIVER, ENGINEER, crewVariant, person, blob, viewOf,
  CamInfo, Stage, V3, Who,
} from "../panama/cast";
import { Mode } from "./story";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const q = (v: number, n = 120) => Math.round(v * n) / n;
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const captainAct = (t: number): Act => {
  if (t < 5) return { expr: "shock", look: 1, tilt: -3, headTilt: 5, hop: 0.05, sweat: true }; // hook: boat in the air
  if (t < 17) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  if (t < 26) return { expr: "nervous", look: 1, tilt: 2, headTilt: -3, hop: 0, sweat: true }; // slings hug
  if (t < 35) return { expr: "shock", look: 1, tilt: -4, headTilt: 5, hop: 0.06, sweat: true }; // rising dripping
  if (t < 41) return { expr: "nervous", look: 1, tilt: 4, headTilt: -6, hop: 0, sweat: true }; // peeks down: no water
  if (t < 50) return { expr: "grin", look: 0, wave: q(0.25 * Math.sin(t * 3), 30), tilt: 0, headTilt: 0, hop: 0.03, sweat: false }; // coffee level, thumbs-up
  if (t < 56) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // sail away wave
};
const operatorAct = (t: number): Act => {
  if (t >= 23 && t < 29) return { expr: "pained", look: 1, tilt: 7, headTilt: -5, hop: 0, sweat: true }; // lever pull
  if (t >= 56 && t < 59) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + 1), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false }; // lamprey wave
  if (t >= 29 && t < 35) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  return { expr: "smile", look: 1, tilt: 1, headTilt: 0, hop: 0, sweat: false };
};
const engineerAct = (t: number): Act => {
  if ((t >= 5 && t < 11) || (t >= 41 && t < 47) || (t >= 50 && t < 53))
    return { expr: "grin", look: 1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // pointing: ridge / dual track / capacity
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const carDriverAct = (t: number): Act =>
  t >= 35 && t < 41
    ? { expr: "shock", look: 1, tilt: -4, headTilt: 6, hop: 0.05, sweat: true }
    : { expr: "neutral", look: 0, tilt: 0, headTilt: 0, hop: 0, sweat: false };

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

export type BoatAnchors = {
  captain: V3; operator: V3; engineer: V3; carDriver: V3;
  queueCrew?: V3[]; heroScale?: number;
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

export const stageBoat = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: BoatAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "none" || mode === "diagram") return out; // diagram panels carry their own figures
  const sc = a.heroScale ?? 1.6;
  hero(cam, out, t, { i: 11, o: CAPTAIN, okey: "captain" }, a.captain, captainAct(t), sc, [1, 0]);
  hero(cam, out, t, { i: 23, o: DRIVER, okey: "operator" }, a.operator, operatorAct(t), sc, [-1, 0]);
  hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [-1, 0]);
  if (mode === "road" || (t >= 32 && t < 44))
    hero(cam, out, t, { i: 43, o: crewVariant(1), okey: "cardriver" }, a.carDriver, carDriverAct(t), sc * 0.95, [-1, 0]);
  (a.queueCrew ?? []).forEach((at, i) => {
    const act: Act = { expr: i % 2 ? "smile" : "grin", look: 0,
      wave: t >= 50 ? q(Math.sin(t * 9 + i * 1.7), 30) : undefined, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
    hero(cam, out, t, { i: 61 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` }, at, act, sc * 0.9, [1, 0]);
  });
  return out;
};
export const stage = stageBoat;
