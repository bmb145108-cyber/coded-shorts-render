// Bomb Skipped world: coded Lancaster + Upkeep drum, curved dam + reservoir,
// torpedo nets, searchlights, airfield + workshop dioramas, underwater
// cross-section. Fork-adapted from ../ddtank/world.ts: sky/light rig, water
// shader, clouds and cast-placement loop copied; tank/LCT/shore replaced.
// Palette: moonlit blue-grey night, muted slate/olive plane, warm workshop
// accents — no saturated colours, no logo. update() is pure in id + f.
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
  FPS, DAM_Z, NET_Z, AIRFIELD_C, WORKSHOP_C, XRAY_C, SHOTS, camAt,
  bombState, BombState, V3, ShotDef, drumPos, drumSpin, drumVisible,
  planeRoll, planePitch, bombFallK, bombBurstK, torpK, demoK, marbleK,
  craneK, clamp01, searchAng, gunYaw, wallisPos, pilotPos, aimerPos, engineerPos,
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
  slate: "#4d5866", slateDark: "#39424e", olive: "#5c6650", oliveDark: "#48523f",
  cream: "#efe6d4", steel: "#7d858c", rust: "#9a5f4a", trunk: "#5d4f42",
  stone: "#8d9299", stoneDark: "#6d7278", sage: "#5f7263", sageDark: "#4a5c50",
  canvas: "#a99a7c", sand: "#8f8672",
};
const NIGHT_SKY = ["#2c3a55", "#26334c", "#1e2a42", "#162136", "#101a2c"];
const NIGHT_WATER = { near: "#1d3448", mid: "#16293e", far: "#101f33", crest: "#5d7d99", trough: "#0b1828", glint: "#cfe0f2", shade: [0.42, 0.5, 0.68] as [number, number, number] };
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

