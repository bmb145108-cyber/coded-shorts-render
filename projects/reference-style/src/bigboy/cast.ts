// Big Boy cast: reuses panama/cast primitives (person/blob/outfits, light
// outline ol=7) with acting arcs from bigboy-script.md. Engineer proud ->
// shock at the bend -> sweat at the jam -> grin; fireman shovels; chalk
// worker writes "Big Boy"; officers shocked then smile; crowd waves at 4014.
// Muted white/navy/khaki/olive only, complete motion every frame.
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
  if (t < 3) return { expr: "shock", look: 1, tilt: -4, headTilt: 6, hop: 0.05, sweat: true }; // hook: it bends?!
  if (t < 12) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false }; // proud hauling
  if (t < 18) return { expr: "smile", look: 1, tilt: 1, headTilt: 4, hop: 0, sweat: false }; // scale / house
  if (t < 24) return { expr: "nervous", look: 1, tilt: 4, headTilt: -6, hop: 0.04, sweat: true }; // rigid frame jam
  if (t < 33) return { expr: "grin", look: 0, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // pointing at pivot
  if (t < 48) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
  if (t < 54) return { expr: "shock", look: 1, tilt: -3, headTilt: 5, hop: 0.05, sweat: false }; // chalk name?!
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // golden wave
};
const firemanAct = (t: number): Act => {
  if (t >= 39 && t < 45) return { expr: "pained", look: 1, tilt: 8 + 3 * Math.sin(t * 7), headTilt: -5, hop: 0.03, sweat: true }; // shovelling
  if (t >= 18 && t < 24) return { expr: "nervous", look: 1, tilt: 3, headTilt: -4, hop: 0, sweat: true };
  return { expr: "smile", look: 0, tilt: 1, headTilt: 2, hop: 0.02, sweat: false };
};
const workerAct = (t: number): Act => {
  if (t >= 48 && t < 51) return { expr: "grin", look: 1, wave: q(0.55 + 0.3 * Math.sin(t * 10), 30), tilt: 3, headTilt: 4, hop: 0.02, sweat: false }; // chalk writing
  if (t >= 51 && t < 54) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + 1), 30), tilt: 0, headTilt: 3, hop: 0.06, sweat: false }; // name stuck!
  return { expr: "smile", look: 1, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
};
const officerAct = (t: number): Act => {
  if (t >= 48 && t < 50.5) return { expr: "shock", look: 1, tilt: -4, headTilt: 6, hop: 0.05, sweat: true };
  if (t >= 50.5 && t < 54) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0.04, sweat: false }; // then smile
  return { expr: "neutral", look: 0, tilt: 0, headTilt: 0, hop: 0, sweat: false };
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

export type BigBoyAnchors = {
  engineer: V3; fireman: V3; worker: V3; officer: V3;
  crowd?: V3[]; heroScale?: number;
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

export const stageBigBoy = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: BigBoyAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "none" || mode === "pivot") return out; // top-down diagram: no cards
  const sc = a.heroScale ?? 1.6;
  hero(cam, out, t, { i: 11, o: DRIVER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [1, 0]);
  hero(cam, out, t, { i: 23, o: ENGINEER, okey: "fireman" }, a.fireman, firemanAct(t), sc, [-1, 0]);
  if (mode === "chalk" || mode === "workshop" || mode === "house" || mode === "scale" || (t >= 44 && t < 56))
    hero(cam, out, t, { i: 37, o: crewVariant(2), okey: "chalkworker" }, a.worker, workerAct(t), sc, [-1, 0]);
  if (mode === "chalk" || mode === "workshop" || (t >= 46 && t < 56))
    hero(cam, out, t, { i: 43, o: CAPTAIN, okey: "officer" }, a.officer, officerAct(t), sc * 0.98, [-1, 0]);
  if (mode === "modern" || mode === "snake" || t >= 55)
    (a.crowd ?? []).forEach((at, i) => {
      const act: Act = { expr: i % 2 ? "smile" : "grin", look: 0,
        wave: q(Math.sin(t * 9 + i * 1.7), 30), tilt: 0, headTilt: 2, hop: 0.04, sweat: false };
      hero(cam, out, t, { i: 61 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` }, at, act, sc * 0.9, [1, 0]);
    });
  return out;
};
export const stage = stageBigBoy;
