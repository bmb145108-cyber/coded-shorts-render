// Kansai world: artificial island airport in Osaka Bay — long terminal,
// runway, plane, seawall; cross-section diorama (fill / clay / sand drains /
// 900 columns / jack + steel plate) at SECTION_C. Fork pattern from
// ../panama/world.ts via boat (sky/light rig, water shader, cast loop).
// Muted warm palette: sand fill, slate sea, cream terminal. No saturated
// green. update(id, f, camera, scene) is a pure function of id + f.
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
  FPS, SHOTS, SECTION_C, sectionShot, camAt, kansaiState,
  engineerPos, crewPos, passengerPos, pilotPos, KansaiState, V3, ShotDef,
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
  sand: "#d9c49a", fill: "#c9b088", clay: "#8a7a68", clayDark: "#6f6152",
  slate: "#5d6a72", cream: "#efe6d4", roof: "#7d8a94", glass: "#3e4f5c",
  runway: "#565b60", rust: "#9a5f4a", steel: "#7d858c", sage: "#8aa578",
  sageDark: "#718c62", trunk: "#7a6753", planeBlue: "#5a7186",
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
  private island = new THREE.Group();       // sinks + tilts as one
  private terminal = new THREE.Group();     // extra tilt for coffee beat
  private plane = new THREE.Group();
  private seawallTop: THREE.Group;          // raised in shot 19
  private waveFoam: THREE.Mesh[] = [];
  private coffeeCup: THREE.Mesh;
  private section = new THREE.Group();      // cross-section diorama
  private clayLayer: THREE.Mesh;
  private fillLayer: THREE.Mesh;
  private drains: THREE.Mesh[] = [];
  private droplets: THREE.Mesh[] = [];
  private calendar: THREE.Group;
  private scaleBar: THREE.Group;
  private scaleMarkerMesh: THREE.Mesh;
  private columns: THREE.Group;
  private sensorLights: THREE.Mesh[] = [];
  private jackMesh: THREE.Group;
  private plateMesh: THREE.Mesh;
  private columnLift: THREE.Group;          // terminal slab jacked up
  private labelSink: THREE.Mesh; private labelRate: THREE.Mesh; private labelCols: THREE.Mesh;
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
    M.stone = lam("kansaiStone", () => ({ map: rep(stoneHD("kansaiStoneHD", ["#9a9184", "#8d8578", "#a79d8d", "#7d7568"], "#655d52"), 1, 1) }));
    M.sand = lam("kansaiSand", () => ({ map: rep(speckle("kansaiSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.fill = lam("kansaiFill", () => ({ map: rep(speckle("kansaiFillTex", PAL.fill, ["#b89a68", "#dcc49a", "#a8895c"]), 16, 16) }));
    M.clay = lam("kansaiClay", () => ({ map: rep(speckle("kansaiClayTex", PAL.clay, ["#756553", "#9c8a72", "#66573f"]), 12, 12) }));
    M.clayDark = lam("kansaiClayDark", () => ({ color: PAL.clayDark }));
    M.cream = lam("kansaiCream", () => ({ color: PAL.cream }));
    M.roof = lam("kansaiRoof", () => ({ color: PAL.roof }));
    M.glass = lam("kansaiGlass", () => ({ color: PAL.glass }));
    M.slate = lam("kansaiSlate", () => ({ color: PAL.slate }));
    M.runway = lam("kansaiRunway", () => ({ color: PAL.runway }));
    M.rust = lam("kansaiRust", () => ({ color: PAL.rust }));
    M.sage = lam("kansaiSage", () => ({ color: PAL.sage }));
    M.sageDark = lam("kansaiSageDark", () => ({ color: PAL.sageDark }));
    M.planeBlue = lam("kansaiPlaneBlue", () => ({ color: PAL.planeBlue }));
    M.foam = lam("kansaiFoam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.85 }));
    M.drop = lam("kansaiDrop", () => ({ color: "#bcd9ea", transparent: true, opacity: 0.9 }));
    M.sensor = lam("kansaiSensor", () => ({ color: "#c46a4a", emissive: "#7a2e16" }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);

    // ---- sea (panama water shader) ----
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
    waterM.customProgramCacheKey = () => "kansaiWater1";
    const sea = new THREE.Mesh(quadUp(-420, 420, 0, -420, 420, 1, 1), waterM);
    sea.receiveShadow = true; R.add(sea);

    // ---- distant shore + hills + access bridge (5 km away read) ----
    const b = new Batch();
    for (let i = 0; i < 10; i++) {
      const x = -260 + i * 55 + hh(i, 1) * 24, r = 46 + hh(i, 2) * 50;
      b.add(new THREE.SphereGeometry(r, 16, 12), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.6, 300 + hh(i, 3) * 60), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    box(b, M.sand, -320, -1, 258, 320, 1.6, 330, 6); // shore strip
    // access bridge from shore to island corner
    for (let k = 0; k < 9; k++) {
      const u = k / 8, x = 24 + u * 66, z = 62 + u * 196;
      box(b, M.stone, x - 1.2, -2, z - 1.2, x + 1.2, 5.4, z + 1.2);
      if (k < 8) {
        const seg = meshBox(M.slate, 5.5, 0.8, 27, x + 4.1, 5.8, z + 12.3);
        seg.rotation.y = Math.atan2(66, 196); R.add(seg);
      }
    }
    b.build(R);

    // ---- island (sinks/tilts as one group; deck y=3) ----
    const ib = new Batch();
    box(ib, M.stone, -30, -3.5, -72, 30, 2.2, 72, 5);            // island body / seawall base
    box(ib, M.sand, -29, 2.2, -71, 29, 3.0, 71, 8);              // deck
    // runway along z at x=11
    box(ib, M.runway, 4.5, 3.0, -66, 17.5, 3.22, 66);
    for (let z = -60; z < 64; z += 8) box(ib, M.cream, 10.6, 3.24, z, 11.4, 3.3, z + 4);
    for (const sx of [5.2, 16.8]) for (let z = -64; z <= 64; z += 8)
      box(ib, M.rust, sx - 0.25, 3.22, z - 0.25, sx + 0.25, 3.55, z + 0.25); // edge lights
    // taxiway + apron
    box(ib, M.runway, -8, 3.0, -66, 4.5, 3.18, 66);
    // control tower
    box(ib, M.cream, -24, 3, 44, -20.5, 17, 47.5, 3);
    box(ib, M.glass, -25, 17, 43, -19.5, 19.6, 48.5);
    box(ib, M.roof, -25.4, 19.6, 42.6, -19.1, 20.3, 48.9);
    // hangars / service blocks
    for (const [hx, hz] of [[-22, -52], [-22, 58], [22, -58]] as const) {
      box(ib, M.cream, hx - 5, 3, hz - 7, hx + 5, 7.5, hz + 7, 3);
      box(ib, M.roof, hx - 5.5, 7.5, hz - 7.5, hx + 5.5, 8.6, hz + 7.5);
    }
    // tetrapod wave blocks around the seawall
    for (let i = 0; i < 90; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (31.5 + hh(i, 4) * 2.5), z = -70 + hh(i, 5) * 140;
      const s = 1.1 + hh(i, 6) * 0.9;
      ib.add(new THREE.ConeGeometry(s, s * 1.7, 6), M.stone,
        new THREE.Matrix4().compose(V(x, 0.2, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(hh(i, 7) * 0.9, hh(i, 8) * 3, hh(i, 9) * 0.9)), V(1, 1, 1)));
    }
    ib.build(this.island);
    // raised seawall rim (shot 19 lifts this)
    this.seawallTop = new THREE.Group();
    const sw = new Batch();
    box(sw, M.stone, -30.6, 2.2, -72.6, 30.6, 3.4, -71.2, 4);
    box(sw, M.stone, -30.6, 2.2, 71.2, 30.6, 3.4, 72.6, 4);
    box(sw, M.stone, -30.6, 2.2, -72.6, -29.2, 3.4, 72.6, 4);
    box(sw, M.stone, 29.2, 2.2, -72.6, 30.6, 3.4, 72.6, 4);
    sw.build(this.seawallTop);
    this.island.add(this.seawallTop);
    // terminal: long cream block, glass band, sweeping roof (extra tilt group)
    const tb = new Batch();
    box(tb, M.cream, -21, 3, -58, -9, 8.2, 58, 4);
    box(tb, M.glass, -9.2, 5.2, -57, -8.8, 7.6, 57);
    box(tb, M.glass, -21.2, 5.2, -57, -20.8, 7.6, 57);
    for (let z = -54; z <= 54; z += 9) box(tb, M.steel, -8.7, 3, z - 0.3, -8.3, 8.4, z + 0.3);
    tb.build(this.terminal);
    const roofMesh = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 118, 20, 1, false, 0, Math.PI), M.roof);
    roofMesh.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    roofMesh.scale.set(1, 1, 0.42);
    roofMesh.position.set(-15, 8.2, 0);
    roofMesh.castShadow = true; roofMesh.receiveShadow = true;
    this.terminal.add(roofMesh);
    // jet bridges
    for (const z of [-40, -16, 8, 32]) {
      const jb = meshBox(M.cream, 7, 2.2, 2.4, -5, 6.4, z);
      this.terminal.add(jb);
    }
    this.island.add(this.terminal);
    // coffee cup on a terrace table (tilt comedy, slides in pose)
    const table = meshBox(M.steel, 2.6, 0.18, 1.6, -13, 5.1, 14);
    this.island.add(table);
    this.coffeeCup = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.52, 12), M.cream);
    this.coffeeCup.castShadow = true;
    this.island.add(this.coffeeCup);
    // ruler prop for the 5 cm/year beat
    const ruler = meshBox(M.rust, 0.5, 6, 0.18, 2, 6, 10);
    ruler.rotation.z = 0.06;
    this.island.add(ruler);
    R.add(this.island);
    // foam wave rings hitting the seawall
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.6, 26), M.foam);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(33, 0.18, -44 + i * 22);
      this.waveFoam.push(ring); R.add(ring);
    }
    // ---- plane (coded airliner, nose toward -z) ----
    this.buildPlane(M);
    R.add(this.plane);
    // floating labels
    const mkLabel = (tex: THREE.Texture) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.layers.set(NOINK); m.visible = false; R.add(m); return m;
    };
    this.labelSink = mkLabel(labelTex("kansaiSink", "13.72 M", "SINCE 1987"));
    this.labelRate = mkLabel(labelTex("kansaiRate", "5 CM", "EVERY YEAR"));
    this.labelCols = mkLabel(labelTex("kansaiCols", "900", "COLUMNS"));
    // ---- cross-section diorama ----
    this.buildSection(M);
    this.section.visible = false;
    R.add(this.section);
  }

  private buildPlane(M: Mats) {
    const g = this.plane;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.9, 17, 6, 14), M.cream);
    body.rotation.x = Math.PI / 2; body.castShadow = true; g.add(body);
    const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(1.94, 15.5, 6, 14), M.planeBlue);
    stripe.rotation.x = Math.PI / 2; stripe.scale.set(1, 1, 0.32); stripe.position.y = -0.35; g.add(stripe);
    const cockpit = meshBox(M.glass, 2.4, 1.1, 2.6, 0, 0.85, -9.6); g.add(cockpit);
    const wing = meshBox(M.cream, 21, 0.42, 3.6, 0, -0.5, 0.5); wing.rotation.y = 0.1; g.add(wing);
    for (const sx of [-6.5, 6.5]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 3.2, 14), M.planeBlue);
      eng.rotation.x = Math.PI / 2; eng.position.set(sx, -1.5, -0.6); eng.castShadow = true; g.add(eng);
    }
    const tailFin = meshBox(M.planeBlue, 0.42, 4.6, 3.4, 0, 2.9, 9.4); tailFin.rotation.x = -0.25; g.add(tailFin);
    g.add(meshBox(M.cream, 8.5, 0.36, 2.2, 0, 1.1, 9.8));
    for (const [gx, gz] of [[0, -8], [-2.2, 1.5], [2.2, 1.5]] as const)
      g.add(meshBox(M.iron, 0.5, 1.7, 0.9, gx, -2.5, gz));
  }

  /** cutaway at SECTION_C: sea, fill, clay, sand drains, columns, jack */
  private buildSection(M: Mats) {
    const [cx, cy, cz] = SECTION_C;
    this.section.position.set(cx, cy, cz);
    const g = this.section;
    // backdrop panel
    g.add(meshBox(M.cream, 44, 30, 2.5, 0, 0, 4.5));
    // sea bands either side
    const seaM = lam("kansaiSectionSea", () => ({ color: "#5e8288" }));
    g.add(meshBox(seaM, 7, 9, 1.2, -18.5, 2.2, 2.6));
    g.add(meshBox(seaM, 7, 9, 1.2, 18.5, 2.2, 2.6));
    // island fill (drops/squeezes in pose) + deck + mini terminal/runway
    this.fillLayer = meshBox(M.fill, 30, 6.5, 1.6, 0, 3.4, 2.4);
    g.add(this.fillLayer);
    g.add(meshBox(M.sand, 30, 0.9, 1.8, 0, 7.1, 2.3));
    g.add(meshBox(M.cream, 13, 3.6, 1.8, -7.5, 9.3, 2.2));
    g.add(meshBox(M.glass, 13.2, 1.3, 1.9, -7.5, 9.9, 2.2));
    g.add(meshBox(M.roof, 14, 0.7, 2, -7.5, 11.4, 2.2));
    g.add(meshBox(M.runway, 11, 0.5, 1.8, 8.5, 7.7, 2.2));
    // clay layers (squeeze in pose)
    this.clayLayer = meshBox(M.clay, 34, 7, 1.6, 0, -3.2, 2.4);
    g.add(this.clayLayer);
    g.add(meshBox(M.clayDark, 38, 5.5, 1.6, 0, -9.4, 2.4));
    // sand drains: instanced-look columns that grow down into the clay
    for (let i = 0; i < 15; i++) {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 10), M.sand);
      d.position.set(-14 + i * 2, 0, 1.4);
      d.castShadow = true;
      this.drains.push(d); g.add(d);
    }
    // water droplets squeezed out of the clay
    for (let i = 0; i < 22; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), M.drop);
      d.scale.y = 1.7; d.visible = false;
      this.droplets.push(d); g.add(d);
    }
    // calendar pages (hope / never-stopped beats)
    this.calendar = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const page = meshBox(i ? M.cream : M.rust, 3.6, 4.6, 0.16, 0, 0, -i * 0.22);
      page.name = `page${i}`;
      this.calendar.add(page);
    }
    this.calendar.position.set(13.5, 10.5, 0.5);
    g.add(this.calendar);
    // 13.72 m scale bar + falling marker
    this.scaleBar = new THREE.Group();
    this.scaleBar.add(meshBox(M.iron, 0.5, 15, 0.5, 0, 0, 0));
    for (let i = 0; i <= 7; i++)
      this.scaleBar.add(meshBox(M.cream, i % 2 ? 1.4 : 2.2, 0.28, 0.4, 0.8, 7.5 - i * 2.14, 0));
    this.scaleMarkerMesh = meshBox(M.rust, 3.2, 0.8, 0.8, 0, 7.5, -0.4);
    this.scaleBar.add(this.scaleMarkerMesh);
    this.scaleBar.position.set(17.5, -0.5, 0.6);
    g.add(this.scaleBar);
    // 900-column grid under the terminal slab (columns/sensors/jack/plate)
    this.columns = new THREE.Group();
    for (let ix = 0; ix < 7; ix++) for (let iz = 0; iz < 3; iz++) {
      const col = meshBox(M.steel, 0.85, 6.4, 0.85, -13.5 + ix * 3.4, -0.4, 0.4 + iz * 1.7);
      this.columns.add(col);
      if (iz === 0 && ix % 2 === 0) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), M.sensor);
        s.position.set(-13.5 + ix * 3.4, 1.6, -0.3);
        this.sensorLights.push(s); this.columns.add(s);
      }
    }
    this.columns.visible = false;
    g.add(this.columns);
    // terminal slab that gets jacked + hydraulic jack + steel plate
    this.columnLift = new THREE.Group();
    this.columnLift.add(meshBox(M.slate, 24, 1.1, 3.2, -3.5, 3.4, 1.2));
    this.columnLift.visible = false;
    g.add(this.columnLift);
    this.jackMesh = new THREE.Group();
    this.jackMesh.add(meshBox(M.rust, 2.6, 1, 2.6, 0, -3.2, 0));
    const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1, 12), M.steel);
    ram.name = "ram"; ram.castShadow = true; this.jackMesh.add(ram);
    this.jackMesh.add(meshBox(M.iron, 3, 0.6, 3, 0, -3.9, 0));
    this.jackMesh.position.set(3.5, 0, 0.2);
    this.jackMesh.visible = false;
    g.add(this.jackMesh);
    this.plateMesh = meshBox(M.steel, 4.6, 0.55, 3, 12, 2.6, 0.4);
    this.plateMesh.visible = false;
    g.add(this.plateMesh);
    void cx; void cy; void cz;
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
    const t = f / FPS, s = SHOTS[id - 1], st = kansaiState(id, t), tau = st.tau, L = LIGHTS[s.light];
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
    // labels face camera
    this.labelSink.visible = id === 10 || id === 11;
    this.labelSink.position.set(SECTION_C[0] + 8, SECTION_C[1] + 13.5, SECTION_C[2] - 4);
    this.labelSink.lookAt(cam.position);
    this.labelRate.visible = id === 12;
    this.labelRate.position.set(8, 11, 6);
    this.labelRate.lookAt(cam.position);
    this.labelCols.visible = id === 14;
    this.labelCols.position.set(SECTION_C[0] - 4, SECTION_C[1] + 13.5, SECTION_C[2] - 4);
    this.labelCols.lookAt(cam.position);
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      engineer: engineerPos(tau), crew: crewPos(tau),
      passenger: passengerPos(tau), pilot: pilotPos(tau),
      extras: [[-4, 3 + st.sink, 24], [-4, 3 + st.sink, -30]] as V3[],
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

  private pose(id: number, t: number, st: KansaiState) {
    const tau = st.tau, sec = sectionShot(id);
    this.section.visible = sec;
    this.island.visible = !sec;
    this.plane.visible = !sec;
    // island sinks + tilts (complete motion: gentle sea swell on top)
    this.island.position.y = st.sink + 0.03 * Math.sin(t * 0.9);
    this.island.rotation.z = st.tilt * 0.6;
    this.terminal.rotation.z = st.tilt;
    this.terminal.position.y = -Math.abs(st.tilt) * 6;
    // coffee cup slides as the terminal tilts, settles when level
    const slide = Math.min(1, Math.abs(st.tilt) / 0.035);
    this.coffeeCup.position.set(-13.6 + slide * 1.5, 5.45, 14 + 0.1 * Math.sin(t * 7) * slide);
    this.coffeeCup.rotation.z = -slide * 0.35;
    // seawall rim rises in shot 19 and stays
    this.seawallTop.position.y = st.seawall * 1.9;
    // plane: landing / take-off arcs, slight bank + pitch by climb
    this.plane.position.set(11, st.planeY + st.sink * 0.3, st.planeZ);
    const climb = tau > 30 && tau < 39 ? 0.16 : tau > 54 ? 0.14 : tau < 9 ? -0.06 : 0;
    this.plane.rotation.set(climb, 0, 0.02 * Math.sin(t * 1.4));
    // foam rings pulse against the seawall, burst on wave hits
    this.waveFoam.forEach((ring, i) => {
      const age = (t * 0.45 + i * 0.21) % 1;
      ring.visible = !sec;
      ring.position.y = 0.18 + st.wave * 0.7;
      ring.scale.setScalar(0.7 + age * 1.5 + st.wave * 1.2);
      (ring.material as THREE.MeshLambertMaterial).opacity = 0.85 * (1 - age) * (0.5 + st.wave);
    });
    if (!sec) return;
    // ---- section diorama animation ----
    const squeeze = st.clay;
    this.clayLayer.scale.y = 1 - squeeze * 0.34;
    this.clayLayer.position.y = -3.2 - squeeze * 1.1;
    this.fillLayer.position.y = 3.4 - squeeze * 1.6 - st.fill * 0.4;
    // sand drains grow down through the clay, staggered
    this.drains.forEach((d, i) => {
      const u = Math.max(0, Math.min(1, st.drains * 1.5 - i * 0.035));
      const len = 0.4 + u * 9.5;
      d.scale.y = len;
      d.position.y = 6.6 - len / 2 - squeeze * 1.2;
      d.visible = tau >= 17.5;
    });
    // droplets squeezed out of the clay
    this.droplets.forEach((d, i) => {
      const on = squeeze > 0.08 && tau < 27;
      d.visible = on;
      if (!on) return;
      const age = (t * 0.8 + hh(i, 3)) % 1;
      d.position.set(-15 + hh(i, 4) * 30, 0.4 - age * 5.5, 1.1);
      d.scale.set(1, 1.7, 1);
    });
    // calendar pages flip (hope fast, then never stops)
    this.calendar.visible = tau >= 20.5 && tau < 30;
    if (this.calendar.visible) {
      for (let i = 0; i < 5; i++) {
        const page = this.calendar.getObjectByName(`page${i}`)!;
        const ph = (st.calendar + i * 0.37) % 1;
        page.rotation.x = -ph * Math.PI * 0.92;
        page.position.y = Math.sin(ph * Math.PI) * 1.4;
      }
    }
    // scale bar marker falls 13.72 m
    this.scaleBar.visible = tau >= 26.5 && tau < 33.5;
    this.scaleMarkerMesh.position.y = 7.5 - st.scale * 13.2;
    // columns / sensors / jack / plate beats
    const colBeat = id >= 14 && id <= 17;
    this.columns.visible = colBeat;
    this.columnLift.visible = colBeat;
    this.jackMesh.visible = id === 16 || id === 17;
    this.plateMesh.visible = id === 17;
    if (colBeat) {
      const lift = st.jack * 1.5;
      this.columnLift.position.y = lift;
      const ram = this.jackMesh.getObjectByName("ram")!;
      ram.scale.y = 2.6 + lift * 1.6;
      ram.position.y = -2.7 + (2.6 + lift * 1.6) / 2;
      this.sensorLights.forEach((s, i) => {
        const m = s.material as THREE.MeshLambertMaterial;
        m.emissiveIntensity = id === 15 ? st.blink * (i % 2 ? 1.6 : 0.7) : 0.5;
        s.scale.setScalar(1 + (id === 15 ? st.blink * 0.35 : 0));
      });
      // steel plate slides into the gap under the lifted slab
      this.plateMesh.position.x = 12 - st.plate * 7.5;
      this.plateMesh.position.y = 2.6 + lift * 0.55;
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
