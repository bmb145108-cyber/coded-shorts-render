// Panama cast: fork-adapted from bridge/cast.ts (Pool / Actor / Fx / person / blob / blink / viewOf / tier),
// with a new stage() for the three hero characters. Bridge files are untouched; look-chain files
// (toon / cardshade / ink) are reused as-is.
//
// Deliberate differences from the bridge cast, per Ali's rejection of the sample look:
//  - muted work clothes only: white / navy / khaki. No saturated green uniform, no orange hi-vis, no teal.
//  - lighter outline feel: Pen.ol dropped 12 -> 7 in the draw wrapper (limb/torso ink), so characters
//    read simple like the reference instead of heavy cartoon soldiers.
//  - simple acting: proud -> worry -> shock -> relief arcs on the voice timeline, idle bob + arm motion
//    every frame (complete motion), sweat drops on shock/strain beats.
//
// Decoupled from panama/story.ts on purpose: world.ts owns ship/mule positions and passes anchor points
// in; this file only decides who stands there, what face they wear and how they move.
import * as THREE from "three";
import { Pen, bodyFront, bodySide, fxContact, fxShadow, Outfit, Expr, FrontOpts, SideOpts } from "../bridge/toon";
import { NOINK } from "../bridge/ink";
import { cardShade, blobMaterial, CARD_K } from "../bridge/cardshade";

export const FPS = 30;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => { const u = clamp01(v); return u * u * (3 - 2 * u); };

// ---------------- outfits: muted white / navy / khaki ----------------
export const CAPTAIN: Outfit = {
  jacket: "#f2eee3", pants: "#2e3a52", boots: "#3a342c", hat: "cap", cap: "#e9e3d3",
  buttons: "#c9a959", belt: "#4a4238", moustache: "#5a4632", build: "stout", skin: "#f5c9a0",
};
export const DRIVER: Outfit = {
  jacket: "#b3a284", pants: "#33405a", boots: "#3a342c", hat: "cap", cap: "#8f8268",
  buttons: "#6b5f4a", belt: "#4a4238", skin: "#c99067",
};
export const ENGINEER: Outfit = {
  jacket: "#3c4a63", pants: "#a99a7c", boots: "#3a342c", hat: "cap", cap: "#e9e3d3",
  buttons: "#c8cdd4", belt: "#4a4238", skin: "#ffe2c2",
};
/** background drivers / deck crew: same muted family, slight variation so they don't clone the heroes */
export const driverVariant = (v = 0): Outfit => ({
  ...DRIVER,
  jacket: ["#b3a284", "#a3946f", "#bfb094"][v % 3],
  cap: ["#8f8268", "#33405a", "#a99a7c"][v % 3],
  skin: ["#c99067", "#f5c9a0", "#ecd0b6"][v % 3],
});
export const crewVariant = (v = 0): Outfit => ({
  jacket: ["#e6e0d0", "#46536b", "#b3a284"][v % 3],
  pants: ["#33405a", "#a99a7c", "#2e3a52"][v % 3],
  boots: "#3a342c", hat: "cap", cap: ["#33405a", "#e9e3d3", "#8f8268"][v % 3],
  buttons: "#8a8f98", skin: ["#ecd0b6", "#c99067", "#f5c9a0"][v % 3],
});

// ---------------- canvas pool (bridge fork, unchanged) ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes (bridge fork, unchanged) ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
const ROOTS = new Set<THREE.Object3D>();

export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    } else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };
export type Stage = { places: Place[]; fx: FxPlace[] };
export type V3 = [number, number, number];

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};
export const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks + expression-swap timing ----------------
/** expression changes land 2 frames before the word onset; a blink hides the swap (bridge system) */
const LEAD = 2 / FPS;
const LID = [0.5, 1, 1, 0.5];
/** Panama voice-timeline swap moments (seconds): gust, concrete, lock-on, drift won, lift, exit, release */
const SWAPS = [18.0, 20.4, 21.0, 29.4, 45.0, 51.0, 54.0];
const lidAt = (t: number, i: number, swaps: number[] = SWAPS) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13));
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

export type Who = { i: number; o: Outfit; okey: string };
/** lighter outline than the bridge cast: ol 12 -> 7 (reference characters read simple, not heavy-inked) */
export const OUTLINE = 7;
export const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => { p.ol = OUTLINE; if (view.side) bodySide(p, who.o, s2); else bodyFront(p, who.o, f2); },
    size: [w, h, k],
  };
};