type PlaneRig = { g: THREE.Group; props: THREE.Group[] };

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
  private hero: PlaneRig;
  private parkedPlanes: PlaneRig[] = [];
  private drum: THREE.Group;
  private demoDrums: THREE.Group[] = [];
  private spray: THREE.Group;
  private dam = new THREE.Group();
  private searchPivots: THREE.Group[] = [];
  private gunPivots: THREE.Group[] = [];
  private crack: THREE.Group;
  private floodJets: THREE.Group;
  private boomCol: THREE.Group;
  private nets: THREE.Group;
  private spotCones: THREE.Group;
  private failBomb: THREE.Group;
  private burst: THREE.Mesh;
  private torpedo: THREE.Group;
  private airfield = new THREE.Group();
  private workshop = new THREE.Group();
  private marble: THREE.Mesh;
  private craneHook: THREE.Group;
  private xray = new THREE.Group();
  private xrayDrum: THREE.Group;
  private xrayGlow: THREE.Mesh;
  private floodDams: THREE.Group;
  private water: THREE.Mesh;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    void kit; // coded scenery; kit kept for BombSkipped.tsx parity / future props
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

    // ---- materials (moonlit muted) ----
    M.slate = lam("bombSlate", () => ({ color: PAL.slate }));
    M.slateDark = lam("bombSlateDark", () => ({ color: PAL.slateDark }));
    M.olive = lam("bombOlive", () => ({ color: PAL.olive }));
    M.oliveDark = lam("bombOliveDark", () => ({ color: PAL.oliveDark }));
    M.cream = lam("bombCream", () => ({ color: PAL.cream }));
    M.rust = lam("bombRust", () => ({ color: PAL.rust }));
    M.trunk = lam("bombTrunk", () => ({ color: PAL.trunk }));
    M.canvas = lam("bombCanvas", () => ({ color: PAL.canvas }));
    M.sand = lam("bombSand", () => ({ map: rep(speckle("bombSandTex", PAL.sand, ["#7a7260", "#a39a82"]), 24, 24) }));
    M.ground = lam("bombGround", () => ({ map: rep(speckle("bombGroundTex", "#4c5a4e", ["#3e4c42", "#5f7263", "#6d7a5e"]), 40, 40) }));
    M.stone = lam("bombStone", () => ({ map: rep(speckle("bombStoneTex", PAL.stone, ["#767c84", "#9aa0a6", "#848b92"]), 18, 6) }));
    M.stoneDark = lam("bombStoneDark", () => ({ color: PAL.stoneDark }));
    M.sage = lam("bombSage", () => ({ color: PAL.sage }));
    M.sageDark = lam("bombSageDark", () => ({ color: PAL.sageDark }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#333a42", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.glass = lam("bombGlass", () => ({ color: "#9fc4d8", transparent: true, opacity: 0.75 }));
    M.foam = lam("bombFoamMat", () => ({ color: "#e8eef2", transparent: true, opacity: 0.85 }));
    M.beam = new THREE.MeshBasicMaterial({ color: "#ffe9b8", transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    M.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.9) });
    M.glow = new THREE.MeshBasicMaterial({ color: "#ffe9b0", transparent: true, opacity: 0.45, depthWrite: false });
    M.dark = lam("bombDark", () => ({ color: "#232a32" }));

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
    waterM.customProgramCacheKey = () => "bombWater1";
    this.water = new THREE.Mesh(quadUp(-280, 280, 0, DAM_Z + 2, 260, 1, 1), waterM);
    this.water.receiveShadow = true;
    R.add(this.water);
    // ---- reservoir banks, hills, trees ----
    const b = new Batch();
    b.add(quadUp(-320, 320, -1.8, DAM_Z - 160, DAM_Z + 4, 30, 30), M.ground); // valley floor beyond dam
    for (const sx of [-1, 1]) { // reservoir side banks
      for (let i = 0; i < 5; i++)
        box(b, i % 2 ? M.sageDark : M.sage, sx > 0 ? 95 + i * 26 : -95 - (i + 1) * 26, -1, -150, sx > 0 ? 95 + (i + 1) * 26 : -95 - i * 26, 4 + i * 5, 190, 10);
    }
    for (let i = 0; i < 14; i++) { // hills behind the dam
      const x = -240 + hh(i, 1) * 480, z = DAM_Z - 70 - hh(i, 2) * 110, r = 50 + hh(i, 3) * 60;
      b.add(new THREE.SphereGeometry(r, 18, 12), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.68, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    for (let i = 0; i < 80; i++) { // dark round trees on banks + behind dam
      const side = i % 2 ? 1 : -1;
      const x = side * (102 + hh(i, 4) * 90), z = -130 + hh(i, 5) * 300;
      const h = 6 + hh(i, 6) * 5, r = 2.4 + hh(i, 7) * 2;
      b.add(new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 8), M.trunk,
        new THREE.Matrix4().makeTranslation(x, h * 0.27, z));
      for (let k = 0; k < 3; k++)
        b.add(new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10), k % 2 ? M.sage : M.sageDark,
          new THREE.Matrix4().compose(V(x + (hh(i, 8 + k) - 0.5) * r, h * 0.55 + k * r * 0.62, z + (hh(i, 11 + k) - 0.5) * r),
            new THREE.Quaternion(), V(1, 0.82, 1)));
    }
    b.build(R);

    // ---- dam, nets, effects, hero ----
    this.crack = this.buildDam(M); R.add(this.dam);
    this.floodJets = this.buildFlood(M); R.add(this.floodJets);
    this.floodDams = this.buildSideDams(M); R.add(this.floodDams);
    this.nets = this.buildNets(M); R.add(this.nets);
    this.hero = this.buildLancaster(M); R.add(this.hero.g);
    this.drum = this.buildDrum(M); R.add(this.drum);
    for (let i = 0; i < 2; i++) { const d = this.buildDrum(M); this.demoDrums.push(d); R.add(d); }
    this.spray = this.buildSpray(M); R.add(this.spray);
    this.spotCones = this.buildSpots(M); R.add(this.spotCones);
    this.boomCol = this.buildBoom(M); R.add(this.boomCol);
    this.failBomb = this.buildFailBomb(M); R.add(this.failBomb);
    this.burst = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.8), transparent: true, opacity: 0.9 }));
    R.add(this.burst);
    this.torpedo = this.buildTorpedo(M); R.add(this.torpedo);
    // ---- dioramas ----
    this.buildAirfield(M); R.add(this.airfield);
    const wk = this.buildWorkshop(M);
    this.marble = wk.marble; this.craneHook = wk.hook; R.add(this.workshop);
    const xr = this.buildXray(M);
    this.xrayDrum = xr.drum; this.xrayGlow = xr.glow; R.add(this.xray);
  }

  /** coded Lancaster: long fuselage, four engines + spinning props, twin
   *  tail, open bomb bay with calipers. Local: nose toward -z, centre y=0,
   *  length ~19 m, wingspan ~24 m. Muted slate/olive, no saturated green. */
  private buildLancaster(M: Mats): PlaneRig {
    const g = new THREE.Group();
    const fus = new THREE.Mesh(new THREE.CapsuleGeometry(1.55, 13.5, 6, 14), M.olive);
    fus.rotation.x = Math.PI / 2; fus.castShadow = true; g.add(fus);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 12), M.glass);
    nose.position.set(0, -0.25, -7.6); nose.scale.set(0.9, 0.9, 1.15); g.add(nose);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 10), M.glass);
    canopy.position.set(0, 1.35, -5.4); canopy.scale.set(0.85, 0.62, 1.7); g.add(canopy);
    g.add(meshBox(M.oliveDark, 2.2, 0.5, 9.5, 0, 1.28, 0.5)); // spine
    // wing: two tapered halves with slight dihedral
    for (const s of [-1, 1]) {
      const wing = meshBox(M.olive, 11.5, 0.42, 3.6, s * 6.4, 0.55, -0.6);
      wing.rotation.z = s * 0.045; g.add(wing);
      const tip = meshBox(M.oliveDark, 2.6, 0.34, 2.5, s * 12.6, 0.85, -0.5);
      tip.rotation.z = s * 0.09; g.add(tip);
    }
    // four nacelles + propellers (props spin in pose)
    const props: THREE.Group[] = [];
    for (const x of [-8.6, -3.9, 3.9, 8.6]) {
      const nac = new THREE.Mesh(new THREE.CapsuleGeometry(0.78, 3.4, 5, 12), M.slate);
      nac.rotation.x = Math.PI / 2; nac.position.set(x, 0.35, -1.1); nac.castShadow = true; g.add(nac);
      const pg = new THREE.Group(); pg.position.set(x, 0.35, -3.85); g.add(pg);
      for (let i = 0; i < 3; i++) {
        const holder = new THREE.Group(); holder.rotation.z = (i / 3) * Math.PI * 2;
        holder.add(meshBox(M.dark, 0.34, 2.5, 0.1, 0, 1.35, 0));
        pg.add(holder);
      }
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), M.steel);
      pg.add(hub); props.push(pg);
    }
    // tailplane + twin fins
    g.add(meshBox(M.olive, 8.6, 0.36, 2.2, 0, 0.7, 8.3));
    for (const s of [-1, 1]) {
      const fin = meshBox(M.oliveDark, 0.34, 2.9, 2.1, s * 4.1, 1.9, 8.3);
      fin.rotation.x = -0.12; g.add(fin);
    }
    const turret = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), M.glass);
    turret.position.set(0, 0.75, 9.2); g.add(turret);
    // open bomb bay + caliper arms that cradle the drum
    g.add(meshBox(M.dark, 2.3, 0.9, 5.2, 0, -1.45, 0.6));
    for (const s of [-1, 1]) {
      const arm = meshBox(M.steel, 0.22, 2.1, 0.3, s * 1.15, -2.2, 0.6);
      arm.rotation.z = s * 0.18; g.add(arm);
    }
    // muted roundel-ish discs on the fuselage (no insignia detail)
    for (const s of [-1, 1]) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 18), M.slate);
      disc.rotation.z = Math.PI / 2; disc.position.set(s * 1.52, 0.25, 3.4); g.add(disc);
    }
    return { g, props };
  }

  /** Upkeep: four-ton steel drum, axis across the fuselage (x), belt groove */
  private buildDrum(M: Mats): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 1.7, 22), M.steel);
    body.rotation.z = Math.PI / 2; body.castShadow = true; g.add(body);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 0.16, 22), M.iron);
      cap.rotation.z = Math.PI / 2; cap.position.x = s * 0.88; g.add(cap);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 12), M.dark);
      hub.rotation.z = Math.PI / 2; hub.position.x = s * 1.0; g.add(hub);
    }
    const belt = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.09, 8, 26), M.dark);
    belt.rotation.y = Math.PI / 2; g.add(belt);
    for (let i = 0; i < 6; i++) { // rim bolts so the backspin reads
      const a = (i / 6) * Math.PI * 2;
      g.add(meshBox(M.dark, 1.78, 0.2, 0.2, 0, Math.cos(a) * 1.1, Math.sin(a) * 1.1));
    }
    return g;
  }

  /** curved masonry dam: arc segments, crest road, two towers, AA guns,
   *  searchlights. Returns the crack group (scaled in pose). */
  private buildDam(M: Mats): THREE.Group {
    const g = this.dam;
    for (let i = -11; i <= 11; i++) {
      const x = i * 8.6, z = DAM_Z + (x * x) / 620;
      const seg = meshBox(M.stone, 8.9, 25, 5.5, x, 11.5, z);
      seg.rotation.y = -x / 310; g.add(seg);
      const lip = meshBox(M.stoneDark, 8.9, 1.1, 6.4, x, 24.4, z);
      lip.rotation.y = -x / 310; g.add(lip);
    }
    // stepped downstream face + crest lamps
    for (let i = -9; i <= 9; i += 3) {
      const x = i * 8.6, z = DAM_Z + (x * x) / 620;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), M.lamp);
      lamp.position.set(x, 25.6, z + 2.6); g.add(lamp);
      g.add(meshBox(M.iron, 0.14, 1.4, 0.14, x, 24.9, z + 2.6));
    }
    // two towers with cone roofs (Möhne silhouette)
    for (const s of [-1, 1]) {
      const x = s * 27, z = DAM_Z + (x * x) / 620;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.7, 13, 14), M.stone);
      tower.position.set(x, 29.5, z); tower.castShadow = true; g.add(tower);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 4.6, 14), M.slateDark);
      roof.position.set(x, 38.2, z); roof.castShadow = true; g.add(roof);
      for (let k = 0; k < 3; k++) {
        const win = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), M.lamp);
        win.position.set(x + Math.sin(k * 2.1 + s) * 3.1, 31 + k * 1.8, z + Math.cos(k * 2.1 + s) * 3.1);
        g.add(win);
      }
    }
    // AA guns on the crest (barrels track in pose)
    for (const x of [-44, -14, 14, 44]) {
      const z = DAM_Z + (x * x) / 620;
      g.add(meshBox(M.stoneDark, 3.4, 1.2, 3.4, x, 24.9, z));
      const pivot = new THREE.Group(); pivot.position.set(x, 25.7, z); g.add(pivot);
      for (const s of [-1, 1]) {
        const barrel = meshBox(M.iron, 0.24, 0.24, 4.6, s * 0.45, 0.9, 1.6);
        barrel.rotation.x = -0.5; pivot.add(barrel);
      }
      pivot.add(meshBox(M.slateDark, 1.7, 1.1, 1.7, 0, 0.4, 0));
      this.gunPivots.push(pivot);
    }
    // searchlights: pivot + additive cone sweeping the reservoir
    for (const x of [-34, 0, 34]) {
      const z = DAM_Z + (x * x) / 620;
      g.add(meshBox(M.iron, 1.3, 1.6, 1.3, x, 25.4, z + 1.5));
      const pivot = new THREE.Group(); pivot.position.set(x, 26.4, z + 1.5); g.add(pivot);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.6, 1.0, 14), M.steel);
      head.rotation.x = Math.PI / 2 - 0.42; pivot.add(head);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), M.lamp);
      bulb.position.set(0, 0.42, 0.45); pivot.add(bulb);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(7.5, 62, 20, 1, true), M.beam);
      cone.position.set(0, -12.5, 28); cone.rotation.x = Math.PI / 2 + 0.42;
      cone.layers.set(NOINK); pivot.add(cone);
      this.searchPivots.push(pivot);
    }
    // crack: jagged dark boxes down the reservoir face (scale.y in pose)
    const crack = new THREE.Group(); crack.position.set(0, 23.5, DAM_Z + 2.95);
    for (let i = 0; i < 9; i++) {
      const seg = meshBox(M.dark, 0.85 + hh(i, 3) * 0.9, 2.9, 0.3,
        Math.sin(i * 1.7) * 1.5, -1.4 - i * 2.55, 0);
      seg.rotation.z = Math.sin(i * 2.3) * 0.35; crack.add(seg);
    }
    g.add(crack);
    return crack;
  }

  /** flood jets bursting through the breach + foam (scale in pose) */
  private buildFlood(M: Mats): THREE.Group {
    const g = new THREE.Group(); g.position.set(0, 0, DAM_Z + 3);
    const jetM = lam("bombJet", () => ({ color: "#cfe2ee", transparent: true, opacity: 0.8 }));
    for (let i = 0; i < 5; i++) {
      const jet = new THREE.Mesh(new THREE.ConeGeometry(1.6 + hh(i, 2) * 1.4, 17, 12), jetM);
      jet.position.set((i - 2) * 2.6, 6.5, 6 + hh(i, 4) * 3);
      jet.rotation.x = 1.05; g.add(jet);
    }
    const foam = new THREE.Mesh(new THREE.SphereGeometry(7, 16, 12), M.foam);
    foam.position.set(0, 1.2, 13); foam.scale.set(1.5, 0.42, 1.1); g.add(foam);
    return g;
  }

  /** simplified side dams for the flood wide: left breached, right intact */
  private buildSideDams(M: Mats): THREE.Group {
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const dam = new THREE.Group();
      dam.position.set(s * 118, 0, DAM_Z - 26); dam.rotation.y = s * 0.5;
      for (let i = -6; i <= 6; i++) {
        const x = i * 8.6;
        const seg = meshBox(M.stone, 8.9, 23, 5.5, x, 10.5, (x * x) / 620);
        seg.rotation.y = -x / 310; dam.add(seg);
      }
      for (const tx of [-24, 24]) {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.6, 12, 12), M.stone);
        tower.position.set(tx, 27, (tx * tx) / 620); dam.add(tower);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 4.4, 12), M.slateDark);
        roof.position.set(tx, 35, (tx * tx) / 620); dam.add(roof);
      }
      if (s < 0) { // breached twin: its own flood jets
        const jetM = lam("bombJet2", () => ({ color: "#cfe2ee", transparent: true, opacity: 0.8 }));
        for (let i = 0; i < 4; i++) {
          const jet = new THREE.Mesh(new THREE.ConeGeometry(1.8, 16, 12), jetM);
          jet.position.set((i - 1.5) * 3, 6, 9); jet.rotation.x = 1.05; dam.add(jet);
        }
        const foam = new THREE.Mesh(new THREE.SphereGeometry(6.5, 14, 10), M.foam);
        foam.position.set(0, 1.1, 15); foam.scale.set(1.5, 0.42, 1.1); dam.add(foam);
      }
      g.add(dam);
    }
    return g;
  }

  /** torpedo nets: float line + wire grid hanging into the water */
  private buildNets(M: Mats): THREE.Group {
    const g = new THREE.Group(); g.position.set(0, 0, NET_Z);
    const wire = new THREE.MeshBasicMaterial({ color: "#aebfc9", wireframe: true, transparent: true, opacity: 0.55 });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(120, 7.5, 40, 5), wire);
    grid.position.y = -3.4; g.add(grid);
    for (let i = 0; i < 13; i++) {
      const x = -60 + i * 10;
      const buoy = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 4, 10), M.rust);
      buoy.rotation.z = Math.PI / 2; buoy.position.set(x, 0.25, 0); g.add(buoy);
      g.add(meshBox(M.iron, 0.16, 7.5, 0.16, x, -3.4, 0));
    }
    return g;
  }

  /** spray crown + droplets around the skipping drum (scale in pose) */
  private buildSpray(M: Mats): THREE.Group {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.6, 24), M.foam);
    ring.rotation.x = -Math.PI / 2; ring.position.y = -0.85; g.add(ring);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, r = 1.1 + hh(i, 3) * 1.3;
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.13 + hh(i, 4) * 0.17, 8, 6), M.foam);
      drop.position.set(Math.cos(a) * r, -0.5 + hh(i, 5) * 1.7, Math.sin(a) * r);
      g.add(drop);
    }
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.7, 2.4, 16, 1, true), M.foam);
    crown.position.y = 0.2; g.add(crown);
    return g;
  }

  /** converging spotlight cones under the Lancaster (height trick) */
  private buildSpots(M: Mats): THREE.Group {
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 15.5, 18, 1, true), M.beam);
      cone.position.set(s * 2.1, -7.6, -2.2);
      cone.rotation.z = s * 0.135; cone.rotation.x = 0.1;
      cone.layers.set(NOINK); g.add(cone);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), M.lamp);
      bulb.position.set(s * 3.2, -0.6, -3.2); g.add(bulb);
    }
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.7, 22),
      new THREE.MeshBasicMaterial({ color: "#ffe9b8", transparent: true, opacity: 0.5, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, -15.1, -3.4); g.add(pool);
    return g;
  }

  /** underwater explosion: water column + foam cap (scale in pose) */
  private buildBoom(M: Mats): THREE.Group {
    const g = new THREE.Group(); g.position.set(0, 0, DAM_Z + 5);
    const colM = lam("bombBoomCol", () => ({ color: "#d7e6ef", transparent: true, opacity: 0.88 }));
    const col = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.2, 21, 16), colM);
    col.position.y = 10.5; g.add(col);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(4.6, 16, 12), M.foam);
    cap.position.y = 21.5; cap.scale.set(1.25, 0.7, 1.25); g.add(cap);
    for (let i = 0; i < 16; i++) {
      const a = hh(i, 2) * Math.PI * 2, r = 3 + hh(i, 3) * 5;
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.3 + hh(i, 4) * 0.5, 8, 6), M.foam);
      drop.position.set(Math.cos(a) * r, 8 + hh(i, 5) * 15, Math.sin(a) * r);
      g.add(drop);
    }
    return g;
  }

  /** fantasy fail 1: ordinary bomb with fins */
  private buildFailBomb(M: Mats): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, 2.6, 5, 14), M.slateDark);
    body.castShadow = true; g.add(body);
    for (let i = 0; i < 4; i++) {
      const fin = meshBox(M.iron, 0.14, 1.5, 1.1, 0, 2.1, 0);
      const holder = new THREE.Group(); holder.rotation.y = (i / 4) * Math.PI * 2;
      fin.position.x = 0.75; holder.add(fin); g.add(holder);
    }
    return g;
  }

  /** fantasy fail 2: torpedo + a shocked fish beside the net */
  private buildTorpedo(M: Mats): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 4.6, 5, 14), M.steel);
    body.rotation.x = Math.PI / 2; g.add(body);
    for (let i = 0; i < 4; i++) {
      const fin = meshBox(M.iron, 0.12, 1.1, 0.9, 0, 0, 2.9);
      const holder = new THREE.Group(); holder.rotation.z = (i / 4) * Math.PI * 2;
      fin.position.y = 0.62; holder.add(fin); g.add(holder);
    }
    const fish = new THREE.Group(); fish.position.set(3.4, -1.6, -1.5); g.add(fish);
    const fb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), M.canvas);
    fb.scale.set(0.7, 0.85, 1.7); fish.add(fb);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.0, 4), M.canvas);
    tail.rotation.x = -Math.PI / 2; tail.position.z = 1.25; tail.scale.x = 0.25; fish.add(tail);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), M.cream);
      eye.position.set(s * 0.36, 0.22, -0.72); fish.add(eye);
    }
    for (let i = 0; i < 10; i++) { // bubble trail
      const bub = new THREE.Mesh(new THREE.SphereGeometry(0.1 + hh(i, 3) * 0.14, 8, 6), M.foam);
      bub.position.set((hh(i, 4) - 0.5) * 1.2, 0.4 + hh(i, 5) * 1.6, 3.6 + i * 0.85);
      g.add(bub);
    }
    return g;
  }

  /** night airfield diorama: runway, hangar, parked Lancasters, empty spots */
  private buildAirfield(M: Mats) {
    const [cx, , cz] = AIRFIELD_C, g = this.airfield;
    g.position.set(cx, 0, cz);
    g.add(meshBox(M.ground, 110, 0.7, 90, 0, -0.35, 0));
    g.add(meshBox(M.slateDark, 15, 0.24, 74, -14, 0.12, 0)); // runway strip
    for (let i = 0; i < 9; i++) g.add(meshBox(M.cream, 0.7, 0.28, 3.4, -14, 0.14, -32 + i * 8));
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { // runway edge lamps
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), M.lamp);
      lamp.position.set(-14 + s * 8.4, 0.55, -30 + i * 12); g.add(lamp);
    }
    // hangar: arched roof from cylinder segment + back wall
    const hangar = new THREE.Group(); hangar.position.set(24, 0, 18); hangar.rotation.y = -0.4; g.add(hangar);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 22, 20, 1, true, 0, Math.PI), M.slate);
    arch.rotation.z = Math.PI / 2; arch.rotation.y = Math.PI / 2; arch.position.y = 0.2;
    arch.castShadow = true; hangar.add(arch);
    hangar.add(meshBox(M.slateDark, 22, 10.5, 0.5, 0, 5.2, 10.8));
    // parked Lancasters in a line (hero parks at local origin)
    for (let i = 0; i < 3; i++) {
      const p = this.buildLancaster(M);
      p.g.position.set(2 + i * 4, 3.4, 24 + i * 17);
      p.g.rotation.y = 0.5 + i * 0.14;
      this.parkedPlanes.push(p); g.add(p.g);
    }
    // empty parking spots: pale chalk outlines (dawn beat payoff)
    for (let i = 0; i < 3; i++) {
      const spot = new THREE.Group(); spot.position.set(-2 + i * 5, 0.16, -26 - i * 2);
      spot.rotation.y = 0.5;
      for (const [w, d, x, z] of [[13, 0.5, 0, -5], [13, 0.5, 0, 5], [0.5, 10, -6.5, 0], [0.5, 10, 6.5, 0]] as const)
        spot.add(meshBox(M.cream, w, 0.1, d, x, 0, z));
      g.add(spot);
    }
    for (let i = 0; i < 7; i++) // crates + drums
      g.add(meshBox(i % 2 ? M.canvas : M.trunk, 1.5, 1.2, 1.5, 12 + (i % 3) * 1.9, 0.6 + Math.floor(i / 3) * 1.25, -14));
  }

  /** workshop diorama: tub + marbles, drawing board, crane, belt drive */
  private buildWorkshop(M: Mats): { marble: THREE.Mesh; hook: THREE.Group } {
    const [cx, , cz] = WORKSHOP_C, g = this.workshop;
    g.position.set(cx, 0, cz);
    g.add(meshBox(M.sand, 46, 0.8, 38, 0, 0, 0)); // yard slab, top y=0.4
    g.add(meshBox(M.ground, 110, 0.5, 90, 0, -0.55, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      g.add(meshBox(M.trunk, 0.45, 10.5, 0.45, sx * 13, 5.6, sz * 9));
    const roof = meshBox(M.rust, 29, 0.4, 21, 0, 11.1, 0); roof.rotation.z = 0.05; g.add(roof);
    g.add(meshBox(M.cream, 27, 10.5, 0.45, 0, 5.6, 9.2)); // back wall
    // Wallis tub: steel tank + water surface, marbles beside it
    const tub = new THREE.Group(); tub.position.set(4.2, 0.4, 5.2); g.add(tub);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.3, 1.5, 20, 1, true), M.steel);
    tank.position.y = 0.75; tank.castShadow = true; tub.add(tank);
    const tubWater = new THREE.Mesh(new THREE.CircleGeometry(2.42, 22),
      lam("bombTubWater", () => ({ color: "#3d5a70" })));
    tubWater.rotation.x = -Math.PI / 2; tubWater.position.y = 1.38; tub.add(tubWater);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.13, 8, 26), M.iron);
    rim.rotation.x = Math.PI / 2; rim.position.y = 1.5; tub.add(rim);
    const marble = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), M.rust);
    marble.castShadow = true; g.add(marble);
    for (let i = 0; i < 4; i++) {
      const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), i % 2 ? M.cream : M.slate);
      m2.position.set(7.6 + hh(i, 2) * 1.4, 0.68, 3.4 + hh(i, 3) * 1.6); g.add(m2);
    }
    // drawing board with bounce arcs (torus segments) + drum sketch
    const board = new THREE.Group(); board.position.set(9.5, 0.4, 7.6); board.rotation.y = -0.35; g.add(board);
    board.add(meshBox(M.cream, 6.4, 4.6, 0.3, 0, 3.1, 0));
    board.add(meshBox(M.trunk, 6.8, 0.35, 0.4, 0, 5.55, 0));
    for (const s of [-1, 1]) board.add(meshBox(M.trunk, 0.3, 1.6, 0.3, s * 2.8, 0.8, 0));
    for (let i = 0; i < 4; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.85 - i * 0.13, 0.055, 6, 20, Math.PI), M.slateDark);
      arc.position.set(-2.1 + i * 1.45, 2.1, -0.22); board.add(arc);
    }
    board.add(meshBox(M.slateDark, 5.6, 0.14, 0.1, 0, 2.05, -0.22)); // water line
    const sketch = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.9, 16), M.slate);
    sketch.rotation.z = Math.PI / 2; sketch.position.set(1.9, 4.3, -0.3); board.add(sketch);
    // gantry crane over the hero plane's bomb bay (local x=-4)
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      g.add(meshBox(M.iron, 0.4, 9.6, 0.4, -4 + sx * 5.5, 5.2, sz * 4.5));
    g.add(meshBox(M.iron, 12.4, 0.55, 0.7, -4, 10.1, -4.5));
    g.add(meshBox(M.iron, 12.4, 0.55, 0.7, -4, 10.1, 4.5));
    g.add(meshBox(M.steel, 0.7, 0.6, 9.6, -4, 9.7, 0));
    const hook = new THREE.Group(); hook.position.set(-4, 9.4, 0.6); g.add(hook);
    hook.add(meshBox(M.dark, 0.14, 5.2, 0.14, 0, -2.6, 0)); // cable (scaled in pose)
    hook.add(meshBox(M.rust, 1.1, 0.8, 1.1, 0, -5.4, 0)); // hook block
    // belt-drive motor beside the drum bay
    const motor = new THREE.Group(); motor.position.set(-8.6, 0.4, 3.4); g.add(motor);
    motor.add(meshBox(M.slateDark, 1.8, 1.5, 1.8, 0, 0.75, 0));
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.35, 18), M.iron);
    pulley.rotation.z = Math.PI / 2; pulley.position.set(1.05, 1.15, 0); motor.add(pulley);
    for (let i = 0; i < 6; i++)
      g.add(meshBox(i % 2 ? M.canvas : M.trunk, 1.5, 1.2, 1.5, 11 + (i % 3) * 1.9, 1.0 + Math.floor(i / 3) * 1.25, -6));
    return { marble, hook };
  }

  /** underwater cross-section: dam wall right, nets left, drum hugs down */
  private buildXray(M: Mats): { drum: THREE.Group; glow: THREE.Mesh } {
    const [cx, cy, cz] = XRAY_C, g = this.xray;
    g.position.set(cx, cy, cz);
    g.add(meshBox(M.cream, 30, 17, 3.5, 0, 0, 2.4)); // backing block
    const seaM = lam("bombXraySea", () => ({ color: "#33566e", transparent: true, opacity: 0.94 }));
    g.add(meshBox(seaM, 28, 9.5, 0.4, -1, -2.2, 0.2)); // water body
    g.add(meshBox(M.cream, 28, 0.45, 0.5, -1, 2.75, 0.2)); // waterline cap
    // dam wall on the right, crest + tower stub above the water
    g.add(meshBox(M.stone, 5.5, 15.5, 0.9, 11.2, -0.6, -0.2));
    g.add(meshBox(M.stoneDark, 6.4, 1.0, 1.0, 11.2, 7.4, -0.2));
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.0, 4.6, 12), M.stone);
    tower.position.set(11.2, 10, -0.2); g.add(tower);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.4, 12), M.slateDark);
    roof.position.set(11.2, 13.4, -0.2); g.add(roof);
    // torpedo net grid on the left + buoys
    const wire = new THREE.MeshBasicMaterial({ color: "#aebfc9", wireframe: true, transparent: true, opacity: 0.6 });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(9, 8.6, 9, 6), wire);
    grid.position.set(-8.5, -1.6, -0.5); g.add(grid);
    for (let i = 0; i < 4; i++) {
      const buoy = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 0.8, 4, 10), M.rust);
      buoy.rotation.z = Math.PI / 2; buoy.position.set(-12 + i * 2.4, 3.1, -0.5); g.add(buoy);
    }
    // skipping drum path: dotted arc of small spheres over the net
    for (let i = 0; i < 16; i++) {
      const u = i / 15, x = -13 + u * 20;
      const y = 3.1 + 2.6 * (1 - u * 0.75) * Math.abs(Math.sin(Math.PI * 4 * u));
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), M.cream);
      dot.position.set(x, y, -0.7); g.add(dot);
    }
    // the drum itself, hugging the wall (posed), + glowing base ring
    const drum = this.buildDrum(M); drum.scale.setScalar(1.25); g.add(drum);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.32, 10, 26), M.glow);
    glow.position.set(8.2, -6.4, -0.7); g.add(glow);
    // backspin arrows beside the drum
    const arrowM = lam("bombArrow", () => ({ color: "#c9a86a" }));
    for (const [x, y, rz] of [[5.2, 1.5, 2.4], [5.2, -3.4, 0.7]] as const) {
      const a = new THREE.Group();
      a.add(meshBox(arrowM, 0.5, 2.2, 0.4, 0, -0.5, 0));
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.4, 12), arrowM);
      head.position.y = 1.1; a.add(head);
      a.position.set(x, y, -0.8); a.rotation.z = rz; g.add(a);
    }
    return { drum, glow };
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
    const t = f / FPS, s = SHOTS[id - 1], st = bombState(id, t), tau = st.tau, L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    // moonlit night: dim blue-grey override of the day preset (dawn beat
    // uses the golden preset untouched). Characters stay readable.
    const night = s.light !== "golden";
    const grey = night ? 0.42 : 1;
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
    (night ? NIGHT_SKY : K.sky.c).forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(night ? "#26324a" : L.fog, this.fog.color); this.fog.near = night ? 40 : L.fogNear; this.fog.far = night ? 340 : L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = true; // moon at night, sun at dawn
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(night ? "#aebfe0" : L.sunDisc).multiplyScalar(night ? 0.55 : 1.3);
      (this.sunDisc.material as THREE.SpriteMaterial).color.set(night ? new THREE.Color(1.5, 1.65, 2.0) : new THREE.Color(6.0, 4.4, 2.4));
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
    }
    const W = this.WU, wc = night ? NIGHT_WATER : K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t * 0.8;

    this.poseBomb(id, t, st);
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      wallis: wallisPos(tau), pilot: pilotPos(tau), aimer: aimerPos(tau),
      engineer: engineerPos(tau), parked: st.parked,
      crew: tau >= 6 && tau < 9
        ? [[AIRFIELD_C[0] - 9, 0.4, AIRFIELD_C[2] - 4], [AIRFIELD_C[0] + 8, 0.4, AIRFIELD_C[2] + 6]] as V3[]
        : tau >= 54 && tau < 57
          ? [[AIRFIELD_C[0] + 10, 0.4, AIRFIELD_C[2] - 6]] as V3[]
          : [[-24, 24.4, DAM_Z + 1], [24, 24.4, DAM_Z + 1]] as V3[], // dam crest lookouts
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


  private poseBomb(id: number, t: number, st: BombState) {
    const tau = st.tau, mode = SHOTS[id - 1].mode;
    const diorama = mode === "nets" || mode === "hug";
    const ground = mode === "airfield" || mode === "dawn" || mode === "workshop" ||
      mode === "crane" || mode === "spin" || mode === "subscribe";
    this.airfield.visible = mode === "airfield" || mode === "dawn";
    this.workshop.visible = mode === "workshop" || mode === "crane" ||
      mode === "spin" || mode === "subscribe";
    this.xray.visible = diorama;
    this.dam.visible = !diorama && !ground;
    this.nets.visible = !diorama && !ground;
    this.floodDams.visible = mode === "flood";
    // water heave + net bob
    this.water.position.y = Math.sin(t * 1.25) * 0.07;
    this.nets.position.y = Math.sin(t * 1.6) * 0.14;
    this.nets.rotation.z = Math.sin(t * 0.9) * 0.006;

    // ---- hero Lancaster + drum ----
    const p = st.plane;
    this.hero.g.visible = !diorama;
    const bob = st.parked ? 0 : Math.sin(t * 2.1) * 0.22;
    this.hero.g.position.set(p[0], p[1] + bob, p[2]);
    this.hero.g.rotation.set(
      st.parked ? 0 : planePitch(tau),
      st.parked ? 0.5 : 0,
      st.parked ? 0 : planeRoll(tau),
    );
    const propRate = st.parked ? (mode === "airfield" ? 7 : 1.2) : 34;
    for (const pr of this.hero.props) pr.rotation.z = t * propRate;
    for (const pp of this.parkedPlanes)
      for (const pr of pp.props) pr.rotation.z = t * (mode === "airfield" ? 6 : 0.8);

    const d = drumPos(tau);
    this.drum.visible = !diorama && drumVisible(tau) && mode !== "airfield" && mode !== "dawn";
    if (mode === "crane") {
      // crane lifts the drum from the yard into the bomb bay
      const k = craneK(tau);
      const from: V3 = [WORKSHOP_C[0] + 1.5, 1.5, WORKSHOP_C[2] + 0.6];
      const to: V3 = [p[0], p[1] - 2.9, p[2] + 0.6];
      this.drum.position.set(
        from[0] + (to[0] - from[0]) * k,
        from[1] + (to[1] - from[1]) * k + Math.sin(k * Math.PI) * 1.6,
        from[2] + (to[2] - from[2]) * k,
      );
      this.drum.rotation.set(0, 0, Math.sin(t * 1.8) * 0.05 * (1 - k));
      this.craneHook.position.x = this.drum.position.x - WORKSHOP_C[0];
      this.craneHook.position.z = this.drum.position.z - WORKSHOP_C[2];
      this.craneHook.children[0].scale.y = Math.max(0.15, (9.4 - (this.drum.position.y + 1.2)) / 5.2);
      this.craneHook.children[1].position.y = -(9.4 - (this.drum.position.y + 1.2)) + 0.4;
    } else {
      this.drum.position.set(d[0], d[1] + (st.parked ? 0 : bob * 0.6), d[2]);
      this.drum.rotation.set(drumSpin(tau), 0, 0);
    }
    // spray crown at each skip touch
    const sk = st.spray;
    this.spray.visible = !diorama && sk > 0.04;
    this.spray.position.set(d[0], 0.95, d[2]);
    this.spray.scale.setScalar(0.5 + sk * 1.5);
    this.spray.rotation.y = t * 2.4;
    // converging spotlights ride under the plane
    this.spotCones.visible = st.spot > 0.03 && !diorama;
    this.spotCones.position.set(p[0], p[1] + bob, p[2]);
    this.spotCones.rotation.z = planeRoll(tau);

    // ---- dam life: searchlights sweep, guns track, crack + flood ----
    this.searchPivots.forEach((pv, i) => {
      pv.rotation.y = searchAng(tau + i * 2.1) * (i === 1 ? -0.8 : 1);
    });
    this.gunPivots.forEach((pv, i) => { pv.rotation.y = gunYaw(tau + i * 1.4); });
    this.crack.visible = st.crack > 0.02 && !diorama && !ground;
    this.crack.scale.y = Math.max(0.02, st.crack);
    this.floodJets.visible = st.flood > 0.02 && !diorama && !ground;
    this.floodJets.scale.set(0.4 + st.flood * 0.9, Math.max(0.02, st.flood), 0.4 + st.flood * 0.9);
    this.boomCol.visible = st.boom > 0.02 && !diorama && !ground;
    this.boomCol.scale.set(0.5 + st.boom * 0.8, Math.max(0.02, st.boom), 0.5 + st.boom * 0.8);
    this.boomCol.rotation.y = t * 0.7;

    // ---- fantasy fails + too-high/too-low demos ----
    const fb = bombFallK(tau);
    this.failBomb.visible = mode === "failbomb";
    this.failBomb.position.set(0, 24 - fb * 22.5, DAM_Z + 34 - fb * 12);
    this.failBomb.rotation.x = 0.5 + fb * 0.9;
    const bk = bombBurstK(tau);
    this.burst.visible = mode === "failbomb" && bk > 0.03;
    this.burst.position.set(0, 2.2, DAM_Z + 22);
    this.burst.scale.setScalar(0.4 + bk * 1.6);
    (this.burst.material as THREE.MeshBasicMaterial).opacity = 0.9 * bk;
    const tk = torpK(tau);
    this.torpedo.visible = mode === "failtorp";
    this.torpedo.position.set(1.5, -1.7 + Math.sin(t * 2.2) * 0.12, NET_Z + 26 - tk * 23.5);
    this.torpedo.rotation.z = tk >= 1 ? Math.sin(t * 7) * 0.03 : 0; // stuck shudder
    const dk = demoK(tau);
    this.demoDrums.forEach((dd, i) => {
      dd.visible = mode === "toohighlow";
      if (i === 0) { // too high: plunges and sinks with a sad bubble trail
        dd.position.set(-6.5, 12 - dk * 15.5, p[2] - 16);
        dd.rotation.x = -dk * 9;
      } else { // too low: leaps back up toward the plane, crew shock
        const leap = Math.sin(Math.min(1, dk * 1.15) * Math.PI);
        dd.position.set(6.5, 1.0 + leap * 9.5, p[2] - 16 + dk * 4);
        dd.rotation.x = -dk * 22;
      }
    });

    // ---- workshop marble skip in the tub ----
    const mk = marbleK(tau);
    this.marble.visible = this.workshop.visible;
    const mx = WORKSHOP_C[0] + 2.6 + mk * 3.2;
    const mz = WORKSHOP_C[2] + 5.2;
    const my = 2.15 + Math.abs(Math.sin(mk * Math.PI * 3)) * 0.85 * (1 - mk * 0.5);
    this.marble.position.set(mx - WORKSHOP_C[0], my - 0.4, mz - WORKSHOP_C[2]);

    // ---- x-ray diorama: net beat vs wall-hug beat ----
    if (diorama) {
      if (mode === "hug") {
        const k = clamp01((tau - 45) / 3);
        this.xrayDrum.position.set(7.6, 2.2 - k * 8.4, -0.7);
        this.xrayDrum.rotation.x = drumSpin(tau);
        this.xrayGlow.visible = k > 0.55;
        (this.xrayGlow.material as THREE.MeshBasicMaterial).opacity =
          0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * 5));
        const gs = 0.8 + k * 0.7;
        this.xrayGlow.scale.set(gs, gs, 1);
      } else {
        // nets beat: drum silhouette waits above the net line
        this.xrayDrum.position.set(-13 + clamp01((tau - 12) / 3) * 6, 4.6, -0.7);
        this.xrayDrum.rotation.x = drumSpin(tau);
        this.xrayGlow.visible = false;
      }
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
