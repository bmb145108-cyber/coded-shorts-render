// Panama lock world: ship in the chamber, six mule locomotives on the wall tops,
// steel cables, mitre gates, gravity lift, culvert cross-section diorama.
// Fork-adapted from ../bridge/world.ts: sky/light rig, water shader, clouds and
// the cast-placement loop are copied; bridge/town geometry is replaced.
// Palette follows Ali's reference spec: muted warm sand, soft sage green, slate —
// no thick saturated green, spacious compositions, simple readable shapes.
// update(id, f, camera, scene) is a pure function of id + f.
// Cast contract: ./cast exports stage(t, mode, light, CamInfo, anchors) -> {places, fx}.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, Strand, boxGeo, quad, tri, V, lam, Kit } from "../bridge/build";
import { ctex, rep, stoneHD, waterNear, waterFar, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, LFB, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, D0, LOCK_HALF, WALL_OUT, SHIP_HALF, TRACK_X, SHOTS, MULES, CULVERT_C,
  camAt, panamaState, mulePos, bollardPos, tension, PanamaState, V3, ShotDef,
  captainPos, driverPos, engineerPos, HERO_MULE,
} from "./story";

// ---------------- assets (same Kenney kit paths as bridge; Panama mostly coded) ----------------
const KENNEY = ["tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree_cone", "tree-high-round", "tree",
  "plant_bushLarge", "plant_bushDetailed", "plant_bush", "hedge", "lantern", "cart"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

// ---------------- muted warm palette (reference spec) ----------------
const PAL = {
  sand: "#d9c49a", sandDark: "#c3ab7e", concrete: "#cfc0a8", concreteDark: "#b3a184",
  sage: "#8aa578", sageDark: "#718c62", sagePale: "#a9ba92", slate: "#5d6a72",
  hull: "#46525c", rust: "#9a5f4a", cream: "#efe6d4", steel: "#7d858c",
  muleSilver: "#c9c4b8", muleStripe: "#5a7186", trunk: "#7a6753",
};
const CONTAINER_COLS = ["#b0765a", "#7d8f7a", "#6e7f8c", "#c2a878", "#8c6e7a", "#5f7a72", "#a88f6a", "#74828e"];
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

/** painted speckle texture (sand / concrete / sage ground share the recipe) */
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
const containerTex = () => ctex("panamaContainer", 256, 256, (g, r) => {
  g.fillStyle = "#e8e2d6"; g.fillRect(0, 0, 256, 256);
  for (let x = 8; x < 256; x += 24) { // ribs
    g.fillStyle = "rgba(70,60,50,0.35)"; g.fillRect(x, 0, 5, 256);
    g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(x + 5, 0, 4, 256);
  }
  g.strokeStyle = "rgba(60,50,40,0.55)"; g.lineWidth = 10; g.strokeRect(5, 5, 246, 246);
  for (let i = 0; i < 260; i++) { g.fillStyle = "rgba(120,90,60,0.18)"; g.fillRect(r() * 256, r() * 256, 3, 3); }
});
const muleTex = () => ctex("panamaMule", 512, 256, (g) => {
  g.fillStyle = PAL.muleSilver; g.fillRect(0, 0, 512, 256);
  g.fillStyle = PAL.muleStripe; g.fillRect(0, 150, 512, 44);
  g.fillStyle = "#3e4a54"; // cab windows band
  for (const x of [196, 252, 308]) g.fillRect(x, 42, 44, 62);
  g.fillStyle = "rgba(70,60,50,0.5)"; g.font = "bold 44px Arial"; g.fillText("MULE", 36, 96);
  g.strokeStyle = "rgba(70,60,50,0.4)"; g.lineWidth = 6; g.strokeRect(4, 4, 504, 248);
});
const culvertFlowTex = () => {
  const t = ctex("panamaCulvertFlow", 256, 256, (g, r) => {
    g.fillStyle = "#4e6d74"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = i % 3 ? "rgba(190,220,214,0.75)" : "rgba(240,248,240,0.9)";
      g.lineWidth = 3 + r() * 4; g.beginPath();
      const y = r() * 256; g.moveTo(-10, y);
      g.bezierCurveTo(70, y - 14 + r() * 28, 180, y - 14 + r() * 28, 266, y); g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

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
  private ship = new THREE.Group();
  private radar: THREE.Mesh;
  private mules: THREE.Group[] = [];
  private muleWheels: THREE.Mesh[][] = [];
  private muleDrums: THREE.Mesh[][] = [];
  private cables: Strand[] = [];
  private gates: { g: THREE.Group; side: number; end: number }[] = [];
  private water: THREE.Mesh;
  private foam: THREE.Mesh[] = [];
  private bowWave: THREE.Mesh;
  private culvert = new THREE.Group();
  private culvertFlow: THREE.Texture;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    void kit; // coded scenery; kit kept for Panama.tsx parity / future props
    const R = this.root, M: Mats = {};
    // ---- sky + light (copied rig) ----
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

    // ---- materials (muted warm, two-tone via lam) ----
    M.concrete = lam("panamaConcrete", () => ({ map: rep(stoneHD("panamaStone", ["#d8c8ab", "#cbb996", "#e0d2b6", "#c2ae8c"], "#a08c6e"), 1, 1) }));
    M.apron = lam("panamaApron", () => ({ map: rep(speckle("panamaSand", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.sageGround = lam("panamaSage", () => ({ map: rep(speckle("panamaSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sage = lam("panamaSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("panamaSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("panamaSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("panamaTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("panamaSlate", () => ({ color: PAL.slate }));
    M.hull = lam("panamaHull", () => ({ color: PAL.hull }));
    M.rust = lam("panamaRust", () => ({ color: PAL.rust }));
    M.cream = lam("panamaCream", () => ({ color: PAL.cream }));
    M.glass = lam("panamaGlass", () => ({ color: "#3e4f5c" }));
    M.algae = lam("panamaAlgae", () => ({ color: "#6e8464" }));
    M.safety = lam("panamaSafety", () => ({ color: "#d8b96a" }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);

    // ---- static scenery: banks, lock, hills, trees, tower ----
    const b = new Batch();
    for (const s of [-1, 1]) {
      // bank ground at wall-top level, spacious sage plain
      b.add(quadUp(s < 0 ? -420 : WALL_OUT, s < 0 ? -WALL_OUT : 420, D0 - 0.02, -320, 320, 60, 60), M.sageGround);
      // lock wall + apron + safety line
      box(b, M.concrete, s < 0 ? -WALL_OUT : LOCK_HALF, -3, -62, s < 0 ? -LOCK_HALF : WALL_OUT, D0, 62, 4);
      box(b, M.apron, s < 0 ? -27 : LOCK_HALF, D0, -64, s < 0 ? -LOCK_HALF : 27, D0 + 0.14, 64, 6);
      box(b, M.safety, s * 19.1 - 0.18, D0 + 0.15, -58, s * 19.1 + 0.18, D0 + 0.2, 58);
      // inner fender strips + algae waterline band
      for (let z = -56; z <= 56; z += 8)
        box(b, M.slate, s * LOCK_HALF - 0.16, -1, z - 0.5, s * LOCK_HALF + 0.02, D0 - 0.4, z + 0.5);
      b.add(quad(V(s * (LOCK_HALF - 0.03), 0.6, 62), V(s * (LOCK_HALF - 0.03), 0.6, -62),
        V(s * (LOCK_HALF - 0.03), 3.4, -62), V(s * (LOCK_HALF - 0.03), 3.4, 62), 30, 1), M.algae);
      // rack rails + sleepers for the mules
      for (const off of [-0.95, 0.95])
        box(b, M.steel, s * TRACK_X + off - 0.09, D0 + 0.14, -57, s * TRACK_X + off + 0.09, D0 + 0.34, 57);
      for (let z = -56; z <= 56; z += 2.4)
        box(b, M.trunk, s * TRACK_X - 1.35, D0 + 0.12, z - 0.32, s * TRACK_X + 1.35, D0 + 0.24, z + 0.32);
      // bollards + lamp posts, sparse (spacious, not cluttered)
      for (let z = -48; z <= 48; z += 16) {
        const bol = new THREE.CylinderGeometry(0.32, 0.4, 0.9, 10);
        b.add(bol, M.iron, new THREE.Matrix4().makeTranslation(s * 25.4, D0 + 0.55, z));
      }
      for (let z = -40; z <= 40; z += 20) {
        box(b, M.iron, s * 26.2 - 0.09, D0, z - 0.09, s * 26.2 + 0.09, D0 + 5.2, z + 0.09);
        const lamp = new THREE.SphereGeometry(0.34, 12, 10);
        b.add(lamp, M.cream, new THREE.Matrix4().makeTranslation(s * 26.2, D0 + 5.45, z));
      }
      // gate machinery towers
      for (const e of [-1, 1]) {
        box(b, M.concrete, s * 21 - 2.2, D0, e * 60 - 2.2, s * 21 + 2.2, D0 + 5.5, e * 60 + 2.2, 3);
        box(b, M.slate, s * 21 - 2.5, D0 + 5.5, e * 60 - 2.5, s * 21 + 2.5, D0 + 6.1, e * 60 + 2.5);
      }
    }
    // chamber floor (seen through the gap at low water)
    b.add(quadUp(-LOCK_HALF, LOCK_HALF, -2.6, -64, 64, 8, 24), M.concrete);
    // distant second lane hint + far wall
    box(b, M.concrete, -52, 2, -90, -46, D0 - 1, 90, 5);
    // soft hills
    for (let i = 0; i < 14; i++) {
      const s = i % 2 ? 1 : -1, x = s * (95 + hh(i, 1) * 130), z = -190 + hh(i, 2) * 380, r = 42 + hh(i, 3) * 55;
      const hill = new THREE.SphereGeometry(r, 18, 12);
      b.add(hill, i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, D0 - r * 0.72, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    // soft round trees on the banks (own coded, muted sage — no saturated kit green)
    for (let i = 0; i < 90; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (36 + hh(i, 4) * 95), z = -165 + hh(i, 5) * 330;
      if (s > 0 && x < 72 && z > -34 && z < 22) continue; // keep culvert diorama + hero sightlines clear
      if (Math.abs(z) < 70 && Math.abs(x) < 44) continue; // breathing room around the lock
      const h = 5.5 + hh(i, 6) * 5, r = 2.2 + hh(i, 7) * 1.9;
      const trunk = new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 8);
      b.add(trunk, M.trunk, new THREE.Matrix4().makeTranslation(x, D0 + h * 0.27, z));
      const mats = [M.sage, M.sageDark, M.sagePale];
      for (let k = 0; k < 3; k++) {
        const c = new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10);
        b.add(c, mats[(i + k) % 3], new THREE.Matrix4().compose(
          V(x + (hh(i, 8 + k) - 0.5) * r, D0 + h * 0.55 + k * r * 0.62, z + (hh(i, 11 + k) - 0.5) * r),
          new THREE.Quaternion(), V(1, 0.82, 1)));
      }
    }
    // control tower (+x bank, stern side)
    box(b, M.cream, 31, D0, 26, 37, D0 + 13, 32, 3);
    box(b, M.glass, 30.8, D0 + 10.6, 25.8, 37.2, D0 + 12.6, 32.2);
    box(b, M.slate, 30.5, D0 + 13, 25.5, 37.5, D0 + 13.7, 32.5);
    box(b, M.iron, 33.9, D0 + 13.7, 28.9, 34.1, D0 + 19, 29.1);
    b.build(R);

    // ---- water (bridge shader, chamber + approaches) ----
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 },
    };
    const waterM = new THREE.MeshLambertMaterial({ color: 0xffffff });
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
    waterM.customProgramCacheKey = () => "panamaWater1";
    this.water = new THREE.Mesh(quadUp(-LOCK_HALF, LOCK_HALF, 0, -62, 62, 1, 1), waterM);
    this.water.receiveShadow = true;
    R.add(this.water);
    for (const [y, z0, z1] of [[2, 62, 240], [11, -240, -62]] as const) { // entry low, exit high
      const w = new THREE.Mesh(quadUp(-LOCK_HALF - 14, LOCK_HALF + 14, y, z0, z1, 1, 1), waterM);
      w.receiveShadow = true; R.add(w);
    }
    // foam strips along the walls (lift boil) + bow wave
    const foamM = lam("panamaFoam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.85 }));
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(quadUp(s < 0 ? -LOCK_HALF : LOCK_HALF - 2.6, s < 0 ? -LOCK_HALF + 2.6 : LOCK_HALF, 0, -58, 58, 1, 1), foamM);
      f.visible = false; this.foam.push(f); R.add(f);
    }
    this.bowWave = new THREE.Mesh(quad(V(-SHIP_HALF, 0, 6), V(SHIP_HALF, 0, 6), V(2, 0, -7), V(-2, 0, -7), 1, 1), foamM);
    R.add(this.bowWave);

    // ---- ship ----
    this.radar = this.buildShip(M);
    R.add(this.ship);
    // ---- mules + cables ----
    for (let i = 0; i < MULES.length; i++) {
      const { g, wheels, drums } = this.buildMule(M, i === 3);
      this.mules.push(g); this.muleWheels.push(wheels); this.muleDrums.push(drums); R.add(g);
      const c = new Strand(20, 0.1, 0.1, M.steel, 2);
      this.cables.push(c); R.add(c.mesh);
    }
    // ---- mitre gates ----
    for (const e of [-1, 1]) for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(s * LOCK_HALF, 0, e * 58);
      const leaf = meshBox(M.slate, LOCK_HALF, 15, 1.1, -s * LOCK_HALF / 2, 5.5, 0);
      g.add(leaf);
      for (let k = 1; k <= 4; k++)
        g.add(meshBox(M.iron, 0.5, 15, 1.5, -s * (k * LOCK_HALF / 5), 5.5, 0));
      g.add(meshBox(M.rust, LOCK_HALF, 1.1, 1.3, -s * LOCK_HALF / 2, 12.4, 0));
      this.gates.push({ g, side: s, end: e }); R.add(g);
    }
    // ---- culvert cross-section diorama ----
    this.culvertFlow = culvertFlowTex();
    this.buildCulvert(M);
    this.culvert.visible = false;
    R.add(this.culvert);
  }

  private buildShip(M: Mats): THREE.Mesh {
    const g = this.ship;
    // hull: main box + tapered bow wedge, rust band at the waterline
    g.add(meshBox(M.hull, SHIP_HALF * 2, 11, 84, 0, 3.5, 6)); // y -2..9, z -36..48
    g.add(meshBox(M.rust, SHIP_HALF * 2 + 0.3, 2.2, 84.2, 0, 0.4, 6));
    const bow = new Batch();
    for (const s of [-1, 1]) {
      bow.add(quad(V(s * SHIP_HALF, -2, -36), V(s * 2.5, -2, -49), V(s * 2.5, 9, -49), V(s * SHIP_HALF, 9, -36), 1, 1), M.hull);
      bow.add(tri(V(s * SHIP_HALF, 9, -36), V(s * 2.5, 9, -49), V(0, 9, -36)), M.slate);
    }
    bow.add(quad(V(-2.5, -2, -49), V(2.5, -2, -49), V(2.5, 9, -49), V(-2.5, 9, -49), 1, 1), M.hull);
    bow.build(g);
    g.add(meshBox(M.slate, SHIP_HALF * 2, 0.5, 84, 0, 9.25, 6)); // deck plate
    for (const s of [-1, 1]) g.add(meshBox(M.steel, 0.25, 1.1, 82, s * (SHIP_HALF - 0.3), 10, 6)); // bulwark rail
    // containers: instanced, muted colours, deterministic gaps
    const contM = lam("panamaCont", () => ({ map: containerTex() }));
    const cells: [number, number, number][] = [];
    for (let layer = 0; layer < 4; layer++)
      for (let cx = 0; cx < 10; cx++)
        for (let cz = 0; cz < 10; cz++) {
          if (layer === 3 && hh(cx * 31 + cz * 7, layer) < 0.45) continue;
          if (layer === 2 && hh(cx * 17 + cz * 13, layer) < 0.14) continue;
          cells.push([-13.5 + cx * 3, 9.5 + layer * 2.65 + 1.3, -29 + cz * 6.6]);
        }
    const inst = new THREE.InstancedMesh(boxGeo(V(-1.3, -1.3, -3.1), V(1.3, 1.3, 3.1)), contM, cells.length);
    const cols = CONTAINER_COLS.map((c) => new THREE.Color(c));
    cells.forEach((p, i) => {
      inst.setMatrixAt(i, this.m4.makeTranslation(p[0], p[1], p[2]));
      inst.setColorAt(i, cols[Math.floor(hh(i, 21) * cols.length)]);
    });
    inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false;
    g.add(inst);
    // bridge tower (stern), funnel, mast + radar, lifeboats
    g.add(meshBox(M.cream, 24, 13, 9, 0, 15.5, 41));
    g.add(meshBox(M.glass, 24.4, 2.2, 9.4, 0, 20.6, 41));
    g.add(meshBox(M.cream, 26, 0.8, 10.5, 0, 22.4, 41)); // bridge wing deck (captain stands here)
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.7, 6, 14), M.slate);
    funnel.position.set(0, 25, 45); funnel.castShadow = true; g.add(funnel);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.55, 1.6, 14), M.rust);
    band.position.set(0, 27.2, 45); g.add(band);
    g.add(meshBox(M.iron, 0.3, 7, 0.3, 0, 26, 37.5));
    const radar = meshBox(M.cream, 4.6, 0.35, 0.7, 0, 29.4, 37.5);
    g.add(radar);
    for (const s of [-1, 1]) {
      const boat = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 3.6, 4, 10), lam("panamaBoat", () => ({ color: "#c47a4e" })));
      boat.rotation.x = Math.PI / 2; boat.position.set(s * 13.4, 17.5, 41); boat.castShadow = true; g.add(boat);
    }
    // mooring bollards where cables land
    for (const m of MULES) {
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1.1, 10), M.iron);
      bol.position.set(m.side * (SHIP_HALF - 0.6), 10.1, m.zOff * 0.92); bol.castShadow = true; g.add(bol);
    }
    return radar;
  }

  private buildMule(M: Mats, hero: boolean) {
    const g = new THREE.Group();
    const bodyM = lam("panamaMuleBody", () => ({ map: muleTex() }));
    g.add(meshBox(M.iron, 3.1, 0.8, 8.4, 0, 0.75, 0)); // wide base
    g.add(meshBox(bodyM, 2.9, 2.1, 7.6, 0, 2.2, 0)); // silver body, blue stripe, MULE plate
    g.add(meshBox(M.slate, 3.0, 0.35, 7.8, 0, 3.4, 0)); // roof
    g.add(meshBox(M.glass, 2.2, 0.9, 2.4, 0, 3.0, 0)); // cab glass
    const wheels: THREE.Mesh[] = [], drums: THREE.Mesh[] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.4, 14), M.iron);
      w.rotation.z = Math.PI / 2; w.position.set(sx * 0.95, 0.48, sz * 2.9);
      w.castShadow = true; g.add(w); wheels.push(w);
    }
    for (const sz of [-1, 1]) { // winch drums both ends — cables leave from here
      const d = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.7, 14), M.steel);
      d.rotation.z = Math.PI / 2; d.position.set(0, 2.9, sz * 3.6);
      d.castShadow = true; g.add(d); drums.push(d);
      for (const sx of [-1, 1]) {
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.16, 14), M.iron);
        flange.rotation.z = Math.PI / 2; flange.position.set(sx * 0.9, 2.9, sz * 3.6); g.add(flange);
      }
    }
    // pantograph (electric mule) + headlight
    for (const a of [-0.6, 0.6]) {
      const arm = meshBox(M.iron, 0.12, 2.6, 0.12, 0, 4.6, 0);
      arm.rotation.x = a; g.add(arm);
    }
    g.add(meshBox(M.iron, 1.9, 0.14, 0.5, 0, 5.85, 0));
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.3, 14),
      new THREE.MeshBasicMaterial({ color: hero ? "#ffe9b0" : "#e8dcc0" }));
    lamp.position.set(0, 2.5, -3.86); lamp.rotation.y = Math.PI; g.add(lamp);
    return { g, wheels, drums };
  }

  private buildCulvert(M: Mats) {
    const [cx, cy, cz] = CULVERT_C, g = this.culvert;
    g.position.set(cx, cy, cz);
    // concrete cross-section block, front face toward camera (-z)
    g.add(meshBox(M.concrete, 30, 17, 4, 0, 0, 2));
    // lake side (left, high water) and chamber side (right, low water)
    const lakeM = lam("panamaLake", () => ({ color: "#5e8288" }));
    g.add(meshBox(lakeM, 9, 7.5, 0.4, -9.5, 3.4, -0.2));
    g.add(meshBox(lakeM, 9, 3.2, 0.4, 9.5, 1.2, -0.2));
    g.add(meshBox(M.cream, 9.4, 0.5, 0.5, -9.5, 7.4, -0.2)); // waterline caps
    g.add(meshBox(M.cream, 9.4, 0.5, 0.5, 9.5, 3.0, -0.2));
    // culvert tunnel through the wall base with flowing water
    const flowM = new THREE.MeshLambertMaterial({ map: this.culvertFlow });
    const tunnel = new THREE.Mesh(boxGeo(V(-11, -1.8, -0.3), V(11, 1.8, 0.1)), flowM);
    tunnel.position.set(0, -3.6, 0); g.add(tunnel);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.45, 10, 20, Math.PI), M.slate);
    arch.position.set(-11, -3.6, -0.4); g.add(arch);
    const arch2 = arch.clone(); arch2.position.x = 11; g.add(arch2);
    // gravity arrows: down from the lake, along the tunnel, up into the chamber
    const arrowM = lam("panamaArrow", () => ({ color: "#7d9b6e" }));
    const arrow = (x: number, y: number, rotZ: number) => {
      const a = new THREE.Group();
      a.add(meshBox(arrowM, 0.55, 2.4, 0.4, 0, 0.6, 0));
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.5, 12), arrowM);
      head.rotation.x = Math.PI; head.position.y = -1.2; head.castShadow = true; a.add(head);
      a.position.set(x, y, -0.7); a.rotation.z = rotZ; g.add(a);
    };
    arrow(-9.5, 0.4, 0); arrow(0, -3.6, -Math.PI / 2); arrow(9.5, -0.6, Math.PI);
    // ship silhouette riding the chamber side
    g.add(meshBox(M.hull, 7.5, 1.8, 0.5, 9.5, 3.9, -0.2));
    g.add(meshBox(M.rust, 7.5, 0.6, 0.55, 9.5, 3.2, -0.2));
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
    const t = f / FPS, s = SHOTS[id - 1], st0 = panamaState(id, t), tau = st0.tau, L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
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
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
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
    W.wShade.value.set(...wc.shade); W.wTime.value = t;

    this.posePanama(id, t, st0);
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const mode = (["hook", "numbers", "drift", "lockon", "lift", "exit"] as const).includes(s.mode as never)
      ? s.mode as "hook" | "numbers" | "drift" | "lockon" | "lift" | "exit"
      : s.mode === "gap" ? "numbers" as const
      : s.mode === "pullbrake" ? "lockon" as const
      : "hook" as const;
    const st = stage(tau, mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      captain: captainPos(tau), driver: driverPos(tau), engineer: engineerPos(tau),
      extraDrivers: MULES.map((m, i) => { const p = mulePos(i, tau); return [p[0] + m.side * 2.6, D0, p[2] + 1.5] as V3; })
        .filter((_, i) => i !== HERO_MULE),
      crew: [[st0.driftX - 12, st0.deckY + 0.5, st0.shipZ - 18 + (tau % 9)], [st0.driftX + 12, st0.deckY + 0.5, st0.shipZ + 14 - (tau % 7)]] as V3[],
      heroScale: 1.65,
    });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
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
    for (const p of st.fx) {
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

  private posePanama(id: number, t: number, st: PanamaState) {
    const tau = st.tau, diorama = id === 18;
    this.culvert.visible = diorama;
    if (diorama) this.culvertFlow.offset.x = -(t * 0.55 % 1);
    this.ship.visible = !diorama;
    // ship: drift, lift, gentle roll toward the near wall, radar always turning
    this.ship.position.set(st.driftX, st.waterY, st.shipZ);
    this.ship.rotation.set(0.004 * Math.sin(tau * 0.7), 0, -st.driftX * 0.008 + 0.003 * Math.sin(tau * 0.9));
    this.radar.rotation.y = t * 1.4;
    // water + foam + bow wave
    this.water.position.y = st.waterY;
    const boiling = tau > 41.5 && tau < 48.5;
    for (const f of this.foam) {
      f.visible = boiling && !diorama;
      f.position.y = st.waterY + 0.06 + 0.05 * Math.sin(t * 7);
    }
    this.bowWave.visible = !diorama;
    this.bowWave.position.set(st.driftX, st.waterY + 0.05, st.shipZ - 50);
    // gates swing into their recesses
    for (const gt of this.gates) {
      const open = gt.end < 0 ? st.gateOut : st.gateIn;
      gt.g.rotation.y = gt.side * gt.end * open * 1.25;
      gt.g.visible = !diorama;
    }
    // mules + cables
    for (let i = 0; i < MULES.length; i++) {
      const m = mulePos(i, tau), ten = tension(i, tau), g = this.mules[i];
      g.visible = !diorama;
      g.position.set(m[0], D0 + 0.3 + Math.sin(t * 38 + i * 2.1) * 0.02 * ten, m[2]);
      g.rotation.z = -MULES[i].side * ten * 0.028; // lean into the cable load
      g.rotation.x = (MULES[i].zOff < 0 ? -1 : 1) * ten * 0.012; // bow pulls, stern brakes
      for (const w of this.muleWheels[i]) w.rotation.x = m[2] / 0.48;
      for (const d of this.muleDrums[i]) d.rotation.x = tau * ten * 2.6 + i;
      // cable: winch -> bollard, sag inverse to tension, taut cables vibrate
      const b = bollardPos(i, tau);
      const a = V(m[0] - MULES[i].side * 0.8, D0 + 3.2, m[2] + Math.sign(MULES[i].zOff || 1) * 3.4);
      const e = V(b[0], b[1], b[2]);
      const dip = (1 - ten) * 2.4 + 0.12;
      const pts = Array.from({ length: 20 }, (_, k) => {
        const u = k / 19, p = a.clone().lerp(e, u);
        p.y -= dip * 4 * u * (1 - u);
        p.x += Math.sin(u * Math.PI) * Math.sin(t * 30 + i * 1.7) * 0.055 * ten;
        p.y += Math.sin(u * Math.PI) * Math.cos(t * 26 + i) * 0.04 * ten;
        return p;
      });
      this.cables[i].mesh.visible = !diorama;
      this.cables[i].set(pts);
    }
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
