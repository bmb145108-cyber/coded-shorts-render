// Tsar Tank world: two Ø9 m spoked wheels, hull hung between, tiny rear
// roller on a tail frame, forest clearing, trench fantasy, workshop
// diorama. Fork-adapted from ../ddtank/world.ts: sky/light rig, clouds and
// cast-placement loop copied; sea/LCT/Sherman replaced with coded Tsar.
// Palette: muted slate/olive/khaki, sage forest, soft mud — no saturated
// green, no logo. update(id, f, camera, scene) pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, quad, V, lam, Kit } from "../bridge/build";
import { ctex, rep, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, WORKSHOP_C, WHEEL_R, ROLLER_R, SHOTS, camAt, tsarState, TsarState, V3, ShotDef,
  engineerPos, mechanicPos, officerPos, tankZ,
} from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_cone", "hedge", "lantern", "cart"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

const PAL = {
  mud: "#8a7355", mudDark: "#6e5a40", dirt: "#a68d64", sage: "#8aa578", sageDark: "#718c62",
  sagePale: "#a9ba92", slate: "#5d6a72", hull: "#626b58", hullDark: "#4e5645",
  cream: "#efe6d4", steel: "#7d858c", rust: "#9a5f4a", trunk: "#7a6753", canvas: "#b8a888",
};
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

const speckle = (key: string, base: string, dots: string[]) => ctex(key, 512, 512, (g, r) => {
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = dots[Math.floor(r() * dots.length)];
    g.globalAlpha = 0.16 + r() * 0.3;
    const s = 2 + r() * 7;
    g.beginPath(); g.ellipse(r() * 512, r() * 512, s, s * 0.6, r() * 3, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
});
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
/** drawing-board texture: tracks crossed out, giant wheel circled.
 *  sketchK redraws via two textures crossfaded by material opacity. */
const boardTex = (key: string, circled: boolean) => ctex(key, 512, 384, (g) => {
  g.fillStyle = "#efe6d4"; g.fillRect(0, 0, 512, 384);
  g.strokeStyle = "#5d6a72"; g.lineWidth = 5;
  g.strokeRect(36, 250, 150, 44); // little tracked tank sketch
  for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(56 + i * 24, 272, 10, 0, 7); g.stroke(); }
  g.strokeStyle = "#b0452f"; g.lineWidth = 9;
  g.beginPath(); g.moveTo(30, 244); g.lineTo(192, 300); g.moveTo(192, 244); g.lineTo(30, 300); g.stroke();
  g.strokeStyle = "#3c4a63"; g.lineWidth = 6;
  g.beginPath(); g.arc(340, 170, 120, 0, 7); g.stroke(); // giant wheel
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath(); g.moveTo(340, 170); g.lineTo(340 + Math.cos(a) * 120, 170 + Math.sin(a) * 120); g.stroke();
  }
  g.beginPath(); g.arc(340, 170, 18, 0, 7); g.stroke();
  g.beginPath(); g.arc(472, 292, 22, 0, 7); g.stroke(); // tiny roller
  g.beginPath(); g.moveTo(340, 170); g.lineTo(472, 292); g.stroke();
  if (circled) {
    g.strokeStyle = "#b0452f"; g.lineWidth = 10;
    g.beginPath(); g.ellipse(340, 170, 148, 148, 0, 0, 7); g.stroke();
  }
});

type Mats = Record<string, THREE.Material>;
const quadUp = (x0: number, x1: number, y: number, z0: number, z1: number, u: number, v: number) =>
  quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
const box = (b: Batch, m: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tile = 0) =>
  b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1), tile), m);
const meshBox = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
  const o = new THREE.Mesh(boxGeo(V(-w / 2, -h / 2, -d / 2), V(w / 2, h / 2, d / 2)), m);
  o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true;
  return o;
};
/** beam between two points (tail frame, spokes, ladder, wire posts) */
const beam = (m: THREE.Material, a: V3, b: V3, thick = 0.16) => {
  const va = V(...a), vb = V(...b), d = vb.clone().sub(va), len = d.length();
  const o = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, len, 8), m);
  o.position.copy(va).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  o.castShadow = true;
  return o;
};

