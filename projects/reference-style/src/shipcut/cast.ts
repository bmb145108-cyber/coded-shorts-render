// Ship Cut in Two cast: reuses panama/cast primitives (person/blob/outfits,
// light outline ol=7, blink system) with acting arcs from ship-cut-script.md.
// Captain shock->worry->salute; engineer pointing->thumbs-up; welders with
// sweat at the seams; crane operator; skid guides; happy passengers at exit.
// Muted white/navy/khaki only. No logo/watermark anywhere.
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
  if (t < 3) return { expr: "shock", look: 1, tilt: -4, headTilt: 6, hop: 0.06, sweat: true }; // hook: ship in two
  if (t < 9) return { expr: "nervous", look: 1, tilt: 2, headTilt: -3, hop: 0, sweat: true }; // mark line
  if (t < 21) return { expr: "shock", look: 1, tilt: -3, headTilt: 5, hop: 0.04, sweat: true }; // cut + bow slides
  if (t < 36) return { expr: "nervous", look: 1, tilt: 3, headTilt: -5, hop: 0, sweat: true }; // crane swing
  if (t < 48) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false }; // welded whole
  if (t < 51) return { expr: "nervous", look: 1, tilt: 2, headTilt: -4, hop: 0, sweat: true }; // lock squeeze
  if (t >= 60) return { expr: "shock", look: 1, tilt: -4, headTilt: 6, hop: 0.06, sweat: true }; // loop frame
  return { expr: "grin", look: 0, wave: q(0.85 + 0.1 * Math.sin(t * 6), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false }; // salute / sail away
};
const engineerAct = (t: number): Act => {
  if ((t >= 6 && t < 9) || (t >= 24 && t < 30))
    return { expr: "grin", look: 1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // pointing: mark / new section
  if (t >= 36 && t < 39)
    return { expr: "grin", look: 0, wave: q(0.9, 30), tilt: 0, headTilt: 2, hop: 0.05, sweat: false }; // laser thumbs-up
  if (t >= 42 && t < 45)
    return { expr: "dazed", look: 1, tilt: 6, headTilt: -6, hop: 0, sweat: true }; // cable tangle comedy
  return { expr: "smile" as Expr, look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const welderAct = (t: number, i: number): Act => {
  const working = (t >= 9 && t < 15) || (t >= 39 && t < 42);
  if (working) return { expr: "stern", look: 1, tilt: 7 + i * 2, headTilt: -6, hop: 0, sweat: true };
  if (t >= 42 && t < 48) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0.03, sweat: false };
  return { expr: "neutral", look: 1, tilt: 2, headTilt: 0, hop: 0, sweat: false };
};
const craneAct = (t: number): Act =>
  t >= 30 && t < 36
    ? { expr: "stern", look: 1, tilt: 5, headTilt: -5, hop: 0, sweat: true } // easing 3,000 tons down
    : { expr: "neutral", look: 0, tilt: 0, headTilt: 0, hop: 0, sweat: false };
const guideAct = (t: number, i: number): Act => {
  if (t >= 18 && t < 24) return { expr: "stern", look: 1, wave: q(0.5 + 0.3 * Math.sin(t * 7 + i * 2), 30), tilt: 4, headTilt: -3, hop: 0.02, sweat: true }; // guiding bow
  if (t >= 30 && t < 36) return { expr: "nervous", look: 1, wave: q(0.4 + 0.2 * Math.sin(t * 5 + i), 30), tilt: 2, headTilt: -4, hop: 0, sweat: true }; // steadying ropes
  return { expr: "neutral", look: 0, tilt: 0, headTilt: 0, hop: 0, sweat: false };
};
const passengerAct = (t: number, i: number): Act => ({
  expr: i % 2 ? "grin" : "laugh", look: 0,
  wave: q(Math.sin(t * 9 + i * 1.7), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false,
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

export type ShipCutAnchors = {
  captain: V3; engineer: V3; welders: V3[]; craneOp: V3;
  guides: V3[]; passengers?: V3[]; heroScale?: number;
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

export const stageShipCut = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: ShipCutAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "xray" || mode === "why") return out; // diagram panels carry their own figures
  const sc = a.heroScale ?? 1.6;
  hero(cam, out, t, { i: 11, o: CAPTAIN, okey: "captain" }, a.captain, captainAct(t), sc, [-1, 0]);
  hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [-1, 0]);
  a.welders.forEach((at, i) =>
    hero(cam, out, t, { i: 23 + i * 13, o: DRIVER, okey: `welder${i}` }, at, welderAct(t, i), sc * 0.95, [i ? 1 : -1, 0]));
  if (t >= 24 && t < 42)
    hero(cam, out, t, { i: 53, o: crewVariant(2), okey: "craneop" }, a.craneOp, craneAct(t), sc * 0.9, [-1, 0]);
  a.guides.forEach((at, i) =>
    hero(cam, out, t, { i: 61 + i * 7, o: crewVariant(i), okey: `guide${i % 3}` }, at, guideAct(t, i), sc * 0.92, [at[0] < 0 ? 1 : -1, 0]));
  if (t >= 54 && t < 60)
    (a.passengers ?? []).forEach((at, i) =>
      hero(cam, out, t, { i: 83 + i * 11, o: crewVariant(i + 1), okey: `pass${i % 3}` }, at, passengerAct(t, i), sc * 0.9, [1, 0]));
  return out;
};
export const stage = stageShipCut;
