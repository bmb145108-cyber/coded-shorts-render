// Vasa cast: reuses panama/cast primitives (person/blob, light outline ol=7)
// with acting arcs from vasa-script.md. King proud->pointing, admiral
// worry->stop hand, captain proud->sweat->shock, 30 sailors running the
// stability test, crowd on the quay, painters, rescue crew, museum visitors.
// Muted navy/cream/khaki only, no saturated colours.
import { Expr, FrontOpts, SideOpts, Outfit } from "../bridge/toon";
import {
  CAPTAIN, crewVariant, person, blob, viewOf, CamInfo, Stage, V3, Who,
} from "../panama/cast";
import { Mode, heel, shipY, shipZ, testRun } from "./story";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const q = (v: number, n = 120) => Math.round(v * n) / n;
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

export const KING: Outfit = {
  jacket: "#33405a", pants: "#2e3a52", boots: "#3a342c", hat: "cap", cap: "#8a6f3c",
  buttons: "#c9a959", belt: "#4a4238", moustache: "#4a3826", build: "stout", skin: "#f5c9a0",
};
export const ADMIRAL: Outfit = {
  jacket: "#3c4a63", pants: "#a99a7c", boots: "#3a342c", hat: "cap", cap: "#e9e3d3",
  buttons: "#c9a959", belt: "#4a4238", skin: "#ecd0b6",
};
const sailorVariant = (v = 0): Outfit => ({
  jacket: ["#b3a284", "#46536b", "#e6e0d0"][v % 3],
  pants: ["#33405a", "#a99a7c", "#2e3a52"][v % 3],
  boots: "#3a342c", hat: "cap", cap: ["#8f8268", "#33405a", "#a99a7c"][v % 3],
  buttons: "#8a8f98", skin: ["#c99067", "#f5c9a0", "#ecd0b6"][v % 3],
});

type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const kingAct = (t: number): Act => {
  if (t >= 3 && t < 9) return { expr: "grin", look: 1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false }; // pointing at map/ship
  if (t >= 30 && t < 36) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false }; // cheering her out
  if (t >= 42 && t < 51) return { expr: "shock", look: 1, tilt: -4, headTilt: 5, hop: 0.05, sweat: true };
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};
const admiralAct = (t: number): Act => {
  if (t >= 24 && t < 27) return { expr: "nervous", look: 1, tilt: 3, headTilt: -4, hop: 0, sweat: true }; // watching the roll grow
  if (t >= 27 && t < 33) return { expr: "shock", look: 1, wave: q(0.15 * Math.sin(t * 10), 30), tilt: -3, headTilt: 4, hop: 0.05, sweat: true }; // STOP hand up
  if (t >= 36 && t < 42) return { expr: "nervous", look: 1, tilt: 2, headTilt: -3, hop: 0, sweat: true };
  if (t >= 42 && t < 54) return { expr: "shock", look: 1, tilt: -4, headTilt: 5, hop: 0.04, sweat: true };
  return { expr: "stern", look: 0, tilt: 0, headTilt: 0, hop: 0, sweat: false };
};
const captainAct = (t: number): Act => {
  if (t < 3) return { expr: "shock", look: 1, tilt: -6, headTilt: 6, hop: 0.05, sweat: true }; // hook heel
  if (t < 24) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false }; // proud
  if (t < 30) return { expr: "nervous", look: 1, tilt: 4, headTilt: -4, hop: 0, sweat: true }; // test roll
  if (t < 36) return { expr: "grin", look: 0, wave: q(0.25 * Math.sin(t * 3), 30), tilt: 0, headTilt: 0, hop: 0.03, sweat: false }; // salute salute
  if (t < 39) return { expr: "shock", look: 1, tilt: -5, headTilt: 5, hop: 0.05, sweat: true }; // gust 1
  if (t < 42) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0.03, sweat: false }; // recovered
  if (t < 51) return { expr: "shock", look: 1, tilt: -7, headTilt: 6, hop: 0.05, sweat: true }; // gust 2, going over
  if (t >= 60) return { expr: "shock", look: 1, tilt: -6, headTilt: 6, hop: 0.05, sweat: true }; // loop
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

