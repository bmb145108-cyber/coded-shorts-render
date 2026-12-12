// Boat on Rails world: granite ridge between two river levels (58 ft apart),
// inclined dual-track marine railway, level cradle carriage carrying a cream
// pleasure boat over the hill and across a road. Fork pattern from
// ../panama/world.ts (sky/light rig, water shader, cast-placement loop);
// scenery is new. Muted warm palette, spacious, no saturated green.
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
  FPS, RISE, SHOTS, DIAGRAM_C, diagramShot, camAt, boatState, trackY, SLOPE,
  captainPos, operatorPos, engineerPos, driverPos, BoatState, V3, ShotDef,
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
  slate: "#5d6a72", granite: "#8d8578", graniteDark: "#6f675c", cream: "#efe6d4",
  hullStripe: "#5a7186", rust: "#9a5f4a", steel: "#7d858c", trunk: "#7a6753",
  road: "#6b6f72", carRed: "#a85f52",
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
/** ground height of the ridge profile at z (banks slope up to the crest) */
const groundY = (z: number) => {
  const u = Math.min(1, Math.max(0, (46 - z) / 92));
  return -1.5 + (RISE + 2.5) * (u * u * (3 - 2 * u));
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
  private boat = new THREE.Group();
  private carriage = new THREE.Group();
  private bogies: THREE.Group[] = [];
  private legs: THREE.Mesh[] = [];
  private wheels: THREE.Mesh[] = [];
  private slings: THREE.Mesh[] = [];
  private cables: Strand[] = [];
  private drips: THREE.Mesh[] = [];
  private splashRing: THREE.Mesh;
  private lamprey = new THREE.Group();
  private car = new THREE.Group();
  private diagram = new THREE.Group();
  private diagramParts: Record<string, THREE.Group> = {};
  private label58: THREE.Mesh; private labelCap: THREE.Mesh;
  private fish: THREE.Group[] = [];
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
    M.granite = lam("boatGranite", () => ({ map: rep(stoneHD("boatStone", ["#9a9184", "#8d8578", "#a79d8d", "#7d7568"], "#655d52"), 1, 1) }));
    M.sageGround = lam("boatSage", () => ({ map: rep(speckle("boatSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sand = lam("boatSand", () => ({ map: rep(speckle("boatSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.sage = lam("boatSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("boatSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("boatSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("boatTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("boatSlate", () => ({ color: PAL.slate }));
    M.cream = lam("boatCream", () => ({ color: PAL.cream }));
    M.stripe = lam("boatStripe", () => ({ color: PAL.hullStripe }));
    M.rust = lam("boatRust", () => ({ color: PAL.rust }));
    M.glass = lam("boatGlass", () => ({ color: "#3e4f5c" }));
    M.road = lam("boatRoad", () => ({ color: PAL.road }));
    M.carRed = lam("boatCar", () => ({ color: PAL.carRed }));
    M.sling = lam("boatSling", () => ({ color: "#c8b280" }));
    M.lamprey = lam("boatLamprey", () => ({ color: "#7a6a72" }));
    M.foam = lam("boatFoam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.85 }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);

    // ---- static scenery: ridge, banks, tracks, road, trees, winch house ----
    const b = new Batch();
    // ridge body: stepped slabs following groundY, granite near the track cut
    for (let z = 78; z > -84; z -= 6) {
      const y = groundY(z - 3);
      box(b, Math.abs(z) < 52 ? M.granite : M.sageGround, -150, -4, z - 6, 150, y, z, 5);
    }
    // sandy shores at both pools
    b.add(quadUp(-150, 150, 0.12, 44, 96, 30, 12), M.sand);
    b.add(quadUp(-150, 150, RISE + 0.12, -96, -44, 30, 12), M.sand);
    // dual tracks: two rail pairs at different heights (the level trick).
    // Inner pair x=+-2.6 follows trackY; outer pair x=+-4.6 offset +1.1 m.
    for (const [rx, dy] of [[-4.6, 1.1], [-2.6, 0], [2.6, 0], [4.6, 1.1]] as const) {
      for (let z = 62; z > -64; z -= 4) {
        const y0 = trackY(z) + dy, y1 = trackY(z - 4) + dy;
        const seg = meshBox(M.steel, 0.22, 0.3, 4.3, 0, 0, 0);
        seg.position.set(rx, (y0 + y1) / 2, z - 2);
        seg.rotation.x = Math.atan2(y0 - y1, 4);
        R.add(seg);
      }
    }
    // sleepers under both pairs
    for (let z = 60; z > -62; z -= 2.6) {
      const y = trackY(z);
      const s1 = meshBox(M.trunk, 7.2, 0.24, 0.7, 0, y - 0.28, z); s1.rotation.x = SLOPE; R.add(s1);
      const s2 = meshBox(M.trunk, 11.2, 0.24, 0.7, 0, y + 0.82, z); s2.rotation.x = SLOPE; R.add(s2);
    }
    // track support trestle posts where the incline leaves the ground
    for (let z = 44; z > -48; z -= 8) for (const sx of [-4.6, 4.6]) {
      const top = trackY(z) + 0.9, bot = groundY(z) - 0.5;
      if (top - bot > 0.6) box(b, M.iron, sx - 0.22, bot, z - 0.22, sx + 0.22, top, z + 0.22);
    }
    // road crossing near the crest (z=-12), running along x
    const roadY = trackY(-12) + 0.55;
    box(b, M.road, -90, roadY - 0.35, -16.5, 90, roadY, -7.5);
    for (let x = -84; x < 88; x += 8) box(b, M.cream, x, roadY + 0.02, -12.25, x + 3.4, roadY + 0.08, -11.75);
    // crossing signs + barriers
    for (const sx of [-8.5, 8.5]) {
      box(b, M.iron, sx - 0.12, roadY, -8.2, sx + 0.12, roadY + 3.4, -7.95);
      const sign = meshBox(M.rust, 1.7, 0.34, 0.1, sx, roadY + 3.2, -8.05); sign.rotation.z = 0.6; R.add(sign);
      const sign2 = meshBox(M.rust, 1.7, 0.34, 0.1, sx, roadY + 3.2, -8.05); sign2.rotation.z = -0.6; R.add(sign2);
    }
    // winch house at the crest + operator hut by the low pool
    box(b, M.cream, 9, trackY(-20), -26, 16, trackY(-20) + 5.2, -19, 3);
    box(b, M.slate, 8.6, trackY(-20) + 5.2, -26.4, 16.4, trackY(-20) + 6.0, -18.6);
    box(b, M.glass, 9.4, trackY(-20) + 3.2, -19.2, 15.6, trackY(-20) + 4.6, -18.9);
    box(b, M.cream, 9.5, 0.4, 42, 15, 4.6, 48, 3);
    box(b, M.slate, 9.1, 4.6, 41.6, 15.4, 5.3, 48.4);
    // soft hills + round sage trees (coded, muted)
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1, x = s * (110 + hh(i, 1) * 130), z = -190 + hh(i, 2) * 380, r = 44 + hh(i, 3) * 55;
      const hill = new THREE.SphereGeometry(r, 18, 12);
      b.add(hill, i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.62, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    for (let i = 0; i < 110; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (15 + hh(i, 4) * 95), z = -150 + hh(i, 5) * 300;
      if (Math.abs(z + 12) < 9) continue; // keep road crossing clear
      const gy = Math.max(groundY(z), z > 44 ? 0.1 : z < -44 ? RISE + 0.1 : groundY(z));
      const h = 5.5 + hh(i, 6) * 5, r = 2.2 + hh(i, 7) * 1.9;
      const trunk = new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 8);
      b.add(trunk, M.trunk, new THREE.Matrix4().makeTranslation(x, gy + h * 0.27, z));
      const mats = [M.sage, M.sageDark, M.sagePale];
      for (let k = 0; k < 3; k++) {
        const c = new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10);
        b.add(c, mats[(i + k) % 3], new THREE.Matrix4().compose(
          V(x + (hh(i, 8 + k) - 0.5) * r, gy + h * 0.55 + k * r * 0.62, z + (hh(i, 11 + k) - 0.5) * r),
          new THREE.Quaternion(), V(1, 0.82, 1)));
      }
    }
    b.build(R);

    // ---- water: low pool + high pool (panama shader) ----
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
    waterM.customProgramCacheKey = () => "boatWater1";
    for (const [y, z0, z1] of [[0, 40, 260], [RISE, -260, -40]] as const) {
      const w = new THREE.Mesh(quadUp(-220, 220, y, z0, z1, 1, 1), waterM);
      w.receiveShadow = true; R.add(w);
    }
    // queue boats waiting in the low pool
    for (const [qx, qz, yaw] of [[-22, 66, 0.4], [24, 78, -0.3], [-30, 92, 0.15]] as const) {
      const qb = this.buildBoatHull(M, 0.72);
      qb.position.set(qx, 0.35, qz); qb.rotation.y = yaw;
      R.add(qb);
    }
    // fish that scatter in the underwater beat
    for (let i = 0; i < 6; i++) {
      const fg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 4, 10), M.sagePale);
      body.rotation.x = Math.PI / 2; fg.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.8, 10), M.sageDark);
      tail.rotation.x = -Math.PI / 2; tail.position.z = 0.95; fg.add(tail);
      this.fish.push(fg); R.add(fg);
    }

    // ---- hero boat + carriage + cables + drips + lamprey + car ----
    this.boat.add(this.buildBoatHull(M, 1));
    // coffee cup on deck (level proof, shot 17)
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.34, 12), M.cream);
    cup.position.set(1.2, 3.35, 3.4); cup.castShadow = true; this.boat.add(cup);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.19, 12), lam("boatCoffee", () => ({ color: "#5a4232" })));
    coffee.rotation.x = -Math.PI / 2; coffee.position.set(1.2, 3.51, 3.4); this.boat.add(coffee);
    R.add(this.boat);
    this.buildCarriage(M);
    R.add(this.carriage);
    for (let i = 0; i < 2; i++) {
      const c = new Strand(20, 0.09, 0.09, M.steel, 2);
      this.cables.push(c); R.add(c.mesh);
    }
    const dripM = lam("boatDrip", () => ({ color: "#bcd9ea", transparent: true, opacity: 0.85 }));
    for (let i = 0; i < 26; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), dripM);
      d.scale.y = 1.9; d.visible = false;
      this.drips.push(d); R.add(d);
    }
    this.splashRing = new THREE.Mesh(new THREE.RingGeometry(3.4, 5.2, 36), M.foam);
    this.splashRing.rotation.x = -Math.PI / 2; this.splashRing.visible = false;
    R.add(this.splashRing);
    // lamprey: eel body + sucker disc + comedy eye stalks, stuck to hull side
    const eel = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 2.4, 4, 10), M.lamprey);
    eel.rotation.z = 0.5; eel.castShadow = true; this.lamprey.add(eel);
    const sucker = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.22, 14), M.rust);
    sucker.rotation.z = Math.PI / 2; sucker.position.set(-0.5, 1.15, 0); this.lamprey.add(sucker);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), M.cream);
      eye.position.set(0.42, 1.45, s * 0.24); this.lamprey.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), M.iron);
      pupil.position.set(0.55, 1.48, s * 0.24); this.lamprey.add(pupil);
    }
    R.add(this.lamprey);
    // stopped car at the road crossing
    this.car.add(meshBox(M.carRed, 4.6, 1.1, 2.1, 0, 0.95, 0));
    this.car.add(meshBox(M.glass, 2.4, 0.95, 1.9, -0.2, 1.95, 0));
    this.car.add(meshBox(M.carRed, 2.6, 0.22, 2.0, -0.2, 2.5, 0));
    for (const sx of [-1.55, 1.55]) for (const sz of [-0.95, 0.95]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 14), M.iron);
      w.rotation.x = Math.PI / 2; w.position.set(sx, 0.46, sz); w.castShadow = true; this.car.add(w);
    }
    this.car.position.set(17.5, roadY, -12);
    R.add(this.car);
    // floating labels (58 FT cross-section, capacity)
    const mkLabel = (tex: THREE.Texture) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 3.1),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.layers.set(NOINK); R.add(m); return m;
    };
    this.label58 = mkLabel(labelTex("boat58", "58 FT"));
    this.label58.position.set(0, 15, -4);
    this.labelCap = mkLabel(labelTex("boatCap", "100 FT", "100 TONS"));
    this.labelCap.visible = false;
    // diagram dioramas
    this.buildDiagram(M);
    this.diagram.visible = false;
    R.add(this.diagram);
  }

  /** cream pleasure-boat hull, origin at waterline, bow toward -z */
  private buildBoatHull(M: Mats, sc: number) {
    const g = new THREE.Group();
    g.add(meshBox(M.cream, 7, 2.6, 17, 0, 0.7, 2.5)); // main hull y -0.6..2.0
    g.add(meshBox(M.stripe, 7.15, 0.65, 17.1, 0, 0.15, 2.5)); // waterline stripe
    const bow = new Batch();
    for (const s of [-1, 1]) {
      bow.add(quad(V(s * 3.5, -0.6, -6), V(s * 0.7, -0.6, -12.5), V(s * 0.7, 2.0, -12.5), V(s * 3.5, 2.0, -6), 1, 1), M.cream);
      bow.add(tri(V(s * 3.5, 2.0, -6), V(s * 0.7, 2.0, -12.5), V(0, 2.0, -6)), M.sand);
    }
    bow.build(g);
    g.add(meshBox(M.sand, 6.6, 0.3, 16.6, 0, 2.1, 2.5)); // deck
    g.add(meshBox(M.cream, 5.2, 2.2, 7.5, 0, 3.3, 4.5)); // cabin
    g.add(meshBox(M.glass, 5.35, 1.0, 7.65, 0, 3.9, 4.5)); // window band
    g.add(meshBox(M.slate, 5.7, 0.35, 8.1, 0, 4.6, 4.5)); // cabin roof
    g.add(meshBox(M.iron, 0.16, 4.6, 0.16, 0, 4.4, -3.4)); // mast
    const sail = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4.4, 4), M.cream);
    sail.scale.set(0.18, 1, 1); sail.position.set(0, 4.2, -2.2); sail.castShadow = true; g.add(sail);
    for (const s of [-1, 1]) g.add(meshBox(M.steel, 0.14, 0.7, 15, s * 3.25, 2.6, 2)); // rails
    g.scale.setScalar(sc);
    return g;
  }

  /** level cradle carriage: platform stays level, legs reach bogies on two rail heights */
  private buildCarriage(M: Mats) {
    const g = this.carriage;
    // platform deck under the hull + side frames (three-storey read)
    g.add(meshBox(M.iron, 9.6, 0.55, 25, 0, -2.5, 0));
    for (const sx of [-4.6, 4.6]) {
      g.add(meshBox(M.steel, 0.45, 0.45, 25, sx, 1.6, 0)); // top side beam
      g.add(meshBox(M.steel, 0.45, 0.45, 25, sx, -0.4, 0)); // mid side beam
      for (let z = -11; z <= 11; z += 5.5)
        g.add(meshBox(M.steel, 0.4, 4.4, 0.4, sx, -0.4, z)); // uprights
      for (let z = -8.25; z <= 8.25; z += 5.5) {
        const diag = meshBox(M.steel, 0.3, 6.4, 0.3, sx, -0.4, z);
        diag.rotation.x = 0.72; g.add(diag);
      }
    }
    for (const ez of [-12.2, 12.2]) g.add(meshBox(M.steel, 9.6, 0.45, 0.45, 0, 1.6, ez));
    // hull support bunks
    for (const z of [-7, 0, 7]) g.add(meshBox(M.trunk, 6.4, 0.7, 1.1, 0, -1.9, z));
    // slings over the hull (scale in as they hug, poseBoat)
    for (const z of [-6.5, 0.5, 7.5]) {
      const sling = new THREE.Mesh(new THREE.TorusGeometry(4.15, 0.17, 8, 28, Math.PI), M.sling);
      sling.position.set(0, -0.5, z); sling.castShadow = true;
      this.slings.push(sling); g.add(sling);
    }
    // bogies: front pair on outer rails (+1.1), back pair on inner rails.
    // Legs are unit boxes scaled in poseBoat so the platform stays level.
    for (const [bx, bz] of [[-4.6, -9], [4.6, -9], [-2.6, 9], [2.6, 9]] as const) {
      const bogie = new THREE.Group();
      bogie.add(meshBox(M.iron, 1.7, 0.6, 4.6, 0, 0.75, 0));
      for (const wz of [-1.6, 1.6]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 16), M.iron);
        w.rotation.z = Math.PI / 2; w.position.set(0, 0.55, wz); w.castShadow = true;
        bogie.add(w); this.wheels.push(w);
      }
      bogie.position.set(bx, -6, bz);
      this.bogies.push(bogie); g.add(bogie);
      const leg = meshBox(M.steel, 0.5, 1, 0.5, bx, -4, bz);
      this.legs.push(leg); g.add(leg);
    }
  }

  /** diagram panels at DIAGRAM_C: lock ghost (5-6), dual-track x-ray (15), lamprey highway (19) */
  private buildDiagram(M: Mats) {
    const [cx, cy, cz] = DIAGRAM_C;
    this.diagram.position.set(cx, cy, cz);
    const panel = (name: string) => {
      const g = new THREE.Group();
      g.add(meshBox(M.cream, 30, 17, 3, 0, 0, 3));
      this.diagramParts[name] = g; this.diagram.add(g);
      return g;
    };
    const lakeM = lam("boatLake", () => ({ color: "#5e8288" }));
    const ghostM = lam("boatGhost", () => ({ color: "#a9ba92", transparent: true, opacity: 0.55 }));
    // lock diagram: chamber, water rising, mini boat, gates, red X (shot 6)
    {
      const g = panel("lock");
      g.add(meshBox(M.slate, 3, 13, 1, -9, -1, 0.8));
      g.add(meshBox(M.slate, 3, 13, 1, 9, -1, 0.8));
      const water = meshBox(lakeM, 15, 6, 0.8, 0, -3.4, 0.8); water.name = "lockWater"; g.add(water);
      const mini = this.buildBoatHull(M, 0.42); mini.name = "lockBoat"; mini.position.set(0, -0.6, 0.4); g.add(mini);
      const xg = new THREE.Group(); xg.name = "lockX";
      for (const r of [0.7, -0.7]) {
        const bar = meshBox(M.rust, 15, 1.1, 0.7, 0, 0, 0); bar.rotation.z = r; xg.add(bar);
      }
      xg.position.set(0, 1.5, -0.6); xg.visible = false; g.add(xg);
      g.add(meshBox(lakeM, 8, 3.4, 0.8, -12.5, 3.6, 0.8)); // high side
      g.add(meshBox(lakeM, 8, 3.4, 0.8, 12.5, -4.6, 0.8)); // low side
    }
    // dual-track x-ray: inclined rails, level platform, highlighted wheel pairs
    {
      const g = panel("dual");
      for (const [dy, col] of [[0, M.rust], [2.2, M.sageDark]] as const) {
        const rail = meshBox(col, 24, 0.5, 0.8, 0, -3.4 + dy, 0.6);
        rail.rotation.z = -0.16; g.add(rail);
      }
      g.add(meshBox(M.iron, 17, 0.7, 1, 0, 1.8, 0.4)); // level platform
      const mini = this.buildBoatHull(M, 0.5); mini.position.set(0, 2.6, 0.2); g.add(mini);
      for (const [wx, wy] of [[-6.5, -1.4], [6.5, -3.6]] as const) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.7, 18), M.iron);
        w.rotation.x = Math.PI / 2; w.position.set(wx, wy, 0.4); w.castShadow = true; g.add(w);
        g.add(meshBox(M.steel, 0.55, 1.8 - wy - 1.6, 0.55, wx, (1.8 + wy) / 2, 0.4)); // leg, different lengths
      }
    }
    // lamprey highway: lock channel, fish, lamprey arrows through
    {
      const g = panel("lamprey");
      g.add(meshBox(lakeM, 26, 5.5, 0.8, 0, -2.2, 0.8));
      g.add(meshBox(M.slate, 3, 11, 1, -7, 0.5, 0.6));
      g.add(meshBox(M.slate, 3, 11, 1, 7, 0.5, 0.6));
      const fish = new THREE.Group(); fish.name = "diaFish";
      const fb = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 3.2, 4, 12), M.sagePale);
      fb.rotation.z = Math.PI / 2; fish.add(fb);
      const ft = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.2, 12), M.sageDark);
      ft.rotation.z = Math.PI / 2; ft.position.x = 3.2; fish.add(ft);
      fish.position.set(4.5, -2.2, 0); g.add(fish);
      for (let i = 0; i < 3; i++) {
        const lamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 2.6, 4, 10), M.lamprey);
        lamp.rotation.z = Math.PI / 2 - 0.25;
        lamp.name = `diaLamp${i}`;
        lamp.position.set(-10 + i * 4.5, -1.2 - i * 0.9, -0.2);
        g.add(lamp);
      }
      const arrow = new THREE.Group();
      arrow.add(meshBox(M.rust, 7, 0.8, 0.6, 0, 0, 0));
      const head = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.4, 12), M.rust);
      head.rotation.z = -Math.PI / 2; head.position.x = 4.6; arrow.add(head);
      arrow.position.set(-3, 3.4, 0); g.add(arrow);
      void ghostM;
    }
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
    const t = f / FPS, s = SHOTS[id - 1], st = boatState(id, t), tau = st.tau, L = LIGHTS[s.light];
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

    this.poseBoat(id, t, st);
    // labels face camera
    this.label58.visible = id === 3 || id === 4;
    this.label58.lookAt(cam.position);
    this.labelCap.visible = id === 18;
    if (this.labelCap.visible) {
      this.labelCap.position.set(0, st.boatY + 8.5, st.boatZ);
      this.labelCap.lookAt(cam.position);
    }
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      captain: captainPos(tau), operator: operatorPos(tau), engineer: engineerPos(),
      carDriver: driverPos(),
      queueCrew: [[-20, 1.2, 62], [22, 1.2, 74]] as V3[],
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

  private poseBoat(id: number, t: number, st: BoatState) {
    const tau = st.tau, dia = diagramShot(id);
    this.diagram.visible = dia;
    if (dia) {
      this.diagramParts.lock.visible = id === 5 || id === 6;
      this.diagramParts.dual.visible = id === 15;
      this.diagramParts.lamprey.visible = id === 19;
      if (id === 5 || id === 6) {
        const u = id === 5 ? Math.min(1, (tau - 11) / 3) : 1;
        const water = this.diagramParts.lock.getObjectByName("lockWater")!;
        water.position.y = -3.4 + u * 3.2; water.scale.y = 0.45 + u * 0.75;
        this.diagramParts.lock.getObjectByName("lockBoat")!.position.y = -0.6 + u * 3.4;
        this.diagramParts.lock.getObjectByName("lockX")!.visible = id === 6;
      }
      if (id === 19) for (let i = 0; i < 3; i++) {
        const lamp = this.diagramParts.lamprey.getObjectByName(`diaLamp${i}`)!;
        lamp.position.x = -10 + i * 4.5 + ((tau - 53) * 2.2 + i * 1.3) % 9;
        lamp.position.y = -1.2 - i * 0.9 + Math.sin(t * 5 + i * 2) * 0.25;
      }
    }
    const showMain = !dia;
    this.boat.visible = showMain;
    this.carriage.visible = showMain;
    this.car.visible = showMain;
    this.lamprey.visible = showMain;
    // boat: level always (that IS the story), gentle bob only while floating
    const floating = st.engage < 0.3;
    this.boat.position.set(0, st.boatY + (floating ? 0.09 * Math.sin(t * 1.7) : 0), st.boatZ);
    this.boat.rotation.set(floating ? 0.012 * Math.sin(t * 1.3) : 0, 0,
      floating ? 0.014 * Math.sin(t * 1.1) : 0.002 * Math.sin(t * 9) * st.tension);
    // carriage platform under hull, level; bogies ride their rail heights
    const platY = st.boatY - 0.4;
    this.carriage.position.set(0, platY, st.boatZ);
    const bogieAt: [number, number, number][] = [[-4.6, -9, 1.1], [4.6, -9, 1.1], [-2.6, 9, 0], [2.6, 9, 0]];
    bogieAt.forEach(([bx, bz, dy], i) => {
      const railY = trackY(st.boatZ + bz) + dy;
      const bogie = this.bogies[i];
      bogie.position.set(bx, railY - platY + 0.15, bz);
      bogie.rotation.x = SLOPE;
      const leg = this.legs[i];
      const top = -2.2, bot = railY - platY + 1.1;
      leg.scale.y = Math.max(0.3, top - bot);
      leg.position.set(bx, (top + bot) / 2, bz);
    });
    for (const w of this.wheels) w.rotation.x = -st.boatZ / 0.55;
    // slings hug as engage rises
    const hug = 1.14 - 0.14 * st.engage;
    for (const s of this.slings) { s.scale.set(hug, hug, 1); s.visible = st.engage > 0.04; }
    // haul cables: carriage front corners -> winch house at the crest
    const winch = V(12.5, trackY(-20) + 4.4, -22);
    this.cables.forEach((cable, i) => {
      const sx = i ? 4.6 : -4.6;
      const a = V(sx, platY + 1.6, st.boatZ - 12);
      const pts = Array.from({ length: 20 }, (_, k) => {
        const u = k / 19, p = a.clone().lerp(winch, u);
        p.y -= (1 - st.tension) * 1.6 * 4 * u * (1 - u);
        p.x += Math.sin(u * Math.PI) * Math.sin(t * 28 + i * 2) * 0.04 * st.tension;
        return p;
      });
      cable.mesh.visible = showMain;
      cable.set(pts);
    });
    // drips falling from the hull while it leaves the water
    this.drips.forEach((d, i) => {
      const on = showMain && st.drip > 0.05;
      d.visible = on;
      if (!on) return;
      const age = (t * 0.9 + hh(i, 3)) % 1;
      d.position.set((hh(i, 4) - 0.5) * 6.4, st.boatY - 0.8 - age * Math.max(1, st.boatY - 0.5), st.boatZ + (hh(i, 5) - 0.5) * 20);
      d.scale.set(1, 1.9, 1);
    });
    // splash ring on high-pool entry
    this.splashRing.visible = showMain && st.splash > 0.03;
    if (this.splashRing.visible) {
      const u = Math.min(1, (tau - 58.6) / 1.8);
      this.splashRing.position.set(0, RISE + 0.15, st.boatZ);
      this.splashRing.scale.setScalar(1 + u * 2.6);
      (this.splashRing.material as THREE.MeshLambertMaterial).opacity = 0.85 * st.splash;
    }
    // lamprey stuck to hull side, then comedy fall to the water below
    const fall = st.lampreyFall;
    if (fall <= 0) {
      this.lamprey.position.set(3.9, st.boatY - 0.2 + 0.06 * Math.sin(t * 6), st.boatZ + 3);
      this.lamprey.rotation.set(0, 0, 0.12 * Math.sin(t * 6));
    } else {
      const dropY = st.boatY - 0.2 - fall * fall * (st.boatY + 2);
      this.lamprey.position.set(3.9 + fall * 2.2, Math.max(0.3, dropY), st.boatZ + 3 + fall * 4);
      this.lamprey.rotation.set(fall * 5.5, 0, fall * 3);
    }
    // fish scatter under the cradle in the underwater beat
    this.fish.forEach((fg, i) => {
      const scatter = id === 8 ? Math.min(1, (tau - 20) / 1.5) : 0;
      const a = i * 1.05 + t * 0.35;
      fg.position.set(Math.cos(a) * (4 + scatter * 9), -1.1 + 0.3 * Math.sin(t * 2 + i), st.boatZ + Math.sin(a) * (5 + scatter * 7));
      fg.rotation.y = -a + Math.PI / 2;
      fg.visible = showMain && tau > 16 && tau < 26;
    });
    // car idles, horn bounce during the crossing beat
    this.car.position.y = trackY(-12) + 0.55 + (tau > 35 && tau < 38 ? 0.05 * Math.abs(Math.sin(t * 16)) : 0);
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
