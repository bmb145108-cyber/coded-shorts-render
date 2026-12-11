// Hoover Dam world: desert canyon, arch dam of concrete blocks with per-block
// heat glow, buried cooling-pipe x-ray, cableway buckets, refrigeration/ice
// plant, lake behind + river below. Fork pattern from ../boat/world.ts
// (sky/light rig, water shader, cast-placement loop); scenery is new.
// Muted warm palette; orange glow only in cross-section/heat beats.
// update(id, f, camera, scene) is a pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, Strand, boxGeo, quad, V, lam, Kit } from "../bridge/build";
import { ctex, rep, stoneHD, waterNear, waterFar, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, LFB, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, DAM_H, DAM_W, SHOTS, camAt, hooverState, archZ, bucketPos,
  engineerPos, foremanPos, workerPos, iceWorkerPos, HooverState, V3, ShotDef,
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
  concrete: "#cfc4ae", concreteDark: "#b3a78e", rust: "#9a5f4a", rustDark: "#7d4c3a",
  sand: "#d9c49a", sage: "#8aa578", slate: "#5d6a72", cream: "#efe6d4",
  steel: "#7d858c", trunk: "#7a6753", ice: "#cfe4ee", pipeBlue: "#6fa8c8",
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
  if (sub) { g.font = "700 50px Arial"; g.fillStyle = "#e8c88f"; g.fillText(sub, 256, 196); }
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

const COLS = 13, ROWS = 10;
type Block = { mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; col: number; row: number; x: number; y: number; z: number };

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
  private blocks: Block[] = [];
  private crest = new THREE.Group();
  private cracks: THREE.Mesh[] = [];
  private pipesG = new THREE.Group();
  private pipeFlow: THREE.Mesh[] = [];
  private bucket = new THREE.Group();
  private cable: Strand;
  private pages: THREE.Mesh[] = [];
  private iceBlocks: THREE.Mesh[] = [];
  private steam: THREE.Mesh[] = [];
  private heatWaves: THREE.Mesh[] = [];
  private lake: THREE.Mesh; private river: THREE.Mesh;
  private labels: Record<string, THREE.Mesh> = {};
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    void kit;
    const R = this.root, M: Mats = {};
    // ---- sky + light (panama/boat rig) ----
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

    // ---- materials (muted warm desert) ----
    M.rock = lam("hooverRock", () => ({ map: rep(stoneHD("hooverStone", ["#a97a5c", "#9a6a50", "#b98a66", "#8a5c44"], "#6e4836"), 1, 1) }));
    M.rockDark = lam("hooverRockDark", () => ({ map: rep(stoneHD("hooverStoneD", ["#8a5f48", "#7d5340", "#96684e"], "#5e3d2e"), 1, 1) }));
    M.sand = lam("hooverSand", () => ({ map: rep(speckle("hooverSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.concrete = lam("hooverConcrete", () => ({ map: rep(speckle("hooverConcTex", PAL.concrete, ["#bdb098", "#ddd2ba", "#a99c80"]), 6, 6) }));
    M.cream = lam("hooverCream", () => ({ color: PAL.cream }));
    M.slate = lam("hooverSlate", () => ({ color: PAL.slate }));
    M.rust = lam("hooverRust", () => ({ color: PAL.rust }));
    M.sage = lam("hooverSage", () => ({ color: PAL.sage }));
    M.trunk = lam("hooverTrunk", () => ({ color: PAL.trunk }));
    M.ice = lam("hooverIce", () => ({ color: PAL.ice, transparent: true, opacity: 0.92 }));
    M.foam = lam("hooverFoam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.85 }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.pipe = twoTone(new THREE.MeshPhongMaterial({ color: "#8a97a2", specular: "#c8d4de", shininess: 60, emissive: "#1c3a4a" }), 0.15);

    // ---- static scenery: canyon walls, floor, intake towers, plant ----
    const b = new Batch();
    // canyon walls stepped slabs either side of the dam
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const x0 = s > 0 ? DAM_W - 2 + i * 9 : -DAM_W + 2 - (i + 1) * 9;
        box(b, i % 2 ? M.rock : M.rockDark, x0, -6, -120, x0 + 9, 30 + i * 7, 120, 7);
      }
      // distant mesas
      for (let i = 0; i < 5; i++) {
        const x = s * (130 + hh(i, s) * 120), z = -200 + hh(i, s + 3) * 400, r = 46 + hh(i, s + 6) * 50;
        b.add(new THREE.CylinderGeometry(r * 0.72, r, 34 + hh(i, s + 9) * 26, 9), i % 2 ? M.rock : M.rockDark,
          new THREE.Matrix4().makeTranslation(x, 8, z));
      }
    }
    // canyon floor downstream + banks
    b.add(quadUp(-90, 90, -2.2, 8, 240, 30, 30), M.sand);
    b.add(quadUp(-90, 90, -2.2, -240, -10, 30, 30), M.sand);
    // powerplant house at the toe
    box(b, M.cream, -17, -2, 9, 17, 7.5, 19, 4);
    box(b, M.slate, -17.6, 7.5, 8.4, 17.6, 8.6, 19.6);
    for (let x = -14; x <= 14; x += 4) box(b, M.slate, x - 1.1, 1.5, 19.05, x + 1.1, 6, 19.3);
    // intake towers in the lake
    for (const sx of [-15, 15]) {
      const tw = new THREE.CylinderGeometry(3.4, 4.2, 40, 14);
      b.add(tw, M.concrete, new THREE.Matrix4().makeTranslation(sx, 16, -26));
      b.add(new THREE.ConeGeometry(4.4, 3.4, 14), M.slate, new THREE.Matrix4().makeTranslation(sx, 37.5, -26));
    }
    // scaffold platforms on downstream face (foreman/worker anchors)
    for (const [px, py, pz] of [[-9, 12.2, 9], [-20, 19.7, 10]] as const) {
      box(b, M.trunk, px - 3.4, py - 0.35, pz - 2.2, px + 3.4, py, pz + 2.2);
      for (const lx of [-3, 3]) box(b, M.iron, px + lx - 0.14, py - 9, pz - 0.14, px + lx + 0.14, py, pz + 0.14);
    }
    // refrigeration plant downstream right: hall, tanks, chimney, ice dock
    box(b, M.cream, 21, -2, 17, 39, 9, 33, 4);
    box(b, M.slate, 20.4, 9, 16.4, 39.6, 10.2, 33.6);
    for (let x = 24; x <= 36; x += 4) box(b, M.slate, x - 1.2, 2, 33.05, x + 1.2, 7.4, 33.3);
    for (const tx of [24, 30, 36]) {
      b.add(new THREE.CylinderGeometry(2.6, 2.6, 12, 16), M.steel, new THREE.Matrix4().makeTranslation(tx, 4, 13.5));
      b.add(new THREE.SphereGeometry(2.6, 16, 10), M.steel, new THREE.Matrix4().makeTranslation(tx, 10, 13.5));
    }
    b.add(new THREE.CylinderGeometry(1.5, 2.1, 22, 12), M.rust, new THREE.Matrix4().makeTranslation(41, 9, 30));
    box(b, M.trunk, 24, 1.6, 34, 38, 2.2, 40); // ice dock platform
    // sparse sage scrub on the rims
    for (let i = 0; i < 70; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (34 + hh(i, 4) * 70), z = -140 + hh(i, 5) * 280;
      const y = 34 + Math.abs(x) * 0.35;
      const r = 1.6 + hh(i, 6) * 1.8;
      b.add(new THREE.SphereGeometry(r, 10, 8), M.sage,
        new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(1, 0.7, 1)));
    }
    b.build(R);

    // ---- water: lake behind (level animated), river below ----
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
    waterM.customProgramCacheKey = () => "hooverWater1";
    this.lake = new THREE.Mesh(quadUp(-95, 95, 0, -260, -6, 1, 1), waterM);
    this.lake.receiveShadow = true; R.add(this.lake);
    this.river = new THREE.Mesh(quadUp(-34, 34, -1.4, 18, 260, 1, 1), waterM);
    this.river.receiveShadow = true; R.add(this.river);

    // ---- dam blocks: arch grid, per-block heat glow ----
    const bw = (DAM_W * 2) / COLS, bh = DAM_H / ROWS;
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      const x = -DAM_W + bw * (col + 0.5);
      const y = bh * (row + 0.5);
      const thick = 13 - row * 0.85; // tapers toward crest
      const mat = twoTone(new THREE.MeshLambertMaterial({ color: PAL.concrete })) as THREE.MeshLambertMaterial;
      const mesh = new THREE.Mesh(boxGeo(V(-bw / 2 + 0.09, -bh / 2 + 0.09, -thick / 2), V(bw / 2 - 0.09, bh / 2 - 0.09, thick / 2)), mat);
      const z = archZ(x) + thick / 2 - 6.5;
      mesh.position.set(x, y, z);
      mesh.rotation.y = Math.atan2(9 * x, DAM_W * DAM_W) * 0.8;
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.blocks.push({ mesh, mat, col, row, x, y, z });
      R.add(mesh);
    }
    // crest roadway + parapets + lamps (rides the built height)
    this.crest.add(meshBox(M.slate, DAM_W * 2 + 6, 0.7, 7.5, 0, 0.35, -1.5));
    for (const pz of [-5, 2]) this.crest.add(meshBox(M.concrete, DAM_W * 2 + 6, 1.1, 0.5, 0, 1.1, pz));
    for (let x = -24; x <= 24; x += 8) {
      this.crest.add(meshBox(M.iron, 0.18, 3.4, 0.18, x, 2.2, 1.6));
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), M.cream);
      lamp.position.set(x, 4.1, 1.6); this.crest.add(lamp);
    }
    R.add(this.crest);
    // crack lines on the ghost dam (dark jagged strands, spread animated)
    const crackM = lam("hooverCrack", () => ({ color: "#3a3230" }));
    for (let i = 0; i < 7; i++) {
      const pts: THREE.Vector3[] = [];
      let x = -14 + i * 4.6, y = 30 - hh(i, 2) * 6;
      for (let k = 0; k < 6; k++) { pts.push(V(x, y, archZ(x) + 7.2 - (y / DAM_H) * 3)); x += (hh(i, k) - 0.5) * 3.4; y -= 3.4 + hh(i, k + 9) * 2; }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.17, 6), crackM);
      tube.visible = false;
      this.cracks.push(tube); R.add(tube);
    }
    // ---- cooling pipes x-ray: serpentine coils on the downstream face ----
    for (let row = 0; row < ROWS; row++) {
      const y = bh * (row + 0.5);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 40; k++) {
        const x = -DAM_W + 2 + (k / 40) * (DAM_W * 2 - 4);
        pts.push(V(x, y + Math.sin(k * 1.9) * 0.85, archZ(x) + 7.6 - (y / DAM_H) * 3.2));
      }
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.21, 8), M.pipe);
      this.pipesG.add(tube);
    }
    // riser pipes down to the plant
    for (const rx of [-20, 20]) {
      const pts = [V(rx, DAM_H - 2, archZ(rx) + 5), V(rx + 4, 16, 12), V(26, 6, 16)];
      this.pipesG.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.42, 10), M.pipe));
    }
    this.pipesG.visible = false;
    R.add(this.pipesG);
    // blue flow pulses travelling the coils
    const flowM = lam("hooverFlow", () => ({ color: PAL.pipeBlue, emissive: "#2a5a78" }));
    for (let i = 0; i < 30; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), flowM);
      s.visible = false; this.pipeFlow.push(s); R.add(s);
    }
    // ---- cableway + concrete bucket ----
    this.cable = new Strand(24, 0.09, 0.09, M.steel, 2);
    R.add(this.cable.mesh);
    const towers = new Batch();
    for (const s of [-1, 1]) {
      box(towers, M.iron, s * 36 - 0.4, 30, 5.4, s * 36 + 0.4, 46, 6.6);
      box(towers, M.iron, s * 36 - 2.6, 45.2, 5.4, s * 36 + 2.6, 46, 6.6);
    }
    towers.build(R);
    this.bucket.add(meshBox(M.rust, 3.6, 3.2, 3.6, 0, -2.6, 0));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.6, 4), M.rust);
    cone.rotation.y = Math.PI / 4; cone.rotation.x = Math.PI; cone.position.y = -5.4; cone.castShadow = true;
    this.bucket.add(cone);
    const wet = new THREE.Mesh(new THREE.CircleGeometry(1.7, 14), lam("hooverWet", () => ({ color: "#9a8f78" })));
    wet.rotation.x = -Math.PI / 2; wet.position.y = -0.95; this.bucket.add(wet);
    this.bucket.add(meshBox(M.iron, 0.24, 1.6, 0.24, 0, -0.2, 0));
    R.add(this.bucket);
    // calendar pages flying
    const pageM = lam("hooverPage", () => ({ color: "#f5eedd", side: THREE.DoubleSide }));
    for (let i = 0; i < 22; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4), pageM);
      p.castShadow = true; p.visible = false;
      this.pages.push(p); R.add(p);
    }
    // ice blocks on the dock + cold steam
    for (let i = 0; i < 12; i++) {
      const ib = meshBox(M.ice, 2.4, 1.7, 1.7, 25.5 + (i % 4) * 3.1, 3.1 + Math.floor(i / 4) * 1.8, 36.5);
      this.iceBlocks.push(ib); R.add(ib);
    }
    const steamM = lam("hooverSteam", () => ({ color: "#eef4f6", transparent: true, opacity: 0.5 }));
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), steamM);
      s.visible = false; this.steam.push(s); R.add(s);
    }
    // heat shimmer waves above hot blocks
    const waveM = lam("hooverWave", () => ({ color: "#e8a05c", transparent: true, opacity: 0.4, emissive: "#8a4a1c" }));
    for (let i = 0; i < 18; i++) {
      const w = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.13, 6, 14, Math.PI), waveM);
      w.visible = false; this.heatWaves.push(w); R.add(w);
    }
    // floating number labels (script beats only, no HUD badges)
    const mkLabel = (key: string, tex: THREE.Texture, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.position.set(x, y, z); m.layers.set(NOINK); m.visible = false;
      this.labels[key] = m; R.add(m);
    };
    mkLabel("years", labelTex("hoover125", "125 YEARS"), 0, 40, 14);
    mkLabel("miles", labelTex("hoover582", "582 MILES", "OF PIPE"), 0, 39, 14);
    mkLabel("tons", labelTex("hoover1000", "1,000 TONS", "OF ICE A DAY"), 29, 18, 30);
    mkLabel("rule", labelTex("hoover5ft", "5 FT", "72 HOURS"), -9, 21, 16);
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
    const t = f / FPS, s = SHOTS[id - 1], st = hooverState(id, t), tau = st.tau, L = LIGHTS[s.light];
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

    this.poseDam(id, t, st);
    this.lake.position.y = st.lakeY;
    // labels per beat, facing camera
    const show: Record<string, boolean> = {
      years: id === 2, miles: id === 10, tons: id === 14, rule: id === 11,
    };
    for (const [k, m] of Object.entries(this.labels)) {
      m.visible = !!show[k];
      if (m.visible) m.lookAt(cam.position);
    }
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const crestY = DAM_H * st.built + 0.7;
    const eng = engineerPos(), w0 = workerPos(0), w1 = workerPos(1);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      engineer: [eng[0], Math.max(crestY, 12), eng[2]],
      foreman: foremanPos(),
      workers: [[w0[0], Math.max(crestY, 12), w0[2]], [w1[0], Math.max(crestY, 12), w1[2]], workerPos(2)],
      iceWorker: iceWorkerPos(),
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

  private poseDam(id: number, t: number, st: HooverState) {
    const tau = st.tau;
    const builtRows = st.built * ROWS;
    const cool = new THREE.Color(PAL.concrete), warm = new THREE.Color("#d88a4e"),
      hot = new THREE.Color("#e86a2e"), tmp = new THREE.Color();
    for (const bl of this.blocks) {
      // rows above the built height are not poured yet (grid beat separates them)
      const poured = bl.row < builtRows;
      bl.mesh.visible = poured || (tau >= 21 && tau < 27);
      // grid separation 21-27 s: unbuilt blocks hover apart, then settle in
      const sep = tau >= 21 && tau < 27 ? Math.sin(Math.min(1, (tau - 21) / 3) * Math.PI) : 0;
      const lift = sep * (1.2 + hh(bl.col * 13 + bl.row, 4) * 2.4);
      bl.mesh.position.set(bl.x * (1 + sep * 0.05), bl.y + lift, bl.z + sep * 2.2);
      // per-block heat: core columns hotter, cooling sweeps bottom-up 42-48 s
      const core = 1 - Math.abs(bl.col - (COLS - 1) / 2) / COLS;
      let h = st.heat * (0.45 + 0.55 * core) * (0.75 + 0.25 * Math.sin(t * 2.2 + bl.col + bl.row * 2));
      if (tau >= 42) h *= Math.max(0, 1 - (tau - 42) / 6 + bl.row / ROWS * 0.7);
      h = Math.max(0, Math.min(1, h));
      tmp.copy(cool).lerp(h > 0.55 ? hot : warm, h > 0.55 ? (h - 0.55) / 0.45 : h / 0.55 * 0.8);
      bl.mat.color.copy(tmp);
      bl.mat.emissive.setRGB(h * h * 0.85, h * h * 0.32, h * h * 0.06);
      // grout: gaps visually close as blocks scale to full cell
      const gs = 1 + st.grout * 0.045;
      bl.mesh.scale.set(gs, gs, 1);
    }
    this.crest.position.y = DAM_H * st.built;
    this.crest.visible = st.built > 0.92;
    // cracks spread then vanish as the grid rebuild starts
    this.cracks.forEach((cr, i) => {
      cr.visible = st.crack > i / this.cracks.length;
      const u = Math.max(0.05, Math.min(1, st.crack * 1.4 - i * 0.08));
      cr.scale.set(1, u, 1);
      cr.position.y = 30 * (1 - u);
    });
    // pipes x-ray + blue flow pulses
    this.pipesG.visible = st.pipes > 0.03;
    this.pipeFlow.forEach((s, i) => {
      const on = st.flow > 0.05;
      s.visible = on;
      if (!on) return;
      const row = i % ROWS, y = (DAM_H / ROWS) * (row + 0.5);
      const u = ((t * 0.14 + hh(i, 7)) % 1 + 1) % 1;
      const x = -DAM_W + 2 + u * (DAM_W * 2 - 4);
      s.position.set(x, y + Math.sin(u * 76) * 0.85, archZ(x) + 8.1 - (y / DAM_H) * 3.2);
      s.scale.setScalar(0.7 + st.flow * 0.6);
    });
    // cableway bucket cycles; cable sags between towers
    const bp = bucketPos(tau);
    const showBucket = tau >= 6 && tau < 36;
    this.bucket.visible = showBucket;
    this.bucket.position.set(bp[0], bp[1], bp[2]);
    this.bucket.rotation.z = 0.05 * Math.sin(t * 1.8);
    const pts = Array.from({ length: 24 }, (_, k) => {
      const u = k / 23;
      return V(-36 + u * 72, 45.6 - Math.sin(u * Math.PI) * 3.2, 6);
    });
    this.cable.mesh.visible = showBucket;
    this.cable.set(pts);
    // calendar pages swirl past the dam
    this.pages.forEach((p, i) => {
      const on = st.calendar > 0.03;
      p.visible = on;
      if (!on) return;
      const age = ((t * 0.32 + hh(i, 3)) % 1 + 1) % 1;
      p.position.set(-34 + age * 68, 14 + hh(i, 4) * 22 + Math.sin(t * 3 + i) * 1.6, 20 + hh(i, 5) * 14);
      p.rotation.set(t * (1.4 + hh(i, 6)) + i, t * 1.1 + i * 2, hh(i, 7) * 2);
      p.scale.setScalar(0.7 + st.calendar * 0.5);
    });
    // ice blocks: line grows on the dock during the plant beats, then steady
    this.iceBlocks.forEach((ib, i) => {
      ib.visible = tau >= 33;
      const grow = Math.min(1, Math.max(0, (tau - 35.5 - i * 0.35) / 0.8));
      ib.scale.setScalar(Math.max(0.01, grow));
    });
    // cold steam over ice + plant tanks
    this.steam.forEach((s, i) => {
      const on = st.ice > 0.05;
      s.visible = on;
      if (!on) return;
      const age = ((t * 0.4 + hh(i, 8)) % 1 + 1) % 1;
      const overIce = i < 10;
      s.position.set(
        overIce ? 25 + hh(i, 9) * 12 : 24 + (i % 3) * 6,
        (overIce ? 5 : 12) + age * 6,
        overIce ? 36 + hh(i, 10) * 3 : 13.5);
      s.scale.setScalar((0.7 + age * 1.8) * st.ice);
    });
    // heat shimmer above the hottest blocks
    this.heatWaves.forEach((w, i) => {
      const on = st.heat > 0.35 && id !== 13 && id !== 14;
      w.visible = on;
      if (!on) return;
      const age = ((t * 0.7 + hh(i, 11)) % 1 + 1) % 1;
      const x = -18 + hh(i, 12) * 36;
      w.position.set(x, DAM_H * st.built + 1.5 + age * 5, archZ(x) + 6);
      w.scale.setScalar((0.8 + age * 1.6) * st.heat);
      w.rotation.z = Math.sin(t * 4 + i) * 0.4;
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
