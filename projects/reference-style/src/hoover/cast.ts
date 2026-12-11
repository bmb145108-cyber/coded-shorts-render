// Hoover Dam cast: reuses panama/cast primitives (person/blob/outfits, light
// outline ol=7, blink system) with acting arcs from hoover-script.md.
// Chief engineer proud->worry->shock at cracks->relief thumbs-up; foreman
// stop-hand at the 5 FT rule; workers guide buckets; ice worker pushes blocks.
// Muted white/navy/khaki only, no logo.
import { Expr, FrontOpts, SideOpts } from "../bridge/toon";
import {
  CAPTAIN, DRIVER, ENGINEER, crewVariant, person, blob, viewOf,
  CamInfo, Stage, V3, Who,
} from "../panama/cast";
import { Mode } from "./story";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const q = (v: number, n = 120) => Math.round(v * n) / n;
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const engineerAct = (t: number): Act => {
  if (t < 6) return { expr: "shock", look: 1, tilt: -3, headTilt: 5, hop: 0.05, sweat: true }; // hook: glowing dam
  if (t < 12) return { expr: "grin", look: 0, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // proud of scale
  if (t < 18) return { expr: "nervous", look: 1, tilt: 3, headTilt: -4, hop: 0, sweat: true }; // heat trapped
  if (t < 24) return { expr: "shock", look: 1, tilt: -5, headTilt: 7, hop: 0.07, sweat: true }; // cracks: head in hands read
  if (t < 33) return { expr: "grin", look: 1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // pointing: blocks + pipes
  if (t < 48) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false }; // cooling works
  if (t < 54) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // saved by plumbing
};
const foremanAct = (t: number): Act => {
  if (t >= 30 && t < 33) return { expr: "pained", look: 1, wave: 0.85, tilt: 6, headTilt: -5, hop: 0.03, sweat: true }; // STOP: 5 ft / 72 h
  if (t >= 12 && t < 15) return { expr: "nervous", look: 1, tilt: 3, headTilt: -4, hop: 0, sweat: true }; // hot block
  if (t >= 48 && t < 54) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false }; // grout done
  return { expr: "smile", look: 1, tilt: 1, headTilt: 0, hop: 0, sweat: false };
};
const workerAct = (t: number, i: number): Act => {
  if (t >= 9 && t < 12) return { expr: "pained", look: 1, wave: q(0.5 + 0.3 * Math.sin(t * 7 + i * 2), 30), tilt: 5, headTilt: -4, hop: 0.03, sweat: true }; // guiding buckets
  if (t >= 54) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + i * 1.7), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false };
  return { expr: i % 2 ? "smile" : "grin", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
};
const iceAct = (t: number): Act =>
  t >= 36 && t < 42
    ? { expr: "pained", look: 1, tilt: 8, headTilt: -6, hop: 0.02, sweat: true } // pushing ice blocks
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

export type HooverAnchors = {
  engineer: V3; foreman: V3; workers: V3[]; iceWorker: V3; heroScale?: number;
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

export const stageHoover = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: HooverAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "none") return out;
  const sc = a.heroScale ?? 1.6;
  hero(cam, out, t, { i: 11, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [0, 1]);
  hero(cam, out, t, { i: 23, o: DRIVER, okey: "foreman" }, a.foreman, foremanAct(t), sc, [0, 1]);
  a.workers.forEach((at, i) =>
    hero(cam, out, t, { i: 37 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` }, at, workerAct(t, i), sc * 0.92, [0, 1]));
  if (mode === "iceplant" || (t >= 33 && t < 45))
    hero(cam, out, t, { i: 61, o: CAPTAIN, okey: "iceworker" }, a.iceWorker, iceAct(t), sc, [-1, 0]);
  return out;
};
export const stage = stageHoover;
