// Vasa world: Stockholm harbour 1628, coded 17th-century warship (tapered
// hull, two gun decks with openable lids, three masts, four raised sails,
// carved stern), quay + town, diagram dioramas (cannons / top-heavy x-ray /
// underwater hull / flooding interior), seabed + salvage pontoons, museum
// hall. Fork pattern from ../boat/world.ts (sky/light rig, water shader,
// cast-placement loop). Muted warm palette. update(id,f,camera,scene) is a
// pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, Strand, boxGeo, quad, tri, V, lam, Kit } from "../bridge/build";
import { ctex, rep, stoneHD, planksHD, waterNear, waterFar, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, LFB, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, SHOTS, DIAGRAM_C, diagramShot, camAt, vasaState,
  kingPos, admiralPos, captainPos, VasaState, V3, ShotDef,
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
  slate: "#5d6a72", stone: "#a79d8d", cream: "#efe6d4", hull: "#6e5138",
  hullDark: "#543d2a", stripe: "#a85f52", gold: "#c9a959", trunk: "#7a6753",
  sail: "#f0e7d2", bronze: "#8a6f3c",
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
/** carved stern panel: arches, figures, gold/red muted detail (painted) */
const sternTex = () => ctex("vasaStern", 512, 512, (g, r) => {
  g.fillStyle = "#5d4630"; g.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) {
    const x = 36 + i * 96, y = 60 + row * 140;
    g.fillStyle = row % 2 ? "#7a5c3e" : "#6e5138";
    g.beginPath(); g.roundRect(x, y, 72, 110, 30); g.fill();
    g.fillStyle = "#c9a959"; g.beginPath(); g.arc(x + 36, y + 34, 15, 0, 7); g.fill();
    g.fillStyle = row % 2 ? "#a85f52" : "#5a7186";
    g.beginPath(); g.roundRect(x + 16, y + 52, 40, 52, 14); g.fill();
  }
  g.fillStyle = "#c9a959"; g.fillRect(0, 24, 512, 12); g.fillRect(0, 476, 512, 12);
  for (let i = 0; i < 300; i++) { g.globalAlpha = 0.12; g.fillStyle = r() > 0.5 ? "#3e2f20" : "#a8845c"; g.fillRect(r() * 512, r() * 512, 3, 3); }
  g.globalAlpha = 1;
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
const cyl = (m: THREE.Material, r0: number, r1: number, len: number, x: number, y: number, z: number, seg = 12) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, seg), m);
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
  private harbour = new THREE.Group();
  private ship = new THREE.Group();
  private sails: { mesh: THREE.Mesh; roll: THREE.Mesh; h: number; topY: number }[] = [];
  private lids: { pivot: THREE.Group; side: number }[] = [];
  private barrels: THREE.Mesh[] = [];
  private flags: THREE.Mesh[] = [];
  private smoke: THREE.Mesh[] = [];
  private windStreaks: THREE.Mesh[] = [];
  private ingressPts: THREE.Mesh[] = [];
  private foamRing: THREE.Mesh;
  private pontoons: THREE.Group[] = [];
  private salvageCables: Strand[] = [];
  private rescueBoats: THREE.Group[] = [];
  private museum = new THREE.Group();
  private diagram = new THREE.Group();
  private diagramParts: Record<string, THREE.Group> = {};
  private label69: THREE.Mesh; private label32: THREE.Mesh; private labelYears: THREE.Mesh;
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
    M.stone = lam("vasaStone", () => ({ map: rep(stoneHD("vasaStoneTex", ["#b3a88f", "#a79d8d", "#c2b6a0", "#968b76"], "#6f675c"), 1, 1) }));
    M.planks = lam("vasaPlanks", () => ({ map: rep(planksHD(), 2, 2) }));
    M.sageGround = lam("vasaSage", () => ({ map: rep(speckle("vasaSageTex", "#93a97c", ["#7d9668", "#a9ba92", "#c2b280"]), 40, 40) }));
    M.sand = lam("vasaSand", () => ({ map: rep(speckle("vasaSandTex", PAL.sand, ["#c9ae7c", "#e8d7ae", "#b89a68"]), 24, 24) }));
    M.sage = lam("vasaSageSolid", () => ({ color: PAL.sage }));
    M.sageDark = lam("vasaSageDark", () => ({ color: PAL.sageDark }));
    M.sagePale = lam("vasaSagePale", () => ({ color: PAL.sagePale }));
    M.trunk = lam("vasaTrunk", () => ({ color: PAL.trunk }));
    M.slate = lam("vasaSlate", () => ({ color: PAL.slate }));
    M.cream = lam("vasaCream", () => ({ color: PAL.cream }));
    M.hull = lam("vasaHull", () => ({ color: PAL.hull }));
    M.hullDark = lam("vasaHullDark", () => ({ color: PAL.hullDark }));
    M.stripe = lam("vasaStripe", () => ({ color: PAL.stripe }));
    M.gold = lam("vasaGold", () => ({ color: PAL.gold }));
    M.glass = lam("vasaGlass", () => ({ color: "#3e4f5c" }));
    M.sail = lam("vasaSail", () => ({ color: PAL.sail, side: THREE.DoubleSide }));
    M.rope = lam("vasaRope", () => ({ color: "#4a4238" }));
    M.foam = lam("vasaFoam", () => ({ color: "#f2ede0", transparent: true, opacity: 0.8 }));
    M.smoke = lam("vasaSmoke", () => ({ color: "#e8e2d4", transparent: true, opacity: 0.75 }));
    M.waterDrop = lam("vasaDrop", () => ({ color: "#7fb2d9", transparent: true, opacity: 0.9 }));
    M.wind = lam("vasaWind", () => ({ color: "#ffffff", transparent: true, opacity: 0.55 }));
    M.stern = lam("vasaSternMat", () => ({ map: sternTex() }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.bronze = twoTone(new THREE.MeshPhongMaterial({ color: PAL.bronze, specular: "#c9a959", shininess: 55 }), 0.15);

    this.buildHarbour(M);
    R.add(this.harbour);
    // ---- water (panama shader) ----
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
    waterM.customProgramCacheKey = () => "vasaWater1";
    const water = new THREE.Mesh(quadUp(-260, 17, 0, -260, 260, 1, 1), waterM);
    water.receiveShadow = true; water.name = "water"; this.harbour.add(water);
    // seabed mud shelf (visible at the edges of the sinking beat)
    const mud = new THREE.Mesh(quadUp(-120, 17, -17.8, -160, 160, 20, 20),
      lam("vasaMud", () => ({ map: rep(speckle("vasaMudTex", "#6b5f4c", ["#574c3c", "#7d6f58"]), 20, 20) })));
    this.harbour.add(mud);

    this.buildShip(M);
    R.add(this.ship);
    // salute smoke puffs (port side), wind streaks, ingress stream, foam
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), M.smoke);
      s.visible = false; this.smoke.push(s); R.add(s);
    }
    for (let i = 0; i < 22; i++) {
      const w = meshBox(M.wind, 7, 0.16, 0.16, 0, 0, 0);
      w.castShadow = false; w.visible = false; this.windStreaks.push(w); R.add(w);
    }
    for (let i = 0; i < 30; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), M.waterDrop);
      d.visible = false; this.ingressPts.push(d); R.add(d);
    }
    this.foamRing = new THREE.Mesh(new THREE.RingGeometry(9, 12.5, 40), M.foam);
    this.foamRing.rotation.x = -Math.PI / 2; this.foamRing.scale.set(1, 2.6, 1);
    R.add(this.foamRing);
    // salvage pontoons + lift cables
    for (const sx of [-15, 15]) {
      const pg = new THREE.Group();
      for (const pz of [-14, 0, 14]) {
        const tank = cyl(M.rust ?? M.stripe, 2.6, 2.6, 11, 0, 0, pz, 14);
        tank.rotation.x = Math.PI / 2; pg.add(tank);
      }
      pg.add(meshBox(M.iron, 1.2, 1.2, 40, 0, 2.6, 0));
      pg.position.set(sx, -1, -30); pg.visible = false;
      this.pontoons.push(pg); R.add(pg);
      const c = new Strand(12, 0.12, 0.12, M.iron, 2);
      c.mesh.visible = false; this.salvageCables.push(c); R.add(c.mesh);
    }
    // rescue boats (crew anchors in cast.ts follow the same formula)
    for (let i = 0; i < 4; i++) {
      const rb = this.buildSmallBoat(M, 0.85);
      this.rescueBoats.push(rb); R.add(rb);
    }
    // floating labels
    const mkLabel = (tex: THREE.Texture) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.layers.set(NOINK); m.visible = false; R.add(m); return m;
    };
    this.label69 = mkLabel(labelTex("vasa69", "69 M", "50 M TALL"));
    this.label32 = mkLabel(labelTex("vasa32", "32 M", "BELOW"));
    this.labelYears = mkLabel(labelTex("vasaYears", "1628", "→ 1961"));
    this.buildMuseum(M);
    this.museum.visible = false;
    R.add(this.museum);
    this.buildDiagram(M);
    this.diagram.visible = false;
    R.add(this.diagram);
  }

  /** quay, town, shipyard, scaffold, far shore hills/trees, small boats */
  private buildHarbour(M: Mats) {
    const b = new Batch(), H = this.harbour;
    // quay slab (top y=3.2) + stone edge down to the water
    box(b, M.stone, 17, -2, -150, 78, 3.2, 150, 6);
    box(b, M.sand, 78, -2, -200, 240, 2.2, 200, 8);
    // bollards, crates, barrels along the quay edge
    for (let z = -70; z <= 80; z += 12) {
      const bol = cyl(M.iron, 0.42, 0.55, 1.3, 19, 3.85, z, 10); H.add(bol);
    }
    for (let i = 0; i < 26; i++) {
      const x = 30 + hh(i, 1) * 22, z = -80 + hh(i, 2) * 170;
      if (Math.abs(z - 16) < 9 && x < 34) continue; // keep king dais clear
      if (i % 3) box(b, M.planks, x, 3.2, z, x + 2.2, 5.4, z + 2.2, 1);
      else H.add(cyl(M.trunk, 0.95, 0.8, 2.1, x, 4.25, z, 12));
    }
    // king's dais + map table (shot 2)
    box(b, M.planks, 20, 3.2, 10, 29, 3.7, 22, 1);
    box(b, M.trunk, 21.5, 3.7, 17.5, 26.5, 4.6, 20.5);
    box(b, M.cream, 21.7, 4.6, 17.7, 26.3, 4.78, 20.3); // the map
    // shipyard keel timbers beside the dais
    for (let i = 0; i < 7; i++) box(b, M.trunk, 31 + i * 0.4, 3.2, -2 + i * 3.2, 37 - i * 0.4, 4.1, 0.4 + i * 3.2);
    box(b, M.hullDark, 33.4, 4.1, -4, 34.6, 5.2, 20); // keel beam
    // painter scaffold by the stern (ship at quay: stern z≈39)
    for (const sx of [9.2, 11.8]) for (const sz of [34, 42])
      box(b, M.trunk, sx - 0.16, -1, sz - 0.16, sx + 0.16, 11.5, sz + 0.16);
    box(b, M.planks, 8.8, 7.3, 33.4, 12.2, 7.55, 42.6, 1);
    box(b, M.planks, 8.8, 3.9, 33.4, 12.2, 4.15, 42.6, 1);
    // town: gabled houses behind the quay + church tower
    const wallCols = ["#e3d5b8", "#d9c49a", "#cbb59a", "#e8ddc8", "#d5bfa5"];
    for (let i = 0; i < 34; i++) {
      const x = 52 + (i % 3) * 17 + hh(i, 3) * 5, z = -130 + Math.floor(i / 3) * 24 + hh(i, 4) * 8;
      const w = 11 + hh(i, 5) * 5, h = 9 + hh(i, 6) * 8, d = 12 + hh(i, 7) * 5;
      const wall = lam(`vasaWall${i % 5}`, () => ({ color: wallCols[i % 5] }));
      box(b, wall, x, 2.2, z, x + w, 2.2 + h, z + d, 2);
      const roof = new THREE.ConeGeometry(Math.max(w, d) * 0.72, 4.5 + hh(i, 8) * 2.5, 4);
      b.add(roof, i % 3 ? M.stripe : M.slate,
        new THREE.Matrix4().compose(V(x + w / 2, 2.2 + h + 2.4, z + d / 2),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), V(1, 1, 1)));
      box(b, M.glass, x - 0.15, 2.2 + h * 0.45, z + d * 0.3, x + 0.15, 2.2 + h * 0.75, z + d * 0.7);
    }
    box(b, M.cream, 66, 2.2, -58, 74, 30, -50, 2); // church tower
    const spire = new THREE.ConeGeometry(6.4, 13, 4);
    b.add(spire, M.slate, new THREE.Matrix4().compose(V(70, 36.5, -54),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), V(1, 1, 1)));
    // far shore: sage hills + round trees across the water
    for (let i = 0; i < 11; i++) {
      const x = -150 - hh(i, 1) * 90, z = -220 + hh(i, 2) * 440, r = 48 + hh(i, 3) * 60;
      b.add(new THREE.SphereGeometry(r, 18, 12), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.6, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    for (let i = 0; i < 70; i++) {
      const x = 84 + hh(i, 4) * 90, z = -190 + hh(i, 5) * 380;
      const h = 6 + hh(i, 6) * 5, r = 2.4 + hh(i, 7) * 2;
      b.add(new THREE.CylinderGeometry(0.24, 0.36, h * 0.55, 8), M.trunk,
        new THREE.Matrix4().makeTranslation(x, 2.2 + h * 0.27, z));
      const mats = [M.sage, M.sageDark, M.sagePale];
      for (let k = 0; k < 3; k++)
        b.add(new THREE.SphereGeometry(r * (1 - k * 0.22), 12, 10), mats[(i + k) % 3],
          new THREE.Matrix4().compose(V(x + (hh(i, 8 + k) - 0.5) * r, 2.2 + h * 0.55 + k * r * 0.62, z + (hh(i, 11 + k) - 0.5) * r),
            new THREE.Quaternion(), V(1, 0.82, 1)));
    }
    b.build(H);
    // moored small boats
    for (const [bx, bz, yaw] of [[-26, 52, 0.4], [10, 68, -0.3], [-34, -58, 0.2], [-20, 96, 0.1]] as const) {
      const sb = this.buildSmallBoat(M, 1);
      sb.position.set(bx, 0.2, bz); sb.rotation.y = yaw;
      H.add(sb);
    }
  }

  private buildSmallBoat(M: Mats, sc: number) {
    const g = new THREE.Group();
    g.add(meshBox(M.hull, 3.6, 1.5, 8.5, 0, 0.55, 0.8));
    const bow = new Batch();
    for (const s of [-1, 1])
      bow.add(quad(V(s * 1.8, -0.2, -3.4), V(s * 0.3, -0.2, -6.2), V(s * 0.3, 1.3, -6.2), V(s * 1.8, 1.3, -3.4), 1, 1), M.hull);
    bow.build(g);
    g.add(meshBox(M.planks, 3.2, 0.25, 8, 0, 1.35, 0.8));
    g.add(meshBox(M.cream, 2.4, 1.3, 3, 0, 2.1, 2.2));
    g.add(cyl(M.trunk, 0.09, 0.12, 5.5, 0, 3.6, -1.6, 8));
    g.scale.setScalar(sc);
    return g;
  }

  /** the warship. Origin at waterline centre, bow -z, stern +z.
   *  Hull y -5..8, sterncastle to 15.5, main mast top ~42. */
  private buildShip(M: Mats) {
    const g = this.ship;
    // main hull + tapered bow + underwater body (narrow: the story's flaw)
    g.add(meshBox(M.hull, 13, 9, 46, 0, 3.5, 4)); // y -1..8, z -19..27
    g.add(meshBox(M.hullDark, 9.5, 4.5, 40, 0, -3.2, 4)); // submerged, slimmer
    const bow = new Batch();
    for (const s of [-1, 1]) {
      bow.add(quad(V(s * 6.5, -1, -19), V(s * 1.2, -1, -31), V(s * 1.2, 8, -31), V(s * 6.5, 8, -19), 2, 2), M.hull);
      bow.add(quad(V(s * 4.75, -5.4, -16), V(s * 0.8, -5.4, -27), V(s * 0.8, -1, -27), V(s * 4.75, -1, -16), 2, 1), M.hullDark);
      bow.add(tri(V(s * 6.5, 8, -19), V(s * 1.2, 8, -31), V(0, 8, -19)), M.planks);
    }
    bow.build(g);
    // gun-deck stripes + wales
    for (const s of [-1, 1]) {
      g.add(meshBox(M.stripe, 0.35, 1.5, 45, s * 6.55, 6.1, 4));
      g.add(meshBox(M.stripe, 0.35, 1.5, 45, s * 6.55, 2.1, 4));
      g.add(meshBox(M.gold, 0.3, 0.45, 45, s * 6.55, 7.6, 4));
      g.add(meshBox(M.hullDark, 0.4, 0.7, 45, s * 6.5, 0.4, 4));
    }
    // deck + bulwarks + forecastle + sterncastle tiers
    g.add(meshBox(M.planks, 12.4, 0.4, 58, 0, 8.2, -1));
    for (const s of [-1, 1]) g.add(meshBox(M.hull, 0.5, 1.7, 50, s * 6.1, 9.2, 1));
    g.add(meshBox(M.hull, 11, 2.6, 13, 0, 9.6, -22)); // forecastle
    g.add(meshBox(M.hull, 12, 3.4, 15, 0, 9.9, 20)); // sterncastle lower
    g.add(meshBox(M.hull, 10.5, 3.2, 11, 0, 13.2, 22)); // sterncastle upper
    g.add(meshBox(M.planks, 11.4, 0.35, 12, 0, 15.0, 21.5));
    // carved stern panel + gallery windows + gold figures
    const stern = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 10.5), M.stern);
    stern.position.set(0, 8.6, 27.65); stern.castShadow = true; g.add(stern);
    for (let i = 0; i < 7; i++) {
      const fig = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.9, 4, 8), i % 2 ? M.gold : M.stripe);
      fig.position.set(-5 + i * 1.7, 14.6, 27.4); fig.castShadow = true; g.add(fig);
    }
    // gunports: two decks, both sides, hinged lids + bronze barrels
    for (const s of [-1, 1]) for (const gy of [2.1, 6.1]) for (let i = 0; i < 11; i++) {
      const z = -17 + i * 4.2;
      g.add(meshBox(M.hullDark, 0.3, 1.7, 1.7, s * 6.6, gy, z)); // dark port
      const pivot = new THREE.Group();
      pivot.position.set(s * 6.75, gy + 0.85, z);
      const lid = meshBox(M.stripe, 0.22, 1.7, 1.7, 0, -0.85, 0);
      pivot.add(lid); g.add(pivot);
      this.lids.push({ pivot, side: s });
      const barrel = cyl(M.bronze, 0.3, 0.38, 3.4, s * 6.4, gy, z, 10);
      barrel.rotation.z = Math.PI / 2;
      g.add(barrel); this.barrels.push(barrel);
    }
    // bowsprit + figurehead
    const sprit = cyl(M.trunk, 0.22, 0.34, 17, 0, 11.5, -36, 10);
    sprit.rotation.x = Math.PI / 2 - 0.42; g.add(sprit);
    const figHead = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 10), M.gold);
    figHead.rotation.x = -Math.PI / 2.4; figHead.position.set(0, 7.6, -31.5); figHead.castShadow = true; g.add(figHead);
    // masts, yards, sails (4 raised story sails + furled extras), flags, rigging
    const masts: { z: number; top: number; sails: [number, number][] }[] = [
      { z: -15, top: 34, sails: [[24, 15], [30.5, 11]] }, // fore: 2 sails
      { z: 2, top: 42, sails: [[30, 17], [37.5, 13]] }, // main: 2 sails (four raised total)
      { z: 18, top: 30, sails: [[24.5, 10]] }, // mizzen: furled-looking lateen-ish square
    ];
    const rigPts: [V3, V3][] = [];
    for (const m of masts) {
      g.add(cyl(M.trunk, 0.32, 0.55, m.top - 6, 0, (m.top + 8) / 2, m.z, 10));
      const nest = cyl(M.hullDark, 1.5, 1.1, 0.7, 0, m.top - 9, m.z, 12); g.add(nest);
      for (const [yardY, w] of m.sails) {
        const yard = cyl(M.trunk, 0.16, 0.16, w + 2, 0, yardY + 3.4, m.z, 8);
        yard.rotation.z = Math.PI / 2; g.add(yard);
        // sail cloth with a belly curve, origin at the yard, hangs down
        const geo = new THREE.PlaneGeometry(w, 6.8, 10, 6);
        const pos = geo.attributes.position;
        for (let vi = 0; vi < pos.count; vi++) {
          const x = pos.getX(vi), y = pos.getY(vi);
          pos.setZ(vi, -1.5 * (1 - (x / (w / 2)) ** 2) * (1 - ((y + 3.4) / 6.8) ** 2));
        }
        geo.computeVertexNormals();
        const sail = new THREE.Mesh(geo, M.sail);
        sail.position.set(0, yardY + 3.4, m.z - 0.4);
        sail.castShadow = true; sail.receiveShadow = true;
        g.add(sail);
        const roll = cyl(M.sail, 0.42, 0.42, w, 0, yardY + 3.1, m.z - 0.4, 10);
        roll.rotation.z = Math.PI / 2; g.add(roll);
        this.sails.push({ mesh: sail, roll, h: 6.8, topY: yardY + 3.4 });
        rigPts.push([[0, m.top, m.z], [-w / 2, yardY + 3.4, m.z]], [[0, m.top, m.z], [w / 2, yardY + 3.4, m.z]]);
      }
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.7, 8, 2),
        lam("vasaFlag", () => ({ color: "#5a7186", side: THREE.DoubleSide })));
      flag.position.set(2.4, m.top + 0.6, m.z); flag.castShadow = true;
      g.add(flag); this.flags.push(flag);
      rigPts.push([[0, m.top, m.z], [0, 14.5, -42]], [[0, m.top, m.z], [0, 15.5, 27]],
        [[0, m.top - 4, m.z], [-6.2, 9.5, m.z + 5]], [[0, m.top - 4, m.z], [6.2, 9.5, m.z + 5]],
        [[0, m.top - 4, m.z], [-6.2, 9.5, m.z - 5]], [[0, m.top - 4, m.z], [6.2, 9.5, m.z - 5]]);
    }
    for (const [a, b2] of rigPts) {
      const strand = new Strand(2, 0.07, 0.07, M.rope, 1, false);
      strand.set([V(...a), V(...b2)]);
      g.add(strand.mesh);
    }
    // deck details: hatch grates, capstan, ship's boat, lanterns
    for (const hz of [-8, 6, 13]) g.add(meshBox(M.hullDark, 4.5, 0.5, 4.5, 0, 8.6, hz));
    g.add(cyl(M.trunk, 1.1, 1.4, 1.8, 0, 9.3, -2, 12));
    const boat = this.buildSmallBoat(M, 0.8);
    boat.position.set(0, 9.2, 10); boat.rotation.y = 0.06; g.add(boat);
    for (const s of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.7) }));
      lamp.position.set(s * 4.6, 16.2, 27.2); lamp.layers.set(NOINK); g.add(lamp);
    }
  }

  /** museum hall: the ship upright on supports, visitors below (shot 20) */
  private buildMuseum(M: Mats) {
    const b = new Batch(), H = this.museum;
    box(b, M.stone, -46, 0, -58, 46, 2.5, 58, 8); // hall floor
    box(b, M.cream, -46, 2.5, 52, 46, 50, 56, 4); // back wall
    box(b, M.cream, -46, 2.5, -58, -42, 50, 58, 4);
    box(b, M.cream, 42, 2.5, -58, 46, 50, 58, 4);
    for (let z = -48; z <= 48; z += 16) box(b, M.trunk, -44, 47, z - 0.7, 44, 48.6, z + 0.7); // roof beams
    for (let z = -40; z <= 40; z += 16) { // tall glowing windows
      const win = new THREE.Mesh(new THREE.PlaneGeometry(9, 30),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.35, 1.05) }));
      win.position.set(-41.8, 26, z); win.rotation.y = Math.PI / 2; win.layers.set(NOINK); H.add(win);
      const win2 = win.clone(); win2.position.x = 41.8; win2.rotation.y = -Math.PI / 2; H.add(win2);
    }
    // hull support cradle + walkway
    for (let z = -24; z <= 24; z += 8) for (const s of [-1, 1]) {
      const leg = meshBox(M.iron, 0.7, 8.5, 0.7, s * 5.4, 6.4, z);
      leg.rotation.z = s * 0.32; H.add(leg);
    }
    box(b, M.planks, 10, 2.5, -34, 15, 3.1, 34, 2);
    box(b, M.planks, -15, 2.5, -34, -10, 3.1, 34, 2);
    b.build(H);
  }

  /** diagram panels at DIAGRAM_C: cannons (5), x-ray (7), underwater (8), interior (17) */
  private buildDiagram(M: Mats) {
    this.diagram.position.set(...DIAGRAM_C);
    const panel = (name: string) => {
      const g = new THREE.Group();
      g.add(meshBox(M.cream, 34, 24, 3, 0, 0, 3));
      this.diagramParts[name] = g; this.diagram.add(g);
      return g;
    };
    const lakeM = lam("vasaLake", () => ({ color: "#5e8288" }));
    const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.6) });
    // mini hull profile shared by panels: tall topsides, slim underwater body
    const miniHull = (g: THREE.Group, xray = false) => {
      const hullM = xray ? lam("vasaGhost", () => ({ color: "#a9ba92", transparent: true, opacity: 0.5 })) : M.hull;
      g.add(meshBox(hullM, 24, 7.5, 1, 0, 2.2, 0.6));
      g.add(meshBox(hullM, 17, 3.6, 1, 0, -3.4, 0.6));
      g.add(meshBox(M.hull, 7, 4.4, 1, 8.5, 6.4, 0.6)); // sterncastle
      g.add(cyl(M.trunk, 0.22, 0.34, 13, -2, 12, 0.6, 8));
      g.add(cyl(M.trunk, 0.2, 0.3, 10, 6, 10.5, 0.6, 8));
    };
    { // 5: two gun decks, 64 cannons glow one by one
      const g = panel("cannons");
      miniHull(g);
      for (const gy of [0.6, 3.9]) {
        g.add(meshBox(M.stripe, 24, 1.1, 0.7, 0, gy, 0.2));
        for (let i = 0; i < 11; i++) {
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), M.bronze);
          dot.name = `cannon${gy > 2 ? i + 11 : i}`;
          dot.position.set(-10.5 + i * 2.1, gy, -0.4);
          g.add(dot);
        }
      }
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5),
        new THREE.MeshBasicMaterial({ map: labelTex("vasa64", "64", "CANNONS"), transparent: true, depthWrite: false }));
      lab.position.set(0, -8.6, -0.6); lab.layers.set(NOINK); g.add(lab);
      void glowM;
    }
    { // 7: top-heavy x-ray: weight high, CG dot blinking above the waterline
      const g = panel("xray");
      miniHull(g, true);
      g.add(meshBox(lakeM, 30, 0.5, 0.8, 0, -1.6, 0.2)); // waterline
      for (let i = 0; i < 8; i++) // cannon/deck weight blocks up high
        g.add(meshBox(M.bronze, 2.2, 1.6, 0.8, -9 + i * 2.6, 4.6 + (i % 2) * 1.8, 0.1));
      g.add(meshBox(M.slate, 9, 1.5, 0.8, 0, -4.6, 0.1)); // small ballast
      const cg = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 12), glowM);
      cg.name = "cgDot"; cg.position.set(1, 5.6, -0.8); cg.layers.set(NOINK); g.add(cg);
      const arrow = new THREE.Group(); arrow.name = "tipArrow";
      arrow.add(meshBox(M.stripe, 7, 0.9, 0.7, 0, 0, 0));
      const head = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.8, 12), M.stripe);
      head.rotation.z = Math.PI / 2; head.position.x = -4.8; arrow.add(head);
      arrow.position.set(-6, 8.8, -0.4); g.add(arrow);
    }
    { // 8: too little hull below: slim submerged body, small ballast, roll
      const g = panel("under");
      g.add(meshBox(lakeM, 30, 8.5, 0.8, 0, -5.6, 1.4)); // sea block
      miniHull(g);
      g.add(meshBox(M.slate, 8, 1.4, 0.8, 0, -4.7, 0.1));
      for (let i = 0; i < 7; i++) { // bubbles / current marks
        const bub = new THREE.Mesh(new THREE.SphereGeometry(0.4 + hh(i, 2) * 0.35, 10, 8), M.foam);
        bub.name = `bub${i}`;
        bub.position.set(-12 + i * 4, -8 + hh(i, 3) * 4, -0.2);
        g.add(bub);
      }
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(15, 7.5),
        new THREE.MeshBasicMaterial({ map: labelTex("vasaBallast", "120 T", "BALLAST"), transparent: true, depthWrite: false }));
      lab.position.set(0, 9.4, -0.6); lab.layers.set(NOINK); g.add(lab);
    }
    { // 17: interior flooding: lower deck fills through the gunports
      const g = panel("interior");
      miniHull(g, true);
      g.add(meshBox(lakeM, 30, 0.5, 0.8, 0, -1.6, 0.2));
      const floodWater = meshBox(lakeM, 22, 5, 0.7, 0, -3.6, 0.1);
      floodWater.name = "floodWater"; g.add(floodWater);
      for (const gy of [0.6, 3.9]) for (let i = 0; i < 6; i++)
        g.add(meshBox(M.hullDark, 1.5, 1.5, 0.7, -10 + i * 4, gy, 0.1));
      const stream = new THREE.Group(); stream.name = "inStream";
      for (let i = 0; i < 9; i++) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), M.waterDrop);
        d.position.set(-14 + i * 1.5, 0.6 - i * 0.22, -0.5);
        stream.add(d);
      }
      g.add(stream);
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
    const t = f / FPS, s = SHOTS[id - 1], st = vasaState(id, t), tau = st.tau, L = LIGHTS[s.light];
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

    this.poseShip(id, t, st);
    // labels face camera
    this.label69.visible = id === 4;
    if (this.label69.visible) { this.label69.position.set(15, 22, st.shipZ); this.label69.lookAt(cam.position); }
    this.label32.visible = id === 18;
    if (this.label32.visible) { this.label32.position.set(16, 9, st.shipZ + 6); this.label32.lookAt(cam.position); }
    this.labelYears.visible = id === 19;
    if (this.labelYears.visible) { this.labelYears.position.set(18, 20, st.shipZ); this.labelYears.lookAt(cam.position); }
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const crowd: V3[] = [];
    for (let i = 0; i < 9; i++) crowd.push([21.5 + (i % 3) * 2.6, 3.2, -26 + i * 8.5]);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      king: kingPos(), admiral: admiralPos(), captain: captainPos(tau),
      painter: [10.5, 7.55, 37], crowd, heroScale: 1.6,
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

  private poseShip(id: number, t: number, st: VasaState) {
    const tau = st.tau, dia = diagramShot(id);
    this.diagram.visible = dia;
    if (dia) {
      this.diagramParts.cannons.visible = id === 5;
      this.diagramParts.xray.visible = id === 7;
      this.diagramParts.under.visible = id === 8;
      this.diagramParts.interior.visible = id === 17;
      if (id === 5) for (let i = 0; i < 22; i++) {
        const dot = this.diagramParts.cannons.getObjectByName(`cannon${i}`) as THREE.Mesh;
        const lit = (tau - 12) / 3 * 22 > i;
        dot.scale.setScalar(lit ? 1.35 + 0.15 * Math.sin(t * 8 + i) : 0.8);
      }
      if (id === 7) {
        const cg = this.diagramParts.xray.getObjectByName("cgDot")!;
        cg.scale.setScalar(1 + 0.35 * Math.sin(t * 7));
        this.diagramParts.xray.getObjectByName("tipArrow")!.position.x = -6 - Math.sin(t * 2.4) * 1.2;
        this.diagramParts.xray.rotation.z = 0.05 * Math.sin(t * 1.6);
      }
      if (id === 8) {
        this.diagramParts.under.rotation.z = 0.07 * Math.sin(t * 1.9);
        for (let i = 0; i < 7; i++) {
          const bub = this.diagramParts.under.getObjectByName(`bub${i}`)!;
          bub.position.y = -8 + ((t * 0.7 + hh(i, 3) * 4) % 4.5);
        }
      }
      if (id === 17) {
        const fw = this.diagramParts.interior.getObjectByName("floodWater")!;
        fw.position.y = -3.6 + st.flood * 3.4;
        fw.scale.y = 0.35 + st.flood * 0.85;
        this.diagramParts.interior.rotation.z = 0.10 * st.flood + 0.02 * Math.sin(t * 2);
        const stream = this.diagramParts.interior.getObjectByName("inStream")!;
        stream.visible = st.ingress > 0.05;
        stream.position.x = Math.sin(t * 9) * 0.5;
      }
    }
    const inMuseum = st.museum > 0;
    this.museum.visible = inMuseum;
    this.harbour.visible = !dia && !inMuseum;
    this.ship.visible = !dia;
    // ship pose: heel is the story; bob only while afloat and upright-ish
    const afloat = st.shipY > -1 && tau < 45;
    this.ship.position.set(0, st.shipY + (afloat ? 0.09 * Math.sin(t * 1.4) : 0), st.shipZ);
    this.ship.rotation.set(
      (afloat ? 0.008 * Math.sin(t * 1.1) : 0) + (tau > 45 && tau < 57 ? 0.05 * st.flood : 0),
      0, st.heel);
    // sails open/furl + flutter; furled rolls show when closed
    for (const s of this.sails) {
      const open = st.sails;
      s.mesh.visible = open > 0.06;
      s.mesh.scale.y = Math.max(0.06, open);
      s.mesh.position.y = s.topY - (s.h / 2) * Math.max(0.06, open);
      s.mesh.rotation.y = 0.05 * Math.sin(t * 2.2 + s.topY) * (0.4 + st.gust);
      s.roll.visible = open < 0.92;
      s.roll.scale.set(1, 1, 1);
    }
    // gunport lids swing up, barrels run out
    for (const l of this.lids) l.pivot.rotation.z = -l.side * st.gunports * 1.85;
    this.barrels.forEach((barrel, i) => {
      const side = i < 22 ? -1 : 1;
      barrel.position.x = side * (5.6 + st.gunports * 1.5);
    });
    for (const flag of this.flags) {
      flag.rotation.y = 0.35 * Math.sin(t * (5 + st.gust * 7) + flag.position.z);
      flag.scale.x = 0.75 + 0.45 * Math.max(st.gust, 0.35);
    }
    // salute smoke from the port gunports
    this.smoke.forEach((puff, i) => {
      const on = st.salute > 0.03 && !dia;
      puff.visible = on;
      if (!on) return;
      const age = Math.min(1, Math.max(0, (tau - 33.7 - i * 0.06) / 1.8));
      puff.position.set(-9 - age * 13, 3 + (i % 2) * 4 + age * 3.5, st.shipZ - 16 + (i % 7) * 4.6);
      puff.scale.setScalar((0.8 + age * 3.2) * st.salute);
    });
    // gust wind streaks streaming past the sails
    this.windStreaks.forEach((w, i) => {
      const on = st.gust > 0.05 && !dia;
      w.visible = on;
      if (!on) return;
      const u = (t * (0.55 + hh(i, 1) * 0.4) + hh(i, 2)) % 1;
      w.position.set(34 - u * 72, 12 + hh(i, 3) * 26, st.shipZ - 26 + hh(i, 4) * 52);
      w.scale.x = 0.6 + st.gust * 1.6;
    });
    // sea rushing into the lower port gunports
    this.ingressPts.forEach((d, i) => {
      const on = st.ingress > 0.04 && !dia;
      d.visible = on;
      if (!on) return;
      const u = (t * 1.5 + hh(i, 6)) % 1;
      const portZ = st.shipZ - 17 + (i % 11) * 4.2;
      d.position.set(-13 + u * 6.2, 1.6 - u * 0.8 + Math.sin(u * 9 + i) * 0.3, portZ);
      d.scale.setScalar(0.7 + st.ingress);
    });
    // foam ring churns as she heels / floods
    const churn = Math.min(1, Math.abs(st.heel) * 2.2 + st.ingress);
    this.foamRing.visible = !dia && !inMuseum && st.shipY > -16;
    this.foamRing.position.set(-Math.sin(st.heel) * 4, 0.18, st.shipZ);
    this.foamRing.scale.set(1 + churn * 0.25, 2.6 + churn * 0.5, 1);
    (this.foamRing.material as THREE.MeshLambertMaterial).opacity = 0.35 + churn * 0.5;
    // salvage pontoons rise with her, cables taut
    const salvaging = tau >= 54 && tau < 60 && !dia;
    this.pontoons.forEach((pg, i) => {
      pg.visible = salvaging;
      if (!salvaging) return;
      const sx = i ? 15 : -15;
      pg.position.set(sx, -2.5 + st.salvage * 3.2 + 0.2 * Math.sin(t * 1.6 + i * 2), st.shipZ);
      pg.rotation.z = 0.03 * Math.sin(t * 1.3 + i);
      const cable = this.salvageCables[i];
      cable.mesh.visible = true;
      const a = V(sx, pg.position.y + 3, st.shipZ);
      const b2 = V(sx * 0.42, st.shipY + 9, st.shipZ);
      cable.set(Array.from({ length: 12 }, (_, k) => {
        const u = k / 11, p = a.clone().lerp(b2, u);
        p.y -= (1 - st.salvage) * 1.4 * 4 * u * (1 - u);
        return p;
      }));
    });
    if (!salvaging) for (const c of this.salvageCables) c.mesh.visible = false;
    // rescue boats bobbing by the masts (crew in cast.ts, same formula)
    this.rescueBoats.forEach((rb, i) => {
      rb.visible = (id === 18 || id === 19) && !dia;
      if (!rb.visible) return;
      rb.position.set(-16 + i * 9 + Math.sin(t * 0.5 + i * 2) * 2,
        0.15 + 0.15 * Math.sin(t * 1.8 + i), st.shipZ + 18 - i * 7);
      rb.rotation.set(0.03 * Math.sin(t * 1.5 + i), 0.5 - i * 0.25, 0.04 * Math.sin(t * 1.7 + i));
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
