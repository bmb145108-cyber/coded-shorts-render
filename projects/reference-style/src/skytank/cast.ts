// Tank From Sky cast: reuses panama/cast primitives (person/blob/outfits,
// light outline ol=7, blink system). Zuev calm->gritted->thumbs-up, Alexander
// nervous->sweat->relief, General pointing->salute, searcher, jumpers, ground
// crew. Muted white/navy/khaki/olive only, no saturated green.
import { Expr, FrontOpts, SideOpts } from "../bridge/toon";
import {
  CAPTAIN, DRIVER, ENGINEER, crewVariant, person, blob, viewOf,
  CamInfo, Stage, V3, Who,
} from "../panama/cast";
import { Mode } from "./story";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const q = (v: number, n = 120) => Math.round(v * n) / n;
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const zuevAct = (t: number): Act => {
  if (t < 3) return { expr: "shock", look: 1, tilt: -3, headTilt: 5, hop: 0.05, sweat: true }; // hook fall
  if (t < 27) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  if (t < 36) return { expr: "nervous", look: 1, tilt: 2, headTilt: -3, hop: 0, sweat: true }; // no parachute / fear
  if (t < 45) return { expr: "pained", look: 1, tilt: -4, headTilt: 6, hop: 0.06, sweat: true }; // free fall + bloom jerk
  if (t < 51) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false }; // hatch
  return { expr: "grin", look: 0, wave: q(0.5 + 0.2 * Math.sin(t * 6), 30), tilt: 0, headTilt: 0, hop: 0.04, sweat: false }; // thumbs-up / drive
};
const alexAct = (t: number): Act => {
  if (t < 3) return { expr: "shock", look: 1, tilt: 4, headTilt: -6, hop: 0.06, sweat: true };
  if (t < 27) return { expr: "nervous", look: 1, tilt: 2, headTilt: -3, hop: 0, sweat: true };
  if (t < 45) return { expr: "shock", look: 1, tilt: -5, headTilt: 7, hop: 0.07, sweat: true };
  if (t < 51) return { expr: "relief", look: 0, tilt: 0, headTilt: 3, hop: 0.02, sweat: false };
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false };
};
const generalAct = (t: number): Act => {
  if (t >= 15 && t < 21) return { expr: "grin", look: 1, wave: q(0.45 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // pointing: crew inside
  if ((t >= 27 && t < 30) || (t >= 51 && t < 57)) return { expr: "relief", look: 0, wave: q(0.85, 30), tilt: 0, headTilt: 0, hop: 0, sweat: false }; // salute
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const searcherAct = (t: number): Act =>
  t >= 12 && t < 15
    ? { expr: "pained", look: 1, tilt: 6, headTilt: -6, hop: 0.03, sweat: true }
    : { expr: "neutral", look: 0, tilt: 0, headTilt: 0, hop: 0, sweat: false };
const jumperAct = (t: number, seed: number): Act =>
  t >= 9 && t < 15
    ? { expr: "shock", look: 1, tilt: seed ? 7 : -7, headTilt: seed ? -8 : 8, hop: 0.05, sweat: true }
    : { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };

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

export type SkyAnchors = {
  zuev: V3; alex: V3; general: V3; searcher: V3;
  jumperA: V3; jumperB: V3; groundCrew?: V3[]; heroScale?: number;
};

const hero = (cam: CamInfo, out: Stage, t: number, who: Who, at: V3, act: Act, sc: number, faceDir: [number, number], groundBlob = true) => {
  const [x, y0, z] = at;
  const bob = 0.02 * sc * Math.sin(t * 2.6 + who.i) + act.hop * sc * Math.abs(Math.sin(t * 7));
  const y = y0 + bob;
  const view = viewOf(cam, x, z, faceDir[0], faceDir[1]);
  const fo: FrontOpts = { mode: "stand", expr: act.expr, look: act.look, blink: 0, wave: act.wave, tilt: act.tilt, headTilt: act.headTilt };
  const so: SideOpts = { mode: "stand", expr: act.expr, blink: 0, pose: clamp01(Math.abs(act.tilt) / 8), stride: view.fs };
  out.places.push(person(cam, who, x, y, z, view, fo, so, sc));
  if (groundBlob) blob(out, x, Math.min(y0, 0.25), z, sc, bob > 0.05 ? 0.75 : 1);
  if (act.sweat) sweatFx(out, x, y, z, t, sc, who.i);
};

export const stageSky = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: SkyAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "none") return out;
  const sc = a.heroScale ?? 1.6;
  const crewInVeh = !(t >= 3 && t < 27); // explanation beats: crew not in hero vehicle
  if (crewInVeh || mode === "seats" || mode === "platform") {
    hero(cam, out, t, { i: 11, o: CAPTAIN, okey: "zuev" }, a.zuev, zuevAct(t), sc, [1, 0], false);
    hero(cam, out, t, { i: 23, o: DRIVER, okey: "alex" }, a.alex, alexAct(t), sc, [1, 0], false);
  }
  if (mode === "airfield" || mode === "general" || mode === "crew" || mode === "alive" || mode === "drive")
    hero(cam, out, t, { i: 37, o: ENGINEER, okey: "general" }, a.general, generalAct(t), sc, [-1, 0]);
  if (mode === "search")
    hero(cam, out, t, { i: 43, o: crewVariant(1), okey: "searcher" }, a.searcher, searcherAct(t), sc, [1, 0]);
  if (mode === "separate" && t >= 9) {
    hero(cam, out, t, { i: 53, o: crewVariant(0), okey: "jumperA" }, a.jumperA, jumperAct(t, 0), sc * 0.95, [1, 0], false);
    hero(cam, out, t, { i: 59, o: crewVariant(2), okey: "jumperB" }, a.jumperB, jumperAct(t, 1), sc * 0.95, [-1, 0], false);
  }
  (a.groundCrew ?? []).forEach((at, i) => {
    const act: Act = { expr: i % 2 ? "smile" : "grin", look: 0,
      wave: t >= 51 ? q(Math.sin(t * 9 + i * 1.7), 30) : undefined, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
    hero(cam, out, t, { i: 61 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` }, at, act, sc * 0.9, [1, 0]);
  });
  return out;
};
export const stage = stageSky;
