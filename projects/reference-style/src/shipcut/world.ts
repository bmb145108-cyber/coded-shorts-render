// Ship Cut in Two world: Rotterdam dry dock, cruise ship split into bow /
// midsection / stern groups (simple z/x/y translation, script difficulty
// 3/5), gantry cranes, skids, weld sparks, laser lines, calendar board,
// Panama lock walls for the squeeze beat. Fork pattern from ../boat/world.ts
// (sky/light rig, water shader, cast-placement loop); scenery is new.
// Muted warm palette, no saturated green, no logo/watermark.
// update(id, f, camera, scene) is a pure function of id + f.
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
  FPS, SHOTS, DIAGRAM_C, diagramShot, camAt, shipState,
  captainPos, engineerPos, welderPos, craneOpPos, guidePos, passengerPos,
  ShipState, V3, ShotDef,
} from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_cone", "tree", "hedge", "lantern"];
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
  sand: "#d9c49a", sage: "#8aa578", sageDark: "#718c62", sagePale: "#a9ba92",
  slate: "#5d6a72", concrete: "#a49a8a", concreteDark: "#877d6e", cream: "#f0e9da",
  hullWhite: "#f4efe2", navy: "#2e3a52", rust: "#9a5f4a", steel: "#7d858c",
  trunk: "#7a6753", lifeboat: "#c97e4e", funnel: "#46536b",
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
const labelTex = (key: string, text: string, sub = "") => ctex(key, 512, 256, (g) => {
  g.fillStyle = "rgba(43,48,54,0.88)";
  g.beginPath(); g.roundRect(16, 48, 480, 160, 36); g.fill();
  g.fillStyle = "#f5eedd"; g.textAlign = "center";
  g.font = "900 84px Arial"; g.fillText(text, 256, sub ? 138 : 158);
  if (sub) { g.font = "700 50px Arial"; g.fillStyle = "#e8c88f"; g.fillText(sub, 256, 194); }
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
  private bow = new THREE.Group();
  private stern = new THREE.Group();
  private mid = new THREE.Group();
  private barge = new THREE.Group();
  private tugs: THREE.Group[] = [];
  private dockWater: THREE.Mesh;
  private gateL: THREE.Mesh; private gateR: THREE.Mesh;
  private trolley = new THREE.Group();
  private craneCables: Strand[] = [];
  private skidCables: Strand[] = [];
  private sparks: THREE.Mesh[] = [];
  private seamGlow: THREE.Mesh[] = [];
  private markLine: THREE.Mesh;
  private laserLines: THREE.Mesh[] = [];
  private cableTangle: Strand[] = [];
  private calendar = new THREE.Group();
  private calPages: THREE.Mesh[] = [];
  private lockWalls = new THREE.Group();
  private diagram = new THREE.Group();
  private diagramParts: Record<string, THREE.Group> = {};
  private labels: Record<string, THREE.Mesh> = {};
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    void kit;
    const R = this.root, M: Mats = {};
    // ---- sky + light (panama rig) ----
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
      m.position.set(Math.cos(a) * d, 130 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }

    // ---- materials (muted warm) ----
    M.concrete = lam("shipConcrete", () => ({ map: rep(stoneHD("shipStone", ["#b3a892", "#a49a8a", "#bcb09a", "#948a78"], "#6f675a"), 1, 1) }));
    M.dockFloor = lam("shipDockFloor", () => ({ map: rep(speckle("shipFloorTex", "#8d8474", ["#7a7262", "#9d9482", "#6b6355"]), 30, 30) }));
    M.sageGround = lam("shipSage", () => ({ map: rep(speckle("shipSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sage = lam("shipSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("shipSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("shipSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("shipTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("shipSlate", () => ({ color: PAL.slate }));
    M.cream = lam("shipCream", () => ({ color: PAL.cream }));
    M.hull = lam("shipHull", () => ({ color: PAL.hullWhite }));
    M.navy = lam("shipNavy", () => ({ color: PAL.navy }));
    M.funnel = lam("shipFunnel", () => ({ color: PAL.funnel }));
    M.rust = lam("shipRust", () => ({ color: PAL.rust }));
    M.lifeboat = lam("shipLifeboat", () => ({ color: PAL.lifeboat }));
    M.glass = lam("shipGlass", () => ({ color: "#3e4f5c" }));
    M.balcony = lam("shipBalcony", () => ({ color: "#d8cfba" }));
    M.deckTan = lam("shipDeckTan", () => ({ color: "#c9b18c" }));
    M.cutFace = lam("shipCutFace", () => ({ color: "#e3d5b8" }));
    M.cabinDoor = lam("shipCabinDoor", () => ({ color: "#8a6f52" }));
    M.foam = lam("shipFoam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.85 }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.craneYellow = lam("shipCrane", () => ({ color: "#c9a24e" }));
    M.spark = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.4, 0.7) });
    M.glowHot = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.1, 0.35), transparent: true, opacity: 0 });
    M.laser = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 3.2, 0.9), transparent: true, opacity: 0 });
    M.mark = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.5, 0.4), transparent: true, opacity: 0.9 });

    // ---- static scenery: dry dock basin, quay, yard, hills, trees ----
    const b = new Batch();
    // ground apron around dock + far banks
    b.add(quadUp(-260, 260, -0.4, -260, 260, 60, 60), M.sageGround);
    // dock basin: floor, stepped side walls, end wall (+z), gate sill (-z)
    box(b, M.dockFloor, -17, -1.6, -58, 17, 0, 58, 6); // floor y=0
    for (const s of [-1, 1]) {
      box(b, M.concrete, s > 0 ? 17 : -23, 0, -58, s > 0 ? 23 : -17, 3.2, 58, 5); // lower step
      box(b, M.concrete, s > 0 ? 23 : -30, 0, -58, s > 0 ? 30 : -23, 6.4, 58, 5); // upper step / quay edge
      box(b, M.dockFloor, s > 0 ? 30 : -70, 6.2, -70, s > 0 ? 70 : -30, 6.6, 70, 8); // quay apron
    }
    box(b, M.concrete, -23, 0, 52, 23, 6.4, 58, 5); // stern end wall
    box(b, M.concreteDark, -17, -1.6, -60, 17, 0.4, -56, 4); // gate sill
    // keel blocks under hull line + side shores
    for (let z = -46; z <= 46; z += 6) box(b, M.trunk, -1.6, 0, z - 1, 1.6, 2, z + 1);
    for (let z = -42; z <= 42; z += 12) for (const s of [-1, 1])
      box(b, M.iron, s > 0 ? 9.5 : -10.3, 0, z - 0.4, s > 0 ? 10.3 : -9.5, 4.6, z + 0.4);
    // skid rails under bow travel path
    for (const sx of [-6, 6]) box(b, M.steel, sx - 0.35, 0, -52, sx + 0.35, 0.5, -2);
    for (let z = -50; z <= -4; z += 4) box(b, M.trunk, -7.4, 0, z - 0.4, 7.4, 0.3, z + 0.4);
    // quay clutter: containers, crates, sheds, lamp posts
    const contM = [M.rust, M.sageDark, M.slate, M.funnel];
    for (let i = 0; i < 14; i++) {
      const s = i % 2 ? 1 : -1, x = s * (38 + hh(i, 1) * 22), z = -56 + hh(i, 2) * 112;
      box(b, contM[i % 4], x - 3, 6.6, z - 6, x + 3, 9.4, z + 6, 2);
      if (hh(i, 3) > 0.55) box(b, contM[(i + 1) % 4], x - 3, 9.4, z - 6, x + 3, 12.2, z + 6, 2);
    }
    for (const [sx, sz] of [[-46, 30], [48, -34], [-44, -44]] as const) {
      box(b, M.cream, sx - 9, 6.6, sz - 7, sx + 9, 13, sz + 7, 3);
      box(b, M.slate, sx - 9.6, 13, sz - 7.6, sx + 9.6, 14.2, sz + 7.6);
      box(b, M.glass, sx - 7, 10.4, sz - 7.2, sx + 7, 12, sz - 6.9);
    }
    for (let z = -48; z <= 48; z += 16) for (const s of [-1, 1]) {
      box(b, M.iron, s * 26.5 - 0.15, 6.4, z - 0.15, s * 26.5 + 0.15, 13.4, z + 0.15);
      box(b, M.cream, s * 26.5 - 0.7, 13.4, z - 0.7, s * 26.5 + 0.7, 14, z + 0.7);
    }
    // scaffolding towers at both seams (welders stand here)
    for (const [sx, sz] of [[11.5, -8], [-11.5, 8]] as const) {
      for (const [ox, oz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]] as const)
        box(b, M.steel, sx + ox - 0.14, 0, sz + oz - 0.14, sx + ox + 0.14, 6.2, sz + oz + 0.14);
      box(b, M.deckTan, sx - 2, 6.0, sz - 2, sx + 2, 6.3, sz + 2);
      box(b, M.deckTan, sx - 2, 3.0, sz - 2, sx + 2, 3.25, sz + 2);
    }
    // soft hills + round sage trees beyond the yard
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1, x = s * (130 + hh(i, 1) * 140), z = -220 + hh(i, 2) * 440, r = 48 + hh(i, 3) * 60;
      b.add(new THREE.SphereGeometry(r, 18, 12), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.6, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    for (let i = 0; i < 70; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (76 + hh(i, 4) * 90), z = -170 + hh(i, 5) * 340;
      const h = 6 + hh(i, 6) * 5, r = 2.4 + hh(i, 7) * 2;
      b.add(new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 8), M.trunk,
        new THREE.Matrix4().makeTranslation(x, h * 0.27, z));
      const mats = [M.sage, M.sageDark, M.sagePale];
      for (let k = 0; k < 3; k++)
        b.add(new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10), mats[(i + k) % 3],
          new THREE.Matrix4().compose(V(x + (hh(i, 8 + k) - 0.5) * r, h * 0.55 + k * r * 0.62, z + (hh(i, 11 + k) - 0.5) * r),
            new THREE.Quaternion(), V(1, 0.82, 1)));
    }
    b.build(R);

    // dock gates (swing open for arrival/exit, poseShip)
    this.gateL = meshBox(M.slate, 17, 7.5, 1.2, -8.5, 2.2, -57);
    this.gateR = meshBox(M.slate, 17, 7.5, 1.2, 8.5, 2.2, -57);
    R.add(this.gateL, this.gateR);
    // gantry crane: legs on quay rails, beam across dock, trolley moves in x
    const crane = new THREE.Group();
    for (const s of [-1, 1]) {
      crane.add(meshBox(M.craneYellow, 1.6, 26, 1.6, s * 21, 19.4, -19));
      crane.add(meshBox(M.craneYellow, 1.6, 26, 1.6, s * 21, 19.4, -13));
      crane.add(meshBox(M.craneYellow, 2.2, 1.6, 9, s * 21, 7.2, -16));
      const diag = meshBox(M.craneYellow, 0.7, 15, 0.7, s * 21, 15, -16);
      diag.rotation.x = 0.42; crane.add(diag);
    }
    crane.add(meshBox(M.craneYellow, 48, 2.2, 2.4, 0, 33, -16));
    crane.add(meshBox(M.craneYellow, 48, 0.8, 0.8, 0, 30.6, -16));
    for (let x = -22; x <= 22; x += 4) crane.add(meshBox(M.craneYellow, 0.5, 2.4, 0.5, x, 31.8, -16));
    this.trolley.add(meshBox(M.iron, 4.4, 2.2, 3.4, 0, 0, 0));
    this.trolley.add(meshBox(M.glass, 2.6, 2, 2.6, 1.8, -2, 0)); // operator cab
    this.trolley.position.set(0, 31.6, -16);
    crane.add(this.trolley);
    R.add(crane);
    // second smaller yard crane far side for depth
    const crane2 = crane.clone();
    crane2.position.set(0, 0, 64); crane2.scale.setScalar(0.82);
    R.add(crane2);

    // ---- water: harbour outside gate + dock basin (panama shader) ----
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
    waterM.customProgramCacheKey = () => "shipWater1";
    const harbour = new THREE.Mesh(quadUp(-260, 260, 3.4, -280, -57, 1, 1), waterM);
    harbour.receiveShadow = true; R.add(harbour);
    const sideWater = new THREE.Mesh(quadUp(70, 260, 3.4, -57, 90, 1, 1), waterM);
    sideWater.receiveShadow = true; R.add(sideWater); // barge channel +x
    this.dockWater = new THREE.Mesh(quadUp(-17, 17, 0, -57, 52, 1, 1), waterM);
    this.dockWater.receiveShadow = true; R.add(this.dockWater);

    // ---- ship sections ----
    this.bow.add(this.buildSection(M, "bow"));
    this.stern.add(this.buildSection(M, "stern"));
    this.mid.add(this.buildSection(M, "mid"));
    R.add(this.bow, this.stern, this.mid);
    // barge under midsection during arrival + two tugs
    this.barge.add(meshBox(M.rust, 22, 2.2, 30, 0, 2.4, 0));
    this.barge.add(meshBox(M.slate, 20, 0.7, 28, 0, 3.8, 0));
    for (const [ox, oz] of [[-8, -12], [8, -12], [-8, 12], [8, 12]] as const)
      this.barge.add(meshBox(M.trunk, 2.4, 1.6, 2.4, ox, 4.9, oz));
    R.add(this.barge);
    for (let i = 0; i < 2; i++) {
      const tug = new THREE.Group();
      tug.add(meshBox(M.navy, 5.5, 2.6, 11, 0, 1.4, 0));
      tug.add(meshBox(M.cream, 4, 2.6, 4.5, 0, 3.9, 1));
      tug.add(meshBox(M.glass, 4.2, 1, 4.7, 0, 4.5, 1));
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.95, 3.2, 12), M.rust);
      stack.position.set(0, 6.4, 3.4); stack.castShadow = true; tug.add(stack);
      this.tugs.push(tug); R.add(tug);
    }
    // mark line (grows around hull, shot 3) + seam glow rings (cut/weld)
    this.markLine = new THREE.Mesh(new THREE.TorusGeometry(10.4, 0.22, 8, 40), M.mark);
    this.markLine.scale.set(1, 1.35, 1); this.markLine.visible = false;
    R.add(this.markLine);
    for (const z of [-8, 8]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(10.2, 0.34, 8, 40), M.glowHot.clone());
      ring.scale.set(1, 1.32, 1); ring.position.set(0, 9.5, z); ring.visible = false;
      this.seamGlow.push(ring); R.add(ring);
    }
    // laser alignment beams along both deck edges (shot 13)
    for (const sx of [-9.2, 9.2]) for (const y of [7.5, 11, 14.5]) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 62, 6), M.laser);
      beam.rotation.x = Math.PI / 2; beam.position.set(sx, y, 2); beam.visible = false;
      this.laserLines.push(beam); R.add(beam);
    }
    // sparks: deterministic falling points at seams (cut + weld beats)
    const sparkGeo = new THREE.SphereGeometry(0.14, 6, 6);
    for (let i = 0; i < 90; i++) {
      const s = new THREE.Mesh(sparkGeo, M.spark);
      s.visible = false; this.sparks.push(s); R.add(s);
    }
    // crane cables (trolley -> midsection corners) + skid haul cables
    for (let i = 0; i < 4; i++) {
      const c = new Strand(14, 0.09, 0.09, M.steel, 2);
      this.craneCables.push(c); R.add(c.mesh);
    }
    for (let i = 0; i < 2; i++) {
      const c = new Strand(16, 0.1, 0.1, M.steel, 2);
      this.skidCables.push(c); R.add(c.mesh);
    }
    // reconnected cable/pipe tangle across stern seam (shot 15)
    const pipeM = [M.rust, M.sageDark, M.funnel, M.lifeboat];
    for (let i = 0; i < 5; i++) {
      const c = new Strand(16, 0.16, 0.16, pipeM[i % 4], 2);
      this.cableTangle.push(c); R.add(c.mesh);
    }
    // calendar board (beats 6 + 18): frame + flipping pages
    this.calendar.add(meshBox(M.trunk, 0.7, 15, 0.7, -6.4, 7.5, 0));
    this.calendar.add(meshBox(M.trunk, 0.7, 15, 0.7, 6.4, 7.5, 0));
    this.calendar.add(meshBox(M.cream, 14, 11, 0.5, 0, 10.5, -0.4));
    for (let i = 0; i < 6; i++) {
      const page = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 9.6),
        new THREE.MeshLambertMaterial({ map: labelTex(`shipCal${i}`, i % 2 ? "DAY" : "2005", `${(i + 1) * 5}`), side: THREE.DoubleSide }));
      page.geometry.translate(0, -4.8, 0);
      page.position.set(0, 15.6, 0.1 + i * 0.06);
      this.calPages.push(page); this.calendar.add(page);
    }
    this.calendar.position.set(-30, 6.4, 26);
    this.calendar.rotation.y = 0.7;
    this.calendar.visible = false;
    R.add(this.calendar);
    // Panama lock walls (shot 17 only): tight walls + gates + mule rails
    {
      const lb = new Batch();
      for (const s of [-1, 1]) {
        box(lb, M.concrete, s > 0 ? 10.6 : -17, -2, -64, s > 0 ? 17 : -10.6, 9, 64, 5);
        box(lb, M.dockFloor, s > 0 ? 17 : -34, 8.8, -64, s > 0 ? 34 : -17, 9.4, 64, 6);
        box(lb, M.steel, s * 13.4 - 0.2, 9.4, -64, s * 13.4 + 0.2, 9.8, 64);
        for (let z = -56; z <= 56; z += 14)
          box(lb, M.iron, s * 13.4 - 1.1, 9.8, z - 2, s * 13.4 + 1.1, 11.6, z + 2); // mules
      }
      lb.build(this.lockWalls);
      this.lockWalls.visible = false;
      R.add(this.lockWalls);
    }
    // floating labels (story numbers only)
    const mkLabel = (key: string, text: string, sub = "") => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5),
        new THREE.MeshBasicMaterial({ map: labelTex(key, text, sub), transparent: true, depthWrite: false }));
      m.layers.set(NOINK); m.visible = false; R.add(m);
      this.labels[key] = m; return m;
    };
    mkLabel("cabins", "151", "CABINS");
    mkLabel("tons", "3,000", "TONS");
    mkLabel("feet73", "73 FT");
    mkLabel("days31", "31", "DAYS");
    // diagram dioramas (x-ray shot 5, lock shot 16)
    this.buildDiagram(M);
    this.diagram.visible = false;
    R.add(this.diagram);
  }

  /** one ship section, origin at keel centre of the section, hull y 2..7,
   *  superstructure to ~16. Cut face (exposed decks) on the seam side. */
  private buildSection(M: Mats, kind: "bow" | "stern" | "mid") {
    const g = new THREE.Group();
    const len = kind === "mid" ? 16 : 36;
    const z0 = -len / 2, z1 = len / 2;
    // hull: main block + navy waterline stripe + tapered bow / rounded stern
    g.add(meshBox(M.hull, 17, 5.4, len, 0, 4.7, 0));
    g.add(meshBox(M.navy, 17.3, 1.5, len + 0.2, 0, 2.9, 0));
    g.add(meshBox(M.rust, 17.3, 0.8, len + 0.2, 0, 2.15, 0));
    const bb = new Batch();
    if (kind === "bow") {
      for (const s of [-1, 1]) {
        bb.add(quad(V(s * 8.5, 2, z0 + 9), V(s * 1.2, 2, z0 - 3), V(s * 1.2, 7.4, z0 - 3), V(s * 8.5, 7.4, z0 + 9), 1, 1), M.hull);
        bb.add(tri(V(s * 8.5, 7.4, z0 + 9), V(s * 1.2, 7.4, z0 - 3), V(0, 7.4, z0 + 9)), M.deckTan);
      }
    }
    if (kind === "stern") {
      for (const s of [-1, 1])
        bb.add(quad(V(s * 8.5, 2, z1 - 7), V(s * 5.5, 2, z1 + 2.5), V(s * 5.5, 7.4, z1 + 2.5), V(s * 8.5, 7.4, z1 - 7), 1, 1), M.hull);
      bb.add(quad(V(-5.5, 2, z1 + 2.5), V(5.5, 2, z1 + 2.5), V(5.5, 7.4, z1 + 2.5), V(-5.5, 7.4, z1 + 2.5), 1, 1), M.hull);
    }
    bb.build(g);
    // superstructure: 3 balcony decks + top deck, window bands, balcony rails
    const supZ0 = kind === "bow" ? z0 + 8 : z0 + 0.4;
    const supZ1 = kind === "stern" ? z1 - 5 : z1 - 0.4;
    const supLen = supZ1 - supZ0, supC = (supZ0 + supZ1) / 2;
    for (let d = 0; d < 3; d++) {
      const y = 8.6 + d * 2.7;
      g.add(meshBox(M.hull, 15.6 - d * 0.7, 2.7, supLen, 0, y, supC));
      g.add(meshBox(M.glass, 15.75 - d * 0.7, 1.05, supLen - 0.6, 0, y + 0.45, supC));
      for (const s of [-1, 1]) {
        g.add(meshBox(M.balcony, 0.5, 0.5, supLen, s * (8.05 - d * 0.35), y - 1.15, supC));
        for (let z = supZ0 + 1.6; z < supZ1 - 1; z += 3.1)
          g.add(meshBox(M.balcony, 0.42, 1.5, 0.3, s * (8.05 - d * 0.35), y - 0.5, z));
      }
    }
    g.add(meshBox(M.deckTan, 13.8, 0.6, supLen - 1, 0, 15.9, supC)); // top deck
    g.add(meshBox(M.hull, 12.5, 2.2, supLen * 0.55, 0, 17.2, supC)); // upper block
    g.add(meshBox(M.glass, 12.65, 1, supLen * 0.55 - 0.5, 0, 17.6, supC));
    // lifeboats along boat deck
    for (const s of [-1, 1]) for (let z = supZ0 + 4; z < supZ1 - 3; z += 7.5) {
      const lb2 = meshBox(M.lifeboat, 1.7, 1.5, 5.4, s * 8.3, 14.6, z);
      g.add(lb2);
      g.add(meshBox(M.cream, 1.8, 0.5, 5.5, s * 8.3, 15.5, z));
    }
    if (kind === "bow") {
      // bridge wings + mast + foredeck gear
      g.add(meshBox(M.hull, 17.5, 2.4, 5, 0, 17.4, supZ0 + 2.5));
      g.add(meshBox(M.glass, 17.65, 1.15, 5.15, 0, 17.9, supZ0 + 2.5));
      g.add(meshBox(M.iron, 0.35, 7, 0.35, 0, 20, z0 + 5));
      g.add(meshBox(M.iron, 3.4, 1.6, 4.5, 0, 8.2, z0 + 6));
      for (const s of [-1, 1]) {
        const winch = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 2.2, 12), M.rust);
        winch.rotation.z = Math.PI / 2; winch.position.set(s * 4.5, 8.3, z0 + 7);
        winch.castShadow = true; g.add(winch);
      }
    }
    if (kind === "stern") {
      // funnel + pool deck aft
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.6, 7.5, 18), M.funnel);
      funnel.scale.z = 1.5; funnel.position.set(0, 21, supC + 4);
      funnel.castShadow = true; g.add(funnel);
      g.add(meshBox(M.navy, 6.6, 1.6, 9.6, 0, 24.2, supC + 4));
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.5, 20),
        lam("shipPool", () => ({ color: "#6f9aa8" })));
      pool.position.set(0, 16.4, z1 - 6.5); g.add(pool);
      g.add(meshBox(M.iron, 0.3, 6, 0.3, 0, 19, z1 - 3));
    }
    if (kind === "mid") {
      // fresh paint read: slightly brighter band + cabin door rows on cut faces
      g.add(meshBox(M.lifeboat, 15.9, 0.7, len - 0.4, 0, 7.6, 0));
    }
    // cut faces: exposed deck slabs + cabin doors + pipe stubs on seam sides
    const faces: number[] = kind === "bow" ? [z1] : kind === "stern" ? [z0] : [z0, z1];
    for (const fz of faces) {
      const dir = fz > 0 ? 1 : -1;
      g.add(meshBox(M.cutFace, 16.6, 12.6, 0.5, 0, 8.6, fz + dir * 0.1));
      for (let d = 0; d < 4; d++) {
        const y = 4.2 + d * 2.9;
        g.add(meshBox(M.deckTan, 16.8, 0.45, 0.8, 0, y, fz + dir * 0.35));
        for (let x = -6.8; x <= 6.8; x += 2.45)
          g.add(meshBox(M.cabinDoor, 1.5, 2.1, 0.35, x, y + 1.35, fz + dir * 0.4));
      }
      for (let i = 0; i < 7; i++) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.6, 10),
          [M.rust, M.sageDark, M.funnel][i % 3]);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(-6 + i * 2, 3.1 + (i % 2) * 0.9, fz + dir * 0.8);
        pipe.castShadow = true; g.add(pipe);
      }
    }
    return g;
  }

  /** diagram panels at DIAGRAM_C: x-ray cut decks (5), Panama lock (16) */
  private buildDiagram(M: Mats) {
    this.diagram.position.set(...DIAGRAM_C);
    const panel = (name: string) => {
      const g = new THREE.Group();
      g.add(meshBox(M.cream, 34, 19, 3, 0, 0, 3));
      this.diagramParts[name] = g; this.diagram.add(g);
      return g;
    };
    const lakeM = lam("shipLake", () => ({ color: "#5e8288" }));
    const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.2, 0.4) });
    // x-ray: hull cross-section, deck slabs, cabin rows, pipes, glowing cut ring
    {
      const g = panel("xray");
      g.add(meshBox(M.hull, 24, 12, 1, 0, -0.5, 0.8));
      g.add(meshBox(M.navy, 24, 2.2, 1.1, 0, -5.4, 0.8));
      for (let d = 0; d < 4; d++) {
        const y = -3.4 + d * 2.9;
        g.add(meshBox(M.deckTan, 23, 0.5, 1.2, 0, y, 0.6));
        for (let x = -9.6; x <= 9.6; x += 3.2)
          g.add(meshBox(M.cabinDoor, 2, 2.2, 1.2, x, y + 1.45, 0.6));
      }
      for (let i = 0; i < 5; i++) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 22, 10),
          [M.rust, M.sageDark, M.funnel][i % 3]);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(0, -5.9 + i * 0.15, 0.2 - i * 0.12);
        g.add(pipe);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.4, 8, 40), glowM);
      ring.name = "xrayRing"; ring.position.set(0, 0, -0.6); ring.scale.set(1.45, 0.95, 1);
      g.add(ring);
      const saw = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.5, 24), M.steel);
      saw.rotation.x = Math.PI / 2; saw.name = "xraySaw";
      saw.position.set(8, 6.5, -0.8); g.add(saw);
    }
    // Panama lock diagram: chamber, mini ship, tiny clearance arrows, 73 FT
    {
      const g = panel("lock");
      g.add(meshBox(lakeM, 30, 5, 0.8, 0, -5.5, 0.8));
      for (const s of [-1, 1]) {
        g.add(meshBox(M.concrete, 4.5, 14, 1, s * 12.6, 0.5, 0.8));
        g.add(meshBox(M.iron, 2.4, 1.8, 1.2, s * 12.6, 8.2, 0.4)); // mule
      }
      const mini = this.buildSection(M, "mid");
      mini.name = "lockShip"; mini.scale.setScalar(0.62);
      mini.rotation.y = Math.PI / 2;
      mini.position.set(0, -4.6, 0);
      g.add(mini);
      for (const s of [-1, 1]) {
        const arrow = new THREE.Group();
        arrow.add(meshBox(M.rust, 2.6, 0.7, 0.6, 0, 0, 0));
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 12), M.rust);
        head.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2;
        head.position.x = s * 2.1; arrow.add(head);
        arrow.position.set(s * 9.6, 2.5, -0.4);
        g.add(arrow);
      }
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5),
        new THREE.MeshBasicMaterial({ map: labelTex("shipDia73", "73 FT", "NO LONGER"), transparent: true, depthWrite: false }));
      lab.position.set(0, 7.6, -0.8); g.add(lab);
    }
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
    const t = f / FPS, s = SHOTS[id - 1], st = shipState(id, t), tau = st.tau, L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 120);
    if (s.light === "golden") Rr = Math.max(Rr, 38);
    this.sun.position.copy(focus).addScaledVector(sunDir, 240); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 520; sc.updateProjectionMatrix();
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

    this.poseShip(id, t, st);
    // labels face camera, story beats only
    const lab = (key: string, on: boolean, x: number, y: number, z: number) => {
      const m = this.labels[key]; m.visible = on;
      if (on) { m.position.set(x, y, z); m.lookAt(cam.position); }
    };
    lab("cabins", id === 10, 31, 21, 0);
    lab("tons", id === 11, st.midX, 26, 0);
    lab("feet73", id === 12 || id === 17, 0, 25, 0);
    lab("days31", id === 18, -16, 22, 18);
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const shipOff: V3 = [0, st.shipY, st.shipZ];
    const addOff = (p: V3): V3 => [p[0] + shipOff[0], p[1] + (p[1] > 12 ? shipOff[1] : 0), p[2] + (p[1] > 12 ? shipOff[2] : 0)];
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      captain: addOff(captainPos(tau)), engineer: engineerPos(tau),
      welders: [welderPos(0), welderPos(1)], craneOp: craneOpPos(),
      guides: [guidePos(0), guidePos(1), guidePos(2)],
      passengers: [0, 1, 2, 3].map((i) => addOff(passengerPos(i))),
      heroScale: 1.6,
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

  private poseShip(id: number, t: number, st: ShipState) {
    const tau = st.tau, dia = diagramShot(id);
    this.diagram.visible = dia;
    if (dia) {
      this.diagramParts.xray.visible = id === 5;
      this.diagramParts.lock.visible = id === 16;
      if (id === 5) {
        const saw = this.diagramParts.xray.getObjectByName("xraySaw")!;
        saw.rotation.z = t * 9;
        saw.position.x = 8 - st.cut * 13;
        const ring = this.diagramParts.xray.getObjectByName("xrayRing")!;
        const pulse = 1 + 0.05 * Math.sin(t * 10);
        ring.scale.set(1.45 * pulse, 0.95 * pulse, 1);
      }
      if (id === 16) {
        const ship = this.diagramParts.lock.getObjectByName("lockShip")!;
        ship.position.y = -4.6 + 0.12 * Math.sin(t * 1.6);
      }
    }
    const showMain = !dia;
    const floating = st.shipY > 0.4;
    const bob = floating ? 0.09 * Math.sin(t * 1.5) : 0;
    const roll = floating ? 0.008 * Math.sin(t * 1.1) : 0;
    // sections: bow slides on skids, stern fixed, mid arrives/lowers in
    this.bow.visible = showMain;
    this.bow.position.set(0, st.shipY + bob, st.shipZ - 26 + st.bowOff);
    this.bow.rotation.set(0, 0, roll);
    this.stern.visible = showMain;
    this.stern.position.set(0, st.shipY + bob, st.shipZ + 26);
    this.stern.rotation.set(0, 0, roll);
    this.mid.visible = showMain && st.midVis;
    const midBob = st.midX > 20 ? 0.12 * Math.sin(t * 1.4 + 1) : 0;
    this.mid.position.set(st.midX, st.shipY + st.midY + midBob, st.shipZ);
    this.mid.rotation.set(0, 0, st.midY > 1 ? 0.012 * Math.sin(t * 2.2) : roll);
    // barge + tugs only during arrival (24-30 s)
    const arrive = showMain && tau >= 23.5 && tau < 30.5;
    this.barge.visible = arrive;
    this.barge.position.set(st.midX, midBob, 0);
    this.tugs.forEach((tug, i) => {
      tug.visible = arrive;
      tug.position.set(st.midX + (i ? 15 : -15), 3.4 + 0.1 * Math.sin(t * 1.8 + i * 2), i ? 10 : -12);
      tug.rotation.y = i ? 0.25 : -0.2;
    });
    // dock water + gates (open while ship passes, closed while dry)
    this.dockWater.visible = showMain && st.dockWaterY > -0.5;
    this.dockWater.position.y = st.dockWaterY;
    const gateOpen = (tau >= 3 && tau < 5.4) || (tau >= 53.6 && tau < 60) ? 1 : 0;
    this.gateL.visible = this.gateR.visible = showMain;
    this.gateL.rotation.y = -gateOpen * 1.25;
    this.gateR.rotation.y = gateOpen * 1.25;
    this.gateL.position.set(-8.5 + gateOpen * 6.5, 2.2, -57 - gateOpen * 5);
    this.gateR.position.set(8.5 - gateOpen * 6.5, 2.2, -57 - gateOpen * 5);
    // lock walls only for squeeze beat; ship assembled inside
    this.lockWalls.visible = showMain && id === 17;
    // mark line grows around intact hull at z=8 seam (shot 3)
    this.markLine.visible = showMain && st.mark > 0.02 && tau < 12;
    if (this.markLine.visible) {
      this.markLine.position.set(0, 9.5 + st.shipY, 8);
      const arc = 0.25 + st.mark * 0.75;
      this.markLine.scale.set(arc, 1.35 * arc, 1);
      this.markLine.rotation.z = t * 0.4;
    }
    // seam glow: cut seam z=8 while cutting, both seams while welding/cooling
    this.seamGlow.forEach((ring, i) => {
      const amt = i === 1 ? Math.max(st.cut * (tau < 18 ? 1 : 0), st.weld) : st.weld;
      ring.visible = showMain && amt > 0.03;
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.85 * amt * (0.8 + 0.2 * Math.sin(t * 24 + i * 3));
      ring.position.y = 9.5 + st.shipY;
    });
    // laser beams (shot 13)
    for (const beam of this.laserLines) {
      beam.visible = showMain && st.laser > 0.03;
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.9 * st.laser;
    }
    // sparks at active seam(s): torch travels seam height, weld both seams
    const sparkOn = showMain && st.sparks > 0.04;
    this.sparks.forEach((s, i) => {
      s.visible = sparkOn;
      if (!sparkOn) return;
      const seamZ = tau < 20 ? 8 : (i % 2 ? 8 : -8);
      const age = (t * 2.6 + hh(i, 3)) % 1;
      const ang = hh(i, 4) * Math.PI * 2;
      const srcY = 5 + hh(i, 5) * 10;
      s.position.set(
        Math.cos(ang) * 8.6 + (hh(i, 6) - 0.5) * age * 7,
        srcY - age * age * (srcY - 0.3),
        seamZ + (hh(i, 7) - 0.5) * age * 6);
      const sc2 = (1 - age * 0.7) * st.sparks;
      s.scale.setScalar(Math.max(0.15, sc2));
    });
    // crane trolley follows midsection x; cables to its top corners
    this.trolley.position.x = Math.max(-20, Math.min(20, st.midX));
    const craneOn = showMain && tau >= 29.5 && tau < 36.5;
    this.craneCables.forEach((cable, i) => {
      cable.mesh.visible = craneOn;
      if (!craneOn) return;
      const cx = this.trolley.position.x, sx = i % 2 ? 7.5 : -7.5, sz = i < 2 ? -6.5 : 6.5;
      const a = V(cx + (i % 2 ? 1.6 : -1.6), 30.6, -16 + (i < 2 ? -1.2 : 1.2));
      const b2 = V(st.midX + sx, st.midY + 16.4, sz);
      cable.set(Array.from({ length: 14 }, (_, k) => a.clone().lerp(b2, k / 13)));
    });
    // skid haul cables: winches at dock end -> bow (slide beat)
    const skidOn = showMain && tau >= 17.5 && tau < 24;
    this.skidCables.forEach((cable, i) => {
      cable.mesh.visible = skidOn;
      if (!skidOn) return;
      const sx = i ? 6 : -6;
      const a = V(sx, 1.2, -54);
      const b2 = V(sx, 3.4, st.shipZ - 26 + st.bowOff - 12);
      cable.set(Array.from({ length: 16 }, (_, k) => {
        const u = k / 15, p = a.clone().lerp(b2, u);
        p.y -= 0.5 * 4 * u * (1 - u) * (tau >= 18 && tau < 21 ? 0.25 : 1);
        return p;
      }));
    });
    // cable/pipe tangle reconnecting stern seam (shot 15, stays after)
    const tangleOn = showMain && st.cables > 0.03 && tau < 51;
    this.cableTangle.forEach((cable, i) => {
      cable.mesh.visible = tangleOn;
      if (!tangleOn) return;
      const y0 = 3.4 + i * 1.15, sag = (1 - st.cables) * 2.4 + 0.35;
      cable.set(Array.from({ length: 16 }, (_, k) => {
        const u = k / 15;
        return V(-5 + i * 2.5 + Math.sin(u * 9 + i * 2 + t * 2) * 0.35 * (1 - st.cables),
          y0 - sag * 4 * u * (1 - u) + st.shipY,
          8 - 3.4 + u * 6.8);
      }));
    });
    // calendar board pages flip (beats 6 + 18)
    this.calendar.visible = showMain && st.calendar > 0.03;
    if (this.calendar.visible) {
      const flip = tau < 30 ? (tau - 15) / 3 : (tau - 51) / 3;
      this.calPages.forEach((page, i) => {
        const u = Math.max(0, Math.min(1, flip * 6 - i));
        page.rotation.x = -u * Math.PI * 0.92;
        page.visible = u < 1;
      });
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