export type VasaAnchors = {
  king: V3; admiral: V3; captain: V3; painter: V3;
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

/** running figure (stability-test sailors, rescue crew, visitors strolling) */
const runner = (cam: CamInfo, out: Stage, t: number, who: Who, at: V3, dir: [number, number], sc: number, expr: Expr, speed = 1) => {
  const [x, y, z] = at;
  const phase = q(((t * speed + hh(who.i, 5)) % 1), 8); // quantised: pool reuses textures
  const view = viewOf(cam, x, z, dir[0], dir[1]);
  const fo: FrontOpts = { mode: "stroll", phase, expr, blink: 0 };
  const so: SideOpts = { mode: "march", phase, expr, stomp: 0.7, stride: 0.9 * view.fs };
  out.places.push(person(cam, who, x, y + 0.04 * Math.abs(Math.sin(t * 9 + who.i)), z, view, fo, so, sc));
  blob(out, x, y, z, sc);
};

export const stageVasa = (t: number, mode: Mode, _light: "day" | "golden", cam: CamInfo, a: VasaAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  if (mode === "diagram" || mode === "none") return out; // panels carry their own figures
  const sc = a.heroScale ?? 1.6;
  const onShip = mode !== "museum" && mode !== "seabed" && mode !== "salvage";
  if (mode !== "museum") {
    hero(cam, out, t, { i: 11, o: KING, okey: "king" }, a.king, kingAct(t), sc, [-1, 0]);
    hero(cam, out, t, { i: 23, o: ADMIRAL, okey: "admiral" }, a.admiral, admiralAct(t), sc, [-1, 0]);
  }
  if (onShip) hero(cam, out, t, { i: 37, o: CAPTAIN, okey: "captain" }, a.captain, captainAct(t), sc, [1, 0]);
  if (mode === "sculpture") {
    const act: Act = { expr: "grin", look: 1, wave: q(0.4 + 0.2 * Math.sin(t * 7), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false };
    hero(cam, out, t, { i: 43, o: sailorVariant(0), okey: "painter" }, a.painter, act, sc * 0.95, [-1, 0]);
    hero(cam, out, t, { i: 47, o: sailorVariant(1), okey: "painter2" },
      [a.painter[0], a.painter[1] - 3.4, a.painter[2] + 4], act, sc * 0.95, [-1, 0]);
  }
  // thirty sailors run the stability test across the deck (24-30 s);
  // before/after they crew the rails so the deck is never empty
  const deckY = shipY(t) + 11.4, sz = shipZ(t), lean = -Math.sin(heel(t)) * 11;
  for (let i = 0; i < 30; i++) {
    const row = i % 3, lane = Math.floor(i / 3); // 10 lanes x 3 rows
    const z = sz - 14 + lane * 3.4;
    let x: number, dir: [number, number], expr: Expr;
    if (t >= 24 && t < 30) {
      const u = testRun(t) * (0.75 + hh(i, 2) * 0.25);
      x = lean + u * 4.6 + (row - 1) * 0.8;
      dir = [Math.cos((t - 24) * 2.1) >= 0 ? 1 : -1, 0];
      expr = t > 27 ? "nervous" : "grin";
      runner(cam, out, t, { i: 101 + i * 3, o: sailorVariant(i), okey: `sail${i % 3}` },
        [x, deckY + Math.abs(u) * -0.4, z], dir, sc * 0.82, expr, 1.6);
    } else if (onShip && i % 2 === 0) {
      x = lean + (row - 1) * 3.4;
      expr = t >= 42 ? "shock" : t >= 36 ? "nervous" : "smile";
      const act: Act = { expr, look: 1, tilt: t >= 36 ? -5 : 0, headTilt: 3, hop: 0.02, sweat: t >= 42 && i % 6 === 0 };
      hero(cam, out, t, { i: 101 + i * 3, o: sailorVariant(i), okey: `sail${i % 3}` },
        [x, deckY, z], act, sc * 0.82, [1, 0]);
    }
  }
  // crowd on the quay: cheer, then shock (hook / sail-out / gusts)
  (a.crowd ?? []).forEach((at, i) => {
    if (mode === "museum") { // same anchors become museum visitors below the hull
      runner(cam, out, t, { i: 201 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` },
        [at[0] - 14 + Math.sin(t * 0.3 + i * 2.1) * 3, 2.5, at[2] - 8], [0, -1], sc * 0.9, "smile", 0.45);
      return;
    }
    const shocked = t < 3 || t >= 42;
    const act: Act = shocked
      ? { expr: "shock", look: -1, tilt: -3, headTilt: 5, hop: 0.04, sweat: i % 4 === 0 }
      : t >= 30 && t < 42
        ? { expr: "grin", look: -1, wave: q(Math.sin(t * 9 + i * 1.7), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }
        : { expr: i % 2 ? "smile" : "grin", look: -1, tilt: 0, headTilt: 2, hop: 0.02, sweat: false };
    hero(cam, out, t, { i: 201 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` }, at, act, sc * 0.9, [-1, 0]);
  });
  // rescue boats crew during the somber beat (respectful, no graphic detail)
  if (mode === "seabed" || mode === "salvage") {
    for (let i = 0; i < 4; i++) {
      const bx = -16 + i * 9 + Math.sin(t * 0.5 + i * 2) * 2;
      const act: Act = { expr: "nervous", look: 1, wave: q(0.3 + 0.2 * Math.sin(t * 5 + i), 30), tilt: 2, headTilt: 0, hop: 0.02, sweat: false };
      hero(cam, out, t, { i: 301 + i * 7, o: sailorVariant(i), okey: `sail${i % 3}` },
        [bx, 1.1 + 0.15 * Math.sin(t * 1.8 + i), sz + 18 - i * 7], act, sc * 0.9, [1, 0]);
    }
  }
  return out;
};
export const stage = stageVasa;
