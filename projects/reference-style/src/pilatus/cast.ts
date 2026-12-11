// Pilatus cast: reuses panama/cast primitives (person/blob/outfits, light
// outline ol=7, blink system) with acting arcs from pilatus-script.md.
// Driver strain->grin; Locher pointing/rotating model; passengers shock->relief;
// normal-train driver comedy shock. Muted white/navy/khaki only.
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
  if (t < 3) return { expr: "pained", look: 1, tilt: -4, headTilt: 6, hop: 0.04, sweat: true }; // hook: gripping lever on the wall
  if (t < 9) return { expr: "nervous", look: 1, tilt: -2, headTilt: 4, hop: 0, sweat: true };
  if (t < 26) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  if (t < 34) return { expr: "grin", look: 0, tilt: -2, headTilt: 3, hop: 0.03, sweat: false }; // grip holds, climbing
  if (t < 37) return { expr: "shock", look: 1, tilt: 4, headTilt: -6, hop: 0.05, sweat: true }; // gust, hat flies
  if (t < 50) return { expr: "grin", look: 0, wave: q(0.25 * Math.sin(t * 3), 30), tilt: 0, headTilt: 0, hop: 0.03, sweat: false };
  if (t < 56) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: -3, headTilt: 4, hop: 0.05, sweat: false }; // summit payoff wave
};
const locherAct = (t: number): Act => {
  if (t >= 19 && t < 22) return { expr: "grin", look: 1, wave: q(0.45 + 0.2 * Math.sin(t * 6), 30), tilt: 3, headTilt: 0, hop: 0.04, sweat: false }; // rotates model gear sideways
  if (t >= 22 && t < 30) return { expr: "grin", look: 1, wave: q(0.4 + 0.12 * Math.sin(t * 5), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // pointing at rack/grip
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const passengerAct = (t: number, i: number): Act => {
  if (t >= 16 && t < 19) return { expr: "shock", look: 1, tilt: 5, headTilt: -6, hop: 0.05, sweat: true }; // rollback lean
  if (t >= 34 && t < 37) return { expr: "shock", look: 1, tilt: 4, headTilt: -5, hop: 0.04, sweat: i === 0 }; // wind gust
  if (t >= 44 && t < 50) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + i * 1.7), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false }; // 1889 wave / match-cut
  if (t >= 50 && t < 53) return { expr: i % 2 ? "grin" : "smile", look: 0, wave: i === 0 ? 0.5 : undefined, tilt: 0, headTilt: 2, hop: 0.03, sweat: false }; // 46 passengers, conductor thumbs-up
  return { expr: i % 2 ? "smile" : "grin", look: 0, tilt: 0, headTilt: 2, hop: 0.015, sweat: false };
};
const normalDriverAct = (t: number): Act =>
  t >= 9 && t < 12
    ? { expr: "shock", look: 1, tilt: -5, headTilt: 7, hop: 0.06, sweat: true } // sliding backwards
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

export type PilatusAnchors = {
  driver: V3; locher: V3; normalDriver: V3;
  passengers?: V3[]; heroScale?: number;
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

export const stagePilatus = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: PilatusAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "none" || mode === "xray") return out; // x-ray panels carry their own figures
  const sc = a.heroScale ?? 1.6;
  if (mode !== "fail") hero(cam, out, t, { i: 11, o: DRIVER, okey: "driver" }, a.driver, driverAct(t), sc, [1, 0]);
  if (mode === "locher" || mode === "rack" || mode === "grip" || (t >= 19 && t < 30))
    hero(cam, out, t, { i: 37, o: ENGINEER, okey: "locher" }, a.locher, locherAct(t), sc, [-1, 0]);
  if (mode === "fail" || (t >= 9 && t < 12))
    hero(cam, out, t, { i: 43, o: crewVariant(1), okey: "normaldriver" }, a.normalDriver, normalDriverAct(t), sc * 0.95, [1, 0]);
  (a.passengers ?? []).forEach((at, i) => {
    hero(cam, out, t, { i: 61 + i * 7, o: i === 0 ? CAPTAIN : crewVariant(i), okey: i === 0 ? "conductor" : `pass${i % 3}` },
      at, passengerAct(t, i), sc * 0.9, [1, 0]);
  });
  return out;
};
export const stage = stagePilatus;
