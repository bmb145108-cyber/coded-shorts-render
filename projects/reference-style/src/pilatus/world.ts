// Pilatus world: steep green-grey mountain face (48% slope) with a central
// flat Locher rack, red slanted railcar with horizontal cogwheels, lake far
// below, summit station, tunnel mouths, switchback ghost train. Fork pattern
// from ../panama/world.ts via boat (sky/light rig, cast-placement loop);
// scenery is new. Muted warm palette. update(id, f, camera, scene) is a pure
// function of id + f. No logo/watermark.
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
  FPS, SLOPE, SHOTS, DIAGRAM_C, diagramShot, camAt, pilatusState, trackY, slopePt,
  driverPos, locherPos, normalDriverPos, passengerPos, PilatusState, V3, ShotDef,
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
  sand: "#d9c49a", sage: "#8aa578", sageDark: "#5f7a54", sagePale: "#a9ba92",
  slate: "#5d6a72", granite: "#8d8578", cream: "#efe6d4", carRed: "#a34a3e",
  carRedDark: "#84392f", rust: "#9a5f4a", steel: "#7d858c", trunk: "#7a6753",
  lake: "#5e8288", sepia: "#b09a72",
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
/** inclined quad on the slope face between z0..z1, x0..x1, lifted h along normal */
const slopeQuad = (x0: number, x1: number, z0: number, z1: number, h: number, u: number, v: number) => {
  const a = slopePt(x0, z1, h), b = slopePt(x1, z1, h), c = slopePt(x1, z0, h), d = slopePt(x0, z0, h);
  return quad(V(...a), V(...b), V(...c), V(...d), u, v);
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
  private car = new THREE.Group();
  private cogL: THREE.Group; private cogR: THREE.Group;
  private roadWheels: THREE.Mesh[] = [];
  private normalTrain = new THREE.Group();
  private normalWheels: THREE.Mesh[] = [];
  private steamCar = new THREE.Group();
  private switchTrain = new THREE.Group();
  private pines: THREE.Group[] = [];
  private hat = new THREE.Group();
  private modelGear = new THREE.Group();
  private cloudLayer: THREE.Mesh[] = [];
  private diagram = new THREE.Group();
  private diagramParts: Record<string, THREE.Group> = {};
  private label48: THREE.Mesh; private labelClimb: THREE.Mesh;
  private gripRings: THREE.Mesh[] = [];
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
    M.granite = lam("pilGranite", () => ({ map: rep(stoneHD("pilStone", ["#9a9184", "#8d8578", "#a79d8d", "#7d7568"], "#655d52"), 1, 1) }));
    M.meadow = lam("pilMeadow", () => ({ map: rep(speckle("pilMeadowTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sand = lam("pilSand", () => ({ map: rep(speckle("pilSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.sage = lam("pilSage", () => ({ color: PAL.sage }));
    M.sageDark = lam("pilSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("pilSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("pilTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("pilSlate", () => ({ color: PAL.slate }));
    M.cream = lam("pilCream", () => ({ color: PAL.cream }));
    M.carRed = lam("pilCarRed", () => ({ color: PAL.carRed }));
    M.carRedDark = lam("pilCarRedDark", () => ({ color: PAL.carRedDark }));
    M.rust = lam("pilRust", () => ({ color: PAL.rust }));
    M.glass = lam("pilGlass", () => ({ color: "#3e4f5c", transparent: true, opacity: 0.82 }));
    M.lake = lam("pilLake", () => ({ color: PAL.lake }));
    M.sepia = lam("pilSepia", () => ({ color: PAL.sepia }));
    M.ghost = lam("pilGhost", () => ({ color: "#a9ba92", transparent: true, opacity: 0.5 }));
    M.glow = lam("pilGlow", () => ({ color: "#e8a81c", emissive: "#b97a10", transparent: true, opacity: 0.9 }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);

    // ---- mountain face: inclined meadow/granite bands + valley + lake ----
    const b = new Batch();
    for (let z = 84; z > -96; z -= 12) {
      const band = Math.abs(z) % 36 < 12;
      b.add(slopeQuad(-170, 170, z - 12, z, -0.55, 42, 4), band ? M.granite : M.meadow);
    }
    // rock ribs either side of the track cut
    for (const sx of [-1, 1]) for (let i = 0; i < 14; i++) {
      const z = 66 - i * 10.5, x = sx * (9 + hh(i, sx) * 14), p = slopePt(x, z, 0.4);
      const r = 2.6 + hh(i, 3) * 3.4;
      b.add(new THREE.SphereGeometry(r, 12, 9), M.granite,
        new THREE.Matrix4().compose(V(p[0], p[1], p[2]), new THREE.Quaternion(), V(1.25, 0.55, 1)));
    }
    // valley floor + lake far below (low station side)
    b.add(quadUp(-260, 260, trackY(84) - 2.2, 82, 300, 40, 20), M.meadow);
    const lake = new THREE.Mesh(quadUp(-190, 60, trackY(84) - 1.7, 108, 280, 1, 1), M.lake);
    lake.receiveShadow = true; R.add(lake);
    // summit plateau behind the top station
    b.add(quadUp(-170, 170, trackY(-84), -190, -82, 40, 14), M.meadow);
    // distant peaks
    for (let i = 0; i < 10; i++) {
      const x = -260 + i * 58 + hh(i, 1) * 24, z = -240 - hh(i, 2) * 90, r = 52 + hh(i, 3) * 46;
      b.add(new THREE.ConeGeometry(r, r * 1.15, 7), i % 2 ? M.slate : M.sageDark,
        new THREE.Matrix4().makeTranslation(x, trackY(-84) + r * 0.32, z));
    }
    // ---- track: two rails + sleepers + CENTRAL FLAT RACK with side teeth ----
    for (const rx of [-1.55, 1.55]) {
      for (let z = 72; z > -80; z -= 6) {
        const seg = meshBox(M.steel, 0.2, 0.3, 6.7, 0, 0, 0);
        const p = slopePt(rx, z - 3, 0.32);
        seg.position.set(p[0], p[1], p[2]); seg.rotation.x = -SLOPE;
        R.add(seg);
      }
    }
    for (let z = 70; z > -78; z -= 2.4) {
      const s = meshBox(M.trunk, 4.6, 0.22, 0.72, 0, 0, 0);
      const p = slopePt(0, z, 0.1);
      s.position.set(p[0], p[1], p[2]); s.rotation.x = -SLOPE;
      R.add(s);
    }
    // flat rack bar (the Locher idea): wide flat bar between the rails
    for (let z = 72; z > -80; z -= 6) {
      const seg = meshBox(M.iron, 1.15, 0.34, 6.7, 0, 0, 0);
      const p = slopePt(0, z - 3, 0.3);
      seg.position.set(p[0], p[1], p[2]); seg.rotation.x = -SLOPE;
      R.add(seg);
    }
    // rack teeth facing LEFT and RIGHT (instanced-style batched teeth)
    for (let z = 71; z > -79; z -= 1.05) {
      for (const sx of [-1, 1]) {
        const p = slopePt(sx * 0.72, z, 0.3);
        const tooth = boxGeo(V(-0.17, -0.17, -0.3), V(0.17, 0.17, 0.3));
        const m = new THREE.Matrix4().compose(V(p[0], p[1], p[2]),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-SLOPE, 0, 0)), V(1, 1, 1));
        b.add(tooth, M.steel, m);
      }
    }
    // tunnel mouths (dark arch + stone portal) the track dives through
    for (const tz of [-18, -52]) {
      const p = slopePt(0, tz, 0);
      const portal = new THREE.Group();
      portal.position.set(p[0], p[1], p[2]); portal.rotation.x = -SLOPE;
      portal.add(meshBox(M.granite, 11, 8.5, 2.2, 0, 3.4, 0));
      const mouth = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 2.6, 20, 1, false, 0, Math.PI),
        lam("pilTunnelDark", () => ({ color: "#23272c" })));
      mouth.rotation.z = Math.PI / 2; mouth.rotation.y = Math.PI / 2;
      mouth.position.set(0, 3.1, 0.4); portal.add(mouth);
      portal.add(meshBox(lam("pilTunnelDark2", () => ({ color: "#23272c" })), 6.2, 3.2, 2.6, 0, 1.4, 0.4));
      R.add(portal);
    }
    // low station + summit station
    const station = (z: number, big: boolean) => {
      const p = slopePt(9.5, z, 0);
      const g = new THREE.Group();
      g.position.set(p[0], p[1], p[2]);
      const w = big ? 15 : 11, h = big ? 7.5 : 5.5;
      g.add(meshBox(M.cream, w, h, 8, 0, h / 2, 0));
      const roof = meshBox(M.slate, w + 1.6, 0.5, 9.4, 0, h + 0.9, 0); roof.rotation.z = 0.0; g.add(roof);
      g.add(meshBox(M.glass, w * 0.8, 1.8, 0.3, 0, h * 0.62, -4.05));
      g.add(meshBox(M.carRedDark, w * 0.5, 1.1, 0.3, 0, h - 0.9, -4.05));
      R.add(g);
    };
    station(58, false); station(-68, true);
    // Locher lineside ledge + workshop hut + model gear table
    {
      const p = slopePt(10.5, 14, 0);
      box(b, M.granite, p[0] - 4.5, p[1] - 1.6, p[2] - 4.5, p[0] + 4.5, p[1] + 0.35, p[2] + 4.5, 3);
      const hut = new THREE.Group(); hut.position.set(p[0] + 3.4, p[1] + 0.35, p[2] + 2.6);
      hut.add(meshBox(M.cream, 5.5, 4, 4.5, 0, 2, 0));
      hut.add(meshBox(M.slate, 6.3, 0.45, 5.3, 0, 4.35, 0));
      hut.add(meshBox(M.glass, 3.6, 1.3, 0.25, 0, 2.7, -2.3));
      R.add(hut);
      const table = meshBox(M.trunk, 3.4, 0.3, 2, p[0] - 2.2, p[1] + 1.55, p[2] - 0.6);
      R.add(table);
      this.modelGear.position.set(p[0] - 2.2, p[1] + 2.5, p[2] - 0.6);
      R.add(this.modelGear);
    }
    // pine forest on the face (coded cones, muted) + near pines that bend
    for (let i = 0; i < 130; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (13 + hh(i, 4) * 105), z = -82 + hh(i, 5) * 162;
      const p = slopePt(x, z, 0);
      const h = 5 + hh(i, 6) * 5.5;
      b.add(new THREE.CylinderGeometry(0.2, 0.32, h * 0.4, 7), M.trunk,
        new THREE.Matrix4().makeTranslation(p[0], p[1] + h * 0.2, p[2]));
      for (let k = 0; k < 3; k++)
        b.add(new THREE.ConeGeometry((2.3 - k * 0.55) * (0.8 + hh(i, 7) * 0.5), h * 0.42, 9),
          [M.sageDark, M.sage, M.sagePale][(i + k) % 3],
          new THREE.Matrix4().makeTranslation(p[0], p[1] + h * (0.42 + k * 0.24), p[2]));
    }
    b.build(R);
    for (let i = 0; i < 7; i++) {
      const s = i % 2 ? 1 : -1, x = s * (8.5 + (i % 3) * 3.4), z = 8 - i * 5.5;
      const p = slopePt(x, z, 0);
      const pine = new THREE.Group();
      pine.position.set(p[0], p[1], p[2]);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 3.4, 8), M.trunk);
      trunk.position.y = 1.7; trunk.castShadow = true; pine.add(trunk);
      for (let k = 0; k < 3; k++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.4 - k * 0.6, 3.6, 10),
          [M.sageDark, M.sage, M.sagePale][k % 3]);
        cone.position.y = 3.6 + k * 1.9; cone.castShadow = true; pine.add(cone);
      }
      this.pines.push(pine); R.add(pine);
    }
    // switchback ghost track on the far shoulder (others go around)
    {
      const ghost = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const y = -6 + k * 5.2, z = 26 - k * 13;
        const seg = meshBox(M.ghost, 52, 0.5, 2.2, -44, y, z);
        seg.rotation.y = k % 2 ? 0.32 : -0.32;
        ghost.add(seg);
      }
      R.add(ghost);
    }
    // cloud layer the car punches through on the numbers climb
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], transparent: true, opacity: 0.92, depthWrite: false, fog: false }));
      const w = 46 + (i % 3) * 16;
      m.scale.set(w, w / 2.4, 1);
      m.position.set((i % 2 ? 1 : -1) * (14 + i * 6), trackY(-18) + 4 + (i % 3) * 3, -14 - i * 5);
      m.layers.set(NOINK);
      this.cloudLayer.push(m); R.add(m);
    }

    // ---- hero railcar, normal loco, steam car, switchback train, hat ----
    this.car.add(this.buildRailcar(M, false));
    R.add(this.car);
    this.steamCar.add(this.buildRailcar(M, true));
    this.steamCar.visible = false;
    R.add(this.steamCar);
    this.normalTrain.add(this.buildNormalLoco(M));
    R.add(this.normalTrain);
    this.switchTrain.add(this.buildNormalLoco(M, 0.62));
    R.add(this.switchTrain);
    // model gear on Locher's table (rotates sideways 19-22 s)
    this.modelGear.add(this.buildGear(M, 1.15, M.rust));
    // passenger hat that flies in the gust
    {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.09, 16), M.sand);
      brim.castShadow = true; this.hat.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.42, 14), M.sand);
      crown.position.y = 0.24; crown.castShadow = true; this.hat.add(crown);
      this.hat.visible = false;
      R.add(this.hat);
    }
    // floating labels (48% face, 1,635 m climb)
    const mkLabel = (tex: THREE.Texture) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(17, 8.5),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.layers.set(NOINK); m.renderOrder = 10; R.add(m); return m;
    };
    this.label48 = mkLabel(labelTex("pil48", "48%"));
    this.label48.visible = false;
    this.labelClimb = mkLabel(labelTex("pilClimb", "1,635 m", "UNDER 5 KM"));
    this.labelClimb.visible = false;
    // diagram dioramas (x-ray gear pop + profile map)
    this.buildDiagram(M);
    this.diagram.visible = false;
    R.add(this.diagram);
  }
  /** toothed gear disc, axis = local Y (horizontal cogwheel when laid flat) */
  private buildGear(M: Mats, r: number, mat: THREE.Material) {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.42, 24), mat);
    disc.castShadow = true; g.add(disc);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, r * 0.8, 14), M.iron);
    hub.castShadow = true; g.add(hub);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tooth = meshBox(mat, r * 0.34, r * 0.4, r * 0.3, Math.cos(a) * r * 1.05, 0, Math.sin(a) * r * 1.05);
      tooth.rotation.y = -a;
      g.add(tooth);
    }
    return g;
  }

  /** red slanted railcar: body floor parallel to slope, stepped big windows,
   *  horizontal cogwheels under the sill clamping the flat rack.
   *  Origin at rail head, nose toward -z (uphill). Steam variant sepia. */
  private buildRailcar(M: Mats, steam: boolean) {
    const g = new THREE.Group();
    const body = steam ? M.sepia : M.carRed;
    const bodyDark = steam ? M.trunk : M.carRedDark;
    // chassis + slanted body (front lower, back taller: Pilatus read)
    g.add(meshBox(M.iron, 4.4, 0.6, 13.5, 0, 0.75, 0));
    g.add(meshBox(body, 4.7, 2.1, 13, 0, 2.1, 0)); // lower body band
    g.add(meshBox(M.cream, 4.78, 0.5, 13.05, 0, 3.35, 0)); // cream waist stripe
    // stepped window cabin: three steps rising toward the back
    for (let k = 0; k < 3; k++) {
      const z = -4.3 + k * 4.3, hgt = 2.5 + k * 0.55;
      g.add(meshBox(body, 4.7, hgt, 4.35, 0, 3.6 + hgt / 2, z));
      g.add(meshBox(M.glass, 4.82, hgt * 0.58, 3.7, 0, 3.85 + hgt * 0.42, z)); // big windows
      g.add(meshBox(bodyDark, 5.0, 0.34, 4.6, 0, 3.72 + hgt, z)); // roof step
    }
    // nose cab front + headlamp
    g.add(meshBox(bodyDark, 4.2, 1.5, 0.5, 0, 2.5, -6.7));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), M.glow);
    lamp.position.set(0, 2.7, -7.05); g.add(lamp);
    if (steam) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 2.2, 12), M.iron);
      stack.position.set(0, 5.2, -5.4); stack.castShadow = true; g.add(stack);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 10), M.rust);
      dome.position.set(0, 4.6, -3.6); dome.castShadow = true; g.add(dome);
    }
    // road wheels on the rails
    if (!steam) {
      for (const sx of [-1.55, 1.55]) for (const wz of [-4.8, 4.8]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.34, 18), M.iron);
        w.rotation.z = Math.PI / 2; w.position.set(sx, 0.62, wz); w.castShadow = true;
        g.add(w); this.roadWheels.push(w);
      }
      // THE Locher cogwheels: horizontal discs either side of the flat rack,
      // teeth meshing with the rack's side teeth, glowing grip rings
      const mkCog = (sx: number) => {
        const cog = this.buildGear(M, 0.95, M.rust);
        cog.position.set(sx * 1.62, 0.32, 0);
        g.add(cog);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.09, 8, 36), M.glow);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sx * 1.62, 0.32, 0);
        ring.visible = false;
        g.add(ring); this.gripRings.push(ring);
        // vertical drive shaft up into the body
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.7, 10), M.steel);
        shaft.position.set(sx * 1.62, 1.25, 0); shaft.castShadow = true; g.add(shaft);
        return cog;
      };
      this.cogL = mkCog(-1);
      this.cogR = mkCog(1);
    }
    return g;
  }

  /** ordinary locomotive (comedy slide + switchback ghost), nose toward -z */
  private buildNormalLoco(M: Mats, sc = 1) {
    const g = new THREE.Group();
    g.add(meshBox(M.iron, 4.2, 0.6, 12, 0, 1.15, 0));
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 7.5, 18), M.slate);
    boiler.rotation.x = Math.PI / 2; boiler.position.set(0, 3.1, -1.6); boiler.castShadow = true; g.add(boiler);
    g.add(meshBox(M.sageDark, 4.3, 3.6, 3.6, 0, 3.2, 3.9)); // cab
    g.add(meshBox(M.glass, 4.42, 1.4, 2.6, 0, 4.1, 3.9));
    g.add(meshBox(M.slate, 4.7, 0.4, 4.1, 0, 5.2, 3.9));
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.55, 1.9, 12), M.iron);
    stack.position.set(0, 5.2, -4.6); stack.castShadow = true; g.add(stack);
    for (const sx of [-1.55, 1.55]) for (const wz of [-4.2, -0.6, 3.4]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.36, 18), M.rust);
      w.rotation.z = Math.PI / 2; w.position.set(sx, 0.95, wz); w.castShadow = true;
      g.add(w);
      if (sc === 1) this.normalWheels.push(w);
    }
    g.scale.setScalar(sc);
    return g;
  }

  /** diagram panels at DIAGRAM_C: vertical-gear x-ray (5-6), profile map (13) */
  private buildDiagram(M: Mats) {
    this.diagram.position.set(...DIAGRAM_C);
    const panel = (name: string) => {
      const g = new THREE.Group();
      g.add(meshBox(M.cream, 30, 17, 3, 0, 0, 3));
      this.diagramParts[name] = g; this.diagram.add(g);
      return g;
    };
    // x-ray: steep track slice, vertical rack, gear that pops out, red ring
    {
      const g = panel("xray");
      const slope = new THREE.Group();
      slope.rotation.z = 0.447; // 48% in profile
      slope.position.set(0, -1.5, 0);
      g.add(slope);
      slope.add(meshBox(M.sage, 26, 1.2, 1, 0, -2.6, 0.6)); // ground slice
      slope.add(meshBox(M.steel, 26, 0.45, 0.8, 0, -1.7, 0.4)); // rail
      // vertical-tooth rack (normal system): teeth pointing UP
      slope.add(meshBox(M.iron, 26, 0.7, 0.8, 0, -0.9, 0.4));
      for (let x = -12; x <= 12; x += 1.35)
        slope.add(meshBox(M.steel, 0.62, 0.85, 0.8, x, -0.15, 0.4));
      // cutaway car body above
      const carBody = meshBox(M.carRed, 13, 4.6, 1, -1, 4.6, 0.6);
      carBody.name = "xrayCar"; slope.add(carBody);
      slope.add(meshBox(M.glass, 11.5, 2, 1.05, -1, 5.4, 0.55));
      // vertical cogwheel meshing the rack (pops out in pose)
      const gear = this.buildGear(M, 2.1, M.rust);
      gear.rotation.x = Math.PI / 2; // disc vertical, axis across
      gear.name = "xrayGear";
      gear.position.set(-1, 1.55, 0);
      slope.add(gear);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.22, 8, 40),
        lam("pilFailGlow", () => ({ color: "#c0392b", emissive: "#7a1a10", transparent: true, opacity: 0.95 })));
      ring.name = "xrayRing";
      ring.position.set(-1, 1.55, -0.4);
      ring.visible = false;
      slope.add(ring);
      // rollback arrows (shot 6)
      const arrow = new THREE.Group(); arrow.name = "xrayArrow";
      arrow.add(meshBox(M.rust, 6, 0.85, 0.6, 0, 0, 0));
      const head = new THREE.Mesh(new THREE.ConeGeometry(1.35, 2.5, 12), M.rust);
      head.rotation.z = Math.PI / 2; head.position.x = -4.2; arrow.add(head);
      arrow.position.set(6.5, 3.4, -0.2);
      arrow.visible = false;
      slope.add(arrow);
    }
    // profile map: mountain triangle, steep red line vs zigzag ghost line
    {
      const g = panel("profile");
      const triShape = new THREE.Shape();
      triShape.moveTo(-13, -6.5); triShape.lineTo(9, 6.8); triShape.lineTo(13, -6.5); triShape.closePath();
      const mtn = new THREE.Mesh(new THREE.ExtrudeGeometry(triShape, { depth: 0.8, bevelEnabled: false }), M.sage);
      mtn.position.z = 0.8; mtn.castShadow = true; g.add(mtn);
      const steep = meshBox(M.carRed, 0.85, 16.5, 0.7, -2.2, 0.1, 0);
      steep.rotation.z = -0.447 - 0.12;
      g.add(steep);
      const carDot = meshBox(M.cream, 2.6, 1.7, 0.8, 0, 0, -0.2);
      carDot.name = "profileCar"; g.add(carDot);
      for (let k = 0; k < 5; k++) {
        const seg = meshBox(M.ghost, 13 - k * 1.6, 0.55, 0.6, -3.5 + (k % 2) * 3.4, -5.4 + k * 2.7, 0.1);
        seg.rotation.z = k % 2 ? 0.16 : -0.16;
        g.add(seg);
      }
      const lakeBar = meshBox(M.lake, 12, 1.6, 0.7, -8, -7.3, 0);
      g.add(lakeBar);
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
    const t = f / FPS, s = SHOTS[id - 1], st = pilatusState(id, t), tau = st.tau, L = LIGHTS[s.light];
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
    for (const m of this.cloudLayer) m.lookAt(cam.position.x, m.position.y, cam.position.z);

    this.pose(id, t, st);
    // labels face camera
    this.label48.visible = id === 2 || id === 3;
    if (this.label48.visible) {
      const p = slopePt(9, st.carZ - 6, 9);
      this.label48.position.set(p[0], p[1], p[2]);
      this.label48.lookAt(cam.position);
    }
    this.labelClimb.visible = id === 12;
    if (this.labelClimb.visible) {
      const p = slopePt(6, st.carZ - 8, 13);
      this.labelClimb.position.set(p[0], p[1], p[2]);
      this.labelClimb.lookAt(cam.position);
    }
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      driver: driverPos(tau), locher: locherPos(), normalDriver: normalDriverPos(tau),
      passengers: [0, 1, 2, 3].map((i) => passengerPos(tau, i)),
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

  private pose(id: number, t: number, st: PilatusState) {
    const tau = st.tau, dia = diagramShot(id);
    this.diagram.visible = dia;
    if (dia) {
      this.diagramParts.xray.visible = id === 5 || id === 6;
      this.diagramParts.profile.visible = id === 13;
      if (id === 5 || id === 6) {
        const slope = this.diagramParts.xray.children[1];
        const gear = slope.getObjectByName("xrayGear")!;
        const pop = st.gearPop;
        // gear rides UP and out of the rack, then the car rolls back
        gear.position.set(-1 + pop * 1.6 - st.rollback * 2.4, 1.55 + pop * 1.9, 0);
        gear.rotation.z = -tau * 1.4 * (1 - pop * 0.7);
        const ring = slope.getObjectByName("xrayRing")!;
        ring.visible = pop > 0.25;
        ring.position.set(gear.position.x, gear.position.y, -0.4);
        ring.scale.setScalar(1 + 0.12 * Math.sin(t * 9));
        slope.getObjectByName("xrayArrow")!.visible = id === 6;
        const carBody = slope.getObjectByName("xrayCar")!;
        carBody.position.x = -1 - st.rollback * 2.4;
      }
      if (id === 13) {
        const u = Math.min(1, Math.max(0, (tau - 41) / 3));
        const dot = this.diagramParts.profile.getObjectByName("profileCar")!;
        dot.position.set(-8.6 + u * 12.4, -5.6 + u * 11.2, -0.2);
        dot.rotation.z = 0.447;
      }
    }
    const showMain = !dia;
    // hero car on the slope, body pitched with the grade; steam variant in flashback
    const carP = slopePt(0, st.carZ, 0.45);
    const shudder = st.rollback * 0.05 * Math.sin(t * 31);
    this.car.visible = showMain && st.flashback < 0.5;
    this.car.position.set(carP[0], carP[1] + shudder, carP[2]);
    this.car.rotation.set(-SLOPE, 0, 0);
    this.steamCar.visible = showMain && st.flashback >= 0.5;
    this.steamCar.position.copy(this.car.position);
    this.steamCar.rotation.copy(this.car.rotation);
    // cogwheels spin opposite, synced to travel; grip rings glow on grip beats
    if (this.cogL) this.cogL.rotation.y = st.cogSpin;
    if (this.cogR) this.cogR.rotation.y = -st.cogSpin;
    const gripGlow = (tau >= 26 && tau < 37) || tau >= 56;
    for (const r of this.gripRings) {
      r.visible = gripGlow && showMain;
      r.scale.setScalar(1 + 0.07 * Math.sin(t * 8));
    }
    for (const w of this.roadWheels) w.rotation.x = -st.carZ / 0.62;
    // normal loco comedy slide (visible on fail beat + parked otherwise)
    const nP = slopePt(0, st.normalZ, 0.45);
    this.normalTrain.visible = showMain && tau >= 8 && tau < 13;
    this.normalTrain.position.set(nP[0], nP[1], nP[2]);
    this.normalTrain.rotation.set(-SLOPE, 0, tau > 10.4 && tau < 12 ? 0.03 * Math.sin(t * 17) : 0);
    const spin = tau > 9 && tau < 12 ? (tau - 9) * 14 : 0;
    for (const w of this.normalWheels) w.rotation.x = spin - st.normalZ / 0.95;
    // switchback train crawls the ghost zigzag (others go around)
    this.switchTrain.visible = showMain && id === 17;
    if (this.switchTrain.visible) {
      const u = Math.min(1, Math.max(0, (tau - 53) / 3));
      const seg = Math.min(4, Math.floor(u * 5)), fu = u * 5 - seg;
      const dir = seg % 2 ? -1 : 1;
      this.switchTrain.position.set(-44 + dir * (fu - 0.5) * 40, -4.6 + seg * 5.2 + fu * 1.2, 26 - seg * 13);
      this.switchTrain.rotation.set(0, dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    }
    // near pines bend in the gust; the car does not budge
    this.pines.forEach((pine, i) => {
      pine.rotation.z = -st.gust * (0.16 + (i % 3) * 0.05);
      pine.rotation.x = st.gust * 0.05 * Math.sin(t * 6 + i);
    });
    // hat flies off a passenger, car stays locked
    this.hat.visible = showMain && st.hatFly > 0.02 && st.hatFly < 0.98;
    if (this.hat.visible) {
      const hp = passengerPos(tau, 1), u = st.hatFly;
      this.hat.position.set(hp[0] + u * 13, hp[1] + 2.6 + Math.sin(u * Math.PI) * 3.4 - u * u * 5, hp[2] + u * 7);
      this.hat.rotation.set(u * 9, u * 5, u * 7);
    }
    // Locher's model gear rotates from vertical to horizontal
    this.modelGear.rotation.set((1 - st.locherTurn) * Math.PI / 2, st.locherTurn * t * 1.2, 0);
    this.modelGear.visible = showMain;
    // cloud layer drifts; car punches through on the numbers climb
    this.cloudLayer.forEach((m, i) => {
      m.visible = showMain;
      m.position.x += Math.sin(t * 0.22 + i * 1.7) * 0.012;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.4 * st.cloudPass;
    });
  }
}
