// Bridge Tank world: river gap between two sage banks, turret-less AVLB
// hero with a two-section folding bridge, queue of crossing tanks,
// workshop flashback diorama. Fork pattern from ../panama/world.ts via
// ../boat/world.ts (sky/light rig, water shader, cast-placement loop);
// scenery is new. Muted slate/olive palette, no saturated green.
// update(id, f, camera, scene) is a pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, quad, V, lam, Kit } from "../bridge/build";
import { ctex, rep, waterNear, waterFar, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, LFB, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, SHOTS, WORKSHOP_C, workshopShot, camAt, bridgeState, bridgePose,
  crosserZ, crosserY, CROSSERS, commanderPos, driverPos, engineerPos,
  turretLift, stackDrop, BridgeState, V3, ShotDef,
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
  slate: "#5d6a72", olive: "#6b705c", oliveDark: "#565b4a", cream: "#efe6d4",
  rust: "#9a5f4a", steel: "#7d858c", trunk: "#7a6753", dirt: "#b39a72",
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
  private hero = new THREE.Group();
  private heroWheels: THREE.Mesh[] = [];
  private spadeMesh: THREE.Mesh;
  private arms: THREE.Mesh[] = [];
  private sectionA = new THREE.Group();
  private sectionB = new THREE.Group();
  private crossers: THREE.Group[] = [];
  private crosserWheels: THREE.Mesh[][] = [];
  private workshop = new THREE.Group();
  private wsTurret = new THREE.Group();
  private wsStack = new THREE.Group();
  private wsHook!: THREE.Mesh; // assigned in buildWorkshop()
  private dustPuffs: THREE.Mesh[] = [];
  private label26: THREE.Mesh; private label70: THREE.Mesh;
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

    // ---- materials (muted slate/olive) ----
    M.sageGround = lam("btSage", () => ({ map: rep(speckle("btSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sand = lam("btSand", () => ({ map: rep(speckle("btSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.dirt = lam("btDirt", () => ({ map: rep(speckle("btDirtTex", PAL.dirt, ["#9a7f58", "#c8ae84", "#8a6f4c"]), 16, 16) }));
    M.sage = lam("btSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("btSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("btSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("btTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("btSlate", () => ({ color: PAL.slate }));
    M.cream = lam("btCream", () => ({ color: PAL.cream }));
    M.rust = lam("btRust", () => ({ color: PAL.rust }));
    M.olive = lam("btOlive", () => ({ color: PAL.olive }));
    M.oliveDark = lam("btOliveDark", () => ({ color: PAL.oliveDark }));
    M.track = lam("btTrack", () => ({ color: "#3c4046" }));
    M.dust = lam("btDust", () => ({ color: "#d8c49c", transparent: true, opacity: 0.55 }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);

    // ---- static scenery: banks, river trench, dirt track, trees, hills ----
    const b = new Batch();
    // near + far banks (gap z -12..12), second river trench far away z -78..-62
    box(b, M.sageGround, -160, -4, 12, 160, 0, 180, 5);
    box(b, M.sageGround, -160, -4, -62, 160, 0, -12, 5);
    box(b, M.sageGround, -160, -4, -190, 160, 0, -78, 5);
    // sandy trench walls sloping to the water
    for (const s of [-1, 1]) {
      b.add(quad(V(-160, 0, s * 12), V(160, 0, s * 12), V(160, -2.6, s * 8), V(-160, -2.6, s * 8), 30, 2), M.sand);
      b.add(quad(V(-160, 0, -70 + s * 8), V(160, 0, -70 + s * 8), V(160, -2.6, -70 + s * 5), V(-160, -2.6, -70 + s * 5), 30, 2), M.sand);
    }
    box(b, M.sand, -160, -3.2, -9, 160, -2.6, 9);
    box(b, M.sand, -160, -3.2, -76, 160, -2.6, -64);
    // dirt track along the crossing line, both banks
    b.add(quadUp(-4.6, 4.6, 0.06, 12, 120, 3, 30), M.dirt);
    b.add(quadUp(-4.6, 4.6, 0.06, -62, -12, 3, 14), M.dirt);
    // track ruts
    for (const sx of [-2.2, 2.2]) {
      b.add(quadUp(sx - 0.8, sx + 0.8, 0.1, 12, 110, 1, 30), M.trunk);
      b.add(quadUp(sx - 0.8, sx + 0.8, 0.1, -60, -12, 1, 14), M.trunk);
    }
    // scattered rocks + bushes near the banks
    for (let i = 0; i < 60; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (8 + hh(i, 1) * 70), z = -90 + hh(i, 2) * 190;
      if (Math.abs(z) < 14 || Math.abs(z + 70) < 10) continue;
      const r = 0.5 + hh(i, 3) * 1.1;
      b.add(new THREE.SphereGeometry(r, 10, 8), i % 3 ? M.sageDark : M.slate,
        new THREE.Matrix4().compose(V(x, r * 0.35, z), new THREE.Quaternion(), V(1, 0.62, 1)));
    }
    // soft hills + round sage trees (coded, muted)
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1, x = s * (120 + hh(i, 1) * 130), z = -200 + hh(i, 2) * 400, r = 46 + hh(i, 3) * 55;
      b.add(new THREE.SphereGeometry(r, 18, 12), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.62, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    for (let i = 0; i < 110; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (13 + hh(i, 4) * 95), z = -160 + hh(i, 5) * 320;
      if (Math.abs(z) < 15 || Math.abs(z + 70) < 11) continue; // keep rivers clear
      const h = 5.5 + hh(i, 6) * 5, r = 2.2 + hh(i, 7) * 1.9;
      b.add(new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 8), M.trunk,
        new THREE.Matrix4().makeTranslation(x, h * 0.27, z));
      const mats = [M.sage, M.sageDark, M.sagePale];
      for (let k = 0; k < 3; k++) {
        b.add(new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10), mats[(i + k) % 3],
          new THREE.Matrix4().compose(
            V(x + (hh(i, 8 + k) - 0.5) * r, h * 0.55 + k * r * 0.62, z + (hh(i, 11 + k) - 0.5) * r),
            new THREE.Quaternion(), V(1, 0.82, 1)));
      }
    }
    b.build(R);

    // ---- water: river + distant second river (panama shader) ----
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
    waterM.customProgramCacheKey = () => "btWater1";
    for (const [z0, z1] of [[-10, 10], [-76, -64]] as const) {
      const w = new THREE.Mesh(quadUp(-220, 220, -2.2, z0, z1, 1, 1), waterM);
      w.receiveShadow = true; R.add(w);
    }

    // ---- hero AVLB + bridge sections + crossing tanks ----
    const heroBuilt = this.buildTank(M, false);
    this.hero.add(heroBuilt.group);
    this.heroWheels = heroBuilt.wheels;
    // launcher arms on the hull top
    for (const sx of [-2.4, 2.4]) {
      const arm = meshBox(M.steel, 0.42, 4.6, 0.42, sx, 3.4, -2.2);
      this.arms.push(arm); this.hero.add(arm);
    }
    // rear spade (digs in, poseWorld)
    this.spadeMesh = meshBox(M.iron, 5.6, 2.6, 0.4, 0, 1.2, 5.6);
    this.hero.add(this.spadeMesh);
    R.add(this.hero);
    this.sectionA.add(this.buildSection(M));
    this.sectionB.add(this.buildSection(M));
    R.add(this.sectionA, this.sectionB);
    for (let i = 0; i < CROSSERS; i++) {
      const built = this.buildTank(M, true);
      this.crossers.push(built.group);
      this.crosserWheels.push(built.wheels);
      R.add(built.group);
    }
    // dust puffs for spade bite + far-end drop
    for (let i = 0; i < 22; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), M.dust);
      d.visible = false;
      this.dustPuffs.push(d); R.add(d);
    }
    // floating labels (26 M span, 70 TONS crossing)
    const mkLabel = (tex: THREE.Texture) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.layers.set(NOINK); m.visible = false; R.add(m); return m;
    };
    this.label26 = mkLabel(labelTex("bt26", "26 M"));
    this.label26.position.set(11, 7.5, 0);
    this.label70 = mkLabel(labelTex("bt70", "70 TONS"));
    this.label70.position.set(10, 7, 4);
    // workshop flashback diorama
    this.buildWorkshop(M);
    this.workshop.visible = false;
    R.add(this.workshop);
  }

  /** coded tank, origin at ground centre, nose toward -z.
   *  turret=true for crossing tanks; hero is turret-less with a flat deck. */
  private buildTank(M: Mats, turret: boolean) {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    // hull + sloped glacis + deck
    g.add(meshBox(M.olive, 6.4, 1.7, 10.6, 0, 1.55, 0));
    const glacis = meshBox(M.oliveDark, 6.4, 0.5, 3.4, 0, 1.5, -5.6);
    glacis.rotation.x = -0.62; g.add(glacis);
    g.add(meshBox(M.oliveDark, 6.0, 0.35, 9.6, 0, 2.55, 0.2));
    // side skirts + tracks + road wheels
    for (const sx of [-3.35, 3.35]) {
      g.add(meshBox(M.oliveDark, 0.9, 1.1, 11.4, sx, 1.5, 0));
      g.add(meshBox(M.track, 1.0, 1.5, 11.8, sx, 0.78, 0));
      for (let i = 0; i < 6; i++) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 14), M.iron);
        w.rotation.z = Math.PI / 2;
        w.position.set(sx + Math.sign(sx) * 0.35, 0.66, -4.6 + i * 1.85);
        w.castShadow = true;
        wheels.push(w); g.add(w);
      }
    }
    // headlights + stowage boxes
    for (const sx of [-2.4, 2.4]) g.add(meshBox(M.cream, 0.55, 0.4, 0.3, sx, 2.15, -5.35));
    g.add(meshBox(M.oliveDark, 5.4, 0.8, 1.6, 0, 2.9, 4.4));
    if (turret) {
      g.add(meshBox(M.olive, 4.4, 1.5, 5.6, 0, 3.45, 0.4));
      const mantlet = meshBox(M.oliveDark, 2.2, 1.1, 1.2, 0, 3.5, -2.7); g.add(mantlet);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 7.5, 12), M.iron);
      barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 3.55, -6.6);
      barrel.castShadow = true; g.add(barrel);
      const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.3, 14), M.oliveDark);
      hatch.position.set(-1.1, 4.35, 0.6); hatch.castShadow = true; g.add(hatch);
    } else {
      // flat launcher deck + hatch rings where the crew sits
      g.add(meshBox(M.steel, 5.6, 0.3, 9.0, 0, 2.85, 0));
      for (const [hx, hz] of [[-1.5, 2.6], [1.4, -2.9]] as const) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.42, 14), M.oliveDark);
        ring.position.set(hx, 2.95, hz); ring.castShadow = true; g.add(ring);
      }
    }
    return { group: g, wheels };
  }

  /** one 13 m bridge section: two treadways + cross beams + kerbs.
   *  Origin at section centre, deck top at y=+0.25. */
  private buildSection(M: Mats) {
    const g = new THREE.Group();
    for (const sx of [-2.3, 2.3]) {
      g.add(meshBox(M.steel, 2.6, 0.5, 13, sx, 0, 0)); // treadway
      g.add(meshBox(M.slate, 0.35, 0.75, 13, sx + Math.sign(sx) * 1.45, 0.35, 0)); // kerb
      for (let i = 0; i < 7; i++)
        g.add(meshBox(M.iron, 2.7, 0.18, 0.5, sx, 0.32, -5.7 + i * 1.9)); // grip bars
    }
    for (let i = 0; i < 5; i++)
      g.add(meshBox(M.iron, 7.6, 0.42, 0.6, 0, -0.42, -5.2 + i * 2.6)); // cross beams
    // hinge knuckles at both ends
    for (const ez of [-6.5, 6.5]) for (const sx of [-2.3, 0, 2.3]) {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12), M.rust);
      k.rotation.z = Math.PI / 2; k.position.set(sx, 0, ez); k.castShadow = true; g.add(k);
    }
    return g;
  }

  /** workshop diorama at WORKSHOP_C: shed, crane, hull, turret, stack */
  private buildWorkshop(M: Mats) {
    const g = this.workshop;
    g.position.copy(V(...WORKSHOP_C));
    const b = new Batch();
    box(b, M.dirt, -34, -0.4, -26, 34, 0, 26);
    // shed back wall + roof + side pillars (open front toward -z camera)
    box(b, M.cream, -20, 0, 10, 20, 13, 11.4, 3);
    box(b, M.slate, -21, 13, -14, 21, 14.2, 12);
    for (const sx of [-19, 19]) box(b, M.slate, sx - 0.7, 0, -13, sx + 0.7, 13, -11.6);
    // crates + barrels + spare track links
    for (let i = 0; i < 7; i++)
      box(b, i % 2 ? M.trunk : M.oliveDark, -16 + hh(i, 2) * 6, 0, -6 + hh(i, 3) * 12,
        -13.6 + hh(i, 2) * 6, 1.8 + hh(i, 4) * 1.6, -3.6 + hh(i, 3) * 12);
    for (let i = 0; i < 5; i++) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.1, 12), M.rust);
      barrel.position.set(13 + hh(i, 5) * 4, 1.05, -4 + i * 2.6);
      barrel.castShadow = true; g.add(barrel);
    }
    // gantry crane: two legs + top beam + trolley
    for (const sx of [-8.5, 8.5]) box(b, M.rust, sx - 0.45, 0, -1, sx + 0.45, 11.5, 0.2);
    box(b, M.rust, -9.6, 11.5, -1, 9.6, 12.6, 0.2);
    box(b, M.iron, -1.4, 10.6, -1.1, 1.4, 11.6, 0.3);
    b.build(g);
    // hull under the crane (turret-less, same as hero)
    const hull = this.buildTank(M, false);
    hull.group.position.set(0, 0, 0);
    g.add(hull.group);
    // turret being lifted away (poseWorld moves it up + sideways)
    this.wsTurret.add(meshBox(M.olive, 4.4, 1.5, 5.6, 0, 0, 0));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 7.5, 12), M.iron);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.1, -6.6);
    barrel.castShadow = true; this.wsTurret.add(barrel);
    g.add(this.wsTurret);
    // bridge stack lowered onto the hull in shot 4
    const s1 = this.buildSection(M); s1.position.y = -0.4; this.wsStack.add(s1);
    const s2 = this.buildSection(M); s2.position.y = 0.35; this.wsStack.add(s2);
    g.add(this.wsStack);
    // crane hook cable (scaled in poseWorld)
    this.wsHook = meshBox(M.iron, 0.14, 1, 0.14, 0, 8, -0.4);
    g.add(this.wsHook);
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
    const t = f / FPS, s = SHOTS[id - 1], st = bridgeState(id, t), tau = st.tau, L = LIGHTS[s.light];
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

    this.poseWorld(id, t, st);
    // labels face camera
    this.label26.visible = id === 10;
    if (this.label26.visible) this.label26.lookAt(cam.position);
    this.label70.visible = id === 12 || id === 13;
    if (this.label70.visible) this.label70.lookAt(cam.position);
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      commander: commanderPos(tau), driver: driverPos(tau), engineer: engineerPos(tau),
      heroScale: 1.55,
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

  private poseWorld(id: number, t: number, st: BridgeState) {
    const tau = st.tau, ws = workshopShot(id);
    this.workshop.visible = ws;
    const showMain = !ws;
    this.hero.visible = showMain;
    this.sectionA.visible = showMain;
    this.sectionB.visible = showMain;
    for (const g of this.crossers) g.visible = showMain;
    if (ws) {
      // turret lifts off and swings aside (6-9 s), stack lowers on (9-12 s)
      const lift = turretLift(tau), drop = stackDrop(tau);
      this.wsTurret.position.set(lift * 11, 3.45 + lift * 5.2, 0.4);
      this.wsTurret.rotation.y = lift * 0.5;
      this.wsTurret.visible = tau < 10.5;
      this.wsStack.position.set(0, 3.6 + (1 - drop) * 6.5, 0);
      this.wsStack.visible = tau >= 8.8;
      const hookTop = 10.6;
      const hookBot = tau < 9 ? this.wsTurret.position.y + 0.9 : this.wsStack.position.y + 0.8;
      this.wsHook.scale.y = Math.max(0.4, hookTop - hookBot);
      this.wsHook.position.set(tau < 9 ? this.wsTurret.position.x : 0, (hookTop + hookBot) / 2, -0.4);
      return;
    }
    // hero: approach, hold (slight pitch as spade bites), cross, turn, drive on
    const pitch = 0.02 * st.spade + (tau > 44 && tau < 49 ? 0.012 * Math.sin(t * 3.1) : 0);
    this.hero.position.set(0, st.heroY, st.heroZ);
    this.hero.rotation.set(pitch, st.heroYaw, 0);
    for (const w of this.heroWheels) w.rotation.x = st.heroZ / 0.62;
    // spade rotates down into the dirt; launcher arms track the bridge lift
    this.spadeMesh.rotation.x = -0.15 - st.spade * 0.85;
    this.spadeMesh.position.y = 1.2 - st.spade * 0.55;
    const armTilt = Math.sin(Math.PI * Math.min(1, st.launch)) * 0.7;
    for (const arm of this.arms) arm.rotation.x = tau >= 45 ? armTilt : -armTilt;
    // bridge sections: stacked -> scissor open -> flat span -> retrieved
    const pose = bridgePose(tau);
    this.sectionA.position.set(...pose.a.pos);
    this.sectionA.rotation.set(pose.a.rotX, 0, 0);
    this.sectionB.position.set(...pose.b.pos);
    this.sectionB.rotation.set(pose.b.rotX, 0, 0);
    // crossing tanks roll over one after another, wheels turning
    for (let i = 0; i < CROSSERS; i++) {
      const z = crosserZ(i, tau), y = crosserY(i, tau);
      const g = this.crossers[i];
      g.position.set(0, y + (y > 0.05 ? 0.02 * Math.sin(t * 5 + i * 2) : 0), z);
      g.rotation.set(0, 0, 0);
      for (const w of this.crosserWheels[i]) w.rotation.x = z / 0.62;
    }
    // dust: spade bite at the rear, far-end drop on the far bank
    const dropping = tau > 30;
    this.dustPuffs.forEach((d, i) => {
      const on = st.dust > 0.04;
      d.visible = on;
      if (!on) return;
      const age = (t * 0.8 + hh(i, 3)) % 1;
      const cx = (hh(i, 4) - 0.5) * 8;
      const cz = dropping ? -11 + (hh(i, 5) - 0.5) * 4 : st.heroZ + 6 + (hh(i, 5) - 0.5) * 3;
      d.position.set(cx, 0.4 + age * 2.2, cz);
      const s = (0.7 + age * 1.8) * st.dust;
      d.scale.set(s, s * 0.7, s);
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
