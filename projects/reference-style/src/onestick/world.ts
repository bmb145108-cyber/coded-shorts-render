// One Stick Rule world: single-track valley between two small stations,
// two coded steam locos, the one wooden staff with brass plate, Tyer tablet
// machines, pouch loop, map diagram diorama. Fork pattern from
// ../panama/world.ts (sky/light rig, cast-placement loop); scenery is new.
// Muted warm palette (sand, sage, slate, brass), no saturated colours.
// update(id, f, camera, scene) is a pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, quad, V, lam, Kit } from "../bridge/build";
import { ctex, rep, stoneHD, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK } from "../bridge/lights";
import { TONE, CHAR, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, SHOTS, DIAGRAM_C, diagramShot, camAt, stickState,
  driverAPos, driverBPos, signalmanPos, engineerPos, StickState, V3,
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
  slate: "#5d6a72", cream: "#efe6d4", rust: "#9a5f4a", steel: "#7d858c",
  trunk: "#7a6753", brass: "#c9a24d", wood: "#a67c52",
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
const plateTex = () => ctex("stickPlate", 512, 192, (g) => {
  g.fillStyle = "#c9a24d"; g.fillRect(0, 0, 512, 192);
  g.strokeStyle = "#8a6d2f"; g.lineWidth = 10; g.strokeRect(14, 14, 484, 164);
  g.fillStyle = "#4a3a18"; g.textAlign = "center";
  g.font = "900 58px Arial"; g.fillText("SOUTH — NORTH", 256, 88);
  g.font = "700 40px Arial"; g.fillText("ONE STAFF ONLY", 256, 148);
});
const signTex = (key: string, text: string) => ctex(key, 512, 160, (g) => {
  g.fillStyle = "#3e4a52"; g.fillRect(0, 0, 512, 160);
  g.fillStyle = "#f5eedd"; g.textAlign = "center";
  g.font = "900 76px Arial"; g.fillText(text, 256, 108);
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
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private trainA = new THREE.Group();
  private trainB = new THREE.Group();
  private wheelsA: THREE.Mesh[] = [];
  private wheelsB: THREE.Mesh[] = [];
  private steamA: THREE.Mesh[] = [];
  private steamB: THREE.Mesh[] = [];
  private staff = new THREE.Group();
  private tablet = new THREE.Mesh();
  private pouch = new THREE.Group();
  private lockRing = new THREE.Mesh();
  private sigRed: THREE.Mesh; private sigGreen: THREE.Mesh;
  private diagram = new THREE.Group();
  private diagramStaff = new THREE.Group();
  private sparks: THREE.Mesh[] = [];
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
    M.stone = lam("stickStone", () => ({ map: rep(stoneHD("stickStoneHD", ["#cbbfa6", "#bdb197", "#d4c8ae", "#b3a88f"], "#9a8d76"), 1, 1) }));
    M.grass = lam("stickGrass", () => ({ map: rep(speckle("stickGrassTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.ballast = lam("stickBallast", () => ({ map: rep(speckle("stickBallastTex", "#9a9184", ["#7d7568", "#a79d8d", "#655d52"]), 8, 60) }));
    M.sand = lam("stickSand", () => ({ map: rep(speckle("stickSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.sage = lam("stickSage", () => ({ color: PAL.sage }));
    M.sageDark = lam("stickSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("stickSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("stickTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("stickSlate", () => ({ color: PAL.slate }));
    M.slateDark = lam("stickSlateDark", () => ({ color: "#454f57" }));
    M.cream = lam("stickCream", () => ({ color: PAL.cream }));
    M.rust = lam("stickRust", () => ({ color: PAL.rust }));
    M.glass = lam("stickGlass", () => ({ color: "#3e4f5c" }));
    M.wood = lam("stickWood", () => ({ color: PAL.wood }));
    M.brass = twoTone(new THREE.MeshPhongMaterial({ color: PAL.brass, specular: "#d8c090", shininess: 60 }), 0.2);
    M.plate = lam("stickPlateMat", () => ({ map: plateTex() }));
    M.signS = lam("stickSignS", () => ({ map: signTex("stickSignSouth", "SOUTH") }));
    M.signN = lam("stickSignN", () => ({ map: signTex("stickSignNorth", "NORTH") }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.steam = lam("stickSteam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.75 }));
    M.spark = lam("stickSpark", () => ({ color: "#e8a81c", emissive: "#b96a00" }));
    M.red = lam("stickRed", () => ({ color: "#a83c32", emissive: "#5c140e" }));
    M.green = lam("stickGreen", () => ({ color: "#4d7d52", emissive: "#1e4023" }));
    M.glow = lam("stickGlow", () => ({ color: "#e8c88f", emissive: "#a8741c", transparent: true, opacity: 0.9 }));

    // ---- static scenery: valley, single track, stations, bridge, tunnel ----
    const b = new Batch();
    b.add(quadUp(-220, 220, -0.4, -220, 220, 40, 40), M.grass);
    // valley walls: soft sage hills either side
    for (let i = 0; i < 14; i++) {
      const s = i % 2 ? 1 : -1, x = s * (70 + hh(i, 1) * 110), z = -200 + hh(i, 2) * 400, r = 42 + hh(i, 3) * 55;
      b.add(new THREE.SphereGeometry(r, 18, 12), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.66, z), new THREE.Quaternion(), V(1, 0.55, 1)));
    }
    // ballast bed + sleepers + ONE pair of rails (the whole story)
    box(b, M.ballast, -3.4, -0.35, -95, 3.4, 0.25, 95, 4);
    for (let z = -92; z < 94; z += 2.4) box(b, M.trunk, -2.5, 0.25, z - 0.35, 2.5, 0.5, z + 0.35);
    for (const rx of [-1.5, 1.5]) box(b, M.steel, rx - 0.14, 0.5, -95, rx + 0.14, 0.85, 95);
    // platforms + station houses at both ends
    for (const [sz, sign] of [[38, M.signS], [-38, M.signN]] as const) {
      box(b, M.stone, 3.2, 0, sz - 13, 9.5, 1.1, sz + 13, 3); // platform
      box(b, M.sand, 3.2, 1.1, sz - 13, 9.5, 1.25, sz + 13);
      box(b, M.cream, 10, 0, sz - 7, 17, 5.4, sz + 7, 3); // station house
      box(b, M.slate, 9.5, 5.4, sz - 7.6, 17.5, 6.4, sz + 7.6);
      box(b, M.glass, 10.2, 2.6, sz - 5, 10.45, 4.4, sz - 1.5);
      box(b, M.glass, 10.2, 2.6, sz + 1.5, 10.45, 4.4, sz + 5);
      const board = meshBox(sign, 0.25, 1.9, 8.5, 9.6, 4.6, sz); R.add(board);
      // canopy posts + roof over platform edge
      for (const pz of [sz - 10, sz - 3.5, sz + 3.5, sz + 10]) box(b, M.iron, 4.1, 1.1, pz - 0.14, 4.4, 5.6, pz + 0.14);
      box(b, M.slate, 3.6, 5.6, sz - 12, 10.2, 6.0, sz + 12);
    }
    // workshop bench + shed in the south yard (staff is made here)
    box(b, M.wood, -8.5, 1.9, 28.6, -3.2, 2.25, 32.4);
    for (const [lx, lz] of [[-8.2, 29], [-3.6, 29], [-8.2, 32], [-3.6, 32]] as const)
      box(b, M.trunk, lx - 0.18, 0, lz - 0.18, lx + 0.18, 1.9, lz + 0.18);
    box(b, M.rust, -11, 0, 26, -9.2, 4.6, 35);
    box(b, M.slate, -11.4, 4.6, 25.6, -8.8, 5.3, 35.4);
    // stone bridge mid-section + tunnel mouths in the hillsides
    box(b, M.stone, -6, -0.4, -3.5, 6, 0.3, 3.5, 3);
    for (const sx of [-5.6, 5.6]) box(b, M.stone, sx - 0.5, 0.3, -3.5, sx + 0.5, 1.7, 3.5, 2);
    for (const [tx, tz] of [[-26, -16], [26, 14]] as const) {
      b.add(new THREE.SphereGeometry(17, 16, 12), M.sageDark,
        new THREE.Matrix4().compose(V(tx, -8, tz), new THREE.Quaternion(), V(1, 0.72, 1)));
    }
    // signal gantry south (red/green lamps posed in update)
    box(b, M.iron, 4.9, 0, 27.8, 5.25, 7.4, 28.15);
    box(b, M.iron, 4.55, 6.2, 27.75, 5.6, 7.9, 28.2);
    // tablet machines: south on platform, north across the section
    for (const mz of [34.5, -34.5]) {
      box(b, M.slateDark, 5.4, 1.25, mz - 1.1, 7.2, 4.1, mz + 1.1);
      box(b, M.brass, 5.35, 3.5, mz - 0.7, 5.5, 3.95, mz + 0.7);
      box(b, M.glass, 5.35, 2.5, mz - 0.55, 5.5, 3.3, mz + 0.55);
    }
    // round sage trees, clear of the track
    for (let i = 0; i < 120; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (14 + hh(i, 4) * 95), z = -160 + hh(i, 5) * 320;
      if (Math.abs(Math.abs(z) - 38) < 16 && x > 0 && x < 30) continue; // stations clear
      const h = 5.5 + hh(i, 6) * 5, r = 2.2 + hh(i, 7) * 1.9;
      b.add(new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 8), M.trunk,
        new THREE.Matrix4().makeTranslation(x, h * 0.27 - 0.4, z));
      const mats = [M.sage, M.sageDark, M.sagePale];
      for (let k = 0; k < 3; k++) {
        b.add(new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10), mats[(i + k) % 3],
          new THREE.Matrix4().compose(
            V(x + (hh(i, 8 + k) - 0.5) * r, h * 0.55 + k * r * 0.62 - 0.4, z + (hh(i, 11 + k) - 0.5) * r),
            new THREE.Quaternion(), V(1, 0.82, 1)));
      }
    }
    b.build(R);

    // signal lamps (emissive swap by staff state)
    this.sigRed = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), M.red);
    this.sigRed.position.set(5.05, 7.35, 27.6); R.add(this.sigRed);
    this.sigGreen = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), M.green);
    this.sigGreen.position.set(5.05, 6.55, 27.6); R.add(this.sigGreen);

    // ---- trains, staff, tablet, pouch, diagram ----
    this.buildTrain(this.trainA, M, M.slate, M.slateDark, this.wheelsA, this.steamA);
    this.buildTrain(this.trainB, M, M.rust, M.slateDark, this.wheelsB, this.steamB);
    this.trainB.rotation.y = Math.PI; // faces +z
    R.add(this.trainA, this.trainB);
    this.buildStaff(M); R.add(this.staff);
    this.tablet = meshBox(M.brass, 0.18, 1.5, 1.1, 0, 0, 0); R.add(this.tablet);
    const pouchRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.16, 10, 24), M.wood);
    pouchRing.castShadow = true; this.pouch.add(pouchRing);
    this.pouch.add(meshBox(M.rust, 0.5, 1.3, 0.9, 0, -1.5, 0));
    R.add(this.pouch);
    this.lockRing = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.17, 10, 28), M.glow);
    this.lockRing.position.set(5.3, 2.9, -34.5); this.lockRing.rotation.y = Math.PI / 2;
    R.add(this.lockRing);
    for (let i = 0; i < 26; i++) {
      const s = meshBox(M.spark, 0.16, 0.16, 0.7, 0, 0, 0);
      s.visible = false; this.sparks.push(s); R.add(s);
    }
    this.buildDiagram(M); R.add(this.diagram);
  }

  private buildTrain(g: THREE.Group, M: Mats, body: THREE.Material, dark: THREE.Material,
    wheels: THREE.Mesh[], steam: THREE.Mesh[]) {
    // loco faces -z: boiler, cab, chimney, dome, cowcatcher, two wagons behind (+z)
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 8.5, 20), body);
    boiler.rotation.x = Math.PI / 2; boiler.position.set(0, 3.1, -2.5); boiler.castShadow = true; g.add(boiler);
    g.add(meshBox(dark, 3.6, 0.7, 12.5, 0, 1.35, -0.5)); // frames
    g.add(meshBox(body, 3.9, 3.6, 3.4, 0, 3.6, 3.4)); // cab
    g.add(meshBox(M.slate, 4.4, 0.5, 4.1, 0, 5.65, 3.4)); // cab roof
    g.add(meshBox(M.glass, 3.2, 1.5, 0.25, 0, 4.5, 1.75)); // cab window
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.38, 1.9, 14), dark);
    chimney.position.set(0, 5.4, -5.8); chimney.castShadow = true; g.add(chimney);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), M.brass);
    dome.position.set(0, 4.75, -2.8); dome.castShadow = true; g.add(dome);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.5, 20), dark);
    nose.rotation.x = Math.PI / 2; nose.position.set(0, 3.1, -6.9); g.add(nose);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), M.glow);
    lamp.position.set(0, 4.3, -7.1); g.add(lamp);
    for (const [wz, wr] of [[-5.2, 0.95], [-2.2, 1.25], [0.8, 1.25], [3.8, 1.05]] as const)
      for (const sx of [-1.55, 1.55]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.4, 20), dark);
        w.rotation.z = Math.PI / 2; w.position.set(sx, wr + 0.55, wz); w.castShadow = true;
        wheels.push(w); g.add(w);
      }
    for (let i = 0; i < 2; i++) {
      const wz = 10.5 + i * 8.6;
      g.add(meshBox(i ? M.wood : M.sageDark, 3.8, 2.9, 7.6, 0, 3.0, wz));
      g.add(meshBox(M.cream, 3.9, 0.45, 7.8, 0, 4.65, wz));
      for (const dz of [-2.6, 2.6]) for (const sx of [-1.55, 1.55]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.4, 18), dark);
        w.rotation.z = Math.PI / 2; w.position.set(sx, 1.4, wz + dz); w.castShadow = true;
        wheels.push(w); g.add(w);
      }
    }
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), M.steam);
      steam.push(s); g.add(s);
    }
  }

  private buildStaff(M: Mats) {
    // the ONE staff: 800 mm wooden rod scaled up for camera, brass plate
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 4.6, 12), M.wood);
    rod.castShadow = true; this.staff.add(rod);
    for (const ey of [-2.3, 2.3]) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), M.brass);
      knob.position.y = ey; knob.castShadow = true; this.staff.add(knob);
    }
    const plate = meshBox(M.plate, 0.14, 1.15, 2.6, 0.24, 0.4, 0);
    this.staff.add(plate);
    const plate2 = meshBox(M.plate, 0.14, 1.15, 2.6, -0.24, 0.4, 0);
    this.staff.add(plate2);
  }

  private buildDiagram(M: Mats) {
    // map view: one section, one staff icon, lock on the far end
    const [cx, cy, cz] = DIAGRAM_C;
    this.diagram.position.set(cx, cy, cz);
    this.diagram.add(meshBox(M.cream, 30, 17, 3, 0, 0, 3));
    this.diagram.add(meshBox(M.sagePale, 27, 14, 0.8, 0, 0, 1.2));
    // single track line south (bottom) to north (top) with two station dots
    this.diagram.add(meshBox(M.iron, 0.7, 12.5, 0.6, 0, 0, 0.6));
    for (const sy of [-5.6, 5.6]) {
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.7, 20), M.rust);
      dot.rotation.x = Math.PI / 2; dot.position.set(0, sy, 0.4); this.diagram.add(dot);
      this.diagram.add(meshBox(M.slate, 6.5, 2.6, 0.7, sy < 0 ? -6.5 : 6.5, sy, 0.6));
    }
    // mini trains either end
    for (const [ty, col] of [[-3.4, M.slate], [3.4, M.rust]] as const)
      this.diagram.add(meshBox(col, 2.6, 3.4, 0.9, 0, ty, 0.3));
    // the staff icon travelling the section + lock ring at the far end
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.4, 10), M.wood);
    rod.rotation.z = Math.PI / 2; this.diagramStaff.add(rod);
    const plate = meshBox(M.brass, 2.4, 1.1, 0.5, 0, 0, -0.2); this.diagramStaff.add(plate);
    this.diagramStaff.position.set(0, 0, 0);
    this.diagram.add(this.diagramStaff);
    const lock = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.3, 10, 24), M.glow);
    lock.position.set(6.5, 5.6, 0.2); this.diagram.add(lock);
    this.diagram.visible = false;
  }

  private shotSun(id: number, s: { light: "day" | "golden" }, L: typeof LIGHTS.day) {
    const hit = this.sunCache.get(id);
    if (hit) return hit;
    const c = camAt(id, SHOTS[id - 1].a + 20);
    const fx = c.look[0] - c.pos[0], fz = c.look[2] - c.pos[2];
    const fl = Math.hypot(fx, fz) || 1;
    const az = THREE.MathUtils.degToRad(L.az), el = THREE.MathUtils.degToRad(L.el);
    const hx = (fx / fl) * Math.cos(az) - (fz / fl) * Math.sin(az);
    const hz = (fz / fl) * Math.cos(az) + (fx / fl) * Math.sin(az);
    const v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], st = stickState(id, t), tau = st.tau, L = LIGHTS[s.light];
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

    this.poseScene(id, t, st);
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      driverA: driverAPos(tau), driverB: driverBPos(tau),
      signalman: signalmanPos(tau), engineer: engineerPos(), heroScale: 1.6,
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

  private poseScene(id: number, t: number, st: StickState) {
    const tau = st.tau, dia = diagramShot(id);
    this.diagram.visible = dia;
    if (dia) {
      const u = Math.min(1, Math.max(0, (tau - 30) / 3));
      this.diagramStaff.position.set(0, -3.4 + u * 6.8, -0.4);
      this.diagramStaff.rotation.z = 0.12 * Math.sin(t * 3);
    }
    const showMain = !dia;
    this.trainA.visible = this.trainB.visible = showMain;
    this.staff.visible = showMain && !(tau >= 9 && tau < 12); // on the bench, being made
    // trains: gentle idle shake, freeze shudder in the near-miss beat
    const shake = 0.015 + st.freeze * 0.06;
    this.trainA.position.set(0, 0.55 + shake * Math.sin(t * 23), st.aZ);
    this.trainB.position.set(0, 0.55 + shake * Math.sin(t * 21 + 2), st.bZ);
    for (const w of this.wheelsA) w.rotation.x = -st.aZ / 1.1;
    for (const w of this.wheelsB) w.rotation.x = st.bZ / 1.1;
    // steam puffs from both chimneys, always moving
    const puff = (list: THREE.Mesh[], seed: number) => list.forEach((s, i) => {
      const age = (t * 0.55 + i / list.length + seed) % 1;
      s.position.set(Math.sin((age * 5 + i) * 1.7) * age * 1.6, 6.4 + age * 5.5, -5.8 + age * 3.2);
      s.scale.setScalar(0.7 + age * 1.9);
      s.visible = showMain;
    });
    puff(this.steamA, 0); puff(this.steamB, 0.37);
    // brake sparks during the freeze
    this.sparks.forEach((s, i) => {
      const on = showMain && st.freeze > 0.1;
      s.visible = on;
      if (!on) return;
      const age = (t * 2.6 + hh(i, 9)) % 1, side = i % 2 ? 1 : -1;
      const baseZ = i < 13 ? st.aZ - 5.2 : st.bZ + 5.2;
      s.position.set(side * (1.5 + age * 1.8), 0.9 + age * 1.1 - age * age * 1.4, baseZ + (hh(i, 10) - 0.5) * 2);
      s.rotation.set(age * 4, 0, side * 0.7);
    });
    // the staff: holder keyframes (0 signalman S, 1 cab A, 2 signalman N, 3 cab B,
    // 1.5 = comedy tug mid-platform). Bench close-up shots pin it to the bench.
    const anchors: V3[] = [
      [3.4, 3.4, 34], [2.2, 3.6, st.aZ + 3.2], [3.4, 3.4, -34], [-2.2, 3.6, st.bZ - 3.2],
    ];
    if (tau >= 12 && tau < 15) {
      this.staff.visible = showMain;
      this.staff.position.set(-5.6, 2.9 + 0.08 * Math.sin(t * 2.2), 30.5);
      this.staff.rotation.set(0, t * 0.55, Math.PI / 2.25); // plate turns to camera
    } else {
      const h = Math.max(0, Math.min(3, st.holder));
      const i0 = Math.floor(h), fr = h - i0;
      const p0 = anchors[i0], p1 = anchors[Math.min(3, i0 + 1)];
      const tug = tau >= 33 && tau < 36 ? Math.sin(t * 9) * 0.55 : 0;
      this.staff.position.set(
        p0[0] + (p1[0] - p0[0]) * fr + tug,
        p0[1] + (p1[1] - p0[1]) * fr + Math.sin(fr * Math.PI) * 0.8 + 0.06 * Math.sin(t * 2.4),
        p0[2] + (p1[2] - p0[2]) * fr,
      );
      this.staff.rotation.set(0.14 * Math.sin(t * 1.8), 0.3 * Math.sin(t * 0.9), 0.32 + tug * 0.25);
    }
    // signal aspect follows the staff
    const green = st.signal > 0.5;
    this.sigGreen.scale.setScalar(green ? 1.35 : 0.8);
    this.sigRed.scale.setScalar(green ? 0.8 : 1.35);
    // tablet slides out of the south machine; far machine lock ring glows
    this.tablet.visible = showMain && st.tablet > 0.03;
    this.tablet.position.set(5.3 - st.tablet * 1.5, 2.9 + 0.08 * Math.sin(t * 3), 34.5);
    this.tablet.rotation.z = st.tablet * 0.35;
    this.lockRing.visible = showMain && st.tablet > 0.05;
    this.lockRing.scale.setScalar(1 + 0.1 * Math.sin(t * 6));
    // pouch loop exchange beside the slow train
    this.pouch.visible = showMain && st.pouch > 0.03;
    this.pouch.position.set(3.1, 3.6 + Math.sin(st.pouch * Math.PI) * 0.9, st.aZ + 3.4);
    this.pouch.rotation.set(0, Math.PI / 2, st.pouch * 0.8);
  }
}
