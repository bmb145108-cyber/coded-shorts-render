// Big Boy world: Wasatch S-curve track, coded 4-8-8-4 locomotive in two
// engine groups (front engine pivots under the boiler, rear engine + boiler
// + cab fixed), tender + freight wagons following the spline, mountains,
// pines, house/scale/workshop beats, ghost rigid frame, x-ray glow rings,
// chalk "Big Boy" on the smokebox, steam puffs. Fork pattern from
// ../boat/world.ts (sky/light rig, cast-placement loop). Muted warm palette.
// update(id, f, camera, scene) is a pure function of id + f. No logo.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, quad, V, lam, Kit } from "../bridge/build";
import { ctex, rep, stoneHD, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, SHOTS, camAt, bigboyState, trackPoint, trackYaw,
  engineerPos, firemanPos, workerPos, officerPos, crowdPos, V3, ShotDef,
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
  slate: "#5d6a72", granite: "#8d8578", cream: "#efe6d4", rust: "#9a5f4a",
  steel: "#7d858c", trunk: "#7a6753", black: "#33383e", boiler: "#3d434a",
  cabRed: "#8a4f42", wagonA: "#7a6a55", wagonB: "#5f6e5a", wagonC: "#6e5a4e",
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
  g.font = "900 84px Arial"; g.fillText(text, 256, sub ? 138 : 160);
  if (sub) { g.font = "700 50px Arial"; g.fillStyle = "#e8c88f"; g.fillText(sub, 256, 196); }
});
const chalkTex = () => ctex("bigboyChalk", 512, 256, (g) => {
  g.clearRect(0, 0, 512, 256);
  g.fillStyle = "rgba(245,240,225,0.95)"; g.textAlign = "center";
  g.font = "900 110px 'Comic Sans MS', Arial";
  g.save(); g.translate(256, 150); g.rotate(-0.03); g.fillText("Big Boy", 0, 0); g.restore();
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
const cyl = (m: THREE.Material, r0: number, r1: number, len: number, x: number, y: number, z: number, axis: "x" | "y" | "z", seg = 18) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, seg), m);
  if (axis === "x") o.rotation.z = Math.PI / 2;
  if (axis === "z") o.rotation.x = Math.PI / 2;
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
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private rear = new THREE.Group();       // boiler + cab + rear engine
  private front = new THREE.Group();      // pivoting front engine
  private tender = new THREE.Group();
  private wagons: THREE.Group[] = [];
  private helpers: THREE.Group[] = [];
  private drivers: { m: THREE.Mesh; r: number }[] = [];
  private rods: { m: THREE.Mesh; y: number; z: number }[] = [];
  private ghost: THREE.Group;
  private rings: THREE.Mesh[] = [];
  private chalk: THREE.Mesh;
  private fireGlow: THREE.Mesh;
  private labels: Record<string, THREE.Mesh> = {};
  private steam: THREE.Mesh[] = [];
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

    // ---- materials (muted warm) ----
    M.granite = lam("bbGranite", () => ({ map: rep(stoneHD("bbStone", ["#9a9184", "#8d8578", "#a79d8d", "#7d7568"], "#655d52"), 1, 1) }));
    M.sageGround = lam("bbSage", () => ({ map: rep(speckle("bbSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sand = lam("bbSand", () => ({ map: rep(speckle("bbSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.sage = lam("bbSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("bbSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("bbSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("bbTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("bbSlate", () => ({ color: PAL.slate }));
    M.cream = lam("bbCream", () => ({ color: PAL.cream }));
    M.rust = lam("bbRust", () => ({ color: PAL.rust }));
    M.glass = lam("bbGlass", () => ({ color: "#3e4f5c" }));
    M.black = lam("bbBlack", () => ({ color: PAL.black }));
    M.boiler = lam("bbBoiler", () => ({ color: PAL.boiler }));
    M.cab = lam("bbCab", () => ({ color: PAL.cabRed }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.ghost = new THREE.MeshBasicMaterial({ color: "#c0503f", transparent: true, opacity: 0.35, depthWrite: false });
    M.ring = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.55), transparent: true, opacity: 0.9, depthWrite: false });
    M.steam = lam("bbSteam", () => ({ color: "#f4f1e8", transparent: true, opacity: 0.75 }));
    M.fire = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.1, 0.35) });

    // ---- static scenery: ground slabs, S-curve track, mountains, pines ----
    const b = new Batch();
    for (let s = -60; s < 260; s += 10) {
      const p = trackPoint(s + 5);
      box(b, M.sageGround, p[0] - 170, p[1] - 6, p[2] - 6, p[0] + 170, p[1] - 0.25, p[2] + 6, 6);
    }
    // ballast ribbon + sleepers + rails following the spline
    for (let s = -50; s < 250; s += 4) {
      const p = trackPoint(s + 2), yaw = trackYaw(s + 2);
      const bal = meshBox(M.granite, 6.4, 0.5, 4.4, p[0], p[1] - 0.05, p[2]);
      bal.rotation.y = yaw; R.add(bal);
      for (const sx of [-1.6, 1.6]) {
        const rp = trackPoint(s + 2);
        const rail = meshBox(M.steel, 0.2, 0.28, 4.4, 0, 0, 0);
        rail.position.set(rp[0] + Math.cos(yaw) * sx, rp[1] + 0.32, rp[2] - Math.sin(yaw) * sx);
        rail.rotation.y = yaw; R.add(rail);
      }
    }
    for (let s = -50; s < 250; s += 2.6) {
      const p = trackPoint(s);
      const sl = meshBox(M.trunk, 4.6, 0.22, 0.75, p[0], p[1] + 0.12, p[2]);
      sl.rotation.y = trackYaw(s); R.add(sl);
    }
    // Wasatch mountains + hills both sides
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const s = -40 + i * 13 + hh(i, 1) * 8, p = trackPoint(s);
      const x = p[0] + side * (85 + hh(i, 2) * 130), z = p[2] + (hh(i, 3) - 0.5) * 60;
      const r = 46 + hh(i, 4) * 60, hgt = 34 + hh(i, 5) * 46;
      const cone = new THREE.ConeGeometry(r, hgt, 9);
      b.add(cone, i % 3 ? M.sageDark : M.granite,
        new THREE.Matrix4().compose(V(x, p[1] + hgt / 2 - 4, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hh(i, 6) * 3, 0)), V(1, 1, 1)));
      const cap = new THREE.ConeGeometry(r * 0.34, hgt * 0.34, 9);
      b.add(cap, M.cream, new THREE.Matrix4().makeTranslation(x, p[1] + hgt - 4 - hgt * 0.17, z));
    }
    // pine trees near the line
    for (let i = 0; i < 150; i++) {
      const side = i % 2 ? 1 : -1;
      const s = -45 + hh(i, 7) * 290, p = trackPoint(s);
      const x = p[0] + side * (11 + hh(i, 8) * 55), z = p[2] + (hh(i, 9) - 0.5) * 26;
      const h = 5 + hh(i, 10) * 5;
      b.add(new THREE.CylinderGeometry(0.2, 0.32, h * 0.4, 7), M.trunk,
        new THREE.Matrix4().makeTranslation(x, p[1] + h * 0.2, z));
      for (let k = 0; k < 3; k++) {
        const r = (2.3 - k * 0.55) * (0.8 + hh(i, 11 + k) * 0.4);
        b.add(new THREE.ConeGeometry(r, h * 0.5, 9), k % 2 ? M.sageDark : M.sage,
          new THREE.Matrix4().makeTranslation(x, p[1] + h * (0.45 + k * 0.24), z));
      }
    }
    // house for the height comparison (loco pauses near s=58)
    {
      const p = trackPoint(58), hx = p[0] + 14, hz = p[2] + 2;
      box(b, M.cream, hx - 4, p[1], hz - 3.5, hx + 4, p[1] + 5, hz + 3.5, 2);
      const roof = new THREE.ConeGeometry(6.4, 2.6, 4);
      b.add(roof, M.rust, new THREE.Matrix4().compose(V(hx, p[1] + 6.3, hz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), V(1, 1, 0.85)));
      for (const dx of [-2.2, 0, 2.2]) for (const dy of [1.6, 3.6])
        box(b, M.glass, hx + dx - 0.6, p[1] + dy - 0.7, hz - 3.65, hx + dx + 0.6, p[1] + dy + 0.7, hz - 3.45);
      box(b, M.trunk, hx - 0.7, p[1], hz - 3.65, hx + 0.7, p[1] + 2.4, hz - 3.45);
    }
    // scale platform beside the track (s~52) + dial post
    {
      const p = trackPoint(52);
      box(b, M.slate, p[0] - 7.5, p[1] - 0.2, p[2] - 16, p[0] - 4.2, p[1] + 0.7, p[2] + 16);
      box(b, M.iron, p[0] - 6, p[1] + 0.7, p[2] - 1, p[0] - 5.5, p[1] + 5.4, p[2] - 0.5);
      const dial = cyl(M.cream, 1.7, 1.7, 0.3, p[0] - 5.75, p[1] + 6.4, p[2] - 0.75, "x", 24);
      R.add(dial);
    }
    // workshop shed (chalk / 25-locos beat, s~124)
    {
      const p = trackPoint(124), wx = p[0] - 20, wz = p[2];
      box(b, M.rust, wx - 9, p[1], wz - 16, wx + 9, p[1] + 9, wz + 16, 3);
      box(b, M.slate, wx - 10, p[1] + 9, wz - 17, wx + 10, p[1] + 10.4, wz + 17);
      box(b, M.black, wx + 8.8, p[1], wz - 5, wx + 9.2, p[1] + 7.5, wz + 5);
      for (let k = 0; k < 5; k++)
        box(b, M.glass, wx + 8.8, p[1] + 6.2, wz - 14 + k * 6, wx + 9.2, p[1] + 8.2, wz - 11 + k * 6);
    }
    b.build(R);

    // ---- locomotive: rear group (boiler/cab/rear engine) ----
    const wheel = (parent: THREE.Group, r: number, x: number, z: number, big: boolean) => {
      const w = cyl(big ? M.black : M.iron, r, r, 0.34, x, 0.45 + r, z, "x", 22);
      parent.add(w);
      const hub = cyl(M.steel, r * 0.24, r * 0.24, 0.44, x, 0.45 + r, z, "x", 12);
      parent.add(hub);
      if (big) {
        const spoke = meshBox(M.steel, 0.4, r * 1.7, 0.22, 0, 0, 0);
        spoke.position.set(x > 0 ? x + 0.22 : x - 0.22, 0, 0);
        w.add(spoke);
        this.drivers.push({ m: w, r });
      }
      return w;
    };
    const engineUnit = (parent: THREE.Group, z0: number) => {
      // 8 drivers (4 axles) + frame + cylinders + side rods
      parent.add(meshBox(M.black, 3.4, 0.7, 11.5, 0, 1.75, z0 + 3.4));
      for (let i = 0; i < 4; i++) for (const sx of [-1.6, 1.6])
        wheel(parent, 1.05, sx, z0 + i * 2.35, true);
      for (const sx of [-1.95, 1.95]) {
        parent.add(cyl(M.iron, 0.72, 0.72, 2.6, sx, 1.25, z0 - 2.6, "z", 16));
        const rod = meshBox(M.steel, 0.18, 0.34, 8.6, sx > 0 ? 1.92 : -1.92, 1.5, z0 + 3.5);
        parent.add(rod);
        this.rods.push({ m: rod, y: 1.5, z: z0 + 3.5 });
      }
    };
    // rear engine drivers z 0..7, trailing truck z 10, cab z 9..13
    engineUnit(this.rear, 0);
    for (const sx of [-1.6, 1.6]) { wheel(this.rear, 0.58, sx, 9.6, false); wheel(this.rear, 0.58, sx, 11.8, false); }
    this.rear.add(meshBox(M.black, 3.6, 0.6, 4.6, 0, 1.5, 10.7));
    // boiler: long barrel from smokebox z=-14 to firebox z=8.5, centre y 3.7
    this.rear.add(cyl(M.boiler, 1.58, 1.58, 21, 0, 3.7, -3.5, "z", 24));
    this.rear.add(cyl(M.black, 1.66, 1.66, 3.2, 0, 3.7, -12.6, "z", 24)); // smokebox
    const door = cyl(M.iron, 1.5, 1.5, 0.35, 0, 3.7, -14.3, "z", 24);
    this.rear.add(door);
    this.rear.add(cyl(M.steel, 0.16, 0.16, 0.8, 0, 3.7, -14.7, "z", 10));
    // stack, domes, bell, headlamp
    this.rear.add(cyl(M.black, 0.42, 0.62, 1.7, 0, 5.9, -12.4, "y", 16));
    this.rear.add(cyl(M.boiler, 0.78, 0.95, 1.1, 0, 5.5, -7.5, "y", 18));
    this.rear.add(cyl(M.boiler, 0.66, 0.82, 0.95, 0, 5.45, -3.2, "y", 18));
    this.rear.add(cyl(M.rust, 0.34, 0.5, 0.7, 0, 5.6, -9.8, "y", 14));
    const lamp = meshBox(M.black, 0.85, 0.95, 0.7, 0, 5.15, -13.9);
    this.rear.add(lamp);
    const lampFace = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.2, 1.4) }));
    lampFace.position.set(0, 5.15, -14.27); lampFace.rotation.y = Math.PI;
    this.rear.add(lampFace);
    // running board + handrail pipes
    this.rear.add(meshBox(M.black, 4.3, 0.22, 24, 0, 2.35, -2.5));
    for (const sx of [-1.78, 1.78]) this.rear.add(cyl(M.steel, 0.07, 0.07, 20, sx, 4.6, -3.5, "z", 8));
    // firebox + cab
    this.rear.add(meshBox(M.boiler, 3.9, 3.4, 3.6, 0, 3.3, 8.6));
    this.fireGlow = meshBox(M.fire, 1.5, 1.5, 0.25, 0, 2.7, 10.5);
    this.rear.add(this.fireGlow);
    this.rear.add(meshBox(M.cab, 4.2, 3.9, 3.4, 0, 4.15, 11.6));
    this.rear.add(meshBox(M.black, 4.7, 0.35, 4.1, 0, 6.25, 11.6));
    for (const sx of [-2.12, 2.12]) {
      this.rear.add(meshBox(M.glass, 0.1, 1.25, 1.5, sx, 5.15, 11.2));
      this.rear.add(meshBox(M.cream, 0.1, 0.55, 2.6, sx, 3.1, 11.6)); // number board stripe
    }
    this.rear.add(meshBox(M.glass, 2.6, 1.2, 0.1, 0, 5.2, 9.85));
    // pilot (cowcatcher) hint at the very front, on the front group below
    R.add(this.rear);

    // ---- front engine group (pivots under the boiler) ----
    engineUnit(this.front, -3.5);
    for (const sx of [-1.6, 1.6]) { wheel(this.front, 0.58, sx, -8.6, false); wheel(this.front, 0.58, sx, -6.4, false); }
    this.front.add(meshBox(M.black, 3.4, 0.55, 4.2, 0, 1.35, -7.5));
    const pilot = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.4, 4), M.rust);
    pilot.rotation.set(Math.PI / 2.35, Math.PI / 4, 0);
    pilot.scale.set(1, 1, 0.62);
    pilot.position.set(0, 0.95, -11.2); pilot.castShadow = true;
    this.front.add(pilot);
    this.front.add(meshBox(M.black, 4.0, 0.5, 0.5, 0, 1.5, -9.9)); // pilot beam
    R.add(this.front);

    // chalk "Big Boy" plane on the smokebox door (appears on the chalk beat)
    this.chalk = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.55),
      new THREE.MeshBasicMaterial({ map: chalkTex(), transparent: true, opacity: 0, depthWrite: false }));
    this.chalk.position.set(0, 3.75, -14.52); this.chalk.rotation.y = Math.PI;
    this.rear.add(this.chalk);

    // ---- tender + freight wagons + helper locos ----
    this.tender.add(meshBox(M.black, 4.0, 2.9, 10.5, 0, 3.0, 0));
    this.tender.add(meshBox(M.boiler, 4.3, 0.4, 11, 0, 4.6, 0));
    const coal = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 10), M.black);
    coal.scale.set(0.72, 0.34, 1.85); coal.position.set(0, 4.75, 0.4); coal.castShadow = true;
    this.tender.add(coal);
    for (const dz of [-3.6, 3.6]) for (const sx of [-1.6, 1.6]) wheel(this.tender, 0.62, sx, dz, false);
    R.add(this.tender);
    const wagonMats = [PAL.wagonA, PAL.wagonB, PAL.wagonC, "#77685a"].map((c, i) =>
      lam(`bbWagon${i}`, () => ({ color: c })));
    for (let i = 0; i < 8; i++) {
      const w = new THREE.Group();
      w.add(meshBox(wagonMats[i % 4], 3.9, 3.3, 10, 0, 3.1, 0));
      w.add(meshBox(M.slate, 4.2, 0.35, 10.4, 0, 4.9, 0));
      w.add(meshBox(M.black, 0.14, 2.2, 3.4, 1.98, 3.0, 0));
      w.add(meshBox(M.black, 0.14, 2.2, 3.4, -1.98, 3.0, 0));
      for (const dz of [-3.4, 3.4]) for (const sx of [-1.6, 1.6]) wheel(w, 0.62, sx, dz, false);
      this.wagons.push(w); R.add(w);
    }
    for (let i = 0; i < 2; i++) {
      const h = new THREE.Group();
      h.add(cyl(M.boiler, 1.05, 1.05, 8, 0, 2.7, -1, "z", 18));
      h.add(meshBox(M.cab, 3.2, 3.0, 2.8, 0, 3.4, 3.6));
      h.add(cyl(M.black, 0.3, 0.45, 1.2, 0, 4.3, -4.2, "y", 12));
      for (let k = 0; k < 3; k++) for (const sx of [-1.6, 1.6]) wheel(h, 0.8, sx, -2.5 + k * 2.2, false);
      this.helpers.push(h); R.add(h);
    }

    // ---- ghost rigid frame (jam beat) + glow rings + labels + steam ----
    this.ghost = new THREE.Group();
    const gf = meshBox(M.ghost, 3.8, 1.1, 27, 0, 1.9, -1);
    gf.castShadow = false;
    this.ghost.add(gf);
    const gx1 = meshBox(M.rust, 3.4, 0.55, 0.3, 0, 4.6, -8); gx1.rotation.z = 0.7;
    const gx2 = meshBox(M.rust, 3.4, 0.55, 0.3, 0, 4.6, -8); gx2.rotation.z = -0.7;
    this.ghost.add(gx1, gx2);
    this.ghost.visible = false;
    R.add(this.ghost);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(i === 0 ? 2.6 : 3.4, 0.14, 10, 40), M.ring);
      ring.visible = false;
      this.rings.push(ring); R.add(ring);
    }
    const mkLabel = (key: string, text: string, sub: string, w: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2),
        new THREE.MeshBasicMaterial({ map: labelTex(key, text, sub), transparent: true, depthWrite: false }));
      m.visible = false; m.renderOrder = 6;
      this.labels[key] = m; R.add(m);
    };
    mkLabel("tons", "3,600", "TONS", 11);
    mkLabel("lbs", "1.2M", "POUNDS", 11);
    mkLabel("wheel", "4-8-8-4", "", 13);
    mkLabel("n4014", "4014", "", 7);
    for (let i = 0; i < 42; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), M.steam);
      p.visible = false; p.castShadow = false;
      this.steam.push(p); R.add(p);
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
    const t = f / FPS, s = SHOTS[id - 1], st = bigboyState(id, t), tau = st.tau, L = LIGHTS[s.light];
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

    this.pose(id, t, tau, st.s, st.speed, st.jam, st.chalk, st.squash, cam);

    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      engineer: engineerPos(tau), fireman: firemanPos(tau),
      worker: workerPos(tau), officer: officerPos(tau),
      crowd: crowdPos(tau), heroScale: 1.6,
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

  private placeOnTrack(g: THREE.Group, s: number, yOff = 0) {
    const p = trackPoint(s);
    g.position.set(p[0], p[1] + yOff, p[2]);
    g.rotation.set(0, trackYaw(s), 0);
  }

  private pose(id: number, t: number, tau: number, s: number, speed: number,
    jam: number, chalk: number, squash: number, cam: THREE.PerspectiveCamera) {
    const bob = 0.03 * speed * Math.sin(t * 11) - 0.16 * squash;
    // rear engine + boiler follows the rear tangent; front engine pivots on
    // its own tangent ahead -> the visible bend (the whole story).
    this.placeOnTrack(this.rear, s, bob);
    this.rear.rotation.y = trackYaw(s - 4);
    this.placeOnTrack(this.front, s + 8.5, bob * 0.7);
    this.front.rotation.y = trackYaw(s + 9.5);
    this.placeOnTrack(this.tender, s - 18.5, bob * 0.6);
    this.wagons.forEach((w, i) => this.placeOnTrack(w, s - 30 - i * 11.5, 0.02 * speed * Math.sin(t * 9 + i)));
    this.helpers.forEach((h, i) => {
      this.placeOnTrack(h, s - 30 - 8 * 11.5 - 12 - i * 13, 0);
      h.visible = id === 3 || id === 19;
    });
    // wheels + side rods synced to travel distance
    for (const d of this.drivers) d.m.rotation.x = -s / d.r;
    const phase = -s / 1.05;
    for (const r of this.rods) {
      r.m.position.y = r.y + 0.5 * Math.sin(phase);
      r.m.position.z = r.z + 0.5 * Math.cos(phase);
    }
    this.fireGlow.visible = tau > 38 && tau < 46 || Math.sin(t * 7) > -0.4;
    (this.chalk.material as THREE.MeshBasicMaterial).opacity = chalk;
    // ghost rigid frame: straight, jammed across the curve, red X
    this.ghost.visible = jam > 0.03;
    if (this.ghost.visible) {
      this.placeOnTrack(this.ghost, s + 2, 0.1 * jam * Math.sin(t * 26));
      this.ghost.rotation.y = trackYaw(s - 8);
      this.ghost.rotation.z = 0.05 * jam;
    }
    // glow rings: hinge (shot 2/10), two engine units (x-ray shot 9),
    // wheel groups (numbers shot 15)
    const ringAt = (i: number, ss: number, y: number, flat: boolean) => {
      const ring = this.rings[i], p = trackPoint(ss);
      ring.visible = true;
      ring.position.set(p[0], p[1] + y, p[2]);
      ring.rotation.set(flat ? Math.PI / 2 : 0, trackYaw(ss), 0);
      const pulse = 1 + 0.07 * Math.sin(t * 6 + i * 2);
      ring.scale.setScalar(pulse);
    };
    this.rings.forEach((r) => { r.visible = false; });
    if (id === 2) ringAt(0, s + 6, 2.0, false);
    if (id === 9) { ringAt(1, s + 9, 2.2, false); ringAt(2, s + 1, 2.2, false); }
    if (id === 10) ringAt(0, s + 7, 0.6, true);
    if (id === 15) {
      const u = Math.min(2.99, Math.max(0, (tau - 42) / 1));
      ringAt(1, s + 14 - Math.floor(u) * 7, 1.6, false);
    }
    // labels (story beats only, never HUD chrome)
    const labelAt = (key: string, ss: number, y: number, side: number) => {
      const m = this.labels[key], p = trackPoint(ss), yaw = trackYaw(ss);
      m.visible = true;
      m.position.set(p[0] + Math.cos(yaw) * side, p[1] + y, p[2] - Math.sin(yaw) * side);
      m.lookAt(cam.position);
    };
    Object.values(this.labels).forEach((m) => { m.visible = false; });
    if (id === 4) labelAt("tons", s + 2, 9.5, 6);
    if (id === 5) labelAt("lbs", s, 9.5, -4);
    if (id === 15) labelAt("wheel", s + 2, 9.5, 5);
    if (id === 20) labelAt("n4014", s, 9, 6);
    // steam puffs from the stack, drifting back over the boiler
    const stackS = s + 12.4;
    const sp = trackPoint(stackS);
    this.steam.forEach((p, i) => {
      const rate = 0.55 + speed * 0.9;
      const age = (t * rate + i / this.steam.length) % 1;
      const on = speed > 0.04 || tau < 3;
      p.visible = on;
      if (!on) return;
      const back = age * (10 + speed * 16);
      const bp = trackPoint(stackS - back * 0.55);
      p.position.set(
        bp[0] + Math.sin(i * 7.3 + t) * age * 1.6,
        sp[1] + 6.9 + age * 5.5,
        bp[2] + Math.cos(i * 5.1) * age * 1.2,
      );
      const sc = 0.55 + age * 2.6;
      p.scale.set(sc, sc * 0.78, sc);
      (p.material as THREE.MeshLambertMaterial).opacity = 0.75 * (1 - age * 0.85);
    });
  }
}
