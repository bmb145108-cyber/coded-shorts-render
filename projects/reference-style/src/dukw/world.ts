// DUKW "Truck Became Boat" world: coded amphibious truck (watertight hull,
// 6 wheels, propeller + rudder, cab lever), LCT ramp, sea, Normandy shore,
// workshop/designer/calendar/reject diorama, hull cross-section diorama,
// storm rescue boat, Normandy fleet, factory line, beach crane/dock.
// Fork-adapted from ../ddtank/world.ts: sky/light rig, water shader, clouds
// and cast-placement loop copied; tank replaced with coded DUKW.
// Palette: muted warm sand, soft sage, slate, olive hull — no saturated
// green, no logo. update(id, f, camera, scene) is a pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, quad, V, lam, Kit } from "../bridge/build";
import { ctex, rep, waterNear, waterFar, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, LFB, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, SHORE_Z, WORKSHOP_C, XRAY_C, FACTORY_C, SHOTS, camAt, dukwState, DukwState, V3, ShotDef,
  driverPos, engineerPos, officerPos, designerPos, sailorPos, boatPos, dukwPos,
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
  red: "#b04a3e", tyre: "#33302c",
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
/** cargo label plate: FOOD / FUEL / AMMO, cream on muted slate */
const labelTex = (word: string) => ctex(`dukwLabel${word}`, 256, 128, (g) => {
  g.fillStyle = "#efe6d4"; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "#5d6a72"; g.lineWidth = 10; g.strokeRect(8, 8, 240, 112);
  g.fillStyle = "#454e59"; g.font = "bold 58px sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(word, 128, 68);
});
/** designer board: hull curve sketch on cream paper */
const boardTex = () => ctex("dukwBoard", 512, 384, (g) => {
  g.fillStyle = "#f2ead8"; g.fillRect(0, 0, 512, 384);
  g.strokeStyle = "#5d6a72"; g.lineWidth = 7; g.lineCap = "round";
  g.beginPath(); // boat hull profile
  g.moveTo(60, 150); g.quadraticCurveTo(90, 290, 220, 300);
  g.lineTo(400, 300); g.quadraticCurveTo(460, 290, 470, 190);
  g.lineTo(452, 150); g.closePath(); g.stroke();
  g.beginPath(); g.moveTo(120, 150); g.lineTo(150, 84); g.lineTo(250, 84); g.lineTo(268, 150); g.stroke(); // cab
  for (const x of [150, 330, 405]) { g.beginPath(); g.arc(x, 308, 30, 0, 7); g.stroke(); } // wheels
  g.strokeStyle = "#9a5f4a"; g.lineWidth = 5;
  g.beginPath(); g.moveTo(40, 330); // waterline
  for (let x = 40; x <= 480; x += 44) g.quadraticCurveTo(x + 22, 318, x + 44, 330);
  g.stroke();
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

type DukwRig = {
  g: THREE.Group; wheels: THREE.Mesh[]; prop: THREE.Group; rudder: THREE.Group;
  lever: THREE.Group; hullSides: THREE.Mesh[]; labels: THREE.Mesh[]; wake: THREE.Mesh;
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
  private hero: DukwRig;
  private fleet: DukwRig[] = [];
  private factoryLine: DukwRig[] = [];
  private workshopDukw: DukwRig;
  private lct = new THREE.Group();
  private ramp: THREE.Group;
  private water: THREE.Mesh;
  private foamRing: THREE.Mesh;
  private bubbles: THREE.Mesh[] = [];
  private workshop = new THREE.Group();
  private calendarPages: THREE.Group[] = [];
  private stamp = new THREE.Group();
  private xray = new THREE.Group();
  private xrayGlow: THREE.Mesh;
  private factory = new THREE.Group();
  private stormBoat = new THREE.Group();
  private crane = new THREE.Group();
  private craneXs: THREE.Group[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    void kit; // coded scenery; kit kept for DUKW.tsx parity / future props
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
    M.sand = lam("dukwSand", () => ({ map: rep(speckle("dukwSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 30, 30) }));
    M.sandWet = lam("dukwSandWet", () => ({ map: rep(speckle("dukwSandWetTex", PAL.sandWet, ["#a98f62", "#cbb489"]), 20, 20) }));
    M.sageGround = lam("dukwSage", () => ({ map: rep(speckle("dukwSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sage = lam("dukwSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("dukwSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("dukwSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("dukwTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("dukwSlate", () => ({ color: PAL.slate }));
    M.hull = lam("dukwHull", () => ({ color: PAL.hull }));
    M.hullDark = lam("dukwHullDark", () => ({ color: PAL.hullDark }));
    M.canvas = lam("dukwCanvasMat", () => ({ color: PAL.canvas, side: THREE.DoubleSide }));
    M.canvasDark = lam("dukwCanvasDark", () => ({ color: PAL.canvasDark, side: THREE.DoubleSide }));
    M.cream = lam("dukwCream", () => ({ color: PAL.cream }));
    M.rust = lam("dukwRust", () => ({ color: PAL.rust }));
    M.red = lam("dukwRed", () => ({ color: PAL.red, transparent: true, opacity: 0.92 }));
    M.tyre = lam("dukwTyre", () => ({ color: PAL.tyre }));
    M.lct = lam("dukwLct", () => ({ color: PAL.lct }));
    M.lctDark = lam("dukwLctDark", () => ({ color: "#525c66" }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.foam = lam("dukwFoam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.8 }));
    M.glow = new THREE.MeshBasicMaterial({ color: "#ffe9b0", transparent: true, opacity: 0.4, depthWrite: false });
    M.board = lam("dukwBoardMat", () => ({ map: boardTex() }));

    // ---- shore: wet sand shelf, dry beach, bluff, trees, supply dump ----
    const b = new Batch();
    b.add(quadUp(-260, 260, -1.6, SHORE_Z + 6, 240, 40, 40), M.sandWet); // seabed
    for (let i = 0; i < 6; i++) { // beach slope as stacked shelves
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
    // supply dump on the beach road (payoff destination)
    for (let i = 0; i < 18; i++) {
      const x = 7 + (i % 6) * 2.1, z = -78 - Math.floor(i / 6) * 2.2, y = 2.9 + (i % 2) * 0.6;
      box(b, i % 3 ? M.trunk : M.canvasDark, x, y, z, x + 1.8, y + 1.3, z + 1.8);
    }
    for (let i = 0; i < 8; i++) { // fuel drums beside the dump
      const drum = new THREE.CylinderGeometry(0.55, 0.55, 1.5, 12);
      b.add(drum, i % 2 ? M.slate : M.rust,
        new THREE.Matrix4().makeTranslation(20 + (i % 4) * 1.5, 3.7, -78 - Math.floor(i / 4) * 1.6));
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
    waterM.customProgramCacheKey = () => "dukwWater1";
    this.water = new THREE.Mesh(quadUp(-280, 280, 0, -90, 260, 1, 1), waterM);
    this.water.receiveShadow = true;
    R.add(this.water);
    // foam ring hugging the hero hull + propeller bubbles
    this.foamRing = new THREE.Mesh(new THREE.RingGeometry(2.4, 4.2, 28), M.foam);
    this.foamRing.rotation.x = -Math.PI / 2; this.foamRing.position.y = 0.07;
    R.add(this.foamRing);
    const bubM = lam("dukwBubble", () => ({ color: "#eef4f2", transparent: true, opacity: 0.75 }));
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.09 + hh(i, 3) * 0.14, 8, 6), bubM);
      this.bubbles.push(s); R.add(s);
    }

    // ---- LCT landing craft astern ----
    this.ramp = this.buildLCT(M);
    R.add(this.lct);
    // ---- DUKWs: hero, Normandy fleet, factory line, workshop build ----
    this.hero = this.buildDukw(M, true); R.add(this.hero.g);
    for (let i = 0; i < 8; i++) { const d = this.buildDukw(M, false); this.fleet.push(d); R.add(d.g); }
    this.workshopDukw = this.buildDukw(M, false);
    this.buildWorkshop(M);
    R.add(this.workshop);
    R.add(this.stamp);
    // ---- x-ray cross-section diorama (-x) ----
    this.xrayGlow = this.buildXray(M);
    R.add(this.xray);
    // ---- factory diorama + storm boat + beach crane/dock ----
    for (let i = 0; i < 5; i++) { const d = this.buildDukw(M, false); this.factoryLine.push(d); this.factory.add(d.g); }
    this.buildFactory(M);
    R.add(this.factory);
    this.buildStormBoat(M);
    R.add(this.stormBoat);
    this.buildCrane(M);
    R.add(this.crane);
  }

  /** coded DUKW: watertight boat hull around a 6-wheel truck — bow wedge,
   *  coaming, open cab (windshield, steering wheel, power lever), cargo bed
   *  (crates / fuel drums / shells + label plates on the hero), 6 wheels,
   *  rear propeller + rudder, wake quad. Hull side plates slide in with
   *  hullK for the workshop assembly. Local frame: bow toward -z, hull
   *  base y=0, coaming top ~y=2.1. */
  private buildDukw(M: Mats, hero: boolean): DukwRig {
    const g = new THREE.Group();
    // hull body + bow wedge + stern plate
    g.add(meshBox(M.hull, 3.1, 1.5, 6.4, 0, 1.05, 0.5));
    const bow = new Batch();
    bow.add(quad(V(-1.55, 0.35, -2.7), V(1.55, 0.35, -2.7), V(1.55, 1.8, -3.7), V(-1.55, 1.8, -3.7), 1, 1), M.hull);
    bow.add(quad(V(-1.55, 0.35, -2.7), V(-0.7, 0.35, -3.9), V(-0.7, 1.8, -3.9), V(-1.55, 1.8, -3.7), 1, 1), M.hullDark);
    bow.add(quad(V(0.7, 0.35, -3.9), V(1.55, 0.35, -2.7), V(1.55, 1.8, -3.7), V(0.7, 1.8, -3.9), 1, 1), M.hullDark);
    bow.add(quad(V(-0.7, 1.8, -3.9), V(0.7, 1.8, -3.9), V(1.55, 1.8, -2.7), V(-1.55, 1.8, -2.7), 1, 1), M.hullDark); // foredeck
    bow.build(g);
    g.add(meshBox(M.hullDark, 3.16, 0.22, 7.3, 0, 1.86, 0.1)); // coaming rim
    g.add(meshBox(M.rust, 3.14, 0.3, 6.9, 0, 0.42, 0.3)); // waterline stripe
    // hull side plates (workshop assembly slides these in)
    const hullSides: THREE.Mesh[] = [];
    for (const s of [-1, 1]) {
      const plate = meshBox(M.hullDark, 0.14, 1.7, 6.6, s * 1.62, 1.05, 0.4);
      plate.userData.side = s;
      g.add(plate); hullSides.push(plate);
    }
    // open cab: floor, dash, windshield frame, seats, steering wheel, lever
    g.add(meshBox(M.hullDark, 2.7, 0.18, 2.0, 0, 1.55, -1.55));
    g.add(meshBox(M.slate, 2.7, 0.55, 0.3, 0, 1.95, -2.45)); // dash
    for (const s of [-1, 1]) {
      const post = meshBox(M.iron, 0.09, 1.15, 0.09, s * 1.28, 2.55, -2.5);
      post.rotation.x = 0.18; g.add(post);
      g.add(meshBox(M.canvasDark, 1.05, 0.75, 0.95, s * 0.66, 1.85, -1.15)); // seats
    }
    const screenTop = meshBox(M.iron, 2.65, 0.09, 0.09, 0, 3.12, -2.62);
    g.add(screenTop);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 8, 18), M.iron);
    wheel.position.set(-0.62, 2.3, -2.25); wheel.rotation.x = -0.5; wheel.castShadow = true; g.add(wheel);
    const lever = new THREE.Group(); lever.position.set(0.05, 1.7, -1.7); g.add(lever);
    const leverArm = meshBox(M.steel, 0.08, 0.85, 0.08, 0, 0.42, 0); lever.add(leverArm);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), M.red);
    knob.position.y = 0.9; knob.castShadow = true; lever.add(knob);
    g.add(meshBox(M.iron, 0.34, 0.3, 0.7, 0.05, 1.62, -1.7)); // lever gate box
    // cargo bed: crates, fuel drums, shells
    g.add(meshBox(M.hullDark, 2.8, 0.16, 3.4, 0, 1.62, 1.85));
    const labels: THREE.Mesh[] = [];
    const cargo: [string, number, number][] = [["FOOD", -0.85, 1.0], ["FUEL", 0.85, 1.9], ["AMMO", -0.85, 2.8]];
    cargo.forEach(([word, x, z], i) => {
      if (word === "FUEL") {
        for (let k = 0; k < 3; k++) {
          const drum = new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12);
          const dm = new THREE.Mesh(drum, k % 2 ? M.slate : M.rust);
          dm.position.set(x + (k - 1) * 0.55, 2.28, z + (k % 2) * 0.4);
          dm.castShadow = true; g.add(dm);
        }
      } else if (word === "AMMO") {
        g.add(meshBox(M.trunk, 1.5, 0.8, 1.3, x, 2.1, z));
        for (let k = 0; k < 4; k++) {
          const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.7, 4, 10), M.steel);
          shell.position.set(x - 0.45 + k * 0.3, 2.75, z); shell.castShadow = true; g.add(shell);
        }
      } else {
        g.add(meshBox(M.trunk, 1.5, 1.0, 1.4, x, 2.2, z));
        g.add(meshBox(M.canvasDark, 1.3, 0.7, 1.2, x + 0.1, 3.05, z));
      }
      if (hero) {
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.68),
          lam(`dukwLabelMat${word}`, () => ({ map: labelTex(word), side: THREE.DoubleSide })));
        plate.position.set(x, 3.85, z - 0.4);
        plate.castShadow = false;
        g.add(plate); labels.push(plate);
      }
      void i;
    });
    // six wheels: front axle + dual rear axles, hubs out
    const wheels: THREE.Mesh[] = [];
    for (const s of [-1, 1]) for (const z of [-2.35, 1.35, 2.65]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.42, 16), M.tyre);
      w.rotation.z = Math.PI / 2; w.position.set(s * 1.52, 0.56, z);
      w.castShadow = true; g.add(w); wheels.push(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 12), M.hullDark);
      hub.rotation.z = Math.PI / 2; hub.position.copy(w.position); g.add(hub);
    }
    // rear propeller on a shaft + rudder behind it
    const prop = new THREE.Group(); prop.position.set(0, 0.62, 3.95); g.add(prop);
    g.add(meshBox(M.steel, 0.14, 0.14, 0.9, 0, 0.78, 3.6)); // shaft strut
    for (let i = 0; i < 3; i++) {
      const blade = meshBox(M.iron, 0.2, 1.05, 0.06, 0, 0.48, 0);
      const holder = new THREE.Group(); holder.rotation.z = (i / 3) * Math.PI * 2;
      holder.add(blade); prop.add(holder);
    }
    const hub2 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), M.steel);
    prop.add(hub2);
    const rudder = new THREE.Group(); rudder.position.set(0, 1.15, 4.35); g.add(rudder);
    rudder.add(meshBox(M.hullDark, 0.1, 1.25, 0.75, 0, -0.45, 0.3));
    // wake foam quad trailing astern
    const wake = new THREE.Mesh(quad(V(-1.9, 0, 3.9), V(1.9, 0, 3.9), V(3.2, 0, 11.5), V(-3.2, 0, 11.5), 1, 1), M.foam);
    wake.position.y = -0.42; g.add(wake);
    return { g, wheels, prop, rudder, lever, hullSides, labels, wake };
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
    g.add(meshBox(M.sand, 36, 0.8, 32, 0, 0, 0)); // yard slab, top y=0.4
    g.add(meshBox(M.sageGround, 95, 0.5, 85, 0, -0.5, 0));
    // open shed: posts + roof, back wall
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      g.add(meshBox(M.trunk, 0.4, 7.5, 0.4, sx * 10, 4.15, sz * 7.5));
    const roof = meshBox(M.rust, 22, 0.35, 17.5, 0, 8.1, 0); roof.rotation.z = 0.06; g.add(roof);
    g.add(meshBox(M.cream, 21, 7.5, 0.4, 0, 4.15, 7.7));
    for (let i = 0; i < 8; i++) // crates + steel plate stack
      g.add(meshBox(i % 2 ? M.steel : M.trunk, 1.6, 1.1, 1.6, 7.6 - (i % 4) * 1.9, 0.95 + Math.floor(i / 4) * 1.15, 5.6));
    // designer drawing board on an easel (hull curve sketch)
    const board = new THREE.Group(); board.position.set(-4.4, 0.4, 4.4); board.rotation.y = 0.5; g.add(board);
    const sheet = meshBox(M.board, 3.4, 2.55, 0.12, 0, 2.5, 0); sheet.rotation.x = -0.16; board.add(sheet);
    for (const s of [-1, 1]) {
      const leg = meshBox(M.trunk, 0.14, 3.6, 0.14, s * 1.3, 1.5, 0.25);
      leg.rotation.x = 0.22; board.add(leg);
    }
    // little sailboat silhouette beyond the shed opening (yacht designer)
    const sail = new THREE.Group(); sail.position.set(-13.5, 0.4, -6); sail.rotation.y = 0.7; g.add(sail);
    sail.add(meshBox(M.cream, 1.5, 0.8, 4.6, 0, 0.7, 0));
    sail.add(meshBox(M.trunk, 0.12, 4.6, 0.12, 0, 3.2, 0));
    const sailTri = new THREE.Mesh(quad(V(0, 1.4, 0.15), V(0, 5.2, 0.15), V(0, 1.6, 2.1), V(0, 1.6, 2.1), 1, 1),
      lam("dukwSail", () => ({ color: "#efe6d4", side: THREE.DoubleSide })));
    sailTri.castShadow = true; sail.add(sailTri);
    // wall calendar with flipping pages (42 days)
    const cal = new THREE.Group(); cal.position.set(5.6, 0.4, -4.6); cal.rotation.y = -0.45; g.add(cal);
    cal.add(meshBox(M.trunk, 0.18, 4.6, 0.18, -1.5, 2.3, 0));
    cal.add(meshBox(M.trunk, 0.18, 4.6, 0.18, 1.5, 2.3, 0));
    cal.add(meshBox(M.red, 3.4, 0.8, 0.16, 0, 4.55, 0)); // calendar header
    for (let i = 0; i < 7; i++) {
      const pivot = new THREE.Group(); pivot.position.set(0, 4.15, 0.06 + i * 0.035);
      const page = meshBox(i === 6 ? M.red : M.cream, 3.1, 3.3, 0.05, 0, -1.65, 0);
      pivot.add(page); cal.add(pivot); this.calendarPages.push(pivot);
    }
    // red X stamp hovering over the workshop DUKW (rejection beat)
    const stampM = M.red;
    for (const rz of [0.78, -0.78]) {
      const bar = meshBox(stampM, 0.85, 7.6, 0.3, 0, 0, 0);
      bar.rotation.z = rz; this.stamp.add(bar);
    }
    this.stamp.position.set(cx - 0.5, 3.6, cz - 3.4);
    this.stamp.rotation.y = 0.35;
    // workshop DUKW under assembly
    const wd = this.workshopDukw;
    wd.g.position.set(-0.5, 0.4, -0.5); wd.g.rotation.y = 0.35;
    g.add(wd.g);
  }

  private buildXray(M: Mats): THREE.Mesh {
    const [cx, cy, cz] = XRAY_C, g = this.xray;
    g.position.set(cx, cy, cz);
    // cross-section block: sea around an ordinary truck inside a boat hull
    g.add(meshBox(M.cream, 27, 15, 3.5, 0, 0, 2.2));
    const seaM = lam("dukwXraySea", () => ({ color: "#5e8288", transparent: true, opacity: 0.92 }));
    g.add(meshBox(seaM, 25, 6.2, 0.4, 0, -1.6, 0.2)); // water body
    g.add(meshBox(M.cream, 25, 0.45, 0.5, 0, 1.75, 0.2)); // waterline cap
    // glowing boat-hull outline (the watertight steel skin)
    const glow = meshBox(M.glow, 15.5, 4.4, 0.3, 0, -0.3, -0.5);
    glow.castShadow = false; g.add(glow);
    for (const s of [-1, 1]) g.add(meshBox(M.hullDark, 0.4, 4.6, 0.6, s * 7.7, -0.3, -0.1));
    g.add(meshBox(M.hullDark, 15.8, 0.5, 0.65, 0, 1.95, -0.1)); // coaming line
    const bowPlate = meshBox(M.hullDark, 3.4, 0.45, 0.6, -8.6, -1.6, -0.1);
    bowPlate.rotation.z = 0.65; g.add(bowPlate);
    // ordinary truck silhouette inside: cab, bed, six-wheel hint, cargo
    g.add(meshBox(M.hull, 11.5, 1.7, 0.6, 0.4, -0.7, -0.1)); // chassis/bed
    g.add(meshBox(M.hull, 3.2, 2.6, 0.6, -4.4, 1.15, -0.1)); // cab
    g.add(meshBox(M.slate, 2.4, 1.1, 0.65, -4.6, 1.75, -0.1)); // windshield
    g.add(meshBox(M.trunk, 4.6, 1.9, 0.6, 3.4, 1.15, -0.1)); // cargo crates
    for (const x of [-4.6, 2.2, 4.8]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.6, 16), M.tyre);
      w.rotation.x = Math.PI / 2; w.position.set(x, -2.15, -0.1); w.castShadow = true; g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.65, 12), M.hullDark);
      hub.rotation.x = Math.PI / 2; hub.position.set(x, -2.15, -0.1); g.add(hub);
    }
    // propeller + rudder astern, buoyancy arrows
    const prop = meshBox(M.iron, 0.35, 2.2, 0.4, 7.3, -1.7, -0.1); prop.rotation.z = 0.5; g.add(prop);
    g.add(meshBox(M.hullDark, 0.4, 2.0, 0.5, 8.3, -1.5, -0.1));
    const arrowM = lam("dukwArrow", () => ({ color: "#7d9b6e" }));
    const arrow = (x: number, y: number) => {
      const a = new THREE.Group();
      a.add(meshBox(arrowM, 0.55, 2.4, 0.4, 0, -0.6, 0));
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.5, 12), arrowM);
      head.position.y = 1.2; head.castShadow = true; a.add(head);
      a.position.set(x, y, -0.8); g.add(a);
    };
    arrow(-10.5, -1.4); arrow(10.5, -1.4); arrow(0, -4.8);
    return glow;
  }

  private buildFactory(M: Mats) {
    const [cx, , cz] = FACTORY_C, g = this.factory;
    g.position.set(cx, 0, cz);
    g.add(meshBox(M.sand, 52, 0.8, 30, 0, 0, 0)); // floor slab, top y=0.4
    g.add(meshBox(M.sageGround, 110, 0.5, 80, 0, -0.5, 0));
    // long shed: posts, roof, back wall, gantry frames over the line
    for (let i = 0; i < 6; i++) for (const sz of [-1, 1])
      g.add(meshBox(M.trunk, 0.45, 9, 0.45, -22 + i * 9, 4.9, sz * 9));
    const roof = meshBox(M.slate, 50, 0.4, 20.5, 0, 9.7, 0); roof.rotation.z = 0.04; g.add(roof);
    g.add(meshBox(M.cream, 49, 9, 0.4, 0, 4.9, 9.4));
    for (let i = 0; i < 5; i++) { // gantry hoists
      const x = -18 + i * 9;
      for (const s of [-1, 1]) g.add(meshBox(M.steel, 0.3, 6.4, 0.3, x, 3.6, s * 3.4));
      g.add(meshBox(M.steel, 0.35, 0.35, 7.4, x, 6.8, 0));
      g.add(meshBox(M.iron, 0.1, 2.2, 0.1, x, 5.6, 0));
      g.add(meshBox(M.rust, 0.7, 0.6, 0.7, x, 4.4, 0));
    }
    g.add(meshBox(M.iron, 46, 0.35, 4.6, 0, 0.55, 0)); // conveyor bed
    for (let i = 0; i < 10; i++) // crates waiting at the end of the line
      g.add(meshBox(i % 2 ? M.trunk : M.canvasDark, 1.6, 1.2, 1.6, 19 - (i % 5) * 2, 1.0 + Math.floor(i / 5) * 1.25, 6.4));
  }

  private buildStormBoat(M: Mats) {
    const g = this.stormBoat;
    g.add(meshBox(M.rust, 3.4, 1.5, 7.6, 0, 0.75, 0)); // hull
    const bow = new Batch();
    bow.add(quad(V(-1.7, 0.1, -3.8), V(1.7, 0.1, -3.8), V(0.4, 1.5, -5.2), V(-0.4, 1.5, -5.2), 1, 1), M.rust);
    bow.build(g);
    g.add(meshBox(M.cream, 2.6, 0.25, 7.8, 0, 1.6, 0)); // gunwale
    g.add(meshBox(M.cream, 2.2, 1.7, 2.2, 0, 2.4, 1.9)); // little cabin
    g.add(meshBox(M.slate, 2.4, 0.3, 2.4, 0, 3.4, 1.9));
    g.add(meshBox(M.trunk, 0.14, 5.2, 0.14, 0, 4.0, -1.4)); // mast, sail gone
    const rag = meshBox(M.canvas, 0.08, 1.6, 1.1, 0.1, 4.6, -0.8);
    rag.rotation.z = 0.4; g.add(rag); // torn sail scrap
    for (let i = 0; i < 4; i++) // barrels lashed on deck
      g.add(meshBox(i % 2 ? M.trunk : M.canvasDark, 0.95, 0.95, 0.95, -0.9 + (i % 2) * 1.8, 2.05, -2.6 + Math.floor(i / 2) * 1.3));
  }

  private buildCrane(M: Mats) {
    const g = this.crane;
    g.position.set(13, 0, -58);
    // dock planks running into the shallows + a harbour crane beside them
    for (let i = 0; i < 7; i++)
      g.add(meshBox(M.trunk, 4.6, 0.3, 1.7, 0, 1.15, 8 - i * 1.85));
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++)
      g.add(meshBox(M.trunk, 0.32, 2.4, 0.32, sx * 2.1, 0.1, 7 - i * 3.6));
    const crane = new THREE.Group(); crane.position.set(6.5, 1.0, -2); g.add(crane);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      crane.add(meshBox(M.steel, 0.35, 9.5, 0.35, sx * 1.7, 4.75, sz * 1.7));
    crane.add(meshBox(M.slate, 4.4, 2.2, 4.4, 0, 10.4, 0)); // cab house
    const jib = meshBox(M.steel, 0.4, 0.4, 13, 0, 12.6, -4.5);
    jib.rotation.x = -0.42; crane.add(jib);
    crane.add(meshBox(M.iron, 0.09, 6.5, 0.09, 0, 10.8, -9.6)); // cable
    crane.add(meshBox(M.trunk, 2.0, 1.6, 2.0, 0, 6.9, -9.6)); // hanging crate
    // red X marks over crane + dock (no crane, no dock beat)
    const mkX = (x: number, y: number, z: number, s: number) => {
      const xg = new THREE.Group(); xg.position.set(x, y, z);
      for (const rz of [0.78, -0.78]) {
        const bar = meshBox(M.red, 0.7 * s, 6.4 * s, 0.28, 0, 0, 0);
        bar.rotation.z = rz; xg.add(bar);
      }
      g.add(xg); this.craneXs.push(xg);
    };
    mkX(6.5, 7.5, -4.5, 1.15);
    mkX(0, 3.4, 3.5, 0.8);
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
    const t = f / FPS, s = SHOTS[id - 1], st = dukwState(id, t), tau = st.tau, L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    // storm grey mood: dim sun + closer fog while the rescue runs
    const grey = tau >= 33 && tau < 39 ? 0.55 : 1;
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

    this.poseScene(id, t, st);
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      driver: driverPos(tau), engineer: engineerPos(tau), officer: officerPos(tau),
      designer: designerPos(),
      sailors: [0, 1, 2, 3, 4, 5, 6].map((i) => sailorPos(tau, i)),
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

  private poseDukw(rig: DukwRig, pos: V3, t: number, o: {
    sea: number; prop: number; wheel: number; lever: number; rudder: number;
    hull: number; label: number; pitch?: number; roll?: number; yaw?: number; phase?: number;
  }) {
    const ph = o.phase ?? 0;
    const bob = Math.sin(t * 1.7 + ph) * 0.14 * o.sea + Math.sin(t * 2.9 + ph * 2) * 0.06 * o.sea
      + Math.abs(Math.sin(t * 9 + ph)) * 0.05 * o.wheel * (1 - o.sea); // land bounce
    rig.g.position.set(pos[0], pos[1] + bob, pos[2]);
    rig.g.rotation.set(
      (o.pitch ?? 0) + Math.sin(t * 1.45 + ph) * 0.032 * o.sea,
      o.yaw ?? 0,
      (o.roll ?? 0) + Math.sin(t * 1.15 + ph * 1.7) * 0.045 * o.sea,
    );
    for (const w of rig.wheels) w.rotation.x = t * 4.5 * o.wheel + ph;
    rig.prop.rotation.z = t * 16 * o.prop + ph;
    rig.rudder.rotation.y = o.rudder;
    rig.lever.rotation.x = -0.55 + o.lever * 1.0;
    // hull side plates slide home as assembly completes
    for (const plate of rig.hullSides) {
      const side = plate.userData.side as number;
      plate.position.x = side * (1.62 + (1 - o.hull) * 1.5);
      plate.position.y = 1.05 + (1 - o.hull) * 0.7;
    }
    // cargo labels pop in with a little overshoot, then hold
    rig.labels.forEach((plate, i) => {
      const k = Math.max(0, Math.min(1, o.label * 1.5 - i * 0.22));
      const pop = k <= 0 ? 0 : 0.6 + 0.55 * Math.sin(Math.min(1, k) * Math.PI * 0.62);
      plate.scale.setScalar(Math.max(0.001, pop));
      plate.visible = k > 0;
    });
    rig.wake.visible = o.prop > 0.08;
  }

  private poseScene(id: number, t: number, st: DukwState) {
    const tau = st.tau;
    const workshopShot = id === 4 || id === 9 || id === 10 || id === 11;
    const diorama = workshopShot || id === 5 || id === 17;
    this.workshop.visible = workshopShot;
    this.xray.visible = id === 5;
    if (id === 5) (this.xrayGlow.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.2 * (0.5 + 0.5 * Math.sin(t * 3.2));
    this.factory.visible = id === 17;
    // calendar pages flip one after another (42 days), stamp slams + fades
    this.calendarPages.forEach((pivot, i) => {
      const k = Math.max(0, Math.min(1, st.calendar * 1.6 - i * 0.11));
      pivot.rotation.x = -k * 2.65;
    });
    this.stamp.visible = workshopShot && st.stamp > 0.02;
    const stampPop = st.stamp <= 0 ? 0.001 : 1.45 - 0.45 * Math.min(1, st.stamp * 2.2);
    this.stamp.scale.setScalar(stampPop);
    this.stamp.rotation.z = (1 - st.stamp) * 0.12;
    // sea surface heave + foam ring around hero hull
    this.water.position.y = Math.sin(t * 1.3) * 0.08 * st.sea;
    const hp = dukwPos(tau);
    this.foamRing.visible = !diorama && st.prop > 0.1;
    this.foamRing.position.set(hp[0], 0.07 + Math.sin(t * 2.2) * 0.05 * st.sea, hp[2]);
    const fr = 1 + 0.1 * Math.sin(t * 2.6) * st.sea;
    this.foamRing.scale.set(fr, fr * 1.4, 1);
    // propeller bubbles streaming astern
    this.bubbles.forEach((s, i) => {
      const age = (t * 0.55 + hh(i, 7)) % 1;
      s.visible = !diorama && st.prop > 0.1;
      s.position.set(
        hp[0] + (hh(i, 8) - 0.5) * 2.2 + Math.sin(t * 3 + i) * 0.2,
        -0.25 + age * 0.5,
        hp[2] + 4.2 + age * 7,
      );
      s.scale.setScalar(Math.max(0.01, (0.6 + age) * st.prop));
    });
    // LCT: gentle roll at anchor, ramp down
    this.lct.rotation.z = Math.sin(t * 0.9) * 0.008 * (0.4 + st.sea);
    this.lct.position.y = Math.sin(t * 1.1) * 0.12 * st.sea;
    this.ramp.rotation.x = -0.32 * st.ramp;
    this.lct.visible = !diorama;
    // hero DUKW
    this.hero.g.visible = !diorama;
    const list = tau >= 33 && tau < 39 ? 0.1 * Math.sin((tau - 33) / 6 * Math.PI) : 0;
    this.poseDukw(this.hero, hp, t, {
      sea: st.sea, prop: st.prop, wheel: st.wheel, lever: st.lever,
      rudder: st.rudder, hull: 1, label: st.label, roll: list,
    });
    // storm boat rocking hard, sailors' starting point
    const bp = boatPos(tau);
    this.stormBoat.visible = !diorama && tau >= 30 && tau < 42;
    this.stormBoat.position.set(bp[0], bp[1] - 0.35, bp[2]);
    this.stormBoat.rotation.set(Math.sin(t * 1.6) * 0.07 * st.sea, 0.5, Math.sin(t * 1.25) * 0.13 * st.sea);
    // Normandy fleet: eight DUKWs abreast swimming ashore, then up the sand
    this.fleet.forEach((rig, i) => {
      const x = -28 + i * 8, z = -12 - st.fleet * 40 + (i % 2) * 4;
      rig.g.visible = !diorama && tau >= 38;
      this.poseDukw(rig, [x, -0.55 + st.fleet * 1.55, z], t, {
        sea: st.sea * 0.8, prop: tau < 47 ? 0.9 : 0.1, wheel: tau >= 46 ? 1 : 0.3,
        lever: 1, rudder: Math.sin(t * 0.6 + i) * 0.2, hull: 1, label: 0, phase: i * 1.9,
      });
    });
    // workshop DUKW: hull plates close around the truck on the flashback
    this.poseDukw(this.workshopDukw, [0, 0, 0], t, {
      sea: 0, prop: 0, wheel: 0, lever: st.lever, rudder: 0,
      hull: st.hull, label: 0,
    });
    this.workshopDukw.g.position.set(-0.5, 0.4, -0.5);
    this.workshopDukw.g.rotation.set(0, 0.35, 0);
    this.workshopDukw.wake.visible = false;
    // factory line: DUKWs advance along the conveyor, hulls closing in turn
    this.factoryLine.forEach((rig, i) => {
      const x = -18 + i * 9 + st.factory * 7;
      const hull = Math.max(0.1, Math.min(1, 0.25 + st.factory * 1.1 - i * 0.14));
      this.poseDukw(rig, [x, 0.75, 0], t, {
        sea: 0, prop: 0, wheel: 0.25, lever: 0, rudder: 0, hull, label: 0, phase: i * 2.3,
      });
      rig.g.rotation.y = Math.PI / 2; // nose along the line (+x)
      rig.wake.visible = false;
    });
    // beach crane + dock with red X marks (no crane, no dock)
    this.crane.visible = !diorama && tau >= 48 && tau < 60;
    this.craneXs.forEach((xg, i) => {
      const k = Math.max(0.001, Math.min(1, st.noCrane * 1.6 - i * 0.25));
      xg.scale.setScalar(k * (1.3 - 0.3 * k));
      xg.visible = st.noCrane > 0.03;
    });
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
