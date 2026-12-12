// Train in Building world: 19-storey Liziba block with floors 6-8 portal,
// straddle monorail on a concrete guideway beam through it, cross-section
// interior (apartments / platform / lift / separate pillars + 20 cm gap),
// Chongqing hills + Jialing river behind. Fork pattern from ../boat/world.ts
// (sky/light rig, water shader, cast-placement loop); scenery is new.
// Muted warm palette, spacious. update(id, f, camera, scene) pure in id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, quad, V, lam, Kit } from "../bridge/build";
import { ctex, rep, stoneHD, waterNear, waterFar, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, LFB, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, FLOOR_H, FLOORS, BLD_W, BLD_D, BLD_H, BEAM_Y, TRAIN_Y, SHOTS, camAt,
  lizibaState, residentPos, familyPos, engineerPos, commuterPos, shopkeeperPos,
  LizibaState, V3, ShotDef,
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
  slate: "#5d6a72", cream: "#efe6d4", facade: "#e6dcc4", facade2: "#d8cbae",
  rust: "#9a5f4a", steel: "#7d858c", trunk: "#7a6753", road: "#6b6f72",
  trainRed: "#a85f52", trainCream: "#f2e9d8", glass: "#3e4f5c",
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
  g.font = "900 92px Arial"; g.fillText(text, 256, sub ? 140 : 160);
  if (sub) { g.font = "700 52px Arial"; g.fillStyle = "#e8c88f"; g.fillText(sub, 256, 196); }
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
  private facade = new THREE.Group();
  private train = new THREE.Group();
  private tyres: THREE.Mesh[] = [];
  private hammerG = new THREE.Group();
  private redXG = new THREE.Group();
  private blueprintG = new THREE.Group();
  private bpLines: THREE.Mesh[] = [];
  private dozer = new THREE.Group();
  private drill = new THREE.Group();
  private coins: THREE.Mesh[] = [];
  private gapGlowM!: THREE.Mesh;
  private vibRings: THREE.Mesh[] = [];
  private floorRings: THREE.Mesh[] = [];
  private lift = new THREE.Group();
  private liftDoors: THREE.Mesh[] = [];
  private labelFloors: THREE.Mesh; private labelGap: THREE.Mesh; private labelDb: THREE.Mesh;
  private glassWater!: THREE.Mesh;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    void kit;
    const R = this.root, M: Mats = {};
    // ---- sky + light (boat/panama rig) ----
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
    M.concrete = lam("lizConcrete", () => ({ map: rep(stoneHD("lizStone", ["#b3aa99", "#a39a87", "#c0b7a4", "#948b78"], "#7a7263"), 1, 1) }));
    M.ground = lam("lizGround", () => ({ map: rep(speckle("lizGroundTex", "#9aa583", ["#87966e", "#aeb894", "#c2b280"]), 40, 40) }));
    M.sage = lam("lizSage", () => ({ color: PAL.sage }));
    M.sageDark = lam("lizSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("lizSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("lizTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("lizSlate", () => ({ color: PAL.slate }));
    M.cream = lam("lizCream", () => ({ color: PAL.cream }));
    M.facade = lam("lizFacade", () => ({ color: PAL.facade }));
    M.facade2 = lam("lizFacade2", () => ({ color: PAL.facade2 }));
    M.rust = lam("lizRust", () => ({ color: PAL.rust }));
    M.glass = lam("lizGlass", () => ({ color: PAL.glass }));
    M.glassLit = lam("lizGlassLit", () => ({ color: "#e8c88f" }));
    M.road = lam("lizRoad", () => ({ color: PAL.road }));
    M.trainRed = lam("lizTrainRed", () => ({ color: PAL.trainRed }));
    M.trainCream = lam("lizTrainCream", () => ({ color: PAL.trainCream }));
    M.tyre = lam("lizTyre", () => ({ color: "#33383e" }));
    M.foam = lam("lizFoam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.85 }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.35, 0.55), transparent: true, opacity: 0.85 });
    M.redX = lam("lizRedX", () => ({ color: "#b04a3e" }));
    M.blueprint = lam("lizBlueprint", () => ({ color: "#3d5a78" }));
    M.bpLine = new THREE.MeshBasicMaterial({ color: "#f5eedd" });
    M.coin = lam("lizCoin", () => ({ color: "#e8a81c" }));

    // ---- ground, street, river, hills, neighbour buildings, trees ----
    const b = new Batch();
    b.add(quadUp(-260, 260, -0.05, -200, 160, 40, 28), M.ground);
    box(b, M.road, -130, -0.02, 14, 130, 0.14, 30); // street in front
    for (let x = -124; x < 128; x += 9) box(b, M.cream, x, 0.16, 21.7, x + 4, 0.2, 22.3);
    box(b, M.concrete, -60, 0, 30, 60, 0.5, 44, 3); // viewing platform
    for (let i = 0; i < 14; i++) { // squeezed neighbour blocks
      const s = i % 2 ? 1 : -1, x = s * (44 + hh(i, 1) * 90), z = -70 + hh(i, 2) * 90;
      const w = 16 + hh(i, 3) * 14, h = 18 + hh(i, 4) * 34, d = 14 + hh(i, 5) * 8;
      box(b, i % 3 ? M.facade2 : M.facade, x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, 4);
      box(b, M.slate, x - w / 2 - 0.4, h, z - d / 2 - 0.4, x + w / 2 + 0.4, h + 0.8, z + d / 2 + 0.4);
      for (let wy = 3; wy < h - 2; wy += 3.1) for (let wx = -w / 2 + 2.4; wx < w / 2 - 1.6; wx += 3.4)
        if (hh(i * 31 + wy, wx) > 0.35) box(b, M.glass, x + wx - 0.8, wy, z + d / 2, x + wx + 0.8, wy + 1.5, z + d / 2 + 0.12);
    }
    for (let i = 0; i < 10; i++) { // layered mountains behind
      const x = -240 + i * 52 + hh(i, 6) * 24, z = -150 - hh(i, 7) * 90, r = 58 + hh(i, 8) * 52;
      b.add(new THREE.SphereGeometry(r, 18, 12), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.58, z), new THREE.Quaternion(), V(1, 0.62, 1)));
    }
    for (let i = 0; i < 80; i++) {
      const s = i % 2 ? 1 : -1, x = s * (26 + hh(i, 4) * 110), z = -90 + hh(i, 5) * 150;
      if (z > 10 && z < 46 && Math.abs(x) < 64) continue;
      const h = 5 + hh(i, 6) * 4.5, r = 2 + hh(i, 7) * 1.7;
      b.add(new THREE.CylinderGeometry(0.2, 0.32, h * 0.55, 8), M.trunk,
        new THREE.Matrix4().makeTranslation(x, h * 0.27, z));
      const mats = [M.sage, M.sageDark, M.sagePale];
      for (let k = 0; k < 3; k++)
        b.add(new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10), mats[(i + k) % 3],
          new THREE.Matrix4().compose(V(x + (hh(i, 8 + k) - 0.5) * r, h * 0.55 + k * r * 0.62, z + (hh(i, 11 + k) - 0.5) * r),
            new THREE.Quaternion(), V(1, 0.82, 1)));
    }
    // tunnel hill (beat 11) right side
    b.add(new THREE.SphereGeometry(30, 20, 14), M.sageDark,
      new THREE.Matrix4().compose(V(74, -12, -16), new THREE.Quaternion(), V(1, 0.75, 1)));
    b.build(R);

    // Jialing river strip behind the city (panama water shader)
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
    waterM.customProgramCacheKey = () => "lizibaWater1";
    const river = new THREE.Mesh(quadUp(-280, 280, 0.4, -150, -86, 1, 1), waterM);
    river.receiveShadow = true; R.add(river);

    // ---- guideway beam + its OWN pillars (separate from building) ----
    const bb = new Batch();
    box(bb, M.concrete, -120, BEAM_Y - 1.5, -1.15, 120, BEAM_Y, 1.15, 2);
    box(bb, M.slate, -120, BEAM_Y, -1.3, 120, BEAM_Y + 0.18, 1.3);
    for (let x = -114; x <= 114; x += 19) {
      if (Math.abs(x) < BLD_W / 2 + 4) continue; // inside block: station piers below
      box(bb, M.concrete, x - 1.1, 0, -1.4, x + 1.1, BEAM_Y - 1.5, 1.4, 2);
      box(bb, M.concrete, x - 2.2, 0, -2.4, x + 2.2, 1, 2.4);
    }
    // station piers inside the block, offset from building columns (the gap)
    for (const x of [-13.5, 0, 13.5]) box(bb, M.concrete, x - 0.9, 0, -1.2, x + 0.9, BEAM_Y - 1.5, 1.2, 2);
    bb.build(R);

    this.buildBuilding(M);
    this.buildTrain(M);
    this.buildProps(M);

    // labels
    const mkLabel = (tex: THREE.Texture, w: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.layers.set(NOINK); R.add(m); return m;
    };
    this.labelFloors = mkLabel(labelTex("lizFloors", "6 · 7 · 8"), 13);
    this.labelFloors.position.set(0, 21.5, 12);
    this.labelGap = mkLabel(labelTex("lizGap", "20 cm", "THE GAP"), 5.2);
    this.labelGap.position.set(6.5, BEAM_Y + 6.8, 10);
    this.labelDb = mkLabel(labelTex("lizDb", "60 dB", "A DISHWASHER"), 9);
    this.labelDb.position.set(1, 29.5, 12);
  }

  private buildBuilding(M: Mats) {
    const R = this.root, hw = BLD_W / 2, hd = BLD_D / 2;
    const b = new Batch();
    // back wall + floor slabs + roof (always present; front facade cuts away)
    box(b, M.facade2, -hw, 0, -hd - 0.5, hw, BLD_H, -hd, 4);
    for (let f = 0; f <= FLOORS; f++)
      box(b, M.concrete, -hw, f * FLOOR_H - 0.14, -hd, hw, f * FLOOR_H + 0.14, hd);
    box(b, M.slate, -hw - 0.7, BLD_H, -hd - 0.7, hw + 0.7, BLD_H + 1.1, hd + 0.7);
    box(b, M.facade2, -6, BLD_H + 1.1, -4, 6, BLD_H + 4.2, 4, 3); // rooftop block
    // side walls with portal holes at floors 6-8 (y 11..17.6, z -3.4..3.4)
    for (const sx of [-1, 1]) {
      const x0 = sx > 0 ? hw : -hw - 0.5, x1 = sx > 0 ? hw + 0.5 : -hw;
      box(b, M.facade, x0, 0, -hd, x1, 11, hd, 4);
      box(b, M.facade, x0, 17.6, -hd, x1, BLD_H, hd, 4);
      box(b, M.facade, x0, 11, -hd, x1, 17.6, -3.4, 4);
      box(b, M.facade, x0, 11, 3.4, x1, 17.6, hd, 4);
      box(b, M.rust, x0 - 0.15, 17.6, -3.9, x1 + 0.15, 18.3, 3.9); // portal lintel stripe
      for (let f = 1; f < FLOORS; f++) for (const wz of [-5.6, 5.6])
        if (f < 5 || f > 8) box(b, M.glass, x0 - 0.06, f * FLOOR_H + 0.5, wz - 0.9, x1 + 0.06, f * FLOOR_H + 1.7, wz + 0.9);
    }
    // building columns (separate from track piers — visible in cross-section)
    for (const cx of [-15, -7.5, 7.5, 15]) for (const cz of [-6.5, 6.5])
      box(b, M.facade2, cx - 0.55, 0, cz - 0.55, cx + 0.55, BLD_H, cz + 0.55);
    // station platform inside floors 6-8
    box(b, M.concrete, -hw + 1, BEAM_Y - 2.6, 2.2, hw - 1, BEAM_Y - 2.2, 7.4, 2);
    box(b, M.rust, -hw + 1, BEAM_Y - 2.2, 2.2, hw - 1, BEAM_Y - 2.05, 2.7);
    for (let x = -14; x <= 14; x += 7) box(b, M.iron, x - 0.18, BEAM_Y - 2.2, 6.8, x + 0.18, BEAM_Y + 3.4, 7.16);
    // shops floors 1-5: counters, awnings, tea tables
    for (const sx of [-12, -4, 4, 12]) {
      box(b, M.rust, sx - 3.2, 3.1, hd - 0.2, sx + 3.2, 3.45, hd + 2.4);
      box(b, M.cream, sx - 2.6, 0, hd - 1.6, sx + 2.6, 1.15, hd - 0.4);
    }
    for (const [tx, tz] of [[-9, 12.5], [0, 13], [9, 12.5]] as const) {
      b.add(new THREE.CylinderGeometry(1.05, 1.05, 0.16, 14), M.cream,
        new THREE.Matrix4().makeTranslation(tx, 1.05, tz));
      box(b, M.iron, tx - 0.1, 0, tz - 0.1, tx + 0.1, 1.0, tz + 0.1);
    }
    // dinner apartment (floor 12): table, chairs, sofa, dishwasher, lamp
    const dy = 11 * FLOOR_H;
    box(b, M.trunk, -8.6, dy + 0.95, 1.2, -3.4, dy + 1.12, 3.8);
    for (const [cx, cz] of [[-8.2, 1.5], [-3.8, 1.5], [-8.2, 3.5], [-3.8, 3.5]] as const)
      box(b, M.trunk, cx - 0.12, dy, cz - 0.12, cx + 0.12, dy + 0.95, cz + 0.12);
    for (const cx of [-7.6, -4.4]) { box(b, M.sage, cx - 0.55, dy, 4.4, cx + 0.55, dy + 1.0, 5.3); }
    box(b, M.sageDark, 3, dy, -5.5, 9.5, dy + 1.15, -3.4);
    box(b, M.cream, 10.5, dy, -5.8, 12.6, dy + 1.9, -3.9); // dishwasher
    box(b, M.glass, 10.8, dy + 1.15, -3.88, 12.3, dy + 1.55, -3.8);
    box(b, M.iron, 0.9, dy, 4.9, 1.1, dy + 2.6, 5.1);
    b.add(new THREE.ConeGeometry(0.95, 1.0, 14), M.glassLit,
      new THREE.Matrix4().makeTranslation(1, dy + 2.95, 5));
    // a few apartment interiors above/below for cross-section depth
    for (let f = 9; f < FLOORS; f += 2) for (let i = 0; i < 3; i++) {
      const x = -12 + i * 11 + hh(f, i) * 3, y = f * FLOOR_H;
      box(b, i % 2 ? M.sage : M.rust, x, y, -5.6, x + 3.6, y + 1.1, -3.8);
      box(b, M.trunk, x + 4.6, y, 2.5, x + 6.8, y + 0.95, 4.3);
    }
    // lift shaft (glass) at x=-12.5
    box(b, M.iron, -14.1, 0, 2.2, -13.9, BLD_H, 4.9);
    box(b, M.iron, -11.1, 0, 2.2, -10.9, BLD_H, 4.9);
    b.build(R);

    // front facade group (slides down/fades in cross-section beats)
    const fb = new Batch();
    for (let f = 0; f < FLOORS; f++) {
      const y0 = f * FLOOR_H;
      if (f >= 5 && f <= 7) { // station band: glass curtain, train visible inside
        fb.add(boxGeo(V(-hw, y0 + 0.15, hd), V(hw, y0 + FLOOR_H - 0.15, hd + 0.28)), M.glass);
        for (let x = -hw; x <= hw; x += 4.25) box(fb, M.iron, x - 0.14, y0, hd + 0.2, x + 0.14, y0 + FLOOR_H, hd + 0.42);
      } else {
        box(fb, f % 2 ? M.facade : M.facade2, -hw, y0, hd, hw, y0 + FLOOR_H, hd + 0.5, 4);
        for (let x = -hw + 2.6; x < hw - 1.6; x += 4.25) {
          const lit = hh(f * 17, x) > 0.72;
          box(fb, lit ? M.glassLit : M.glass, x - 1.05, y0 + 0.55, hd + 0.5, x + 1.05, y0 + 1.75, hd + 0.62);
          if (f >= 8 && hh(f, x * 3) > 0.55) { // balcony + plant
            box(fb, M.concrete, x - 1.5, y0 + 0.28, hd + 0.5, x + 1.5, y0 + 0.44, hd + 1.9);
            box(fb, M.iron, x - 1.5, y0 + 1.15, hd + 1.78, x + 1.5, y0 + 1.3, hd + 1.9);
            fb.add(new THREE.SphereGeometry(0.52, 10, 8), M.sage,
              new THREE.Matrix4().makeTranslation(x + 1.05, y0 + 0.85, hd + 1.45));
          }
        }
      }
    }
    fb.build(this.facade);
    R.add(this.facade);

    // floor highlight rings 6-7-8 (beat 3)
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.22, 10, 36), M.glow);
      ring.position.set(hw + 2.6, (5 + i) * FLOOR_H + 1.1, 0);
      ring.rotation.y = Math.PI / 2;
      this.floorRings.push(ring); R.add(ring);
    }
    // 20 cm gap glow slab between track pier and building column + vib rings
    this.gapGlowM = meshBox(M.glow, 0.5, 9, 2.6, 3.9, BEAM_Y - 4.5, 4.6);
    R.add(this.gapGlowM);
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 8, 32),
        new THREE.MeshBasicMaterial({ color: "#e8a81c", transparent: true, opacity: 0.8 }));
      ring.position.set(1.2, BEAM_Y + 1.2, 4.6);
      this.vibRings.push(ring); R.add(ring);
    }
    // dinner water glass (perfectly still — the joke)
    this.glassWater = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.42, 12),
      lam("lizWater", () => ({ color: "#bcd9ea", transparent: true, opacity: 0.9 })));
    this.glassWater.position.set(-6, dy + 1.33, 2.5);
    R.add(this.glassWater);
    // lift cabin + doors
    const cab = meshBox(M.cream, 2.7, 3.1, 2.4, 0, 1.55, 0);
    const cabGlass = meshBox(M.glass, 2.3, 1.7, 0.14, 0, 1.95, 1.22);
    this.lift.add(cab, cabGlass);
    for (const s of [-1, 1]) {
      const door = meshBox(M.steel, 1.28, 2.9, 0.12, s * 0.66, 1.45, 1.3);
      this.liftDoors.push(door); this.lift.add(door);
    }
    this.lift.position.set(-12.5, 24.2, 3.55);
    R.add(this.lift);
  }

  private buildTrain(M: Mats) {
    // straddle monorail: 3 cars, rounded cream body, red stripe, window band,
    // rubber tyres hugging the beam sides + top.
    for (let car = -1; car <= 1; car++) {
      const g = new THREE.Group();
      const body = meshBox(M.trainCream, 8.6, 3.1, 3.3, 0, 0, 0);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 8.6, 18, 1, false, 0, Math.PI), M.trainCream);
      roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2;
      roof.position.y = 1.55; roof.castShadow = true;
      const stripe = meshBox(M.trainRed, 8.7, 0.62, 3.42, 0, -1.05, 0);
      const band = meshBox(M.glass, 8.0, 1.05, 3.42, 0, 0.62, 0);
      const skirtL = meshBox(M.trainRed, 8.6, 1.7, 0.5, 0, -2.15, 1.42);
      const skirtR = meshBox(M.trainRed, 8.6, 1.7, 0.5, 0, -2.15, -1.42);
      g.add(body, roof, stripe, band, skirtL, skirtR);
      if (car !== 0) { // cab nose
        const nose = meshBox(M.trainRed, 1.1, 2.5, 3.0, car * 4.75, -0.25, 0);
        const shield = meshBox(M.glass, 0.5, 1.2, 2.5, car * 5.15, 0.55, 0);
        g.add(nose, shield);
      }
      for (const bx of [-3, 3]) { // bogies: load tyres on beam top, guide tyres on sides
        for (const s of [-1, 1]) {
          const load = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 18), M.tyre);
          load.rotation.x = Math.PI / 2;
          load.position.set(bx, -2.35, s * 0.62); load.castShadow = true;
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.56, 12), M.steel);
          hub.rotation.x = Math.PI / 2; hub.position.copy(load.position);
          const guide = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.34, 14), M.tyre);
          guide.position.set(bx, -3.15, s * 1.32); guide.castShadow = true;
          g.add(load, hub, guide);
          this.tyres.push(load, guide);
        }
      }
      g.position.x = car * 9.1;
      this.train.add(g);
    }
    this.train.position.set(-34, TRAIN_Y, 0);
    this.root.add(this.train);
  }

  private buildProps(M: Mats) {
    const R = this.root;
    // comedy hammer (beat 7)
    const handle = meshBox(M.trunk, 0.55, 13, 0.55, 0, 6.5, 0);
    const head = meshBox(M.iron, 5.2, 2.6, 2.6, 0, 13.4, 0);
    this.hammerG.add(handle, head);
    this.hammerG.position.set(-30, 8, 12);
    R.add(this.hammerG);
    // red X stamp (beats 7/10/11, repositioned per shot)
    for (const rz of [0.7, -0.7]) {
      const bar = meshBox(M.redX, 11, 1.7, 0.7, 0, 0, 0);
      bar.rotation.z = rz; this.redXG.add(bar);
    }
    R.add(this.redXG);
    // blueprint table diorama (beat 8): table + sheet + drawn building/track
    const table = meshBox(M.trunk, 13, 0.5, 8, 0, 2.6, 0);
    const sheet = meshBox(M.blueprint, 12, 0.16, 7, 0, 2.95, 0);
    this.blueprintG.add(table, sheet);
    for (const [lx, lz] of [[-5.8, -3.4], [5.8, -3.4], [-5.8, 3.4], [5.8, 3.4]] as const)
      this.blueprintG.add(meshBox(M.trunk, 0.45, 2.6, 0.45, lx, 1.3, lz));
    const line = (w: number, d: number, x: number, z: number) => {
      const m = meshBox(M.bpLine, w, 0.1, d, x, 3.1, z);
      m.castShadow = false; this.bpLines.push(m); this.blueprintG.add(m);
    };
    line(0.22, 5.6, -2.6, 0); line(0.22, 5.6, 2.6, 0); // building outline
    line(5.4, 0.22, 0, -2.8); line(5.4, 0.22, 0, 2.8);
    for (let i = 1; i < 6; i++) line(5.2, 0.13, 0, -2.8 + i * 0.93); // floors
    line(11.6, 0.3, 0, 0.45); line(11.6, 0.3, 0, -0.45); // track through
    this.blueprintG.position.set(-11, 0, 25);
    this.blueprintG.rotation.x = -0.12;
    R.add(this.blueprintG);
    // bulldozer (beat 10)
    const dzBody = meshBox(M.coin, 6.4, 2.2, 3.4, 0, 2.1, 0);
    const dzCab = meshBox(M.glass, 2.6, 2.2, 2.8, -0.8, 4.2, 0);
    const dzBlade = meshBox(M.steel, 0.5, 2.6, 5.2, 4.4, 1.5, 0);
    this.dozer.add(dzBody, dzCab, dzBlade);
    for (const s of [-1, 1]) this.dozer.add(meshBox(M.tyre, 7.2, 1.5, 1.1, 0, 0.75, s * 1.85));
    const tag = meshBox(M.cream, 3.4, 2.0, 0.18, 0, 7.6, 0);
    tag.rotation.z = 0.18; this.dozer.add(tag);
    this.dozer.position.set(-58, 0, 16);
    R.add(this.dozer);
    // tunnel drill (beat 11) at the hill face
    const rig = meshBox(M.rust, 7, 4.6, 5, 0, 2.3, 0);
    const bit = new THREE.Mesh(new THREE.ConeGeometry(1.9, 6.5, 16), M.steel);
    bit.rotation.z = -Math.PI / 2; bit.position.set(6.4, 2.6, 0); bit.castShadow = true;
    bit.name = "drillBit";
    this.drill.add(rig, bit);
    this.drill.position.set(44, 6, -8);
    R.add(this.drill);
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 14), M.coin);
      c.rotation.x = Math.PI / 2;
      this.coins.push(c); R.add(c);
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
    const t = f / FPS, s = SHOTS[id - 1], st = lizibaState(id, t), tau = st.tau, L = LIGHTS[s.light];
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

    this.pose(id, t, st);
    // labels face camera, only on their beats
    this.labelFloors.visible = id === 3;
    this.labelGap.visible = id === 12 || id === 14;
    this.labelDb.visible = id === 16;
    for (const l of [this.labelFloors, this.labelGap, this.labelDb]) if (l.visible) l.lookAt(cam.position);
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      resident: residentPos(), family: familyPos(), engineer: engineerPos(tau),
      commuter: commuterPos(tau), shopkeeper: shopkeeperPos(),
      tourists: [[-16, 0.5, 36], [14, 0.5, 38], [22, 0.5, 34]] as V3[],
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

  private pose(id: number, t: number, st: LizibaState) {
    const tau = st.tau;
    // train glide: tiny vertical settle, tyres spin with travel
    this.train.position.set(st.trainX, TRAIN_Y + 0.03 * Math.sin(t * 7) * st.speed, 0);
    for (const tyre of this.tyres) tyre.rotation.z = -st.trainX / 0.62;
    // facade cutaway: front wall sinks away for cross-section beats
    this.facade.position.y = -st.cutaway * (BLD_H + 2);
    this.facade.visible = st.cutaway < 0.98;
    // floor rings pulse on the count beat
    this.floorRings.forEach((ring, i) => {
      const on = id === 3 && tau > 6.4 + i * 0.7;
      ring.visible = on;
      if (on) ring.scale.setScalar(1 + 0.1 * Math.sin(t * 6 + i * 2));
    });
    // hammer + red X
    this.hammerG.visible = id === 7;
    this.hammerG.rotation.z = 0.55 + st.hammer * 0.75;
    const xPos: Record<number, V3> = { 7: [-14, 15, 14], 10: [st.dozerX, 9, 20], 11: [52, 13, 2] };
    this.redXG.visible = st.redX > 0.02 && !!xPos[id];
    if (this.redXG.visible) {
      this.redXG.position.set(...xPos[id]);
      this.redXG.scale.setScalar(0.6 + 0.4 * st.redX);
      this.redXG.rotation.z = (1 - st.redX) * 0.5;
    }
    // blueprint draw-on
    this.blueprintG.visible = id === 8;
    this.bpLines.forEach((m, i) => { m.visible = st.blueprint * this.bpLines.length > i; });
    // bulldozer + drill + coins
    this.dozer.visible = id === 10;
    this.dozer.position.x = st.dozerX;
    this.dozer.position.y = 0.05 * Math.abs(Math.sin(t * 11)) * (id === 10 ? 1 : 0);
    this.drill.visible = id === 11;
    const bit = this.drill.getObjectByName("drillBit");
    if (bit) { bit.rotation.x = t * 9 * st.drillK; bit.position.x = 6.4 + st.drillK * 2.4; }
    this.coins.forEach((c, i) => {
      c.visible = id === 11 && st.drillK > 0.2;
      if (!c.visible) return;
      const age = (t * 0.55 + hh(i, 3)) % 1;
      c.position.set(50 + (hh(i, 4) - 0.5) * 9, 17 - age * 13, 3 + (hh(i, 5) - 0.5) * 5);
      c.rotation.z = t * 4 + i;
    });
    // gap glow + vibration rings that die at the gap
    this.gapGlowM.visible = st.gapGlow > 0.02;
    (this.gapGlowM.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.5 * st.gapGlow;
    this.vibRings.forEach((ring, i) => {
      ring.visible = st.vibWave > 0.02;
      if (!ring.visible) return;
      const age = (t * 0.8 + i / 4) % 1;
      ring.position.x = 0.4 + age * 3.1; // travels to the gap, then stops
      ring.scale.setScalar(0.5 + age * 1.7);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - age) * st.vibWave;
    });
    // lift cabin + doors
    this.lift.position.y = st.liftY;
    this.liftDoors.forEach((door, i) => {
      door.position.x = (i ? 1 : -1) * (0.66 + st.liftDoor * 0.95);
    });
    // dinner glass: dead still (that is the payoff)
    this.glassWater.position.y = 11 * FLOOR_H + 1.33;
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
