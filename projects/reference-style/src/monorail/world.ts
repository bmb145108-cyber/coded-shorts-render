// One Rail Only world: Brennan's 22-ton gyro monorail car balancing on a
// single rail, White City exhibition ground, x-ray gyroscopes inside the car.
// Fork pattern from ../panama/world.ts (sky/light rig, cast-placement loop);
// scenery is new. Muted warm palette: sand ground, sage, slate/cream car,
// brass gyro rings. No saturated colours. update(id, f, camera, scene) is a
// pure function of id + f.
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
  FPS, SHOTS, DIAGRAM_C, diagramShot, camAt, monoState,
  driverPos, brennanPos, churchillPos, pmPos, passengerPos, MonoState, V3, ShotDef,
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
  trunk: "#7a6753", brass: "#c9a959", carBody: "#e3d9c2", carTrim: "#5a6a7a",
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
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private car = new THREE.Group();       // pivots at rail contact (y=0.55)
  private carBody = new THREE.Group();   // everything above the wheels
  private sidePanel!: THREE.Mesh;         // fades out for the x-ray beat
  private wheels: THREE.Mesh[] = [];
  private gyros: THREE.Group[] = [];     // counter-rotating pair + gimbal rings
  private gyroGlow: THREE.Mesh[] = [];
  private servoArm!: THREE.Mesh;
  private paper!: THREE.Mesh;             // business-case paper (punchline)
  private leaves: THREE.Mesh[] = [];
  private diagram = new THREE.Group();
  private diagramParts: Record<string, THREE.Group> = {};
  private label22!: THREE.Mesh; private label50!: THREE.Mesh;
  private flags: THREE.Mesh[] = [];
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
    M.sageGround = lam("monoSage", () => ({ map: rep(speckle("monoSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sand = lam("monoSand", () => ({ map: rep(speckle("monoSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.gravel = lam("monoGravel", () => ({ map: rep(stoneHD("monoStone", ["#a79d8d", "#98907e", "#b5ab99", "#8d8578"], "#6f675c"), 1, 1) }));
    M.sage = lam("monoSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("monoSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("monoSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("monoTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("monoSlate", () => ({ color: PAL.slate }));
    M.cream = lam("monoCream", () => ({ color: PAL.cream }));
    M.carBody = lam("monoCarBody", () => ({ color: PAL.carBody }));
    M.carTrim = lam("monoCarTrim", () => ({ color: PAL.carTrim }));
    M.rust = lam("monoRust", () => ({ color: PAL.rust }));
    M.glass = lam("monoGlass", () => ({ color: "#3e4f5c" }));
    M.brass = twoTone(new THREE.MeshPhongMaterial({ color: PAL.brass, specular: "#d8c088", shininess: 55 }), 0.15);
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.7), transparent: true, opacity: 0 });
    M.paper = lam("monoPaper", () => ({ color: "#f5eedd" }));
    M.leaf = lam("monoLeaf", () => ({ color: "#b08d57" }));

    // ---- static scenery: exhibition ground, single rail, circular track, trees ----
    const b = new Batch();
    b.add(quadUp(-260, 260, -0.05, -280, 200, 40, 40), M.sageGround);
    b.add(quadUp(-34, 34, 0.02, -150, 90, 16, 40), M.sand); // exhibition ground strip
    b.add(quadUp(-4.2, 4.2, 0.08, -150, 90, 4, 60), M.gravel); // track ballast
    // THE single rail (x=0) + sleepers — no second rail anywhere on the main line
    for (let z = 88; z > -148; z -= 4) {
      const seg = meshBox(M.steel, 0.24, 0.32, 4.15, 0, 0.42, z - 2);
      R.add(seg);
    }
    for (let z = 86; z > -146; z -= 2.4) R.add(meshBox(M.trunk, 3.4, 0.22, 0.7, 0, 0.18, z));
    // circular exhibition track (White City) as a ring of sleepers + rail segments
    const ringC: V3 = [-46, 0, -38], ringR = 30;
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const x = ringC[0] + Math.cos(a) * ringR, z = ringC[2] + Math.sin(a) * ringR;
      const sl = meshBox(M.trunk, 3.4, 0.22, 0.7, x, 0.18, z); sl.rotation.y = -a; R.add(sl);
      const rl = meshBox(M.steel, 0.24, 0.32, 2.8, x, 0.42, z); rl.rotation.y = -a + Math.PI / 2; R.add(rl);
    }
    // platform + small station hut + exhibition pavilion blocks
    box(b, M.sand, 6, 0, -70, 13, 1.1, 30, 3);
    box(b, M.cream, 15, 0, -8, 23, 5.4, 2, 3);
    box(b, M.slate, 14.6, 5.4, -8.4, 23.4, 6.3, 2.4);
    box(b, M.glass, 15.4, 3.2, 2.05, 22.6, 4.7, 2.2);
    for (const [px, pz, pw] of [[-30, 18, 16], [34, -52, 20], [-38, -88, 18]] as const) {
      box(b, M.cream, px - pw / 2, 0, pz - 6, px + pw / 2, 7, pz + 6, 3);
      const roof = new THREE.ConeGeometry(pw * 0.72, 5, 4);
      b.add(roof, M.slate, new THREE.Matrix4().compose(V(px, 9.5, pz),
        new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 4), V(1, 1, 0.72)));
    }
    // flag poles around the exhibition ground (flags wave in update)
    for (let i = 0; i < 8; i++) {
      const fx = i % 2 ? 16 : -16, fz = 24 - Math.floor(i / 2) * 30;
      box(b, M.iron, fx - 0.09, 0, fz - 0.09, fx + 0.09, 9, fz + 0.09);
      const flag = meshBox(i % 3 ? M.rust : M.sageDark, 2.6, 1.5, 0.08, fx + 1.35, 8.1, fz);
      this.flags.push(flag); R.add(flag);
    }
    // soft hills + round sage trees (coded, muted)
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1, x = s * (130 + hh(i, 1) * 140), z = -220 + hh(i, 2) * 420, r = 46 + hh(i, 3) * 58;
      const hill = new THREE.SphereGeometry(r, 18, 12);
      b.add(hill, i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.62, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    for (let i = 0; i < 120; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (20 + hh(i, 4) * 110), z = -170 + hh(i, 5) * 320;
      if (Math.hypot(x - ringC[0], z - ringC[2]) < ringR + 7) continue; // keep circular track clear
      const h = 5.5 + hh(i, 6) * 5, r = 2.2 + hh(i, 7) * 1.9;
      const trunk = new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 8);
      b.add(trunk, M.trunk, new THREE.Matrix4().makeTranslation(x, h * 0.27, z));
      const mats = [M.sage, M.sageDark, M.sagePale];
      for (let k = 0; k < 3; k++) {
        const c = new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10);
        b.add(c, mats[(i + k) % 3], new THREE.Matrix4().compose(
          V(x + (hh(i, 8 + k) - 0.5) * r, h * 0.55 + k * r * 0.62, z + (hh(i, 11 + k) - 0.5) * r),
          new THREE.Quaternion(), V(1, 0.82, 1)));
      }
    }
    b.build(R);

    // ---- hero car (40 ft, coded) + gyros + paper + leaves ----
    this.buildCar(M);
    R.add(this.car);
    this.paper = meshBox(M.paper, 1.5, 2.0, 0.06, 0, 0, 0);
    this.paper.visible = false;
    R.add(this.paper);
    for (let i = 0; i < 34; i++) {
      const leaf = meshBox(M.leaf, 0.34, 0.05, 0.26, 0, 0, 0);
      leaf.visible = false;
      this.leaves.push(leaf); R.add(leaf);
    }
    // floating labels (22 TONS hook, 50 PASSENGERS exhibition)
    const mkLabel = (tex: THREE.Texture) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.layers.set(NOINK); R.add(m); return m;
    };
    this.label22 = mkLabel(labelTex("mono22", "22 TONS", "ONE RAIL"));
    this.label50 = mkLabel(labelTex("mono50", "50", "PASSENGERS"));
    this.label50.visible = false;
    // diagram dioramas
    this.buildDiagram(M);
    this.diagram.visible = false;
    R.add(this.diagram);
  }

  /** Brennan car: origin at rail contact, front toward -z. Body group holds
   *  everything above the single line of wheels; lean rotates the whole car. */
  private buildCar(M: Mats) {
    const g = this.car, body = this.carBody;
    g.add(body);
    // single line of wheels (the whole point) + underframe
    for (const wz of [-7.5, -2.5, 2.5, 7.5]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.34, 20), M.iron);
      w.rotation.z = Math.PI / 2; w.position.set(0, 0.62, wz); w.castShadow = true;
      this.wheels.push(w); g.add(w);
      g.add(meshBox(M.steel, 0.5, 0.9, 0.5, 0, 1.35, wz)); // pedestal to body
    }
    body.add(meshBox(M.iron, 4.6, 0.5, 19.5, 0, 1.95, 0)); // underframe
    // main saloon: cream body, window band, slate trim, rounded roof
    body.add(meshBox(M.carBody, 5.2, 2.9, 15.5, 0, 3.65, 1.2));
    body.add(meshBox(M.glass, 5.35, 1.15, 15.65, 0, 4.35, 1.2)); // window band
    body.add(meshBox(M.carTrim, 5.35, 0.5, 15.65, 0, 2.55, 1.2)); // lower trim
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 15.8, 18, 1, false, 0, Math.PI), M.slate);
    roof.rotation.set(0, 0, Math.PI / 2); roof.rotation.y = Math.PI / 2;
    roof.scale.set(1, 1, 0.42); roof.position.set(0, 5.1, 1.2); roof.castShadow = true;
    body.add(roof);
    // open front cab (driver / Churchill) + rear platform
    body.add(meshBox(M.carBody, 5.2, 1.5, 3.4, 0, 2.95, -8.2));
    body.add(meshBox(M.carTrim, 5.35, 0.4, 3.55, 0, 3.85, -8.2));
    body.add(meshBox(M.iron, 0.18, 1.5, 0.18, 0.9, 3.4, -8.6)); // control lever post
    const leverBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), M.brass);
    leverBall.position.set(0.9, 4.25, -8.6); leverBall.castShadow = true; body.add(leverBall);
    body.add(meshBox(M.carBody, 5.2, 1.5, 2.2, 0, 2.95, 9.8));
    // headlamp + chimney-ish exhaust stack
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.7, 14), M.brass);
    lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 3.6, -10.1); lamp.castShadow = true; body.add(lamp);
    body.add(meshBox(M.iron, 0.55, 1.6, 0.55, -1.7, 5.6, -5.5));
    // x-ray side panel: the +x saloon wall, fades to reveal the gyros
    this.sidePanel = meshBox(
      new THREE.MeshLambertMaterial({ color: PAL.carBody, transparent: true, opacity: 1 }),
      0.18, 2.9, 15.5, 2.68, 3.65, 1.2);
    body.add(this.sidePanel);
    // the secret: two heavy counter-rotating gyroscopes on gimbal rings + servo
    for (const gz of [-2.2, 4.2]) {
      const gyro = new THREE.Group();
      gyro.position.set(0, 2.9, gz);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.55, 28), M.brass);
      disc.rotation.z = Math.PI / 2; disc.castShadow = true; disc.name = "disc";
      gyro.add(disc);
      for (let i = 0; i < 6; i++) { // spokes so the spin reads on camera
        const spoke = meshBox(M.iron, 0.62, 2.9, 0.24, 0, 0, 0);
        spoke.rotation.x = (i / 6) * Math.PI; spoke.name = "spoke";
        gyro.add(spoke);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.14, 10, 36), M.steel);
      ring.rotation.y = Math.PI / 2; ring.castShadow = true; gyro.add(ring);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.1, 8, 36), M.glow);
      glow.rotation.y = Math.PI / 2; glow.layers.set(NOINK);
      this.gyroGlow.push(glow); gyro.add(glow);
      body.add(meshBox(M.iron, 0.4, 1.1, 0.4, 0, 1.65, gz)); // pedestal
      this.gyros.push(gyro); body.add(gyro);
    }
    // pneumatic servo arm between the gyros (hurries the precession)
    this.servoArm = meshBox(M.rust, 0.34, 2.2, 0.34, 1.9, 3.1, 1.0);
    body.add(this.servoArm);
    body.add(meshBox(M.steel, 0.9, 0.9, 0.9, 1.9, 2.0, 1.0)); // servo cylinder block
  }

  /** diagram panels at DIAGRAM_C: workshop (4), spinning top (8),
   *  modern two-rail comparison (15), boardroom investors (17) */
  private buildDiagram(M: Mats) {
    this.diagram.position.set(...DIAGRAM_C);
    const panel = (name: string) => {
      const g = new THREE.Group();
      g.add(meshBox(M.cream, 30, 17, 3, 0, 0, 3));
      this.diagramParts[name] = g; this.diagram.add(g);
      return g;
    };
    // workshop: blueprint board, table, small balancing model car on one rail
    {
      const g = panel("workshop");
      const board = meshBox(lam("monoBlueprint", () => ({ color: "#46617e" })), 13, 9, 0.6, -6.5, 1.8, 0.9);
      g.add(board);
      for (let i = 0; i < 4; i++) g.add(meshBox(M.cream, 10.5 - i * 1.6, 0.28, 0.2, -6.5, 4.6 - i * 1.5, 0.5));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.16, 8, 32), M.cream);
      ring.position.set(-6.5, -1.6, 0.5); g.add(ring);
      g.add(meshBox(M.trunk, 13, 0.6, 4.5, 6.5, -3.4, 0.6)); // table top
      for (const sx of [1.2, 11.8]) g.add(meshBox(M.trunk, 0.6, 4.6, 3.6, sx, -6, 0.6));
      const model = new THREE.Group(); model.name = "modelCar";
      model.add(meshBox(M.carBody, 2.2, 1.5, 6.5, 0, 1.1, 0));
      model.add(meshBox(M.glass, 2.3, 0.6, 6.6, 0, 1.45, 0));
      model.add(meshBox(M.slate, 2.4, 0.35, 6.8, 0, 2.0, 0));
      for (const wz of [-2.2, 2.2]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 16), M.iron);
        w.rotation.z = Math.PI / 2; w.position.set(0, 0.1, wz); model.add(w);
      }
      model.position.set(6.5, -2.6, 0.4); model.rotation.y = 0.5;
      g.add(model);
      g.add(meshBox(M.steel, 0.16, 0.22, 9, 6.5, -3.0, 0.4)); // model single rail
    }
    // spinning-top analogy: top tilts but never falls, push-back arrow
    {
      const g = panel("top");
      const top = new THREE.Group(); top.name = "spinningTop";
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 4.6, 24), M.rust);
      cone.rotation.x = Math.PI; cone.position.y = 0.6; cone.castShadow = true; top.add(cone);
      top.add(meshBox(M.iron, 0.5, 3.4, 0.5, 0, 3.6, 0));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 12), M.brass);
      knob.position.y = 5.5; top.add(knob);
      const band = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.32, 10, 36), M.brass);
      band.rotation.x = Math.PI / 2; band.position.y = 2.4; top.add(band);
      top.position.set(-4, -4.4, 0.2);
      g.add(top);
      g.add(meshBox(M.slate, 16, 0.5, 2.4, -4, -6.9, 0.4)); // table line
      const arrow = new THREE.Group(); arrow.name = "pushArrow";
      arrow.add(meshBox(M.sageDark, 6.5, 0.9, 0.7, 0, 0, 0));
      const head = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.6, 12), M.sageDark);
      head.rotation.z = Math.PI / 2; head.position.x = -4.4; arrow.add(head);
      arrow.position.set(6.5, 1.5, 0);
      g.add(arrow);
    }
    // modern comparison: two-rail train (top) vs one-rail car (bottom)
    {
      const g = panel("modern");
      // modern train on TWO rails
      g.add(meshBox(M.slate, 19, 3.6, 2.2, 0, 3.6, 0.4));
      g.add(meshBox(M.glass, 19.2, 1.2, 2.3, 0, 4.4, 0.4));
      g.add(meshBox(M.cream, 19.2, 0.6, 2.3, 0, 2.6, 0.4));
      for (const wx of [-7, -2.4, 2.4, 7]) for (const wz of [-0.9, 0.9]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.4, 16), M.iron);
        w.rotation.x = Math.PI / 2; w.position.set(wx, 1.35, 0.4 + wz); g.add(w);
      }
      for (const rz of [-0.5, 1.3]) g.add(meshBox(M.steel, 22, 0.3, 0.24, 0, 0.55, rz));
      // Brennan car on ONE rail
      const mini = new THREE.Group(); mini.name = "miniMono";
      mini.add(meshBox(M.carBody, 13, 3.0, 2.2, 0, 0, 0));
      mini.add(meshBox(M.glass, 13.2, 1.0, 2.3, 0, 0.7, 0));
      mini.add(meshBox(M.slate, 13.4, 0.5, 2.5, 0, 1.75, 0));
      for (const wx of [-4.4, 0, 4.4]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.4, 16), M.iron);
        w.rotation.x = Math.PI / 2; w.position.set(wx, -2.2, 0); mini.add(w);
      }
      mini.position.set(0, -3.4, 0.4);
      g.add(mini);
      g.add(meshBox(M.steel, 22, 0.3, 0.24, 0, -6.3, 0.4)); // the one rail
    }
    // boardroom: long table, money bag pulled back, gyro weight blocks
    {
      const g = panel("investors");
      g.add(meshBox(M.trunk, 20, 0.7, 4.6, 0, -2.6, 0.6)); // table
      for (const sx of [-8.5, 8.5]) g.add(meshBox(M.trunk, 0.8, 4.4, 3.8, sx, -5.1, 0.6));
      const bag = new THREE.Group(); bag.name = "moneyBag";
      const sack = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 14), M.sageDark);
      sack.scale.set(1, 1.12, 0.85); sack.castShadow = true; bag.add(sack);
      bag.add(meshBox(M.brass, 0.9, 0.7, 0.9, 0, 1.95, 0));
      bag.position.set(4.5, -0.4, 0.2);
      g.add(bag);
      for (let i = 0; i < 3; i++) { // heavy gyro blocks eating the cargo
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.7, 22), M.brass);
        disc.rotation.x = Math.PI / 2; disc.position.set(-7.5 + i * 3.4, -0.7, 0.3);
        disc.castShadow = true; g.add(disc);
      }
      g.add(meshBox(M.rust, 9, 0.5, 0.6, -4.1, 2.6, 0.3)); // red "no" bar over the pitch
      const bar2 = meshBox(M.rust, 9, 0.5, 0.6, -4.1, 2.6, 0.3); bar2.rotation.z = 0.5; g.add(bar2);
      const bar3 = meshBox(M.rust, 9, 0.5, 0.6, -4.1, 2.6, 0.3); bar3.rotation.z = -0.5; g.add(bar3);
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
    const t = f / FPS, s = SHOTS[id - 1], st = monoState(id, t), tau = st.tau, L = LIGHTS[s.light];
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
    untone(L.fog, this.fog.color); this.fog.near = id === 18 ? 18 : L.fogNear; // mist on the lonely beat
    this.fog.far = id === 18 ? 130 : L.fogFar;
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

    this.poseCar(id, t, st);
    // flags wave (complete motion everywhere)
    this.flags.forEach((flag, i) => { flag.rotation.y = 0.35 * Math.sin(t * 3.2 + i * 1.4); });
    // labels face camera
    this.label22.visible = id === 1 || id === 21;
    if (this.label22.visible) {
      this.label22.position.set(9, 8.5, st.carZ - 4);
      this.label22.lookAt(cam.position);
    }
    this.label50.visible = id === 11;
    if (this.label50.visible) {
      this.label50.position.set(11, 9, st.carZ);
      this.label50.lookAt(cam.position);
    }
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const crowd: V3[] = [];
    for (let i = 0; i < 10; i++)
      crowd.push([11.5 + (i % 2) * 2.2, 1.1, st.carZ - 14 + i * 3.1]);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      driver: driverPos(tau), brennan: brennanPos(tau),
      churchill: churchillPos(tau), pm: pmPos(tau),
      passengers: [0, 1, 2, 3].map((i) => passengerPos(tau, i)),
      crowd, heroScale: 1.6,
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

  private poseCar(id: number, t: number, st: MonoState) {
    const tau = st.tau, dia = diagramShot(id);
    this.diagram.visible = dia;
    if (dia) {
      this.diagramParts.workshop.visible = id === 4;
      this.diagramParts.top.visible = id === 8;
      this.diagramParts.modern.visible = id === 15;
      this.diagramParts.investors.visible = id === 17;
      if (id === 4) { // model car balances on its rail, rocking gently
        const model = this.diagramParts.workshop.getObjectByName("modelCar")!;
        model.rotation.z = 0.14 * Math.sin(t * 2.4);
        model.position.y = -2.6 + 0.05 * Math.abs(Math.sin(t * 4.8));
      }
      if (id === 8) { // top precesses: tilts, circles, never falls
        const top = this.diagramParts.top.getObjectByName("spinningTop")!;
        top.rotation.set(0.3 * Math.cos(t * 1.8), t * 6, 0.3 * Math.sin(t * 1.8));
        const arrow = this.diagramParts.top.getObjectByName("pushArrow")!;
        arrow.position.x = 6.5 + 0.8 * Math.sin(t * 3.6);
      }
      if (id === 15) { // mini monorail wobbles upright under the modern train
        const mini = this.diagramParts.modern.getObjectByName("miniMono")!;
        mini.rotation.z = 0.05 * Math.sin(t * 2.1);
      }
      if (id === 17) { // money bag is pulled back across the table
        const bag = this.diagramParts.investors.getObjectByName("moneyBag")!;
        const u = Math.min(1, Math.max(0, (tau - 48.6) / 1.8));
        bag.position.x = 4.5 + u * 4.6;
        bag.rotation.z = -u * 0.35;
      }
    }
    this.car.visible = !dia;
    // lean pivots about the rail contact line — the bicycle balance read
    this.car.position.set(0, 0, st.carZ);
    this.car.rotation.set(0, 0, st.lean);
    for (const w of this.wheels) w.rotation.x = st.carZ / 0.62;
    // gyros counter-rotate; axes tilt with precession; glow on the x-ray beat
    this.gyros.forEach((gyro, i) => {
      const dir = i ? -1 : 1;
      gyro.rotation.set(0, 0, st.gyroTilt * dir * 0.6);
      gyro.children.forEach((ch) => {
        if (ch.name === "disc" || ch.name === "spoke")
          ch.rotation.x += 0; // base orientation kept; spin applied below
      });
      const disc = gyro.getObjectByName("disc")!;
      disc.rotation.set(st.gyro * dir, 0, Math.PI / 2);
      gyro.children.filter((ch) => ch.name === "spoke").forEach((sp, k) => {
        sp.rotation.x = (k / 6) * Math.PI + st.gyro * dir;
      });
    });
    (this.gyroGlow[0].material as THREE.MeshBasicMaterial).opacity = 0.75 * st.xray;
    this.gyroGlow.forEach((g) => { g.visible = st.xray > 0.03; });
    // x-ray: saloon side panel fades so the gyros show through
    const panelMat = this.sidePanel.material as THREE.MeshLambertMaterial;
    panelMat.opacity = 1 - 0.88 * st.xray;
    this.sidePanel.visible = panelMat.opacity > 0.04;
    // servo arm works harder when the car leans
    this.servoArm.rotation.z = 0.5 * Math.sin(t * 7) * (0.3 + Math.min(1, Math.abs(st.lean) * 6));
    this.servoArm.position.y = 3.1 + 0.18 * Math.sin(t * 7 + 1);
    // falling leaves around the lonely prototype
    this.leaves.forEach((leaf, i) => {
      const on = !dia && st.leaves > 0.03;
      leaf.visible = on;
      if (!on) return;
      const age = (t * 0.22 + hh(i, 3)) % 1;
      leaf.position.set(
        (hh(i, 4) - 0.5) * 26 + Math.sin(t * 1.6 + i) * 1.6,
        9 - age * 8.6,
        st.carZ + (hh(i, 5) - 0.5) * 34);
      leaf.rotation.set(t * (1 + hh(i, 6)), t * 1.3 + i, t * 0.7);
    });
    // punchline: the business-case paper flutters down, train stays upright
    const pf = st.paperFall;
    this.paper.visible = !dia && tau >= 57 && tau < 60.5;
    if (this.paper.visible) {
      this.paper.position.set(
        5.5 + Math.sin(pf * 9) * 1.4,
        6.2 - pf * pf * 5.9,
        st.carZ - 6 + pf * 2);
      this.paper.rotation.set(pf * 7, pf * 3, pf * 5);
    }
  }
}
