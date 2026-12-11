// Train Loops Itself world: two cutaway Rocky mountains with glowing spiral
// tracks inside, a long freight train following the route spline by arc
// length, Kicking Horse river + bridge between them, Big Hill steep track for
// the 1884 flashback, map table, viewpoint. Fork pattern from ../boat/world.ts
// (sky/light rig, water shader, cast-placement loop). Muted warm palette.
// update(id, f, camera, scene) is a pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, quad, tri, V, lam, Kit } from "../bridge/build";
import { ctex, rep, stoneHD, waterNear, waterFar, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, LFB, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, SHOTS, DIAGRAM_C, diagramShot, flashbackShot, camAt, loopState, routeAt,
  ROUTE, PORTALS, WAGONS, WAGON_GAP, driverPos, engineerPos, signalmanPos,
  LoopState, V3, ShotDef,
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
  sand: "#d9c49a", sage: "#8aa578", sageDark: "#5f7a58", sagePale: "#a9ba92",
  slate: "#5d6a72", rock: "#8d8578", rockDark: "#6f675c", cream: "#efe6d4",
  locoRed: "#9a5a4c", rust: "#9a5f4a", steel: "#7d858c", trunk: "#7a6753",
  snow: "#f2ede0", mustard: "#c9a24e", navy: "#4c5e73",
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
/** Big Hill steep track endpoints (flashback): high west -> low east */
const HILL_A: V3 = [-62, 18.5, 12], HILL_B: V3 = [-24, 7.5, 4];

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
  private loco = new THREE.Group();
  private wagons: THREE.Group[] = [];
  private wheels: THREE.Mesh[] = [];
  private oldLoco = new THREE.Group();
  private oldWagons: THREE.Group[] = [];
  private sparks: THREE.Mesh[] = [];
  private steam: THREE.Mesh[] = [];
  private lives: THREE.Mesh[] = [];
  private diagram = new THREE.Group();
  private diagramParts: Record<string, THREE.Group> = {};
  private labels: Record<string, THREE.Mesh> = {};
  private sepia: THREE.Mesh;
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
    M.rock = lam("loopRock", () => ({ map: rep(stoneHD("loopStone", ["#9a9184", "#8d8578", "#a79d8d", "#7d7568"], "#655d52"), 1, 1) }));
    M.rockIn = lam("loopRockIn", () => ({ map: rep(stoneHD("loopStoneIn", ["#7d7264", "#6f6455", "#8a7d6c", "#5f5548"], "#4c443a"), 1, 1) }));
    M.sageGround = lam("loopSage", () => ({ map: rep(speckle("loopSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sand = lam("loopSand", () => ({ map: rep(speckle("loopSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.sage = lam("loopSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("loopSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("loopSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("loopTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("loopSlate", () => ({ color: PAL.slate }));
    M.cream = lam("loopCream", () => ({ color: PAL.cream }));
    M.snow = lam("loopSnow", () => ({ color: PAL.snow }));
    M.locoRed = lam("loopLocoRed", () => ({ color: PAL.locoRed }));
    M.rust = lam("loopRust", () => ({ color: PAL.rust }));
    M.mustard = lam("loopMustard", () => ({ color: PAL.mustard }));
    M.navy = lam("loopNavy", () => ({ color: PAL.navy }));
    M.glass = lam("loopGlass", () => ({ color: "#3e4f5c" }));
    M.dark = lam("loopDark", () => ({ color: "#33383e" }));
    M.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.7) });
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);

    const b = new Batch();
    // valley floor + river banks
    box(b, M.sageGround, -190, -5, -120, 190, 0, 120, 6);
    b.add(quadUp(-14, 14, 0.15, -120, 120, 6, 30), M.sand); // river bed strip
    // distant Rockies ring
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2, d = 230 + hh(i, 1) * 90;
      const x = Math.cos(a) * d, z = Math.sin(a) * d - 40, r = 60 + hh(i, 3) * 55, hgt = 55 + hh(i, 4) * 45;
      const cone = new THREE.ConeGeometry(r, hgt, 9);
      b.add(cone, i % 3 ? M.sageDark : M.rock,
        new THREE.Matrix4().compose(V(x, hgt / 2 - 4, z), new THREE.Quaternion(), V(1, 1, 0.8)));
      const cap = new THREE.ConeGeometry(r * 0.34, hgt * 0.34, 9);
      b.add(cap, M.snow, new THREE.Matrix4().compose(V(x, hgt - hgt * 0.17 - 4, z), new THREE.Quaternion(), V(1, 1, 0.8)));
    }
    // pine forest on valley floor (keep route/river/viewpoint clear)
    for (let i = 0; i < 150; i++) {
      const x = -170 + hh(i, 4) * 340, z = -95 + hh(i, 5) * 190;
      if (Math.abs(x) < 17) continue;                       // river
      if (Math.hypot(x + 27, z) < 30 || Math.hypot(x - 38, z) < 30) continue; // mountains
      if (z > 4 && z < 34 && x > -70 && x < 30) continue;  // camera/viewpoint side
      const h = 6 + hh(i, 6) * 6, r = 2 + hh(i, 7) * 1.6;
      b.add(new THREE.CylinderGeometry(0.22, 0.36, h * 0.4, 7), M.trunk,
        new THREE.Matrix4().makeTranslation(x, h * 0.2, z));
      const mats = [M.sageDark, M.sage, M.sagePale];
      for (let k = 0; k < 3; k++) {
        const c = new THREE.ConeGeometry(r * (1 - k * 0.26), h * 0.42, 9);
        b.add(c, mats[(i + k) % 3], new THREE.Matrix4().makeTranslation(x, h * (0.42 + k * 0.24), z));
      }
    }
    b.build(R);

    // ---- cutaway mountains with spiral inside ----
    this.buildMountain(M, -27, 34, 30);  // A: portals y 5.8 / 13.8
    this.buildMountain(M, 38, 40, 34);   // B: portals y 16.3 / 23.3
    // portal arches + dark mouths
    for (const p of PORTALS) {
      const g = new THREE.Group();
      const arch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.85, 10, 22, Math.PI), M.rock);
      arch.castShadow = true; g.add(arch);
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(3.35, 22, 0, Math.PI), M.dark);
      mouth.position.z = -0.4; g.add(mouth);
      for (const s of [-1, 1]) g.add(meshBox(M.rock, 1.5, 3.4, 1.2, s * 3.6, -1.6, 0));
      g.position.set(p.pos[0], p.pos[1] + 0.4, p.pos[2]);
      g.rotation.y = p.yaw;
      R.add(g);
    }

    // ---- route track: gravel bed tube + twin rails + sleepers ----
    const curve = new THREE.CatmullRomCurve3(ROUTE.map((p) => V(...p)));
    const bed = new THREE.Mesh(new THREE.TubeGeometry(curve, 340, 1.05, 7), M.rock);
    bed.receiveShadow = true; R.add(bed);
    for (const side of [-0.78, 0.78]) {
      const pts: THREE.Vector3[] = [];
      // offset rails by sampling the spline directly
      for (let k = 0; k <= 220; k++) {
        const u = k / 220;
        const p = curve.getPointAt(u), t = curve.getTangentAt(u);
        const n = V(-t.z, 0, t.x).normalize().multiplyScalar(side);
        pts.push(V(p.x + n.x, p.y + 0.32, p.z + n.z));
      }
      const rail = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 340, 0.11, 6), M.steel);
      R.add(rail);
    }
    // glowing spiral guide inside mountains (cross-section read)
    for (const [cx, y0, y1, dir] of [[-27, 5.8, 13.8, 1], [38, 16.3, 23.3, -1]] as const) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 60; k++) {
        const a = Math.PI + dir * (k / 60) * Math.PI * 2;
        pts.push(V(cx + 15 * Math.cos(a), y0 + (y1 - y0) * (k / 60) + 0.55, 15 * 0.72 * Math.sin(a)));
      }
      const glow = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.16, 6), M.glow);
      glow.layers.set(NOINK); R.add(glow);
    }
    // sleepers along route
    {
      const sb = new Batch();
      for (let s = 2; s < 430; s += 2.4) {
        const { pos, tan } = routeAt(s);
        if (pos[0] > 102) break;
        const yaw = Math.atan2(tan[0], tan[2]);
        const m = new THREE.Matrix4().compose(
          V(pos[0], pos[1] + 0.08, pos[2]),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), V(1, 1, 1));
        sb.add(boxGeo(V(-1.5, -0.09, -0.42), V(1.5, 0.09, 0.42)), M.trunk, m);
      }
      sb.build(R);
    }
    // bridge over the river (x -12..12 at route height ~15.7)
    {
      const bb = new Batch();
      for (const sz of [-2.6, 2.6]) box(bb, M.iron, -14, 14.6, -12.6 + sz, 14, 15.3, -11.4 + sz);
      for (let x = -13; x <= 13; x += 3.25) {
        box(bb, M.iron, x - 0.22, 3, -12.2, x + 0.22, 14.8, -11.8);
        box(bb, M.iron, x - 0.22, 3, -7.2, x + 0.22, 14.8, -6.8);
        box(bb, M.steel, x - 0.16, 15.3, -12.4, x + 0.16, 17.6, -12.0);
      }
      box(bb, M.steel, -14, 17.5, -12.45, 14, 17.85, -11.95);
      bb.build(R);
    }
    // Big Hill steep track (flashback) + runaway spur
    {
      const hb = new Batch();
      const dir = V(HILL_B[0] - HILL_A[0], HILL_B[1] - HILL_A[1], HILL_B[2] - HILL_A[2]);
      const len = dir.length();
      for (let k = 0; k <= 26; k++) {
        const u = k / 26;
        const p = V(HILL_A[0] + dir.x * u, HILL_A[1] + dir.y * u, HILL_A[2] + dir.z * u);
        const m = new THREE.Matrix4().compose(p,
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(dir.x, dir.z), Math.atan2(-dir.y, Math.hypot(dir.x, dir.z)))),
          V(1, 1, 1));
        hb.add(boxGeo(V(-1.6, -0.35, -len / 52), V(1.6, 0.05, len / 52)), M.trunk, m);
      }
      // spur climbing away from the approach track
      for (let k = 0; k <= 10; k++) {
        const u = k / 10;
        box(hb, M.trunk, -62 + u * 16 - 1.4, 6.2 + u * 4.5, 16 - u * 2 - 0.4, -62 + u * 16 + 1.4, 6.5 + u * 4.5, 16 - u * 2 + 0.4);
      }
      // signal lever frame
      box(hb, M.iron, -58.5, 7.4, 11.6, -57.5, 8.2, 12.4);
      hb.build(R);
      const lever = meshBox(M.rust, 0.18, 2.2, 0.18, -58, 9.1, 12);
      lever.rotation.z = 0.5; R.add(lever);
    }
    // map table at viewpoint + viewpoint deck + sign
    {
      const mb = new Batch();
      box(mb, M.trunk, -17.5, 16.2, 12, -10.5, 17.2, 16);       // deck
      box(mb, M.trunk, -16.2, 17.2, 13.2, -11.8, 17.7, 15.4);   // table
      box(mb, M.cream, -16, 17.7, 13.4, -12, 17.85, 15.2);      // map sheet
      box(mb, M.trunk, -8.5, 17.2, 24, -3.5, 18.4, 28.5);       // tourist deck
      for (const px of [-8.3, -3.7]) box(mb, M.iron, px - 0.15, 18.4, 24.2, px + 0.15, 19.6, 24.5);
      box(mb, M.steel, -8.5, 19.5, 24.15, -3.5, 19.75, 24.45);  // rail
      mb.build(R);
      // spiral drawn on the map (glowing line)
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 40; k++) {
        const a = (k / 40) * Math.PI * 4, r = 0.25 + (k / 40) * 1.35;
        pts.push(V(-14 + r * Math.cos(a), 17.92, 14.3 + r * Math.sin(a) * 0.62));
      }
      const drawn = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.045, 5), M.glow);
      drawn.layers.set(NOINK); R.add(drawn);
    }

    // ---- river water (panama shader) ----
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
    waterM.customProgramCacheKey = () => "loopWater1";
    const river = new THREE.Mesh(quadUp(-11, 11, 0.55, -130, 130, 1, 1), waterM);
    river.receiveShadow = true; R.add(river);

    // ---- trains ----
    this.buildLoco(M, false);
    R.add(this.loco);
    const wagonCols = [M.rust, M.navy, M.mustard, M.sageDark, M.slate, M.locoRed];
    for (let i = 0; i < WAGONS; i++) {
      const w = this.buildWagon(M, wagonCols[i % wagonCols.length]);
      this.wagons.push(w); R.add(w);
    }
    this.buildLoco(M, true);
    R.add(this.oldLoco);
    for (let i = 0; i < 5; i++) {
      const w = this.buildWagon(M, M.trunk);
      this.oldWagons.push(w); R.add(w);
    }
    // brake sparks + steam puffs + three lives lights
    const sparkM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.5) });
    for (let i = 0; i < 30; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), sparkM);
      s.visible = false; s.layers.set(NOINK); this.sparks.push(s); R.add(s);
    }
    const steamM = lam("loopSteam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.75 }));
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), steamM);
      s.visible = false; this.steam.push(s); R.add(s);
    }
    for (let i = 0; i < 3; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, 1.0), transparent: true }));
      l.position.set(-40 + i * 4.5, 9.6, 8); l.visible = false; l.layers.set(NOINK);
      this.lives.push(l); R.add(l);
    }
    // labels
    const mkLabel = (key: string, tex: THREE.Texture, pos: V3) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.position.set(...pos); m.layers.set(NOINK); m.visible = false;
      this.labels[key] = m; R.add(m);
    };
    mkLabel("grade45", labelTex("loop45", "4.5%"), [-46, 24, 10]);
    mkLabel("lives", labelTex("loopLives", "3 lives"), [-36, 14.5, 8]);
    mkLabel("year1884", labelTex("loop1884", "1884"), [-58, 25, 12]);
    mkLabel("year1909", labelTex("loop1909", "1909"), [-46, 19, 6]);
    mkLabel("rise15", labelTex("loop15m", "15 m", "HIGHER"), [-50, 19.5, 4]);
    // sepia wash plane for flashback (camera-facing, subtle)
    this.sepia = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ color: "#b98d5a", transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
    this.sepia.renderOrder = 50; this.sepia.frustumCulled = false; this.sepia.layers.set(NOINK);
    R.add(this.sepia);

    this.buildDiagram(M);
    this.diagram.visible = false;
    R.add(this.diagram);
  }

  /** cutaway mountain: partial cone shell open toward +z camera side, rock
   *  strata rings, snow cap, pines on the back slope, inner dark core so the
   *  glowing spiral reads inside. */
  private buildMountain(M: Mats, cx: number, baseR: number, height: number) {
    const R = this.root;
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.16, baseR, height, 26, 6, true, Math.PI * 0.72, Math.PI * 1.45), M.rock);
    shell.position.set(cx, height / 2, 0); shell.rotation.y = -1.4; // cut opening toward +z camera
    shell.castShadow = true; shell.receiveShadow = true;
    shell.material = M.rock;
    (shell.material as THREE.Material).side = THREE.DoubleSide;
    R.add(shell);
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.13, baseR * 0.92, height * 0.96, 26, 1, true, Math.PI * 0.72, Math.PI * 1.45), M.rockIn);
    inner.position.set(cx, height / 2, 0); inner.rotation.y = -1.4;
    (inner.material as THREE.Material).side = THREE.DoubleSide;
    R.add(inner);
    // strata ledges
    const lb = new Batch();
    for (let k = 1; k <= 4; k++) {
      const y = (height / 5) * k, r = baseR * (1 - (k / 5) * 0.8);
      const ring = new THREE.TorusGeometry(r, 0.55, 6, 30, Math.PI * 1.4);
      lb.add(ring, k % 2 ? M.sageDark : M.rock,
        new THREE.Matrix4().compose(V(cx, y, 0),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI * 0.78)), V(1, 1, 1)));
    }
    // snow cap + peak
    const cap = new THREE.ConeGeometry(baseR * 0.24, height * 0.22, 14);
    lb.add(cap, M.snow, new THREE.Matrix4().makeTranslation(cx, height + height * 0.06, 0));
    // pines on back/side slopes only (front cut stays open)
    for (let i = 0; i < 46; i++) {
      const a = Math.PI * (0.78 + hh(i, cx) * 1.32); // back arc
      const u = 0.12 + hh(i, cx + 2) * 0.62;
      const r = baseR * (1 - u * 0.82);
      const x = cx + r * Math.cos(a), z = r * Math.sin(a) * 0.9, y = height * u;
      const h = 4.5 + hh(i, cx + 4) * 4;
      lb.add(new THREE.ConeGeometry(1.7, h, 8), i % 2 ? M.sageDark : M.sage,
        new THREE.Matrix4().makeTranslation(x, y + h / 2 - 0.5, z));
    }
    lb.build(R);
  }

  /** diesel (modern) or steam (1884) locomotive, nose toward +z local */
  private buildLoco(M: Mats, steam: boolean) {
    const g = steam ? this.oldLoco : this.loco;
    const body = steam ? M.dark : M.locoRed;
    g.add(meshBox(M.iron, 2.7, 0.7, 8.6, 0, 0.85, 0));                 // frame
    if (steam) {
      const boiler = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 5.6, 16), body);
      boiler.rotation.x = Math.PI / 2; boiler.position.set(0, 2.2, 1.2); boiler.castShadow = true; g.add(boiler);
      g.add(meshBox(M.trunk, 2.6, 2.6, 2.4, 0, 2.5, -3.0));            // cab
      g.add(meshBox(M.dark, 3.0, 0.3, 2.8, 0, 3.95, -3.0));            // cab roof
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 1.3, 12), M.iron);
      stack.position.set(0, 3.8, 3.4); stack.castShadow = true; g.add(stack);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), M.mustard);
      dome.position.set(0, 3.35, 1.4); g.add(dome);
      const cow = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.2, 4), M.rust);
      cow.rotation.set(Math.PI / 2, Math.PI / 4, 0); cow.scale.set(1, 1, 0.55);
      cow.position.set(0, 0.9, 4.9); g.add(cow);
    } else {
      g.add(meshBox(body, 2.7, 1.9, 5.4, 0, 2.15, 1.3));               // long hood
      g.add(meshBox(M.cream, 2.75, 0.55, 5.45, 0, 1.55, 1.3));         // stripe
      g.add(meshBox(body, 2.8, 2.7, 2.5, 0, 2.55, -2.9));              // cab
      g.add(meshBox(M.glass, 2.85, 1.0, 2.55, 0, 3.25, -2.9));         // cab glass
      g.add(meshBox(M.slate, 3.1, 0.3, 2.9, 0, 4.05, -2.9));           // roof
      g.add(meshBox(M.iron, 1.1, 0.7, 1.6, 0, 3.45, 0.6));             // exhaust
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), M.glow);
      lamp.position.set(0, 2.7, 4.15); lamp.layers.set(NOINK); g.add(lamp);
    }
    for (const bz of [-3.1, 3.1]) {
      g.add(meshBox(M.iron, 2.5, 0.55, 2.6, 0, 0.55, bz));
      for (const sx of [-0.95, 0.95]) for (const wz of [-0.85, 0.85]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(steam ? 0.72 : 0.58, steam ? 0.72 : 0.58, 0.32, 16), M.iron);
        w.rotation.z = Math.PI / 2; w.position.set(sx, steam ? 0.72 : 0.58, bz + wz);
        w.castShadow = true; g.add(w); this.wheels.push(w);
      }
    }
  }

  private buildWagon(M: Mats, col: THREE.Material) {
    const g = new THREE.Group();
    g.add(meshBox(M.iron, 2.6, 0.6, 6.2, 0, 0.8, 0));
    g.add(meshBox(col, 2.7, 2.3, 5.9, 0, 2.25, 0));                    // container/boxcar
    g.add(meshBox(M.cream, 2.75, 0.4, 5.95, 0, 3.15, 0));              // roof band
    for (let k = -2; k <= 2; k++) g.add(meshBox(M.iron, 2.78, 2.0, 0.18, 0, 2.2, k * 1.15)); // ribs
    for (const bz of [-2.1, 2.1]) for (const sx of [-0.95, 0.95]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.32, 14), M.iron);
      w.rotation.z = Math.PI / 2; w.position.set(sx, 0.55, bz);
      w.castShadow = true; g.add(w); this.wheels.push(w);
    }
    return g;
  }

  /** diagram panels at DIAGRAM_C: straight-vs-loop (9), grade payoff (16) */
  private buildDiagram(M: Mats) {
    this.diagram.position.set(...DIAGRAM_C);
    const panel = (name: string) => {
      const g = new THREE.Group();
      g.add(meshBox(M.cream, 34, 19, 3, 0, 0, 3));
      this.diagramParts[name] = g; this.diagram.add(g);
      return g;
    };
    {
      const g = panel("loop");
      // steep straight line (red) vs long looping line (green), same rise
      const steep = meshBox(M.rust, 20, 0.7, 0.8, -2, 1.5, 0.6); steep.rotation.z = 0.52; g.add(steep);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 60; k++) {
        const u = k / 60, a = u * Math.PI * 4;
        pts.push(V(-11 + u * 22, -5.5 + u * 11 + Math.sin(a) * 0.9, 0.2 + Math.cos(a) * 0.9));
      }
      const loopLine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.34, 7), M.sageDark);
      loopLine.castShadow = true; g.add(loopLine);
      g.add(meshBox(M.slate, 26, 0.6, 0.8, 0, -6.4, 0.6));   // base
      g.add(meshBox(M.slate, 26, 0.6, 0.8, 0, 6.6, 0.6));    // top: same height
      const mini = new THREE.Group(); mini.name = "diaTrain";
      mini.add(meshBox(M.locoRed, 3.4, 1.6, 1.2, 0, 0.8, 0));
      mini.add(meshBox(M.mustard, 2.8, 1.4, 1.1, -3.4, 0.7, 0));
      g.add(mini);
    }
    {
      const g = panel("grade");
      const a45 = meshBox(M.rust, 15, 0.8, 0.9, -7.5, 2.2, 0.6); a45.rotation.z = 0.46; g.add(a45);
      const a22 = meshBox(M.sageDark, 15, 0.8, 0.9, 7.5, 0.6, 0.6); a22.rotation.z = 0.23; g.add(a22);
      const arrow = new THREE.Group();
      arrow.add(meshBox(M.mustard, 5.5, 0.9, 0.7, 0, 0, 0));
      const head = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.6, 12), M.mustard);
      head.rotation.z = -Math.PI / 2; head.position.x = 3.9; arrow.add(head);
      arrow.position.set(0, 5.6, 0); g.add(arrow);
      const t1 = new THREE.Mesh(new THREE.PlaneGeometry(10, 5),
        new THREE.MeshBasicMaterial({ map: labelTex("loopDia45", "4.5%"), transparent: true, depthWrite: false }));
      t1.position.set(-8, -4.6, -0.4); t1.layers.set(NOINK); g.add(t1);
      const t2 = new THREE.Mesh(new THREE.PlaneGeometry(10, 5),
        new THREE.MeshBasicMaterial({ map: labelTex("loopDia22", "2.2%"), transparent: true, depthWrite: false }));
      t2.position.set(8, -4.6, -0.4); t2.layers.set(NOINK); g.add(t2);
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
    const t = f / FPS, s = SHOTS[id - 1], st = loopState(id, t), tau = st.tau, L = LIGHTS[s.light];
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

    this.poseTrains(id, t, st);
    // labels face camera, per shot
    const show: Record<string, boolean> = {
      grade45: id === 3 || id === 4, year1884: id === 3, lives: id === 5,
      year1909: id === 10, rise15: id === 13,
    };
    for (const [k, m] of Object.entries(this.labels)) {
      m.visible = !!show[k];
      if (m.visible) m.lookAt(cam.position);
    }
    // sepia wash on flashback, in front of camera
    const sep = flashbackShot(id) ? 0.16 : 0;
    (this.sepia.material as THREE.MeshBasicMaterial).opacity = sep;
    this.sepia.visible = sep > 0;
    if (this.sepia.visible) {
      const fwd = V(0, 0, 0); cam.getWorldDirection(fwd);
      this.sepia.position.copy(cam.position).addScaledVector(fwd, 2);
      this.sepia.quaternion.copy(cam.quaternion);
      this.sepia.scale.setScalar(4);
    }
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const crewAt: V3[] = s.mode === "pusher"
      ? [[-52, 6.6, 9], [-47, 6.9, 7], [-57, 6.3, 11]]
      : s.mode === "construction"
        ? [[-46, 6.6, 7], [-44, 6.6, 10], [-49, 6.6, 4]]
        : [];
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      driver: driverPos(tau), engineer: engineerPos(), signalman: signalmanPos(),
      crew: crewAt,
      tourists: [[-7.5, 18.4, 26.5], [-5.5, 18.4, 27], [-4.2, 18.4, 26.2]] as V3[],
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

  private placeOnRoute(g: THREE.Group, s: number, bob: number) {
    const { pos, tan } = routeAt(s);
    g.position.set(pos[0], pos[1] + 0.35 + bob, pos[2]);
    g.rotation.set(0, Math.atan2(tan[0], tan[2]), 0);
    g.rotateX(-Math.asin(Math.max(-1, Math.min(1, tan[1]))));
  }

  private poseTrains(id: number, t: number, st: LoopState) {
    const dia = diagramShot(id), flash = flashbackShot(id);
    this.diagram.visible = dia;
    if (dia) {
      this.diagramParts.loop.visible = id === 9;
      this.diagramParts.grade.visible = id === 16;
      if (id === 9) {
        const mini = this.diagramParts.loop.getObjectByName("diaTrain")!;
        const u = ((st.tau - 24) / 3) % 1, a = u * Math.PI * 4;
        mini.position.set(-11 + u * 22, -4.6 + u * 11 + Math.sin(a) * 0.9, -0.6 + Math.cos(a) * 0.9);
        mini.rotation.z = Math.atan2(11, 22);
      }
    }
    const showModern = !dia && !flash;
    this.loco.visible = showModern;
    this.wagons.forEach((w) => { w.visible = showModern; });
    if (showModern) {
      const bob = 0.03 * Math.sin(t * 11);
      this.placeOnRoute(this.loco, st.head, bob);
      this.wagons.forEach((w, i) =>
        this.placeOnRoute(w, st.head - (i + 1) * WAGON_GAP, 0.03 * Math.sin(t * 11 + i * 1.3)));
    }
    // old steam train on the Big Hill straight
    const showOld = flash && id !== 5;
    this.oldLoco.visible = showOld;
    this.oldWagons.forEach((w) => { w.visible = showOld; });
    const hillAt = (u: number): V3 => [
      HILL_A[0] + (HILL_B[0] - HILL_A[0]) * u,
      HILL_A[1] + (HILL_B[1] - HILL_A[1]) * u,
      HILL_A[2] + (HILL_B[2] - HILL_A[2]) * u,
    ];
    if (showOld) {
      const yaw = Math.atan2(HILL_B[0] - HILL_A[0], HILL_B[2] - HILL_A[2]);
      const pitch = -Math.asin((HILL_B[1] - HILL_A[1]) /
        Math.hypot(HILL_B[0] - HILL_A[0], HILL_B[1] - HILL_A[1], HILL_B[2] - HILL_A[2]));
      const place = (g: THREE.Group, u: number) => {
        const p = hillAt(Math.max(0, Math.min(1, u)));
        g.position.set(p[0], p[1] + 0.35, p[2]);
        g.rotation.set(0, yaw, 0); g.rotateX(pitch);
      };
      place(this.oldLoco, st.old);
      this.oldWagons.forEach((w, i) => place(w, st.old - (i + 1) * 0.16));
    }
    for (const w of this.wheels) w.rotation.x = -st.head / 0.58 - st.old * 40;
    // brake sparks at old loco wheels
    this.sparks.forEach((sp, i) => {
      const on = showOld && st.spark > 0.05;
      sp.visible = on;
      if (!on) return;
      const base = hillAt(st.old);
      const age = (t * 2.2 + hh(i, 3)) % 1;
      sp.position.set(
        base[0] + (hh(i, 4) - 0.5) * 3 - age * 4,
        base[1] + 0.5 + age * 2.2 * st.spark - age * age * 2.4,
        base[2] + (hh(i, 5) - 0.5) * 3 + age * 2);
      sp.scale.setScalar((1 - age) * st.spark + 0.2);
    });
    // steam puffs: old loco in flashback, drill dust in construction
    this.steam.forEach((sp, i) => {
      const age = (t * 0.55 + i / this.steam.length) % 1;
      if (showOld) {
        const base = hillAt(st.old);
        sp.visible = true;
        sp.position.set(base[0] + 2.5 - age * 6, base[1] + 4.6 + age * 5, base[2] + (hh(i, 6) - 0.5) * 2);
        sp.scale.setScalar(0.6 + age * 2.2);
      } else if (st.build > 0.05 && id === 10) {
        sp.visible = true;
        sp.position.set(-42 + (hh(i, 7) - 0.5) * 5, 7 + age * 4.5, (hh(i, 8) - 0.5) * 5);
        sp.scale.setScalar((0.5 + age * 1.8) * st.build);
      } else sp.visible = false;
    });
    // three lives lights dimming (shot 5, respectful, no crash shown)
    this.lives.forEach((l, i) => {
      l.visible = id === 5;
      if (l.visible) {
        const k = Math.max(0.06, st.lives - i * 0.18);
        (l.material as THREE.MeshBasicMaterial).opacity = k;
        l.scale.setScalar(0.7 + k * 0.6);
      }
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
