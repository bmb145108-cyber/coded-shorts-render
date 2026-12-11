// One Wing Left world: coded F-15 (wide flat fuselage, twin tails, twin
// afterburners, left wing + 2 ft right stub), small A-4 for the flashback,
// Negev desert scrolling beneath, runway + arresting cable + barrier,
// hangar ending with the new wing. Fork pattern from ../panama/world.ts
// (sky/light rig, cast-placement loop); scenery is new. Muted warm palette:
// sand, slate grey jet, cream sky. update(id, f, camera, scene) is a pure
// function of id + f. No logo/watermark anywhere.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Strand, boxGeo, V, lam, Kit } from "../bridge/build";
import { ctex, rep } from "../bridge/paint";
import { LIGHTS, LOOK, LightPreset } from "../bridge/lights";
import { TONE, CHAR, twoTone, untone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import { Pool, Actor, Fx } from "../bridge/cast";
import { stage } from "./cast";
import {
  FPS, SHOTS, camAt, jetState, a4Pos, pilotPos, instructorPos, engineerPos,
  JetState, V3, ShotDef,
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
  sand: "#e0c491", sandDark: "#c9a96f", dune: "#d8ba82", scrub: "#8a9464",
  jet: "#7e8894", jetDark: "#5d6771", jetPale: "#a7b0b8", canopy: "#3d4c5c",
  cream: "#efe6d4", rust: "#9a5f4a", steel: "#7d858c", runway: "#5c6066",
  marking: "#f2ead6", hangar: "#8d8578", olive: "#5a6248",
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
const brickTex = () => ctex("owBrick", 512, 512, (g) => {
  g.fillStyle = "#b9a894"; g.fillRect(0, 0, 512, 512);
  const bh = 42, bw = 104;
  for (let row = 0; row * bh < 512; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -1; x < 6; x++) {
      g.fillStyle = ["#a85f4a", "#9a5540", "#b06a50"][(row + x + 6) % 3];
      g.fillRect(x * bw + off + 3, row * bh + 3, bw - 6, bh - 6);
    }
  }
});
type Mats = Record<string, THREE.Material>;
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
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunCache = new Map<number, THREE.Vector3>();
  private clouds: THREE.Mesh[] = [];
  private desert = new THREE.Group();      // scrolling dunes/scrub
  private duneTiles: THREE.Group[] = [];
  private jet = new THREE.Group();
  private rightWing = new THREE.Group();   // full wing (flashback / new wing)
  private stub = new THREE.Group();
  private fallenWing = new THREE.Group();
  private flames: THREE.Mesh[] = [];
  private fuelPuffs: THREE.Mesh[] = [];
  private smokePuffs: THREE.Mesh[] = [];
  private brickShell: THREE.Mesh;
  private liftArrows: THREE.Group[] = [];
  private hook = new THREE.Group();
  private hookPiece = new THREE.Group();
  private cable: Strand;
  private a4 = new THREE.Group();
  private chute: THREE.Mesh;
  private labels: Record<string, THREE.Mesh> = {};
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
    this.hemi = new THREE.HemisphereLight("#dcecff", "#b49a78", 0.55); R.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff3e0", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    R.add(this.sun); R.add(this.sun.target);

    // ---- materials (muted) ----
    M.sand = lam("owSand", () => ({ map: rep(speckle("owSandTex", PAL.sand, ["#c9ae7c", "#eeddB2", "#b89a68"]), 30, 30) }));
    M.dune = lam("owDune", () => ({ color: PAL.dune }));
    M.scrub = lam("owScrub", () => ({ color: PAL.scrub }));
    M.jet = lam("owJet", () => ({ color: PAL.jet }));
    M.jetDark = lam("owJetDark", () => ({ color: PAL.jetDark }));
    M.jetPale = lam("owJetPale", () => ({ color: PAL.jetPale }));
    M.canopy = lam("owCanopy", () => ({ color: PAL.canopy }));
    M.cream = lam("owCream", () => ({ color: PAL.cream }));
    M.rust = lam("owRust", () => ({ color: PAL.rust }));
    M.steel = lam("owSteel", () => ({ color: PAL.steel }));
    M.runway = lam("owRunway", () => ({ color: PAL.runway }));
    M.marking = lam("owMarking", () => ({ color: PAL.marking }));
    M.hangar = lam("owHangar", () => ({ color: PAL.hangar }));
    M.olive = lam("owOlive", () => ({ color: PAL.olive }));

    // ---- desert floor + scrolling dune tiles ----
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), M.sand);
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.05; floor.receiveShadow = true;
    R.add(floor);
    for (let tile = 0; tile < 4; tile++) {
      const g = new THREE.Group();
      for (let i = 0; i < 26; i++) {
        const x = (hh(i, tile) - 0.5) * 260, z = (hh(i, tile + 9) - 0.5) * 120;
        if (Math.abs(x) < 16) continue; // keep the runway corridor clear
        const dune = new THREE.Mesh(new THREE.ConeGeometry(9 + hh(i, tile + 3) * 16, 2.5 + hh(i, tile + 5) * 4.5, 7), M.dune);
        dune.position.set(x, 0, z); dune.scale.z = 0.55; dune.receiveShadow = true; dune.castShadow = true;
        g.add(dune);
        const scrub = new THREE.Mesh(new THREE.SphereGeometry(0.9 + hh(i, tile + 7) * 1.1, 7, 5), M.scrub);
        scrub.position.set(x + 6, 0.5, z + 4); scrub.scale.y = 0.6; scrub.castShadow = true;
        g.add(scrub);
      }
      g.position.z = tile * 120 - 180;
      this.duneTiles.push(g); this.desert.add(g);
    }
    R.add(this.desert);
    // clouds: flattened cream blobs drifting (complete motion)
    const cloudMat = new THREE.MeshLambertMaterial({ color: "#fbf6ea", transparent: true, opacity: 0.92 });
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(4 + hh(i, k) * 5, 10, 7), cloudMat);
        s.position.set(k * 6 - 9, hh(i, k + 4) * 2, hh(i, k + 8) * 4); s.scale.y = 0.42;
        c.add(s);
      }
      c.position.set((hh(i, 21) - 0.5) * 320, 52 + hh(i, 22) * 30, (hh(i, 23) - 0.5) * 320);
      this.clouds.push(c as unknown as THREE.Mesh); R.add(c);
    }

    // ---- runway (z -120..60), markings, cable, barrier, tower, hangar ----
    const strip = meshBox(M.runway, 16, 0.18, 190, 0, 0.09, -30); R.add(strip);
    for (let i = 0; i < 16; i++) R.add(meshBox(M.marking, 0.7, 0.06, 6, 0, 0.21, -112 + i * 11.5));
    for (const sx of [-7.4, 7.4]) R.add(meshBox(M.marking, 0.5, 0.06, 188, sx, 0.21, -30));
    for (let i = 0; i < 6; i++) R.add(meshBox(M.marking, 1.1, 0.06, 7, -5 + i * 2, 0.21, -104)); // threshold piano keys
    this.cable = new Strand(16, 0.14, 0.14, M.steel, 2); R.add(this.cable.mesh);
    const barrier = new THREE.Group();
    for (const sx of [-7, 7]) barrier.add(meshBox(M.steel, 0.6, 6.5, 0.6, sx, 3.25, 0));
    barrier.add(meshBox(M.rust, 14.6, 0.7, 0.4, 0, 6.2, 0));
    for (let i = 0; i < 7; i++) barrier.add(meshBox(M.cream, 0.28, 5.6, 0.28, -6 + i * 2, 3.1, 0));
    barrier.position.set(0, 0, 60); R.add(barrier); // jet stops at z=40, 20 ft before the end
    const tower = new THREE.Group();
    tower.add(meshBox(M.cream, 5, 13, 5, 0, 6.5, 0));
    tower.add(meshBox(M.canopy, 6.4, 2.6, 6.4, 0, 14.2, 0));
    tower.add(meshBox(M.hangar, 7, 0.6, 7, 0, 15.8, 0));
    tower.position.set(-26, 0, 18); R.add(tower);
    const hangar = new THREE.Group();
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 30, 20, 1, true, 0, Math.PI), M.hangar);
    arch.rotation.z = Math.PI / 2; arch.rotation.y = Math.PI / 2; arch.position.y = 0.2;
    arch.castShadow = true; arch.receiveShadow = true;
    (arch.material as THREE.Material).side = THREE.DoubleSide;
    hangar.add(arch);
    hangar.position.set(30, 0, 44); R.add(hangar);
    // parked spare jet silhouette by the hangar
    const spare = meshBox(M.jetDark, 3.4, 1.4, 13, 30, 1.8, 44); R.add(spare);

    // ---- hero F-15 (nose toward -z) ----
    const J = this.jet;
    const fus = meshBox(M.jet, 4.6, 1.7, 13.5, 0, 0, 0.8); J.add(fus);           // wide flat body
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.25, 6.5, 12), M.jetPale);
    nose.rotation.x = -Math.PI / 2; nose.position.set(0, 0.05, -8.6); nose.scale.y = 1; nose.castShadow = true;
    J.add(nose);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 10), M.canopy);
    canopy.position.set(0, 1.05, -3.6); canopy.scale.set(0.85, 0.62, 2.1); canopy.castShadow = true;
    J.add(canopy);
    for (const sx of [-2.9, 2.9]) J.add(meshBox(M.jetDark, 1.5, 1.5, 6.5, sx, -0.15, 1.6)); // intakes
    const wingGeo = (dir: number) => {
      const w = meshBox(M.jet, 8.6, 0.32, 4.6, dir * 6.2, 0.15, 1.4);
      w.rotation.y = dir * -0.42; return w;
    };
    J.add(wingGeo(-1)); // left wing, always there
    this.rightWing.add(wingGeo(1)); J.add(this.rightWing);
    this.stub.add(meshBox(M.jetDark, 1.5, 0.5, 3.4, 2.9, 0.15, 1.2));           // 2 ft stub
    this.stub.add(meshBox(M.rust, 0.5, 0.62, 3.0, 3.75, 0.15, 1.2));            // torn edge
    J.add(this.stub);
    this.fallenWing.add(wingGeo(1)); R.add(this.fallenWing);
    for (const sx of [-2.1, 2.1]) {                                              // twin tails
      const tail = meshBox(M.jet, 0.34, 3.6, 3.2, sx, 2.1, 6.4);
      tail.rotation.x = 0.18; J.add(tail);
      const stab = meshBox(M.jet, 4.4, 0.28, 2.6, sx * 1.55, 0.1, 6.9);
      stab.rotation.y = (sx > 0 ? 1 : -1) * -0.35; J.add(stab);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.92, 1.6, 12), M.jetDark);
      nozzle.rotation.x = Math.PI / 2; nozzle.position.set(sx * 0.62, -0.05, 7.9); nozzle.castShadow = true;
      J.add(nozzle);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.72, 5.2, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.5, 0.45), transparent: true, opacity: 0.9 }));
      flame.rotation.x = Math.PI / 2; flame.position.set(sx * 0.62, -0.05, 11.2);
      this.flames.push(flame); J.add(flame);
    }
    // landing gear (down for the landing beats, scaled in by world pose)
    for (const [gx, gz] of [[0, -5.5], [-1.9, 3.4], [1.9, 3.4]] as const) {
      J.add(meshBox(M.steel, 0.28, 1.7, 0.28, gx, -1.55, gz));
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), M.jetDark);
      wheel.rotation.z = Math.PI / 2; wheel.position.set(gx, -2.35, gz); wheel.castShadow = true;
      J.add(wheel);
    }
    // arresting hook under the tail
    this.hook.add(meshBox(M.steel, 0.3, 0.3, 4.4, 0, -0.9, 2.2));
    this.hook.add(meshBox(M.rust, 0.7, 0.7, 0.7, 0, -1.15, 4.4));
    this.hook.position.set(0, -0.6, 5.2); J.add(this.hook);
    this.hookPiece.add(meshBox(M.steel, 0.3, 0.3, 3.2, 0, 0, 0));
    this.hookPiece.add(meshBox(M.rust, 0.7, 0.7, 0.7, 0, 0, 1.8));
    R.add(this.hookPiece);
    // brick comedy shell (flash beat)
    this.brickShell = meshBox(new THREE.MeshLambertMaterial({ map: rep(brickTex(), 2, 1), transparent: true, opacity: 0 }),
      4.85, 1.95, 13.8, 0, 0, 0.8);
    J.add(this.brickShell);
    // lift arrows under the flat fuselage (x-ray beat)
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const shaft = meshBox(M.rust, 0.5, 3.4, 0.5, 0, 0, 0); g.add(shaft);
      const head = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.8, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.1, 0.35) }));
      head.position.y = 2.6; g.add(head);
      g.position.set(-3.4 + i * 1.7, -4.4, 0.8);
      this.liftArrows.push(g); J.add(g);
    }
    R.add(J);
    // fuel vapour puffs trailing from the stub
    const puffMat = new THREE.MeshLambertMaterial({ color: "#f4efe2", transparent: true, opacity: 0.55 });
    for (let i = 0; i < 22; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), puffMat);
      this.fuelPuffs.push(p); R.add(p);
    }
    const smokeMat = new THREE.MeshLambertMaterial({ color: "#e8e2d4", transparent: true, opacity: 0.6 });
    for (let i = 0; i < 14; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), smokeMat);
      this.smokePuffs.push(p); R.add(p);
    }
    // ---- A-4 Skyhawk (flashback only, smaller, olive) ----
    const A = this.a4;
    A.add(meshBox(M.olive, 2.4, 1.3, 8.5, 0, 0, 0.4));
    const aNose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 4, 10), M.olive);
    aNose.rotation.x = -Math.PI / 2; aNose.position.set(0, 0, -5.6); A.add(aNose);
    const aCan = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8), M.canopy);
    aCan.position.set(0, 0.8, -2.4); aCan.scale.set(0.85, 0.6, 1.8); A.add(aCan);
    for (const dir of [-1, 1]) {
      const w = meshBox(M.olive, 5.6, 0.26, 3.2, dir * 3.8, -0.5, 0.8);
      w.rotation.y = dir * -0.3; A.add(w);
    }
    const aTail = meshBox(M.olive, 0.3, 2.6, 2.2, 0, 1.5, 4.2); A.add(aTail);
    R.add(A);
    this.chute = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      lam("owChute", () => ({ color: "#e8c88f" })));
    this.chute.scale.y = 0.55; R.add(this.chute);
    // ---- labels ----
    const mkLabel = (key: string, text: string, sub: string, w: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2),
        new THREE.MeshBasicMaterial({ map: labelTex(key, text, sub), transparent: true }));
      m.visible = false; this.labels[key] = m; R.add(m); return m;
    };
    mkLabel("ft2", "2 FT", "OF WING LEFT", 11);
    mkLabel("miles", "10 MILES", "TO THE RUNWAY", 15);
    mkLabel("speed", "2x SPEED", "LANDING", 13);
    mkLabel("ft20", "20 FT", "FROM THE END", 12);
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
    const t = f / FPS, s = SHOTS[id - 1], st = jetState(id, t), tau = st.tau, L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    const Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 14, 110);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;

    this.pose(id, t, st);
    // labels face camera
    const show = (key: string, on: boolean, pos: V3) => {
      const m = this.labels[key]; m.visible = on;
      if (on) { m.position.set(...pos); m.lookAt(cam.position); }
    };
    const j = st.pos;
    show("ft2", id === 6, [j[0] + 8, j[1] + 5, j[2]]);
    show("miles", id === 16, [0, 20, 34]);
    show("speed", id === 17, [j[0] - 2, 11, j[2] + 6]);
    show("ft20", id === 19, [0, 12, 52]);

    // ---- cast + effects (panama placement loop) ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(tau, s.mode, s.light, { pos: cam.position, right, sun: sunDir }, {
      pilot: pilotPos(tau), instructor: instructorPos(tau), engineer: engineerPos(),
      groundCrew: [[-9.5, 0, 48], [12, 0, 38]] as V3[],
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

  private pose(id: number, t: number, st: JetState) {
    const tau = st.tau, j = st.pos;
    // desert scrolls under the jet; tiles wrap
    this.duneTiles.forEach((g, i) => {
      g.position.z = ((i * 120 - 180 + st.scroll) % 480 + 480) % 480 - 240;
    });
    this.clouds.forEach((c, i) => {
      c.position.x += Math.sin(t * 0.05 + i) * 0.002;
      c.position.z = ((hh(i, 23) - 0.5) * 320 + st.scroll * 0.35 + t * 1.2) % 340 - 170;
    });
    // hero jet
    this.jet.position.set(...j);
    this.jet.rotation.set(st.pitch, 0, st.roll);
    this.rightWing.visible = st.wingOn > 0.5;
    this.rightWing.position.x = (1 - st.wingOn) * 6; // new wing slides in (hangar)
    this.stub.visible = st.wingOn <= 0.5;
    const fl = 0.25 + st.burner * 1.5 + Math.sin(t * 31) * 0.08 * st.burner;
    this.flames.forEach((f) => { f.scale.set(1, fl, 1); f.visible = st.burner > 0.03; });
    (this.brickShell.material as THREE.MeshLambertMaterial).opacity = st.brick * 0.92;
    this.brickShell.visible = st.brick > 0.02;
    this.liftArrows.forEach((g, i) => {
      g.visible = st.lift > 0.02;
      const s = st.lift * (1 + 0.18 * Math.sin(t * 6 + i * 1.3));
      g.scale.set(s, s, s);
      g.position.y = -4.4 + Math.sin(t * 6 + i * 1.3) * 0.5 * st.lift;
    });
    this.hook.rotation.x = -0.55 * st.hookDown;
    this.hook.visible = st.hookSnap < 0.5;
    // snapped hook piece tumbles away behind the jet
    this.hookPiece.visible = st.hookSnap > 0.02 && st.hookSnap < 1;
    if (this.hookPiece.visible) {
      const u = st.hookSnap;
      this.hookPiece.position.set(j[0] + u * 3, Math.max(0.4, 1.6 - u * u * 2.2 + Math.sin(u * 9) * 0.5), j[2] + 8 - u * 16);
      this.hookPiece.rotation.set(u * 7, u * 3, u * 5);
    }
    // arresting cable across the runway, lifted where the hook catches
    const catchLift = tau > 50.6 && tau < 51.6 ? Math.sin((tau - 50.6) / 1.0 * Math.PI) * 1.1 : 0;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 16; i++) {
      const x = -8 + (i / 15) * 16;
      pts.push(V(x, 0.35 + catchLift * Math.exp(-((x / 3.5) ** 2)), 30));
    }
    this.cable.set(pts);
    // fallen wing tumbles down after the collision
    this.fallenWing.visible = tau >= 11.6 && tau < 17;
    if (this.fallenWing.visible) {
      const u = st.wingFall;
      this.fallenWing.position.set(j[0] + 7 + u * 16, j[1] - u * u * 24, j[2] + 2 + u * 10);
      this.fallenWing.rotation.set(u * 5.2, u * 2.1, u * 4.4);
    }
    // A-4 flashback + parachute drift-away (pilot safe, stylized)
    const a4 = a4Pos(tau);
    this.a4.visible = tau >= 5 && tau < 17;
    this.a4.position.set(...a4);
    this.a4.rotation.set(tau < 11.6 ? 0.12 : 0.3, tau < 11.6 ? 0.35 : 0.8, tau < 11.6 ? -0.2 : 0.5);
    this.chute.visible = tau >= 12.4 && tau < 17;
    if (this.chute.visible) {
      const u = Math.min(1, (tau - 12.4) / 4.6);
      this.chute.position.set(a4[0] + 4 + u * 10, a4[1] + 6 - u * 7, a4[2] - 6 - u * 12);
      this.chute.rotation.z = Math.sin(t * 1.8) * 0.12;
    }
    // fuel vapour trail from the torn stub, streaming backward (+z)
    this.fuelPuffs.forEach((p, i) => {
      const age = ((t * 0.55 + i / this.fuelPuffs.length) % 1);
      p.visible = st.fuel > 0.03;
      const spread = age * 3.2;
      p.position.set(
        j[0] + 3.6 + Math.sin(i * 7.3 + t * 2) * spread * 0.4,
        j[1] + 0.2 + Math.cos(i * 5.1) * spread * 0.3 - age * 1.6,
        j[2] + 1.2 + age * 46,
      );
      const s = (0.5 + age * 2.6) * st.fuel;
      p.scale.set(s, s * 0.7, s * 1.6);
    });
    // tyre smoke at touchdown
    this.smokePuffs.forEach((p, i) => {
      const age = ((t * 0.8 + i / this.smokePuffs.length) % 1);
      p.visible = st.smoke > 0.03;
      const side = i % 2 ? 1 : -1;
      p.position.set(j[0] + side * (1.9 + age * 2.4), 0.5 + age * 1.8, j[2] + 3.4 - age * 13);
      const s = (0.6 + age * 2.2) * st.smoke;
      p.scale.set(s, s * 0.65, s);
    });
    void id;
  }
}