type TsarRig = {
  g: THREE.Group; wheels: THREE.Group[]; roller: THREE.Group; tail: THREE.Group;
  hull: THREE.Group; engines: THREE.Group[]; rustPatches: THREE.Mesh[];
  cutSpoke: THREE.Mesh; mudMound: THREE.Mesh;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private hero: TsarRig;
  private workshop = new THREE.Group();
  private boardCircle: THREE.Mesh;
  private stamp: THREE.Group;
  private trench = new THREE.Group();
  private snow: THREE.Mesh;
  private smoke: THREE.Mesh[] = [];
  private mudBits: THREE.Mesh[] = [];
  private leaves: THREE.Mesh[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    void kit; // coded scenery; kit kept for Tsar.tsx parity / future props
    const R = this.root, M: Mats = {};
    // ---- sky + light rig (ddtank copy) ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#8a7a5c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }

    // ---- materials (muted warm) ----
    M.grass = lam("tsarGrass", () => ({ map: rep(speckle("tsarGrassTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 46, 46) }));
    M.mud = lam("tsarMud", () => ({ map: rep(speckle("tsarMudTex", PAL.mud, ["#755e42", "#9c8461", "#5f4c34"]), 24, 24) }));
    M.mudDark = lam("tsarMudDark", () => ({ color: PAL.mudDark }));
    M.dirt = lam("tsarDirt", () => ({ map: rep(speckle("tsarDirtTex", PAL.dirt, ["#8f7550", "#bfa87e"]), 18, 18) }));
    M.sage = lam("tsarSage", () => ({ color: PAL.sage }));
    M.sageDark = lam("tsarSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("tsarSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("tsarTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("tsarSlate", () => ({ color: PAL.slate }));
    M.hull = lam("tsarHull", () => ({ color: PAL.hull }));
    M.hullDark = lam("tsarHullDark", () => ({ color: PAL.hullDark }));
    M.cream = lam("tsarCream", () => ({ color: PAL.cream }));
    M.canvas = lam("tsarCanvas", () => ({ color: PAL.canvas }));
    M.rust = lam("tsarRust", () => ({ color: PAL.rust, transparent: true, opacity: 0 }));
    M.red = lam("tsarRed", () => ({ color: "#b0452f" }));
    M.snow = lam("tsarSnow", () => ({ color: "#eef1ee", transparent: true, opacity: 0 }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.smoke = lam("tsarSmoke", () => ({ color: "#c9c4bb", transparent: true, opacity: 0.55 }));
    M.leaf = lam("tsarLeaf", () => ({ color: "#c08a4e", transparent: true, opacity: 0.9, side: THREE.DoubleSide }));

    // ---- forest clearing: grass, mud test track, tree ring, hills ----
    const b = new Batch();
    b.add(quadUp(-300, 300, -0.05, -300, 300, 40, 40), M.grass);
    box(b, M.mud, -13, -0.35, -46, 13, 0.02, 30, 10); // soft test ground
    box(b, M.dirt, -8.5, 0.0, -46, -3.5, 0.06, 30, 6); // wheel ruts (visual)
    box(b, M.dirt, 3.5, 0.0, -46, 8.5, 0.06, 30, 6);
    for (let i = 0; i < 10; i++) { // distant soft hills
      const x = -260 + hh(i, 1) * 520, z = -190 - hh(i, 2) * 90, r = 55 + hh(i, 3) * 60;
      b.add(new THREE.SphereGeometry(r, 18, 12), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.74, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    for (let i = 0; i < 130; i++) { // pine-ish forest ring round the clearing
      const a = hh(i, 4) * Math.PI * 2, d = 42 + hh(i, 5) * 85;
      const x = Math.cos(a) * d, z = Math.sin(a) * d - 6;
      if (Math.abs(x) < 24 && z > -50 && z < 34) continue; // keep clearing open
      const h = 7 + hh(i, 6) * 7, r = 2.4 + hh(i, 7) * 2.0;
      b.add(new THREE.CylinderGeometry(0.26, 0.42, h * 0.5, 8), M.trunk,
        new THREE.Matrix4().makeTranslation(x, h * 0.25, z));
      const mats = [M.sageDark, M.sage, M.sagePale];
      for (let k = 0; k < 3; k++) {
        const c = new THREE.ConeGeometry(r * (1 - k * 0.26), h * 0.42, 10);
        b.add(c, mats[(i + k) % 3], new THREE.Matrix4().makeTranslation(x, h * 0.42 + k * h * 0.24, z));
      }
    }
    // scattered rocks + stumps in the clearing
    for (let i = 0; i < 26; i++) {
      const x = (hh(i, 8) - 0.5) * 90, z = -40 + hh(i, 9) * 75;
      if (Math.abs(x) < 15 && z > -34 && z < 24) continue;
      b.add(new THREE.SphereGeometry(0.5 + hh(i, 10) * 0.9, 9, 7), M.slate,
        new THREE.Matrix4().compose(V(x, 0.15, z), new THREE.Quaternion(), V(1, 0.6, 1)));
    }
    b.build(R);
    // snow blanket for the time-lapse (opacity by rustK season cycle)
    this.snow = new THREE.Mesh(quadUp(-90, 90, 0.09, -90, 70, 1, 1), M.snow);
    this.snow.receiveShadow = true;
    R.add(this.snow);

    // ---- trench + barbed wire (fantasy beat, z=-20) ----
    this.buildTrench(M);
    R.add(this.trench);
    // ---- hero tank ----
    this.hero = this.buildTsar(M);
    R.add(this.hero.g);
    // ---- workshop diorama (+x) ----
    const ws = this.buildWorkshop(M);
    this.boardCircle = ws.board; this.stamp = ws.stamp;
    R.add(this.workshop);
    // ---- particles: engine smoke, churned mud, falling leaves ----
    for (let i = 0; i < 30; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.32, 9, 7), M.smoke);
      this.smoke.push(s); R.add(s);
    }
    for (let i = 0; i < 40; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.13 + hh(i, 3) * 0.16, 7, 6), M.mudDark);
      this.mudBits.push(s); R.add(s);
    }
    for (let i = 0; i < 36; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), M.leaf);
      this.leaves.push(s); R.add(s);
    }
  }

  /** coded Tsar Tank. Local frame: bow -z, wheel centres (±6, 4.5, 0),
   *  hull hung between at y≈4.2-6.8, tail frame aft to roller z=+10. */
  private buildTsar(M: Mats): TsarRig {
    const g = new THREE.Group();
    const wheels: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(s * 6, WHEEL_R, 0);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R - 0.22, 0.30, 10, 44), M.iron);
      rim.rotation.y = Math.PI / 2; rim.castShadow = true; w.add(rim);
      const rim2 = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R - 1.15, 0.13, 8, 36), M.steel);
      rim2.rotation.y = Math.PI / 2; rim2.castShadow = true; w.add(rim2);
      for (let i = 0; i < 12; i++) { // spokes hub -> rim
        const a = (i / 12) * Math.PI * 2;
        w.add(beam(M.steel, [0, 0, 0], [0, Math.cos(a) * (WHEEL_R - 0.3), Math.sin(a) * (WHEEL_R - 0.3)], 0.11));
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.9, 14), M.hullDark);
      hub.rotation.z = Math.PI / 2; hub.castShadow = true; w.add(hub);
      g.add(w); wheels.push(w);
      // axle arm from hull to hub
      g.add(beam(M.hullDark, [s * 2.6, 5.6, 0], [s * 6, WHEEL_R, 0], 0.24));
      g.add(beam(M.hullDark, [s * 2.6, 4.3, 1.6], [s * 6, WHEEL_R, 0], 0.16));
    }
    // hull: T-shape armoured body between the wheels
    const hull = new THREE.Group(); g.add(hull);
    hull.add(meshBox(M.hull, 5.6, 2.5, 7.6, 0, 5.45, 0.4)); // main body
    hull.add(meshBox(M.hullDark, 6.1, 0.5, 8.1, 0, 6.85, 0.4)); // deck lip
    hull.add(meshBox(M.hull, 4.4, 1.7, 2.2, 0, 4.9, -4.2)); // bow nose
    for (const s of [-1, 1]) { // side sponsons (gun houses, no guns fitted)
      hull.add(meshBox(M.hullDark, 1.7, 1.9, 3.4, s * 3.55, 5.2, -0.6));
      hull.add(meshBox(M.slate, 0.24, 0.8, 1.1, s * 4.45, 5.5, -0.6)); // blanked port
    }
    // turret cabin on top + vision slits
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 1.5, 12), M.hull);
    cab.position.set(0, 7.85, -1.2); cab.castShadow = true; hull.add(cab);
    hull.add(meshBox(M.slate, 1.7, 0.34, 0.2, 0, 8.15, -2.52));
    hull.add(meshBox(M.hullDark, 2.9, 0.28, 2.9, 0, 8.72, -1.2)); // cabin roof
    // twin Maybach engines aft, exposed, with exhaust stacks
    const engines: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * 1.55, 6.1, 3.1); hull.add(e);
      e.add(meshBox(M.slate, 1.9, 1.5, 2.6, 0, 0, 0));
      for (let i = 0; i < 4; i++) e.add(meshBox(M.iron, 1.98, 0.16, 0.3, 0, -0.5 + i * 0.34, -0.9 + i * 0.05));
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 1.5, 10), M.iron);
      stack.position.set(s * 0.55, 1.35, 0.8); stack.castShadow = true; e.add(stack);
      engines.push(e);
    }
    // rust patches (opacity = rustK): hull sides, wheel rims, cabin
    const rustPatches: THREE.Mesh[] = [];
    for (let i = 0; i < 16; i++) {
      const p = meshBox(M.rust, 0.7 + hh(i, 2) * 1.6, 0.5 + hh(i, 3) * 1.1, 0.08,
        (hh(i, 4) - 0.5) * 5.2, 4.6 + hh(i, 5) * 2.6, i % 2 ? 4.25 : -3.45);
      p.castShadow = false; hull.add(p); rustPatches.push(p);
    }
    // tail frame: long beams from hull aft/down to the tiny roller
    const tail = new THREE.Group(); g.add(tail);
    for (const s of [-1, 1]) {
      tail.add(beam(M.hullDark, [s * 2.2, 5.4, 3.6], [s * 0.85, ROLLER_R + 0.25, 10], 0.2));
      tail.add(beam(M.steel, [s * 2.2, 4.4, 3.6], [s * 0.85, ROLLER_R + 0.25, 10], 0.12));
    }
    tail.add(beam(M.steel, [-2.2, 5.0, 6.6], [2.2, 5.0, 6.6], 0.1)); // cross brace
    // the tiny rear roller itself (steering) — sinks in pose
    const roller = new THREE.Group(); roller.position.set(0, ROLLER_R, 10); g.add(roller);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(ROLLER_R, ROLLER_R, 1.7, 18), M.iron);
    drum.rotation.z = Math.PI / 2; drum.castShadow = true; roller.add(drum);
    for (const s of [-1, 1]) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(ROLLER_R + 0.16, ROLLER_R + 0.16, 0.14, 18), M.steel);
      flange.rotation.z = Math.PI / 2; flange.position.x = s * 0.9; flange.castShadow = true; roller.add(flange);
    }
    // mud mound that heaves up round the buried roller (scale = sinkK)
    const mudMound = new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 10), M.mudDark);
    mudMound.scale.set(1.25, 0.32, 1.1); mudMound.position.set(0, 0.02, 10);
    mudMound.castShadow = true; mudMound.receiveShadow = true; g.add(mudMound);
    // cut spoke for the scrap beat: separate mesh, falls when scrapK -> 1
    const cutSpoke = beam(M.steel, [0, 0, 0], [0, WHEEL_R - 0.5, 0], 0.13);
    cutSpoke.position.set(6.45, WHEEL_R, 0);
    g.add(cutSpoke);
    return { g, wheels, roller, tail, hull, engines, rustPatches, cutSpoke, mudMound };
  }

  private buildTrench(M: Mats) {
    const g = this.trench;
    g.position.set(0, 0, -20);
    // trench cut across the track + parapet mounds
    g.add(meshBox(M.mudDark, 34, 1.7, 3.6, 0, -0.85, 0));
    g.add(meshBox(M.mud, 34, 0.9, 2.2, 0, 0.3, -3.1));
    g.add(meshBox(M.mud, 34, 0.9, 2.2, 0, 0.3, 3.1));
    for (let i = 0; i < 12; i++) // sandbag-ish lumps on parapets
      g.add(meshBox(M.canvas, 1.5, 0.55, 0.9, -15 + i * 2.75, 0.95, i % 2 ? -3.1 : 3.1));
    // barbed wire: posts + sagging strands (torus knots read as coils)
    for (let i = 0; i < 9; i++) {
      const x = -16 + i * 4;
      g.add(beam(M.trunk, [x, 0, 6.5], [x + (hh(i, 2) - 0.5) * 0.6, 1.5, 6.5], 0.09));
      if (i < 8) for (const y of [0.55, 1.05, 1.45])
        g.add(beam(M.iron, [x, y, 6.5], [x + 4, y - 0.14, 6.5], 0.025));
    }
    for (let i = 0; i < 7; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 20), M.iron);
      coil.position.set(-13 + i * 4.3, 0.62, 7.6); coil.castShadow = true; g.add(coil);
    }
  }

  private buildWorkshop(M: Mats): { board: THREE.Mesh; stamp: THREE.Group } {
    const [cx, , cz] = WORKSHOP_C, g = this.workshop;
    g.position.set(cx, 0, cz);
    g.add(meshBox(M.dirt, 30, 0.8, 26, 0, 0, 0)); // yard slab, top y=0.4
    g.add(meshBox(M.grass, 80, 0.5, 70, 0, -0.5, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      g.add(meshBox(M.trunk, 0.4, 7.5, 0.4, sx * 8, 4.1, sz * 6));
    const roof = meshBox(M.rust, 18, 0.35, 14.5, 0, 8.1, 0); roof.rotation.z = 0.06;
    (roof.material as THREE.Material) = lam("tsarRoof", () => ({ color: "#9a5f4a" }));
    g.add(roof);
    g.add(meshBox(M.cream, 17, 7.5, 0.4, 0, 4.1, 6.2));
    // drawing board on easel, engineer stands before it
    const boardG = new THREE.Group(); boardG.position.set(-0.5, 0.4, 0.5); boardG.rotation.y = 0.28; g.add(boardG);
    for (const s of [-1, 1]) boardG.add(beam(M.trunk, [s * 1.9, 0, 0.5], [s * 1.55, 4.6, -0.2], 0.11));
    boardG.add(beam(M.trunk, [0, 0, 1.6], [0, 4.4, -0.2], 0.11));
    const boardBase = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.45),
      lam("tsarBoard", () => ({ map: boardTex("tsarBoardTex", false) })));
    boardBase.position.set(0, 3.0, 0.02); boardBase.rotation.y = Math.PI; boardG.add(boardBase);
    const boardCircle = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.45),
      new THREE.MeshLambertMaterial({ map: boardTex("tsarBoardTexC", true), transparent: true, opacity: 0 }));
    boardCircle.position.set(0, 3.0, -0.02); boardCircle.rotation.y = Math.PI; boardG.add(boardCircle);
    boardG.add(meshBox(M.trunk, 5.0, 3.85, 0.18, 0, 3.0, 0.16)); // board back
    // cancellation stamp: red block + handle, slams onto the board
    const stamp = new THREE.Group();
    stamp.add(meshBox(M.red, 2.6, 0.5, 0.9, 0, 0, 0));
    stamp.add(meshBox(M.trunk, 0.5, 1.1, 0.5, 0, 0.8, 0));
    stamp.position.set(cx - 0.5, 6.5, cz - 1.2);
    stamp.rotation.set(0.2, 0.28, -0.12);
    this.root.add(stamp);
    // crates, barrels, a ladder (scale prop for the wheel climb beat)
    for (let i = 0; i < 7; i++)
      g.add(meshBox(i % 2 ? M.canvas : M.trunk, 1.5, 1.2, 1.5, -6.5 + (i % 4) * 1.9, 1.0 + Math.floor(i / 4) * 1.25, 4.6));
    for (let i = 0; i < 3; i++) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.4, 12), M.slate);
      barrel.position.set(6.2 + i * 1.3, 1.1, 4.4); barrel.castShadow = true; g.add(barrel);
    }
    return { board: boardCircle, stamp };
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(L.az), el = THREE.MathUtils.degToRad(L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], st = tsarState(id, t), tau = st.tau, L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    // grey mood while stuck / cancelled: dim sun + closer fog
    const grey = (tau >= 39 && tau < 51) ? 0.62 : 1;
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI * (0.78 + 0.22 * grey);
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI * grey * (1 + st.dream * 0.12);
    let Rr = THREE.MathUtils.clamp(dist * 1.2 + 8, 14, 120);
    if (s.light === "golden") Rr = Math.max(Rr, 38);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear * grey; this.fog.far = L.fogFar * (0.6 + 0.4 * grey);
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      m.position.x += Math.sin(t * 0.02 + i) * 0.01; // slow drift, complete motion
      mat.map = this.cloudMaps[s.light][i % 4];
    }

    this.poseTsar(id, t, st);
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const z = tankZ(tau);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      engineer: engineerPos(tau), mechanic: mechanicPos(tau),
      officers: [officerPos(0), officerPos(1), officerPos(2)],
      crew: [[8.6, 0, z - 3.4], [9.4, 0, z + 1.8]] as V3[],
      heroScale: 1.15,
    });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of stg.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 4.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of stg.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }

  private poseTsar(id: number, t: number, st: TsarState) {
    const tau = st.tau, rig = this.hero, z = tankZ(tau);
    const workshop = id === 4 || id === 17;
    this.workshop.visible = workshop;
    this.stamp.visible = id === 17;
    this.trench.visible = !workshop && tau >= 12 && tau < 24;
    rig.g.visible = !workshop;
    // hull shudder + slight nose-up pitch as the tail drags her down
    const sh = st.shudder;
    rig.g.position.set(Math.sin(t * 31) * 0.03 * sh, Math.sin(t * 37) * 0.025 * sh, z);
    rig.g.rotation.set(-0.028 * st.sink + Math.sin(t * 29) * 0.004 * sh, 0, Math.sin(t * 33) * 0.004 * sh);
    for (const w of rig.wheels) w.rotation.x = st.spin;
    // roller buries itself; tail frame flexes down with it
    rig.roller.position.y = ROLLER_R - st.sink * 0.95;
    rig.roller.rotation.x = st.spin * (WHEEL_R / ROLLER_R) * (1 - st.sink * 0.85);
    rig.tail.rotation.x = st.sink * 0.055;
    rig.tail.position.y = -st.sink * 0.35;
    const mound = 0.25 + st.sink * 1.15;
    rig.mudMound.scale.set(1.25 * mound, 0.32 * mound + st.sink * 0.35, 1.1 * mound);
    rig.mudMound.visible = st.sink > 0.04;
    // engines shake with strain
    rig.engines.forEach((e, i) => {
      e.position.y = 6.1 + Math.sin(t * (24 + i * 3)) * 0.035 * (0.3 + st.engine);
      e.rotation.z = Math.sin(t * 27 + i * 2) * 0.012 * st.engine;
    });
    // rust fades in; snow blanket cycles through the time-lapse seasons
    for (const p of rig.rustPatches) (p.material as THREE.MeshLambertMaterial).opacity = st.rust * 0.85;
    const season = tau >= 51 && tau < 57 ? (0.5 + 0.5 * Math.sin((tau - 51) * 2.4)) * st.rust : 0;
    (this.snow.material as THREE.MeshLambertMaterial).opacity = season * 0.75;
    this.snow.visible = season > 0.03;
    // scrap: cut spoke topples off the right wheel and lands in the mud
    const sk = st.scrap;
    rig.cutSpoke.visible = tau >= 54;
    rig.cutSpoke.rotation.z = -sk * 1.35;
    rig.cutSpoke.position.set(6.45 + sk * 2.6, WHEEL_R - sk * sk * (WHEEL_R - 0.4), sk * 1.2);
    // workshop board: red circle appears as he sketches; stamp slams down
    (this.boardCircle.material as THREE.MeshLambertMaterial).opacity = st.sketch;
    const slam = st.stamp;
    this.stamp.position.set(WORKSHOP_C[0] - 0.5, 6.5 - slam * slam * 2.9, WORKSHOP_C[2] - 1.2 + slam * 0.55);
    this.stamp.rotation.set(0.2 - slam * 0.2, 0.28, -0.12 + slam * 0.12);
    // engine smoke: puffs from both stacks, thicker under strain
    this.smoke.forEach((s, i) => {
      const age = (t * (0.35 + st.engine * 0.5) + hh(i, 7)) % 1;
      const side = i % 2 ? 1 : -1;
      s.visible = !workshop && st.engine > 0.06;
      s.position.set(
        side * 2.1 + Math.sin(t * 2 + i) * 0.4 * age - age * 2.2,
        7.6 + age * (3.5 + st.engine * 3),
        z + 3.9 + age * 1.6,
      );
      const sc = (0.5 + age * 2.4) * (0.4 + st.engine * 0.8);
      s.scale.setScalar(Math.max(0.01, sc));
    });
    // churned mud flying off the spinning wheels while stuck
    this.mudBits.forEach((s, i) => {
      const age = (t * 1.6 + hh(i, 11)) % 1;
      const side = i % 2 ? 1 : -1;
      s.visible = !workshop && st.shudder > 0.15;
      s.position.set(
        side * 6 + (hh(i, 12) - 0.5) * 1.6,
        0.4 + age * (2.6 + hh(i, 13) * 2.2) - age * age * 3.4,
        z + 3.4 + age * 6.5,
      );
      s.scale.setScalar(0.7 + age * 0.6);
    });
    // falling leaves: gentle always (complete motion), heavy in time-lapse
    this.leaves.forEach((s, i) => {
      const age = (t * 0.14 + hh(i, 15)) % 1;
      s.visible = !workshop;
      s.position.set(
        (hh(i, 16) - 0.5) * 46 + Math.sin(t * 1.3 + i * 2.1) * 1.6,
        9.5 - age * 9.3,
        z - 16 + hh(i, 17) * 38,
      );
      s.rotation.set(t * (1 + hh(i, 18)) + i, t * 0.8 + i * 2, 0);
      const sc = tau >= 51 && tau < 57 ? 1.5 : 0.85;
      s.scale.setScalar(sc);
    });
  }
}
