// Tank From Sky world: snowy Tula airfield, coded An-12 (4 propellers, rear
// ramp), BMD-1 on P-7 platform under multi-dome parachutes, cosmonaut-seat
// x-ray, snow-burst landing, rocket-brake variant. Fork pattern from
// ../panama/world.ts via ../boat/world.ts (sky/light rig, cast loop).
// Muted warm palette, sage/olive/khaki, no saturated green.
// update(id, f, camera, scene) is a pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, Strand, boxGeo, quad, V, lam, Kit } from "../bridge/build";
import { ctex, rep, stoneHD, cloudHD } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, SHOTS, camAt, skyState, zuevPos, alexPos, generalPos, searcherPos,
  jumperA, jumperB, SkyState, V3, ShotDef,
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
  snow: "#eef0ea", snowShade: "#d8dee2", sage: "#8aa578", sageDark: "#5f7355",
  olive: "#6b7256", oliveDark: "#565e46", khaki: "#b3a37e", cream: "#efe6d4",
  slate: "#5d6a72", steel: "#7d858c", rust: "#9a5f4a", trunk: "#7a6753",
  canopy: "#c9b98a", canopyAlt: "#a8a06e", red: "#a85f52", glass: "#3e4f5c",
};
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const speckle = (key: string, base: string, dots: string[]) => ctex(key, 512, 512, (g, r) => {
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = dots[Math.floor(r() * dots.length)];
    g.globalAlpha = 0.14 + r() * 0.28;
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
  private plane = new THREE.Group();
  private props: THREE.Group[] = [];
  private rampDoor!: THREE.Mesh;
  private veh = new THREE.Group();
  private hull!: THREE.Mesh;
  private hatchLid!: THREE.Mesh;
  private canopies: THREE.Group[] = [];
  private rigging: Strand[] = [];
  private seats = new THREE.Group();
  private redX = new THREE.Group();
  private snowBurst: THREE.Mesh[] = [];
  private windStreaks: THREE.Mesh[] = [];
  private flame!: THREE.Mesh;
  private clock = new THREE.Group();
  private clockHand!: THREE.Mesh;
  private label1973: THREE.Mesh; private label7t: THREE.Mesh;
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
    M.snow = lam("skySnow", () => ({ map: rep(speckle("skySnowTex", PAL.snow, [PAL.snowShade, "#ffffff", "#ccd6da"]), 46, 46) }));
    M.runway = lam("skyRunway", () => ({ map: rep(stoneHD("skyStone", ["#8d9296", "#7d8388", "#9aa0a2", "#6f767b"], "#565d61"), 1, 1) }));
    M.sage = lam("skySage", () => ({ color: PAL.sage }));
    M.sageDark = lam("skySageDark", () => ({ color: PAL.sageDark }));
    M.trunk = lam("skyTrunk", () => ({ color: PAL.trunk }));
    M.olive = lam("skyOlive", () => ({ color: PAL.olive }));
    M.oliveDark = lam("skyOliveDark", () => ({ color: PAL.oliveDark }));
    M.khaki = lam("skyKhaki", () => ({ color: PAL.khaki }));
    M.cream = lam("skyCream", () => ({ color: PAL.cream }));
    M.slate = lam("skySlate", () => ({ color: PAL.slate }));
    M.rust = lam("skyRust", () => ({ color: PAL.rust }));
    M.red = lam("skyRed", () => ({ color: PAL.red }));
    M.glass = lam("skyGlass", () => ({ color: PAL.glass }));
    M.canopy = lam("skyCanopy", () => ({ color: PAL.canopy, side: THREE.DoubleSide }));
    M.canopyAlt = lam("skyCanopyAlt", () => ({ color: PAL.canopyAlt, side: THREE.DoubleSide }));
    M.foam = lam("skyFoam", () => ({ color: "#f7f5ee", transparent: true, opacity: 0.9 }));
    M.glow = lam("skyGlow", () => ({ color: "#ffd98a", transparent: true, opacity: 0.55 }));
    M.flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.5, 0.45), transparent: true, opacity: 0.9 });
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#454b54", specular: "#8a8a8a", shininess: 50 }), 0.15);
    M.steel = twoTone(new THREE.MeshPhongMaterial({ color: PAL.steel, specular: "#b0b0b0", shininess: 45 }), 0.15);
    M.planeBody = twoTone(new THREE.MeshPhongMaterial({ color: "#8b927e", specular: "#9a9a9a", shininess: 35 }), 0.15);

    // ---- static scenery: snowfield, runway, hangar, tower, pines, hills ----
    const b = new Batch();
    b.add(quadUp(-260, 260, 0, -260, 260, 46, 46), M.snow);
    // runway along z, snow-cleared strip with centre dashes
    box(b, M.runway, -7, 0.02, -120, 7, 0.22, 120, 6);
    for (let z = -114; z < 118; z += 10) box(b, M.cream, -0.35, 0.24, z, 0.35, 0.3, z + 4.5);
    for (const sx of [-8.6, 8.6]) for (let z = -110; z < 115; z += 16)
      box(b, M.rust, sx - 0.3, 0, z - 0.3, sx + 0.3, 0.9, z + 0.3);
    // hangar + control tower + crates (airfield beats)
    box(b, M.khaki, 26, 0, 30, 52, 9, 58, 3);
    box(b, M.slate, 25, 9, 29, 53, 11, 59);
    box(b, M.glass, 27, 3, 29.6, 51, 7.6, 30.1);
    box(b, M.cream, -34, 0, 40, -28, 15, 46, 3);
    box(b, M.glass, -35, 15, 39, -27, 18.4, 47);
    box(b, M.slate, -35.6, 18.4, 38.4, -26.4, 19.4, 47.6);
    for (let i = 0; i < 14; i++)
      box(b, i % 3 ? M.khaki : M.olive, 18 + hh(i, 1) * 16, 0, 14 + hh(i, 2) * 30,
        20.4 + hh(i, 1) * 16, 1.8 + hh(i, 3), 16.4 + hh(i, 2) * 30);
    // drop-zone marker circle in the snow
    const ring = new THREE.Mesh(new THREE.RingGeometry(9, 10.2, 40), M.rust);
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.16, -6); ring.receiveShadow = true; R.add(ring);
    // soft hills + snow pines
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1, x = s * (130 + hh(i, 1) * 140), z = -210 + hh(i, 2) * 420, r = 48 + hh(i, 3) * 60;
      b.add(new THREE.SphereGeometry(r, 18, 12), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().compose(V(x, -r * 0.66, z), new THREE.Quaternion(), V(1, 0.5, 1)));
    }
    for (let i = 0; i < 120; i++) {
      const s = i % 2 ? 1 : -1;
      const x = s * (22 + hh(i, 4) * 110), z = -170 + hh(i, 5) * 340;
      if (Math.abs(x) < 58 && z > 24 && z < 64) continue; // hangar clearing
      const h = 6 + hh(i, 6) * 6, r = 2 + hh(i, 7) * 1.8;
      box(b, M.trunk, x - 0.28, 0, z - 0.28, x + 0.28, h * 0.32, z + 0.28);
      b.add(new THREE.ConeGeometry(r, h, 10), i % 3 ? M.sageDark : M.sage,
        new THREE.Matrix4().makeTranslation(x, h * 0.32 + h / 2, z));
      b.add(new THREE.ConeGeometry(r * 0.55, h * 0.4, 10), M.foam,
        new THREE.Matrix4().makeTranslation(x, h * 0.32 + h * 0.82, z));
    }
    b.build(R);

    // ---- An-12: fuselage, high wing, 4 propellers, tail, rear ramp ----
    {
      const P = this.plane;
      const fus = new THREE.Mesh(new THREE.CapsuleGeometry(2.6, 17, 6, 14), M.planeBody);
      fus.rotation.x = Math.PI / 2; fus.castShadow = true; P.add(fus);
      P.add(meshBox(M.planeBody, 30, 0.55, 4.6, 0, 2.5, -1)); // wing
      P.add(meshBox(M.planeBody, 11, 0.45, 3, 0, 3.4, 10.6)); // tailplane
      P.add(meshBox(M.oliveDark, 0.45, 4.6, 3.4, 0, 4.6, 10.8)); // fin
      P.add(meshBox(M.glass, 3.4, 1.3, 1.6, 0, 1.1, -10.6)); // cockpit glass
      for (let i = 0; i < 6; i++) for (const sx of [-2.62, 2.62])
        P.add(meshBox(M.glass, 0.12, 0.8, 0.9, sx, 0.9, -7 + i * 2.4));
      for (const px of [-10.5, -5.2, 5.2, 10.5]) {
        P.add(meshBox(M.oliveDark, 1.5, 1.5, 4.6, px, 1.9, -2.6)); // nacelle
        const prop = new THREE.Group();
        for (let k = 0; k < 4; k++) {
          const blade = meshBox(M.iron, 0.42, 3.6, 0.14, 0, 1.7, 0);
          const holder = new THREE.Group(); holder.rotation.z = (k * Math.PI) / 2;
          holder.add(blade); prop.add(holder);
        }
        const hub = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), M.rust);
        prop.add(hub);
        prop.position.set(px, 1.9, -5.1);
        this.props.push(prop); P.add(prop);
      }
      // rear ramp door hinged at the back, opens downward
      this.rampDoor = meshBox(M.oliveDark, 4.4, 0.35, 5.4, 0, -1.4, 12.4);
      P.add(this.rampDoor);
      P.add(meshBox(M.iron, 1.1, 2.2, 1.1, -1.8, -3.2, -6)); // gear legs
      P.add(meshBox(M.iron, 1.1, 2.2, 1.1, 1.8, -3.2, -6));
      P.add(meshBox(M.iron, 1.1, 2.2, 1.1, -1.8, -3.2, 5));
      P.add(meshBox(M.iron, 1.1, 2.2, 1.1, 1.8, -3.2, 5));
      R.add(P);
    }

    // ---- BMD-1 on P-7 platform + multi-dome canopies + rigging ----
    {
      const G = this.veh;
      // platform
      G.add(meshBox(M.iron, 5.6, 0.4, 9.6, 0, -1.35, 0));
      for (const [sx, sz] of [[-2.6, -4.6], [2.6, -4.6], [-2.6, 4.6], [2.6, 4.6]] as const)
        G.add(meshBox(M.steel, 0.35, 1.1, 0.35, sx, -0.8, sz));
      // low hull, glacis nose (-z front), turret, barrel, tracks, wheels
      this.hull = meshBox(M.olive, 4.4, 1.7, 8.2, 0, 0, 0);
      G.add(this.hull);
      const nose = meshBox(M.oliveDark, 4.2, 1.3, 1.8, 0, -0.15, -4.7); nose.rotation.x = 0.5; G.add(nose);
      G.add(meshBox(M.oliveDark, 4.5, 0.35, 8.3, 0, 0.95, 0)); // deck
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.65, 1.05, 14), M.olive);
      turret.position.set(0, 1.6, -0.6); turret.castShadow = true; G.add(turret);
      const barrel = meshBox(M.iron, 0.34, 0.34, 4.6, 0, 1.85, -4.2); G.add(barrel);
      this.hatchLid = meshBox(M.oliveDark, 1.7, 0.22, 1.7, 0, 2.25, -0.6);
      G.add(this.hatchLid);
      for (const sx of [-2.45, 2.45]) {
        G.add(meshBox(M.iron, 0.85, 1.5, 8.6, sx, -0.35, 0)); // track band
        for (let i = 0; i < 5; i++) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.95, 14), M.steel);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(sx, -0.55, -3.4 + i * 1.7);
          wheel.castShadow = true; G.add(wheel);
        }
      }
      // cosmonaut seats x-ray (glowing, inside hull, revealed 18-33 s)
      for (const sx of [-0.95, 0.95]) {
        const seat = new THREE.Group();
        seat.add(meshBox(M.glow, 1.15, 0.35, 1.2, 0, -0.35, 0));
        const back = meshBox(M.glow, 1.15, 1.9, 0.35, 0, 0.55, 0.55); back.rotation.x = -0.35; seat.add(back);
        seat.position.set(sx, 0.15, 0.4);
        this.seats.add(seat);
      }
      this.seats.visible = false;
      G.add(this.seats);
      // red X for "no personal parachute" beat
      for (const rz of [0.7, -0.7]) {
        const bar = meshBox(M.red, 0.5, 4.6, 0.3, 0, 0, 0); bar.rotation.z = rz; this.redX.add(bar);
      }
      this.redX.position.set(3.4, 2.6, 1.5); this.redX.visible = false;
      G.add(this.redX);
      // rocket brake flame under platform
      this.flame = new THREE.Mesh(new THREE.ConeGeometry(1.7, 6.5, 14), M.flame);
      this.flame.rotation.x = Math.PI; this.flame.position.set(0, -5, 0);
      this.flame.visible = false;
      G.add(this.flame);
      R.add(G);
      // canopies: 4 domes in a row above, bloom by scale; rigging strands
      for (let i = 0; i < 4; i++) {
        const cg = new THREE.Group();
        const dome = new THREE.Mesh(new THREE.SphereGeometry(3.4, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
          i % 2 ? M.canopyAlt : M.canopy);
        dome.castShadow = true; cg.add(dome);
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.0, 0.8, 18, 1, true),
          i % 2 ? M.canopy : M.canopyAlt);
        skirt.position.y = -0.5; cg.add(skirt);
        cg.visible = false;
        this.canopies.push(cg); R.add(cg);
        const strand = new Strand(14, 0.09, 0.09, M.iron);
        strand.mesh.visible = false;
        this.rigging.push(strand); R.add(strand.mesh);
      }
    }

    // snow burst particles + wind streaks
    for (let i = 0; i < 42; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.32 + hh(i, 8) * 0.5, 8, 6), M.foam);
      p.visible = false; this.snowBurst.push(p); R.add(p);
    }
    for (let i = 0; i < 26; i++) {
      const s = meshBox(M.foam, 0.09, 3.4, 0.09, 0, 0, 0);
      s.visible = false; this.windStreaks.push(s); R.add(s);
    }
    // search clock prop (one hour searching beat)
    {
      const face = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.35, 24), M.cream);
      face.rotation.x = Math.PI / 2; this.clock.add(face);
      this.clockHand = meshBox(M.rust, 0.22, 1.8, 0.2, 0, 0.8, 0.35);
      const handPivot = new THREE.Group(); handPivot.add(this.clockHand);
      handPivot.name = "handPivot"; this.clock.add(handPivot);
      this.clock.position.set(-16, 4.6, -14);
      this.clock.visible = false;
      R.add(this.clock);
    }
    // labels
    const mkLabel = (tex: THREE.Texture) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.visible = false; R.add(m); return m;
    };
    this.label1973 = mkLabel(labelTex("sky1973", "1973", "TULA"));
    this.label7t = mkLabel(labelTex("sky7t", "7 TONS", "CREW INSIDE"));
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
    const t = f / FPS, s = SHOTS[id - 1], st = skyState(id, t), tau = st.tau, L = LIGHTS[s.light];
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

    this.pose(id, t, st);
    // labels face camera
    this.label1973.visible = id === 2;
    if (this.label1973.visible) { this.label1973.position.set(-14, 10, 34); this.label1973.lookAt(cam.position); }
    this.label7t.visible = id === 16;
    if (this.label7t.visible) { this.label7t.position.set(11, 7, st.veh[2]); this.label7t.lookAt(cam.position); }
    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      zuev: zuevPos(tau), alex: alexPos(tau), general: generalPos(),
      searcher: searcherPos(tau), jumperA: jumperA(tau), jumperB: jumperB(tau),
      groundCrew: [[14, 0.2, 24], [18, 0.2, 30]] as V3[],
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

  private pose(id: number, t: number, st: SkyState) {
    const tau = st.tau, v = st.veh;
    // plane: parked beats sit on gear, airborne beats pitch gently, props spin
    const airborne = st.planeY > 8;
    this.plane.position.set(0, st.planeY, st.planeZ);
    this.plane.rotation.set(airborne ? -0.04 + 0.015 * Math.sin(t * 1.4) : 0,
      0, airborne ? 0.02 * Math.sin(t * 0.9) : 0);
    this.plane.visible = !(tau >= 12 && tau < 24); // search/general/seats: focus on ground
    for (const p of this.props) p.rotation.z = t * (airborne || tau >= 24 ? 38 : 6);
    this.rampDoor.rotation.x = st.ramp * 0.85;
    this.rampDoor.position.y = -1.4 - st.ramp * 1.6;
    this.rampDoor.position.z = 12.4 + st.ramp * 1.8;

    // vehicle: sway under canopies, squash on slam, drive pitch at the end
    const sway = st.bloom * 0.045 * Math.sin(t * 1.7);
    const squash = 1 - st.slam * 0.16;
    this.veh.position.set(v[0], v[1], v[2]);
    this.veh.rotation.set(sway * 0.7 + (tau >= 54 && tau < 57 ? 0.02 * Math.sin(t * 9) : 0),
      0, sway + st.tear * 0.16 * Math.sin(t * 7));
    this.veh.scale.set(1 + st.slam * 0.05, squash, 1 + st.slam * 0.05);
    this.hatchLid.rotation.z = st.hatch * 1.9;
    this.hatchLid.position.x = -st.hatch * 1.1;
    this.seats.visible = st.xray > 0.05;
    (this.hull.material as THREE.Material).transparent = st.xray > 0.05;
    (this.hull.material as THREE.MeshLambertMaterial).opacity = 1 - st.xray * 0.55;
    this.redX.visible = tau >= 30 && tau < 33;
    this.flame.visible = st.rocket > 0.04;
    if (this.flame.visible) this.flame.scale.set(st.rocket, st.rocket * (1 + 0.15 * Math.sin(t * 40)), st.rocket);

    // canopies bloom one by one above the vehicle; fear beat tears dome 0
    this.canopies.forEach((cg, i) => {
      const local = Math.max(0, Math.min(1, st.bloom * 1.5 - i * 0.16));
      cg.visible = local > 0.03;
      if (!cg.visible) { this.rigging[i].mesh.visible = false; return; }
      const spread = (i - 1.5) * 5.6;
      const tearDip = i === 0 ? st.tear * 3.2 : 0;
      cg.position.set(v[0] + spread * local + 0.4 * Math.sin(t * 1.7 + i),
        v[1] + 6.5 + local * 3.4 - tearDip, v[2] + (i % 2 ? 1.6 : -1.6) * local);
      const sc = 0.25 + local * 0.95;
      cg.scale.set(sc * (i === 0 ? 1 - st.tear * 0.45 : 1), sc * (0.5 + local * 0.6), sc);
      cg.rotation.z = sway * 1.6 + (i === 0 ? st.tear * 0.7 : 0);
      cg.rotation.x = 0.05 * Math.sin(t * 1.3 + i * 2);
      // rigging: canopy rim -> platform corners, slight vibration
      const top = cg.position.clone(); top.y -= 0.6;
      const anchor = V(v[0] + (i % 2 ? 2.5 : -2.5), v[1] - 1.1, v[2] + (i < 2 ? -4.4 : 4.4));
      const pts = Array.from({ length: 14 }, (_, k) => {
        const u = k / 13, p = top.clone().lerp(anchor, u);
        p.x += Math.sin(u * Math.PI) * Math.sin(t * 24 + i * 2) * 0.05;
        return p;
      });
      this.rigging[i].mesh.visible = true;
      this.rigging[i].set(pts);
    });

    // snow burst on landing
    this.snowBurst.forEach((p, i) => {
      const on = st.slam > 0.04;
      p.visible = on;
      if (!on) return;
      const a = hh(i, 9) * Math.PI * 2, r = (2 + hh(i, 10) * 7) * st.slam;
      p.position.set(v[0] + Math.cos(a) * r, 0.4 + Math.sin(st.slam * Math.PI) * (1 + hh(i, 11) * 3.2),
        v[2] + Math.sin(a) * r);
      p.scale.setScalar(0.7 + st.slam * 1.3);
    });
    // wind streaks during free fall
    const falling = tau >= 39 && tau < 45;
    this.windStreaks.forEach((s, i) => {
      s.visible = falling;
      if (!falling) return;
      const age = (t * 1.6 + hh(i, 12)) % 1;
      s.position.set(v[0] + (hh(i, 13) - 0.5) * 22, v[1] - 9 + age * 20, v[2] + (hh(i, 14) - 0.5) * 22);
    });
    // search clock, hand spinning fast
    this.clock.visible = id === 5;
    if (this.clock.visible) {
      const pivot = this.clock.getObjectByName("handPivot")!;
      pivot.rotation.z = -tau * 7;
      this.clock.lookAt(0, 4.6, 30);
    }
  }
}
