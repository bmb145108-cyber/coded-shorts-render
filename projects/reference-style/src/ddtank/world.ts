// DD Swimming Tank world: Sherman + canvas flotation screen, LCT, sea,
// Normandy shore, workshop + displacement cross-section dioramas.
// Fork-adapted from ../panama/world.ts: sky/light rig, water shader, clouds
// and cast-placement loop copied; lock/ship/mules replaced with coded tank.
// Palette: muted warm sand, soft sage, slate, khaki canvas — no saturated
// green, no logo. update(id, f, camera, scene) is a pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, quad, tri, V, lam, Kit } from "../bridge/build";
import { ctex, rep, waterNear, waterFar, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, LFB, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHORE_Z, WORKSHOP_C, XRAY_C, SHOTS, camAt, ddState, DDState, V3, ShotDef,
  commanderPos, driverPos, engineerPos, tankPos,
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
  sand: "#d9c49a", sandWet: "#bfa87e", sage: "#8aa578", sageDark: "#718c62", sagePale: "#a9ba92",
  slate: "#5d6a72", hull: "#5c6650", hullDark: "#48523f", canvas: "#b8a888", canvasDark: "#9c8c6c",
  cream: "#efe6d4", steel: "#7d858c", rust: "#9a5f4a", trunk: "#7a6753", lct: "#66707a",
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
const canvasTex = () => ctex("ddCanvas", 512, 512, (g, r) => {
  g.fillStyle = PAL.canvas; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = i % 2 ? "rgba(120,104,76,0.20)" : "rgba(232,220,192,0.20)";
    g.fillRect(r() * 512, r() * 512, 5, 2);
  }
  g.strokeStyle = "rgba(96,82,58,0.55)"; g.lineWidth = 5;
  for (let x = 64; x < 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  g.lineWidth = 10; g.strokeRect(5, 5, 502, 502);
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

type TankRig = {
  g: THREE.Group; turret: THREE.Group; screen: THREE.Group; screenWalls: THREE.Mesh[];
  tube: THREE.Group; props: THREE.Group[]; wheels: THREE.Mesh[]; wake: THREE.Mesh;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private WU: Record<string, THREE.IUniform>;
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private hero: TankRig;
  private utahTanks: TankRig[] = [];
  private omahaTanks: TankRig[] = [];
  private workshopTank: TankRig;
  private lct = new THREE.Group();
  private ramp: THREE.Group;
  private water: THREE.Mesh;
  private foamRing: THREE.Mesh;
  private bubbles: THREE.Mesh[] = [];
  private workshop = new THREE.Group();
  private xray = new THREE.Group();
  private xrayAir: THREE.Mesh;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    void kit; // coded scenery; kit kept for DDTank.tsx parity / future props
    const R = this.root, M: Mats = {};
    // ---- sky + light rig (Panama copy) ----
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
    M.sand = lam("ddSand", () => ({ map: rep(speckle("ddSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 30, 30) }));
    M.sandWet = lam("ddSandWet", () => ({ map: rep(speckle("ddSandWetTex", PAL.sandWet, ["#a98f62", "#cbb489"]), 20, 20) }));
    M.sageGround = lam("ddSage", () => ({ map: rep(speckle("ddSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sage = lam("ddSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("ddSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("ddSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("ddTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("ddSlate", () => ({ color: PAL.slate }));
    M.hull = lam("ddHull", () => ({ color: PAL.hull }));
    M.hullDark = lam("ddHullDark", () => ({ color: PAL.hullDark }));
    M.canvas = lam("ddCanvasMat", () => ({ map: canvasTex(), side: THREE.DoubleSide }));
    M.canvasDark = lam("ddCanvasDark", () => ({ color: PAL.canvasDark, side: THREE.DoubleSide }));
    M.cream = lam("ddCream", () => ({ color: PAL.cream }));
    M.rust = lam("ddRust", () => ({ color: PAL.rust }));
    M.lct = lam("ddLct", () => ({ color: PAL.lct }));
    M.lctDark = lam("ddLctDark", () => ({ color: "#525c66" }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.foam = lam("ddFoam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.8 }));
    M.airGlow = new THREE.MeshBasicMaterial({ color: "#ffe9b0", transparent: true, opacity: 0.45, depthWrite: false });

    // ---- shore: wet sand shelf, dry beach, bluff, hedgehogs, trees ----
    const b = new Batch();
    b.add(quadUp(-260, 260, -1.6, SHORE_Z + 6, 240, 40, 40), M.sandWet); // seabed
    // beach slope as stacked shelves (stylised, readable)
    for (let i = 0; i < 6; i++) {
      const z0 = SHORE_Z - i * 5, y = -0.4 + i * 0.55;
      box(b, i < 2 ? M.sandWet : M.sand, -260, y - 1.2, z0 - 5, 260, y, z0, 8);
    }
    box(b, M.sageGround, -260, 2.6, -240, 260, 3.4, SHORE_Z - 30, 20); // bluff top
    for (let i = 0; i < 12; i++) { // soft hills behind the bluff
      const x = -220 + hh(i, 1) * 440, z = -150 - hh(i, 2) * 90, r = 45 + hh(i, 3) * 55;
      const hill = new THREE.SphereGeometry(r, 18, 12);
      b.add(hill, i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, 3 - r * 0.72, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    for (let i = 0; i < 70; i++) { // round muted trees on the bluff
      const x = -200 + hh(i, 4) * 400, z = -92 - hh(i, 5) * 90;
      const h = 5.5 + hh(i, 6) * 5, r = 2.2 + hh(i, 7) * 1.9;
      const trunk = new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 8);
      b.add(trunk, M.trunk, new THREE.Matrix4().makeTranslation(x, 3.4 + h * 0.27, z));
      const mats = [M.sage, M.sageDark, M.sagePale];
      for (let k = 0; k < 3; k++) {
        const c = new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10);
        b.add(c, mats[(i + k) % 3], new THREE.Matrix4().compose(
          V(x + (hh(i, 8 + k) - 0.5) * r, 3.4 + h * 0.55 + k * r * 0.62, z + (hh(i, 11 + k) - 0.5) * r),
          new THREE.Quaternion(), V(1, 0.82, 1)));
      }
    }
    // Czech hedgehog beach obstacles, sparse
    for (let i = 0; i < 14; i++) {
      const x = -70 + i * 10.5 + (hh(i, 14) - 0.5) * 4, z = SHORE_Z - 4 - hh(i, 15) * 12, y = 0.1 + hh(i, 16) * 0.8;
      for (const [rx, rz] of [[0.7, 0], [-0.7, 0], [0, 0.7]] as const) {
        const beam = new THREE.BoxGeometry(0.28, 3.2, 0.28);
        b.add(beam, M.iron, new THREE.Matrix4().compose(V(x, y + 0.9, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, hh(i, 17) * 3, rz)), V(1, 1, 1)));
      }
    }
    b.build(R);

    // ---- water (Panama shader) ----
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 },
    };
    const waterM = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.94 });
    waterM.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.WU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", WATER_DECL)
        .replace("#include <map_fragment>", WATER_COL)
        .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
    };
    waterM.customProgramCacheKey = () => "ddWater1";
    this.water = new THREE.Mesh(quadUp(-280, 280, 0, -90, 260, 1, 1), waterM);
    this.water.receiveShadow = true;
    R.add(this.water);
    // foam ring hugging the hero screen + propeller bubbles
    this.foamRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 4.4, 28), M.foam);
    this.foamRing.rotation.x = -Math.PI / 2; this.foamRing.position.y = 0.07;
    R.add(this.foamRing);
    const bubM = lam("ddBubble", () => ({ color: "#eef4f2", transparent: true, opacity: 0.75 }));
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.09 + hh(i, 3) * 0.14, 8, 6), bubM);
      this.bubbles.push(s); R.add(s);
    }

    // ---- LCT landing craft astern ----
    this.ramp = this.buildLCT(M);
    R.add(this.lct);
    // ---- tanks ----
    this.hero = this.buildTank(M); R.add(this.hero.g);
    for (let i = 0; i < 5; i++) { const t = this.buildTank(M); this.utahTanks.push(t); R.add(t.g); }
    for (let i = 0; i < 5; i++) { const t = this.buildTank(M); this.omahaTanks.push(t); R.add(t.g); }
    // ---- workshop diorama (+x): platform, crates, spare screen tank ----
    this.workshopTank = this.buildTank(M);
    this.buildWorkshop(M);
    R.add(this.workshop);
    // ---- x-ray cross-section diorama (-x) ----
    this.xrayAir = this.buildXray(M);
    R.add(this.xray);
  }

  /** coded Sherman: hull, tracks + wheels, turret + barrel, canvas screen
   *  (4 walls + air tube rim + struts), twin rear propellers, wake quad.
   *  Local frame: bow toward -z, hull base y=0, turret top ~y=2.9. */
  private buildTank(M: Mats): TankRig {
    const g = new THREE.Group();
    g.add(meshBox(M.hull, 2.7, 1.05, 5.9, 0, 1.15, 0)); // hull
    const glacis = new Batch();
    glacis.add(quad(V(-1.35, 0.7, -2.95), V(1.35, 0.7, -2.95), V(1.35, 1.68, -2.2), V(-1.35, 1.68, -2.2), 1, 1), M.hull);
    glacis.add(quad(V(-1.35, 1.68, -2.2), V(1.35, 1.68, -2.2), V(1.35, 1.68, 2.95), V(-1.35, 1.68, 2.95), 1, 1), M.hullDark);
    glacis.build(g);
    const wheels: THREE.Mesh[] = [];
    for (const s of [-1, 1]) {
      g.add(meshBox(M.iron, 0.62, 1.15, 6.1, s * 1.42, 0.62, 0)); // track run
      for (let i = 0; i < 5; i++) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.66, 14), M.hullDark);
        w.rotation.z = Math.PI / 2; w.position.set(s * 1.42, 0.46, -2.3 + i * 1.15);
        w.castShadow = true; g.add(w); wheels.push(w);
      }
      g.add(meshBox(M.hullDark, 0.7, 0.14, 6.2, s * 1.42, 1.26, 0)); // track guard
    }
    // turret + barrel + hatch ring
    const turret = new THREE.Group(); turret.position.set(0, 1.68, 0.35); g.add(turret);
    const tur = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.18, 0.95, 14), M.hull);
    tur.position.y = 0.48; tur.castShadow = true; turret.add(tur);
    turret.add(meshBox(M.hullDark, 0.9, 0.55, 1.1, 0, 0.55, -1.0)); // mantlet
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.4, 10), M.iron);
    barrel.rotation.x = Math.PI / 2 - 0.03; barrel.position.set(0, 0.62, -2.9); barrel.castShadow = true; turret.add(barrel);
    const hatch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.09, 8, 16), M.hullDark);
    hatch.rotation.x = Math.PI / 2; hatch.position.set(0.4, 0.98, 0.25); turret.add(hatch);
    turret.add(meshBox(M.hullDark, 0.7, 0.5, 0.9, 0, 0.5, 1.15)); // rear bustle
    // canvas screen: walls pivot at hull deck, scale-y by screenK in pose
    const screen = new THREE.Group(); screen.position.y = 0.55; g.add(screen);
    const walls: THREE.Mesh[] = [];
    const wallDefs: [number, number, number, number, number][] = [
      // w, h, d, x, z  (front, back, left, right)
      [3.9, 2.5, 0.09, 0, -3.25], [3.9, 2.5, 0.09, 0, 3.25],
      [0.09, 2.5, 6.6, -1.95, 0], [0.09, 2.5, 6.6, 1.95, 0],
    ];
    for (const [w, h, d, x, z] of wallDefs) {
      const wall = meshBox(M.canvas, w, h, d, x, h / 2, z);
      screen.add(wall); walls.push(wall);
    }
    // steel hoops / struts at corners
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const strut = meshBox(M.steel, 0.09, 2.5, 0.09, sx * 1.9, 1.25, sz * 3.2);
      screen.add(strut); walls.push(strut);
    }
    // inflatable air tube rim around the top edge (scale pulse = airK)
    const tube = new THREE.Group(); screen.add(tube);
    for (const [w, d, x, z] of [[4.05, 0.34, 0, -3.25], [4.05, 0.34, 0, 3.25], [0.34, 6.7, -1.95, 0], [0.34, 6.7, 1.95, 0]] as const) {
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, Math.max(w, d) - 0.3, 4, 10), M.canvasDark);
      seg.rotation.z = w > d ? Math.PI / 2 : 0;
      if (d > w) seg.rotation.x = Math.PI / 2;
      seg.position.set(x, 2.52, z); seg.castShadow = true; tube.add(seg);
    }
    // twin propellers astern on struts
    const props: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const pg = new THREE.Group(); pg.position.set(s * 0.85, 0.55, 3.35); g.add(pg);
      g.add(meshBox(M.steel, 0.12, 0.12, 0.8, s * 0.85, 0.9, 3.0));
      for (let i = 0; i < 3; i++) {
        const blade = meshBox(M.iron, 0.16, 0.95, 0.06, 0, 0.42, 0);
        const holder = new THREE.Group(); holder.rotation.z = (i / 3) * Math.PI * 2;
        holder.add(blade); pg.add(holder);
      }
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), M.steel);
      pg.add(hub); props.push(pg);
    }
    // wake foam quad trailing astern
    const wake = new THREE.Mesh(quad(V(-2.1, 0, 3.4), V(2.1, 0, 3.4), V(3.4, 0, 11), V(-3.4, 0, 11), 1, 1), M.foam);
    wake.position.y = -0.35; g.add(wake);
    return { g, turret, screen, screenWalls: walls, tube, props, wheels, wake };
  }

  private buildLCT(M: Mats): THREE.Group {
    const g = this.lct;
    g.position.set(0, 0, 44);
    g.add(meshBox(M.lctDark, 13, 1.6, 30, 0, 0.4, 4)); // hull base, deck ~y=1.2
    for (const s of [-1, 1]) {
      g.add(meshBox(M.lct, 0.7, 4.6, 30, s * 6.2, 2.6, 4)); // side walls
      g.add(meshBox(M.rust, 0.76, 0.7, 30, s * 6.2, 0.9, 4)); // rust waterline
    }
    g.add(meshBox(M.lct, 13, 4.6, 0.7, 0, 2.6, 18.8)); // stern wall
    g.add(meshBox(M.cream, 4.5, 3.2, 4, -3.6, 6.4, 15.5)); // wheelhouse
    g.add(meshBox(M.slate, 4.7, 1.0, 4.2, -3.6, 7.4, 15.5));
    g.add(meshBox(M.iron, 0.16, 6, 0.16, 4.8, 7.5, 16.5)); // mast
    for (let i = 0; i < 6; i++) // deck crates
      g.add(meshBox(i % 2 ? M.canvasDark : M.trunk, 1.4, 1.1, 1.4, -4.6 + (i % 3) * 1.7, 1.85, 9 + Math.floor(i / 3) * 2));
    // bow ramp, hinged at deck front, lowers into the sea
    const ramp = new THREE.Group(); ramp.position.set(0, 1.25, -10.8); g.add(ramp);
    const plate = meshBox(M.lct, 11.6, 0.35, 9.5, 0, 0, -4.75);
    ramp.add(plate);
    for (let i = 0; i < 5; i++) ramp.add(meshBox(M.lctDark, 11.6, 0.16, 0.5, 0, 0.24, -1.2 - i * 1.9));
    return ramp;
  }

  private buildWorkshop(M: Mats) {
    const [cx, , cz] = WORKSHOP_C, g = this.workshop;
    g.position.set(cx, 0, cz);
    g.add(meshBox(M.sand, 34, 0.8, 30, 0, 0, 0)); // yard slab, top y=0.4
    g.add(meshBox(M.sageGround, 90, 0.5, 80, 0, -0.5, 0));
    // open shed: posts + roof, back wall
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      g.add(meshBox(M.trunk, 0.4, 7, 0.4, sx * 9, 3.9, sz * 7));
    const roof = meshBox(M.rust, 20, 0.35, 16.5, 0, 7.6, 0); roof.rotation.z = 0.06; g.add(roof);
    g.add(meshBox(M.cream, 19, 7, 0.4, 0, 3.9, 7.2));
    for (let i = 0; i < 8; i++) // crates + canvas rolls
      g.add(meshBox(i % 2 ? M.canvasDark : M.trunk, 1.5, 1.2, 1.5, -7.5 + (i % 4) * 1.9, 1.0 + Math.floor(i / 4) * 1.25, 5.2));
    for (let i = 0; i < 3; i++) {
      const roll = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 3.4, 4, 10), M.canvas);
      roll.rotation.z = Math.PI / 2; roll.position.set(6.8, 0.85 + i * 0.75, 4.6); roll.castShadow = true; g.add(roll);
    }
    const wt = this.workshopTank;
    wt.g.position.set(-0.5, 0.4, -0.5); wt.g.rotation.y = 0.35;
    g.add(wt.g);
  }

  private buildXray(M: Mats): THREE.Mesh {
    const [cx, cy, cz] = XRAY_C, g = this.xray;
    g.position.set(cx, cy, cz);
    // cross-section block: sea left/right of a cut tank, front face to camera
    g.add(meshBox(M.cream, 26, 15, 3.5, 0, 0, 2.2));
    const seaM = lam("ddXraySea", () => ({ color: "#5e8288", transparent: true, opacity: 0.92 }));
    g.add(meshBox(seaM, 24, 6.4, 0.4, 0, -1.4, 0.2)); // water body
    g.add(meshBox(M.cream, 24, 0.45, 0.5, 0, 1.95, 0.2)); // waterline cap
    // tank silhouette sitting low in the water
    g.add(meshBox(M.hull, 10.5, 2.2, 0.6, 0, -0.4, -0.1));
    g.add(meshBox(M.iron, 11.4, 1.5, 0.6, 0, -2.1, -0.1)); // tracks
    const tur = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.95, 1.7, 14), M.hull);
    tur.position.set(0.6, 1.5, -0.1); tur.castShadow = true; g.add(tur);
    const barrel = meshBox(M.iron, 5.6, 0.34, 0.34, -3.6, 1.75, -0.1); g.add(barrel);
    // canvas screen walls + glowing displaced-air volume inside
    for (const s of [-1, 1]) g.add(meshBox(M.canvas, 0.35, 5.4, 0.6, s * 5.9, 0.6, -0.1));
    g.add(meshBox(M.canvasDark, 12.1, 0.7, 0.65, 0, 3.45, -0.1)); // air tube top
    const air = meshBox(M.airGlow, 11.2, 4.6, 0.3, 0, 0.75, -0.45);
    air.castShadow = false; g.add(air);
    // displacement arrows: water pushed aside, buoyancy up
    const arrowM = lam("ddArrow", () => ({ color: "#7d9b6e" }));
    const arrow = (x: number, y: number, rotZ: number) => {
      const a = new THREE.Group();
      a.add(meshBox(arrowM, 0.55, 2.4, 0.4, 0, -0.6, 0));
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.5, 12), arrowM);
      head.position.y = 1.2; head.castShadow = true; a.add(head);
      a.position.set(x, y, -0.8); a.rotation.z = rotZ; g.add(a);
    };
    arrow(-8.6, -1.2, 0); arrow(8.6, -1.2, 0); arrow(0, -4.6, 0);
    return air;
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
    const t = f / FPS, s = SHOTS[id - 1], st = ddState(id, t), tau = st.tau, L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    // Omaha grey mood: dim sun + closer fog while sea is rough
    const grey = tau >= 36 && tau < 45 ? 0.55 : 1;
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI * (0.75 + 0.25 * grey);
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI * grey;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 110);
    if (s.light === "golden") Rr = Math.max(Rr, 34);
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
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear * grey; this.fog.far = L.fogFar * (0.55 + 0.45 * grey);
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
      mat.map = this.cloudMaps[s.light][i % 4];
    }
    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t * (0.7 + st.sea * 0.9);

    this.poseDD(id, t, st);
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      commander: commanderPos(tau), driver: driverPos(tau), engineer: engineerPos(tau),
      crew: tau < 12
        ? [[-4.4, 4.9, 52], [4.6, 1.25, 40]] as V3[] // LCT wheelhouse + deck
        : [[-9, 1.2, SHORE_Z - 9 + (tau % 7)], [11, 1.5, SHORE_Z - 13 - (tau % 5)]] as V3[],
      heroScale: 1.35,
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

  private poseTank(rig: TankRig, pos: V3, t: number, o: {
    sea: number; screen: number; air: number; prop: number; turret: number;
    pitch?: number; roll?: number; yaw?: number; phase?: number;
  }) {
    const ph = o.phase ?? 0;
    const bob = Math.sin(t * 1.7 + ph) * 0.16 * o.sea + Math.sin(t * 2.9 + ph * 2) * 0.07 * o.sea;
    rig.g.position.set(pos[0], pos[1] + bob, pos[2]);
    rig.g.rotation.set(
      (o.pitch ?? 0) + Math.sin(t * 1.45 + ph) * 0.035 * o.sea,
      o.yaw ?? 0,
      (o.roll ?? 0) + Math.sin(t * 1.15 + ph * 1.7) * 0.05 * o.sea,
    );
    rig.turret.rotation.y = o.turret;
    // screen walls fold down to the deck; tube rim rides the top edge
    const k = Math.max(0.03, o.screen);
    rig.screen.scale.y = k;
    rig.screen.visible = o.screen > 0.02;
    rig.tube.scale.set(1, 1 / k, 1); // keep tube round while walls fold
    const tubePulse = 0.92 + 0.13 * o.air;
    rig.tube.scale.x = tubePulse; rig.tube.scale.z = tubePulse;
    for (const p of rig.props) p.rotation.z = t * 14 * o.prop + ph;
    for (const w of rig.wheels) w.rotation.x = -pos[2] / 0.42;
    rig.wake.visible = o.prop > 0.08;
    (rig.wake.material as THREE.Material).transparent = true;
  }

  private poseDD(id: number, t: number, st: DDState) {
    const tau = st.tau;
    const diorama = id === 4 || id === 5 || id === 6;
    this.workshop.visible = id === 4 || id === 6;
    this.xray.visible = id === 5;
    if (id === 5) (this.xrayAir.material as THREE.MeshBasicMaterial).opacity = 0.32 + 0.2 * (0.5 + 0.5 * Math.sin(t * 3.2));
    // sea surface heave + foam ring around hero screen
    this.water.position.y = Math.sin(t * 1.3) * 0.08 * st.sea;
    const hp = tankPos(tau);
    this.foamRing.visible = !diorama && tau < 47;
    this.foamRing.position.set(hp[0], 0.07 + Math.sin(t * 2.2) * 0.05 * st.sea, hp[2]);
    const fr = 1 + 0.1 * Math.sin(t * 2.6) * st.sea;
    this.foamRing.scale.set(fr, fr * 1.35, 1);
    // propeller bubbles streaming astern
    this.bubbles.forEach((s, i) => {
      const age = (t * 0.55 + hh(i, 7)) % 1;
      s.visible = !diorama && st.prop > 0.1;
      s.position.set(
        hp[0] + (hh(i, 8) - 0.5) * 2.6 + Math.sin(t * 3 + i) * 0.2,
        -0.25 + age * 0.5,
        hp[2] + 3.6 + age * 7,
      );
      const sc = (0.6 + age) * st.prop;
      s.scale.setScalar(Math.max(0.01, sc));
    });
    // LCT: gentle roll at anchor, ramp down
    this.lct.rotation.z = Math.sin(t * 0.9) * 0.008 * (0.4 + st.sea);
    this.lct.position.y = Math.sin(t * 1.1) * 0.12 * st.sea;
    this.ramp.rotation.x = -0.32 * st.ramp;
    this.lct.visible = !diorama;
    // hero tank
    this.hero.g.visible = !diorama;
    const list = tau >= 39 && tau < 45 ? 0.14 * Math.sin((tau - 39) / 6 * Math.PI) : 0;
    this.poseTank(this.hero, hp, t, {
      sea: st.sea, screen: st.screen, air: st.air, prop: st.prop, turret: st.turret, roll: list,
    });
    // Utah line: five tanks abreast reaching the sand (30-36 s), then parked
    this.utahTanks.forEach((rig, i) => {
      const x = -26 + i * 13, z = -18 - st.utah * 34 + (i % 2) * 3;
      rig.g.visible = !diorama && tau >= 27;
      this.poseTank(rig, [x, -0.9 + st.utah * 1.5, z], t, {
        sea: st.sea * 0.7, screen: tau > 48 ? 0.05 : 1, air: 0.9,
        prop: tau < 36 ? 0.9 : 0, turret: Math.sin(t * 0.5 + i) * 0.2, phase: i * 1.9,
      });
    });
    // Omaha line: five tanks offshore, settling under 42-45 s (distant, quiet)
    this.omahaTanks.forEach((rig, i) => {
      const x = -30 + i * 14, sink = st.sink * (1.6 + hh(i, 4) * 1.1);
      rig.g.visible = !diorama && tau >= 34;
      this.poseTank(rig, [x, -0.9 - sink, -30 - (i % 2) * 6], t, {
        sea: 1, screen: 1, air: 0.7, prop: 0.55, turret: 0,
        roll: st.sink * (i % 2 ? 0.22 : -0.18), phase: i * 2.7,
      });
    });
    // workshop spare tank: screen rises on the flashback beats
    this.poseTank(this.workshopTank, [0, 0, 0], t, {
      sea: 0, screen: st.workshopScreen, air: st.air, prop: 0, turret: 0.3,
    });
    this.workshopTank.g.position.set(-0.5, 0.4, -0.5);
    this.workshopTank.g.rotation.set(0, 0.35, 0);
    this.workshopTank.wake.visible = false;
  }
}

const WATER_DECL = `#include <common>
varying vec3 vWP;
uniform vec3 wNearC, wMidC, wFarC, wCrest, wTrough, wGlint, wShade;
uniform sampler2D wNearTex, wFarTex;
uniform float wTime;`;
const WATER_COL = `
  vec3 wV = vWP - cameraPosition;
  float wd = length(wV);
  float wDep = asin(clamp(-wV.y / wd, 0.0, 1.0));
  float wf = 1.0 - smoothstep(0.0, 0.42, wDep);
  vec3 wc = mix(mix(wNearC, wMidC, smoothstep(0.0, 0.55, wf)), wFarC, smoothstep(0.55, 1.0, wf));
  vec2 wp = vWP.xz + vec2(0.35 * wTime, 0.0);
  vec4 mk = mix(texture2D(wNearTex, wp / 8.0), texture2D(wFarTex, wp / 40.0 + 0.37), smoothstep(25.0, 90.0, wd));
  wc = mix(wc, wTrough, mk.g * 0.6);
  wc = mix(wc, wCrest, mk.r * 0.7);
  wc = mix(wc, wGlint, mk.b * (0.3 + 0.5 * wf));
  diffuseColor.rgb = wc;`;