// ---------------- contact shadow (bridge fork) ----------------
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
export const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c, w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc, w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- acting arcs on the voice timeline ----------------
// Beats from workers/panama-bridge-plan.md §6 (voice 58.75s). Times are story seconds.
export type PanamaMode = "hook" | "numbers" | "drift" | "lockon" | "lift" | "exit" | "none";
type Act = { expr: Expr; look: number; wave?: number; tilt: number; headTilt: number; hop: number; sweat: boolean };

const captainAct = (t: number): Act => {
  const L = LEAD;
  if (t < 18 - L) return { expr: t < 4.5 ? "grin" : "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false }; // proud
  if (t < 20.4 - L) return { expr: "nervous", look: 1, tilt: 3, headTilt: -4, hop: 0, sweat: true }; // gust worry
  if (t < 24 - L) return { expr: "shock", look: 1, tilt: -4, headTilt: 5, hop: 0.06, sweat: true }; // steel meets concrete
  if (t < 29.4 - L) return { expr: "nervous", look: -1, tilt: 2, headTilt: -3, hop: 0, sweat: true }; // drift fight
  if (t < 45 - L) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false }; // centered
  if (t < 51 - L) return { expr: "relief_open", look: 0, tilt: 0, headTilt: -2, hop: 0.04, sweat: false }; // lift wonder
  // exit: salute = raised arm held (wave param near 0 keeps the arm up, small oscillation = motion)
  return { expr: "grin", look: 0, wave: q(0.25 * Math.sin(t * 3), 30), tilt: 0, headTilt: 0, hop: 0, sweat: false };
};
const driverAct = (t: number): Act => {
  const L = LEAD;
  if (t < 6.5) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false }; // hook grin
  if (t < 9) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.03, sweat: false }; // intro wave
  if (t < 21 - L) return { expr: "smile", look: 1, tilt: 1, headTilt: 0, hop: 0, sweat: false }; // watching numbers/gust
  if (t < 30 - L) return { expr: "pained", look: 1, tilt: 7, headTilt: -5, hop: 0, sweat: true }; // strain: lock-on + drift
  if (t < 39) return { expr: "relief", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  if (t < 42) return { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + 1), 30), tilt: 0, headTilt: 3, hop: 0.04, sweat: false }; // ants wave
  if (t < 54 - L) return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
  return { expr: "grin", look: 0, wave: q(Math.sin(t * 9), 30), tilt: 0, headTilt: 3, hop: 0.05, sweat: false }; // release wave / loop
};
const engineerAct = (t: number): Act => {
  const L = LEAD;
  // numbers beats: raised pointing arm (wave held), grin; gap beat nervous
  if (t >= 9 && t < 15) return { expr: "grin", look: 1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: 2, headTilt: 0, hop: 0, sweat: false };
  if (t >= 15 && t < 18) return { expr: "nervous", look: 1, wave: q(0.4 + 0.15 * Math.sin(t * 8), 30), tilt: 3, headTilt: -3, hop: 0, sweat: true }; // 2 FT gap
  if (t >= 45 - L && t < 51) return { expr: "grin", look: -1, wave: q(0.4 + 0.15 * Math.sin(t * 6), 30), tilt: -2, headTilt: 0, hop: 0.03, sweat: false }; // culvert point
  if (t >= 36 && t < 42) return { expr: "grin", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false }; // 50 tons pride
  return { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
};

/** simple sweat drops beside the head (reference comedy acting), looping fall */
const sweatFx = (out: Stage, x: number, y: number, z: number, t: number, sc: number, seed: number) => {
  for (let n = 0; n < 3; n++) {
    const age = ((t * 1.4 + n / 3 + hh(seed, n)) % 1);
    const side = n % 2 ? 1 : -1;
    const u = q(age, 30);
    out.fx.push({
      key: `sweat${u}`, cw: 120, ch: 160,
      draw: (p) => { p.ol = 4; p.poly([[60, 8], [92, 78], [80, 128], [40, 128], [28, 78]], "#bcd9ea", 5); },
      x: x + side * 0.42 * sc, y: y + (1.72 - 0.5 * age) * sc, z,
      w: 0.16 * sc * (1 - age * 0.4), h: 0.22 * sc * (1 - age * 0.4), rot: side * 0.5, soft: age > 0.8,
    });
  }
};

// ---------------- staging ----------------
export type PanamaAnchors = {
  /** ship bridge wing (moves with ship: drift/lift included by world) */
  captain: V3;
  /** hero mule cab side (moves with mule) */
  driver: V3;
  /** lock wall top */
  engineer: V3;
  /** extra mule drivers, small/background */
  extraDrivers?: V3[];
  /** deck crew walking spots (world moves them) */
  crew?: V3[];
  /** hero scale 1.5-1.8 per plan §2; default 1.6 */
  heroScale?: number;
};

const hero = (cam: CamInfo, out: Stage, t: number, who: Who, at: V3, act: Act, sc: number, faceDir: [number, number]) => {
  const [x, y0, z] = at;
  // complete motion: idle bob always, plus beat hop; never a frozen card
  const bob = 0.02 * sc * Math.sin(t * 2.6 + who.i) + act.hop * sc * Math.abs(Math.sin(t * 7));
  const y = y0 + bob;
  const view = viewOf(cam, x, z, faceDir[0], faceDir[1]);
  const blink = lidAt(t, who.i);
  const fo: FrontOpts = { mode: "stand", expr: act.expr, look: act.look, blink, wave: act.wave, tilt: act.tilt, headTilt: act.headTilt };
  const so: SideOpts = { mode: "stand", expr: act.expr, blink, pose: clamp01(Math.abs(act.tilt) / 8), stride: view.fs };
  out.places.push(person(cam, who, x, y, z, view, fo, so, sc));
  blob(out, x, y0, z, sc, bob > 0.05 ? 0.75 : 1);
  if (act.sweat) sweatFx(out, x, y, z, t, sc, who.i);
};

/** everything with a face in the Panama short at story time t.
 *  mode/light come from panama/story.ts shot table; anchors from panama/world.ts pose. */
export const stagePanama = (t: number, mode: PanamaMode, light: "day" | "golden", cam: CamInfo, a: PanamaAnchors): Stage => {
  const out: Stage = { places: [], fx: [] };
  LNAME = light;
  findSun(cam, SUN);
  if (mode === "none") return out;
  const sc = a.heroScale ?? 1.6;
  // captain faces the lock wall / camera side; driver faces ship; engineer faces ship
  hero(cam, out, t, { i: 11, o: CAPTAIN, okey: "captain" }, a.captain, captainAct(t), sc, [1, 0]);
  hero(cam, out, t, { i: 23, o: DRIVER, okey: "driver" }, a.driver, driverAct(t), sc, [-1, 0]);
  hero(cam, out, t, { i: 37, o: ENGINEER, okey: "engineer" }, a.engineer, engineerAct(t), sc, [-1, 0]);
  (a.extraDrivers ?? []).forEach((at, i) => {
    const act: Act = t >= 21 && t < 30
      ? { expr: "pained", look: 1, tilt: 6, headTilt: -4, hop: 0, sweat: i === 0 }
      : t >= 39 && t < 42 || t >= 54
        ? { expr: "grin", look: 0, wave: q(Math.sin(t * 9 + i * 1.7), 30), tilt: 0, headTilt: 3, hop: 0.03, sweat: false }
        : { expr: "smile", look: 0, tilt: 0, headTilt: 2, hop: 0, sweat: false };
    hero(cam, out, t, { i: 51 + i * 7, o: driverVariant(i), okey: `drv${i % 3}` }, at, act, sc * 0.92, [i % 2 ? 1 : -1, 0]);
  });
  (a.crew ?? []).forEach((at, i) => {
    const [x, y, z] = at;
    const phase = q(((t * 0.45 + hh(i, 5)) % 1), 120);
    const view = viewOf(cam, x, z, 0, -1);
    const who: Who = { i: 71 + i * 7, o: crewVariant(i), okey: `crew${i % 3}` };
    const expr: Expr = t >= 18 && t < 24 ? "nervous" : i % 2 ? "smile" : "grin";
    const fo: FrontOpts = { mode: "stroll", phase, expr, blink: lidAt(t, who.i) };
    const so: SideOpts = { mode: "march", phase, expr, stomp: 0.6, stride: 0.8 * view.fs };
    out.places.push(person(cam, who, x, y, z, view, fo, so, sc * 0.9));
    blob(out, x, y, z, sc * 0.9);
  });
  return out;
};

/** bridge-compatible alias so world fork can call stage(...) like bridge/world.ts does */
export const stage = stagePanama;
export { smooth, clamp01 };
