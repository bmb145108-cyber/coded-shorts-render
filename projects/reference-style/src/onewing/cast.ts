// One Wing Left cast: reuses panama/cast primitives (person/blob/outfits,
// light outline ol=7, blink system) with acting arcs from one-wing-script.md.
// Pilot calm grin -> shock (spiral) -> determined (burner) -> shocked reveal;
// instructor eject shout + sweat; engineer ground crew thumbs-up at the end.
// Muted olive/khaki/navy only, no saturated colours.
import { Expr, FrontOpts, SideOpts } from "../bridge/toon";
import {
  CAPTAIN, DRIVER, ENGINEER, crewVariant, person, blob, viewOf,
  CamInfo, Stage, V3, Who,
} from "../panama/cast";
import { Mode } from "./story";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const q = (v: number, n = 120) => Math.round(v * n) / n;
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const pilotAct = (t: number): Act => {
  if (t < 5) return { expr: "grin", look: 0, wave: q(0.3 + 0.1 * Math.sin(t * 5), 30), tilt: 0, headTilt: 2, hop: 0.02, sweat: false }; // hook: doesn't know
  if (t < 11.6) return { expr: "smile", look: 1, tilt: 1, headTilt: 0, hop: 0, sweat: false }; // training
  if (t < 20) return { expr: "shock", look: 1, tilt: -4, headTilt: 6, hop: 0.05, sweat: true }; // collision + fuel
  if (t < 26) return { expr: "shock", look: 0, tilt: 5, headTilt: -6, hop: 0.06, sweat: true }; // spiral
  if (t < 38) return { expr: "grin", look: 0, tilt: 3, headTilt: 0, hop: 0.02, sweat: false }; // burner: determined / brick wink
  if (t < 44) return { expr: "nervous", look: 1, tilt: -3, headTilt: 4, hop: 0.04, sweat: true }; // slow = spin
  if (t < 56) return { expr: "grin", look: 0, tilt: 2, headTilt: 0, hop: 0.01, sweat: false }; // race + landing
  if (t < 59) return { expr: "shock", look: 1, tilt: -5, headTilt: 8, hop: 0.08, sweat: true }; // sees the missing wing
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // new wing wave
};
const instructorAct = (t: number): Act => {
  if (t >= 23 && t < 29) return { expr: "shock", look: 0, wave: q(0.5 * Math.sin(t * 10), 30), tilt: -6, headTilt: 6, hop: 0.07, sweat: true }; // EJECT!
  if (t >= 11.6 && t < 23) return { expr: "shock", look: 1, tilt: 4, headTilt: -5, hop: 0.05, sweat: true };
  if (t >= 38 && t < 44) return { expr: "nervous", look: 1, tilt: 3, headTilt: -4, hop: 0.03, sweat: true };
  if (t >= 53 && t < 59) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
  if (t >= 59) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + 1), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false };
  return { expr: "smile", look: 1, tilt: 1, headTilt: 0, hop: 0, sweat: false };
};
const engineerAct = (t: number): Act => {
  if (t >= 47 && t < 56) return { expr: "shock", look: 1, tilt: -4, headTilt: 6, hop: 0.06, sweat: true }; // runway: one wing?!
  if (t >= 59) return { expr: "grin", look: 0, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.03, sweat: false }; // new wing fitted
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

export type OneWingAnchors = {
  pilot: V3; instructor: V3; engineer: V3;
  groundCrew?: V3[]; heroScale?: number;
};

const hero = (cam: CamInfo, out: Stage, t: number, who: Who, at: V3, act: Act, sc: number, faceDir: [number, number], grounded = true) => {
  const [x, y0, z] = at;
  const bob = 0.02 * sc * Math.sin(t * 2.6 + who.i) + act.hop * sc * Math.abs(Math.sin(t * 7));
  const y = y0 + bob;
  const view = viewOf(cam, x, z, faceDir[0], faceDir[1]);
  const fo: FrontOpts = { mode: "stand", expr: act.expr, look: act.look, blink: 0, wave: act.wave, tilt: act.tilt, headTilt: act.headTilt };
  const so: SideOpts = { mode: "stand", expr: act.expr, blink: 0, pose: clamp01(Math.abs(act.tilt) / 8), stride: view.fs };
  out.places.push(person(cam, who, x, y, z, view, fo, so, sc));
  if (grounded) blob(out, x, y0, z, sc, bob > 0.05 ? 0.75 : 1);
  if (act.sweat) sweatFx(out, x, y, z, t, sc, who.i);
};

export const stageOneWing = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: OneWingAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  const sc = a.heroScale ?? 1.6;
  const inCockpit = t < 56;
  // cockpit close-ups get bigger heroes; wide air shots keep them in-scene
  const csc = mode === "cockpit" || mode === "eject" ? sc * 1.25 : sc;
  if (mode !== "xray") {
    hero(cam, out, t, { i: 11, o: DRIVER, okey: "pilot" }, a.pilot, pilotAct(t), csc, [0, -1], !inCockpit);
    hero(cam, out, t, { i: 23, o: CAPTAIN, okey: "instructor" }, a.instructor, instructorAct(t), csc, [0, -1], !inCockpit);
  }
  if (t >= 44) {
    hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [-1, 0]);
    (a.groundCrew ?? []).forEach((at, i) => {
      const act: Act = t >= 59
        ? { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + i * 1.7), 30), tilt: 0, headTilt: 2, hop: 0.04, sweat: false }
        : { expr: "shock", look: 1, tilt: -3, headTilt: 5, hop: 0.04, sweat: i === 0 };
      hero(cam, out, t, { i: 61 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` }, at, act, sc * 0.9, [-1, 0]);
    });
  }
  return out;
};
export const stage = stageOneWing;
