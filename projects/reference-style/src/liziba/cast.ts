// Train in Building cast: reuses panama/cast primitives (person/blob/outfits,
// light outline ol=7) with acting arcs from train-building-script.md.
// Resident shock -> calm -> balcony wave; engineer blueprint-proud / pointing;
// commuter lift -> train wave; family dinner calm; shopkeeper tea. Muted only.
import { Expr, FrontOpts, SideOpts } from "../bridge/toon";
import {
  CAPTAIN, DRIVER, ENGINEER, crewVariant, person, blob, viewOf,
  CamInfo, Stage, V3, Who,
} from "../panama/cast";
import { Mode } from "./story";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const q = (v: number, n = 120) => Math.round(v * n) / n;
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const residentAct = (t: number): Act => {
  if (t < 6) return { expr: "shock", look: 1, tilt: -4, headTilt: 6, hop: 0.06, sweat: true }; // train in the building?!
  if (t < 15) return { expr: "nervous", look: 1, tilt: 2, headTilt: -4, hop: 0, sweat: true };
  if (t >= 45 && t < 51) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false }; // only 60 dB
  if (t >= 57) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false };
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0.01, sweat: false };
};
const engineerAct = (t: number): Act => {
  if (t >= 21 && t < 24) return { expr: "grin", look: 0, wave: q(0.45 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.03, sweat: false }; // same blueprint
  if ((t >= 33 && t < 42) || (t >= 15 && t < 18))
    return { expr: "grin", look: 1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // pointing: gap / platform
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const commuterAct = (t: number): Act => {
  if (t >= 54 && t < 57) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + 1), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false }; // wave at own home
  if (t >= 51 && t < 54) return { expr: "smile", look: 1, tilt: 1, headTilt: 2, hop: 0.02, sweat: false }; // lift down
  return { expr: "smile", look: 1, tilt: 0, headTilt: 2, hop: 0.01, sweat: false };
};
const familyAct = (t: number): Act =>
  t >= 45 && t < 51
    ? { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false } // dinner stays put
    : { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0.01, sweat: false };
const shopkeeperAct = (t: number): Act =>
  t >= 12 && t < 15
    ? { expr: "grin", look: 1, wave: q(0.3 + 0.12 * Math.sin(t * 5), 30), tilt: 1, headTilt: 0, hop: 0.02, sweat: false }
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

export type LizibaAnchors = {
  resident: V3; family: V3; engineer: V3; commuter: V3; shopkeeper: V3;
  tourists?: V3[]; heroScale?: number;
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

export const stageLiziba = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: LizibaAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  const sc = a.heroScale ?? 1.6;
  hero(cam, out, t, { i: 11, o: CAPTAIN, okey: "resident" }, a.resident, residentAct(t), sc, [0, 1]);
  if (mode === "apartments" || mode === "sound" || mode === "dinner" || (t >= 9 && t < 12))
    hero(cam, out, t, { i: 23, o: crewVariant(1), okey: "family" }, a.family, familyAct(t), sc, [0, 1]);
  hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [-1, 0]);
  hero(cam, out, t, { i: 43, o: DRIVER, okey: "commuter" }, a.commuter, commuterAct(t), sc, [1, 0]);
  if (mode === "shops" || mode === "hook" || mode === "wide" || (t >= 12 && t < 15))
    hero(cam, out, t, { i: 53, o: crewVariant(2), okey: "shopkeeper" }, a.shopkeeper, shopkeeperAct(t), sc * 0.95, [0, 1]);
  (a.tourists ?? []).forEach((at, i) => {
    const act: Act = { expr: i % 2 ? "shock" : "grin", look: 1,
      wave: t >= 57 ? q(Math.sin(t * 9 + i * 1.7), 30) : undefined, tilt: i % 2 ? -3 : 1, headTilt: 4, hop: 0.03, sweat: false };
    hero(cam, out, t, { i: 61 + i * 7, o: crewVariant(i), okey: `tourist${i % 3}` }, at, act, sc * 0.9, [0, -1]);
  });
  return out;
};
export const stage = stageLiziba;
