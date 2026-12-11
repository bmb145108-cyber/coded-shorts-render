// One Rail Only (Brennan gyro monorail): coded 3D Short, fork of panama/Panama.tsx.
// Post chain: Ink -> LensBlur DOF (maxCoC 12) -> Bloom -> Neutral tone -> Grade, MSAA 0.
// Captions 46px Archivo Black 1-3 words; no logo/watermark (Ali's rule).
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { World, loadKit } from "./world";
import { InkPass, noInkFallback } from "../bridge/ink";
import { LensBlur, GrainEffect } from "../bridge/lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "../bridge/grade";
import { Kit } from "../bridge/build";
import { TOTAL, FLASH_AT, SHOTS, layersAt, dofAt } from "./story";

export const MONORAIL_FRAMES = TOTAL;

/** A/B switches for test stills only (Remotion inputProps `{ post: { ink: false, ... } }`); everything is on by default. */
type PostToggles = { ink: boolean; lens: boolean; pre: boolean; bloom: boolean; grade: boolean; grain: boolean };
const toggles = (): PostToggles => ({ ink: true, lens: true, pre: true, bloom: true, grade: true, grain: false, ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}) });

/** Bloom for emissive sources only (depth.md 6.4). Its MIP chain always starts at 540x960 (half of 1080x1920),
 *  whatever the output size, so the glow keeps the same size relative to the frame (e-fold ~30 px at 1080p,
 *  ~1.5 % of the frame height) at 540, 1080 and 1440 widths. ADD blend: HDR-safe (SCREEN darkens values > 1). */
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const useKit = () => {
  const [kit, setKit] = useState<Kit | null>(null);
  const [handle] = useState(() => delayRender("monorail kit"));
  useEffect(() => { loadKit().then((k) => { setKit(k); continueRender(handle); }); }, [handle]);
  return kit;
};

const Inner: React.FC<{ id: number; kit: Kit }> = ({ id, kit }) => {
  const f = useCurrentFrame();
  const { camera, scene, advance } = useThree();
  // Remotion advances R3F once per frame, but Inner only mounts after the kit
  // loads (async) — after that advance. EffectComposer suppresses the default
  // render (useFrame priority > 0), so without a post-mount advance the canvas
  // stays blank in stills/first frame. Force two advances after mount.
  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => { advance(performance.now()); raf2 = requestAnimationFrame(() => advance(performance.now())); });
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); };
  }, [advance]);
  const world = useMemo(() => new World(kit), [kit]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 12, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
    grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }), // film grain, OFF by default (inputProps post.grain): the reference measures no grain and it quadruples the file size
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const post = useMemo(() => (
    <EffectComposer multisampling={0}>
      {on.ink ? <primitive object={fx.ink} dispose={null} /> : null}
      {on.lens && on.pre ? <primitive object={fx.lens.pre} dispose={null} /> : null}
      {on.lens ? <primitive object={fx.lens.main} dispose={null} /> : null}
      {on.bloom ? <primitive object={fx.bloom} dispose={null} /> : null}
      <primitive object={fx.tone} dispose={null} />
      {on.grade ? <primitive object={fx.grade} dispose={null} /> : null}
      {on.grain ? <primitive object={fx.grain} dispose={null} /> : null}
    </EffectComposer>
  ), [fx, on]);
  const cam = camera as THREE.PerspectiveCamera;
  target.copy(world.update(id, f, cam, scene));
  noInkFallback(world.root);
  // thin-lens focus: distance along the view axis to the shot's focus point (default: the camera's look target)
  const d = dofAt(f);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f)); else fpt.copy(target);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;
  gradeFor(fx.grade, SHOTS[id - 1].light);
  fx.grain.seed = f; // deterministic per frame
  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

/** test stills only: inputProps `{ post: { dpr: 0.5 } }` forces the WebGL buffer size (R3F clamps dpr to >= 1 by default) */
const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
const ShotView: React.FC<{ id: number; kit: Kit; alpha: number }> = ({ id, kit, alpha }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas width={1080} height={1920} {...(dprOverride() ? { dpr: dprOverride() } : {})} shadows={{ enabled: true, type: THREE.PCFShadowMap }} gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 40, near: 0.2, far: 1500 }}>
      <Inner id={id} kit={kit} />
    </ThreeCanvas>
  </AbsoluteFill>
);


// ---- reference-spec overlay: 46px Archivo Black captions, NO logo/watermark ----
// caption chunks timed to script beats until Kokoro word timings exist (TODO: replace with words.json)
const CHUNKS: { text: string; a: number; b: number }[] = [
  ["Twenty-two tons,", 0, 1.2], ["balanced on", 1.2, 2.1], ["a single rail,", 2.1, 3.2],
  ["like a bicycle.", 3.2, 4.3], ["In 1909,", 5, 5.9], ["inventor Louis Brennan", 5.9, 7.2],
  ["built a train", 7.2, 8.1], ["with only one line", 8.1, 9.2], ["of wheels underneath.", 9.2, 10.4],
  ["No second rail.", 10.4, 11.4], ["No outriggers.", 11.4, 12.3],
  ["Nothing to stop it", 12.3, 13.4], ["falling sideways.", 13.4, 14.6],
  ["His secret was", 15, 16], ["hidden inside:", 16, 17],
  ["two heavy gyroscopes,", 17, 18.4], ["spinning in", 18.4, 19.3], ["opposite directions.", 19.3, 20.7],
  ["Whenever the car", 21, 22], ["began to lean,", 22, 23],
  ["the spinning wheels resisted,", 23, 24.6], ["and a servo hurried", 24.6, 25.8],
  ["their precession,", 25.8, 26.8], ["pushing the car", 26.8, 27.8], ["back upright.", 27.8, 28.8],
  ["It even leaned", 29, 30], ["into bends,", 30, 30.9], ["like a motorcyclist.", 30.9, 32.2],
  ["At London's White City", 33, 34.4], ["in 1910,", 34.4, 35.3],
  ["fifty passengers rode it", 35.3, 36.7], ["around a circular track.", 36.7, 38.2],
  ["One of them was", 39, 40], ["Winston Churchill,", 40, 41.1],
  ["who was so impressed", 41.1, 42.3], ["he drove it himself,", 42.3, 43.5],
  ["then brought", 43.5, 44.3], ["the prime minister", 44.3, 45.4], ["to try it.", 45.4, 46.2],
  ["So why is", 47, 47.8], ["every train today", 47.8, 48.9], ["still on two rails?", 48.9, 50.1],
  ["Each carriage needed", 51, 52.1], ["its own", 52.1, 52.8], ["heavy gyroscopes,", 52.8, 54],
  ["eating the load", 54, 55], ["it could carry.", 55, 56],
  ["Investors were", 56, 56.9], ["never convinced.", 56.9, 58],
  ["The balancing train", 58.2, 59.3], ["worked perfectly.", 59.3, 60.4],
  ["The business case", 60.4, 61.3], ["fell over instead.", 61.3, 62],
].map(([text, a, b]) => ({ text: text as string, a: a as number, b: b as number }));
let fontHandle: number | null = null;
const loadFont = () => {
  if (fontHandle !== null || typeof document === "undefined") return;
  fontHandle = delayRender("archivo black");
  const ff = new FontFace("Archivo Black", `url(${staticFile("ArchivoBlack-Regular.ttf")})`);
  ff.load().then((f) => { document.fonts.add(f); continueRender(fontHandle!); })
    .catch(() => continueRender(fontHandle!));
};
const Overlay: React.FC = () => {
  const f = useCurrentFrame();
  useEffect(loadFont, []);
  const t = f / 30;
  const chunk = CHUNKS.find((c) => t >= c.a && t < c.b + 0.12);
  return (
    <>
      {chunk && (
        <div style={{ position: "absolute", left: 60, right: 60, top: "79%", textAlign: "center", color: "#fff", fontFamily: "'Archivo Black', sans-serif", fontSize: 46, lineHeight: 1.15, textShadow: "2px 0 0 #000,-2px 0 0 #000,0 2px 0 #000,0 -2px 0 #000,0 4px 12px rgba(0,0,0,0.55)" }}>{chunk.text}</div>
      )}
    </>
  );
};

export const MonorailShort: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  if (!kit) return null;
  const flash = f >= FLASH_AT && f < FLASH_AT + 4 ? [1, 0.75, 0.45, 0.2][f - FLASH_AT] : 0;
  return (
    <AbsoluteFill style={{ background: "#cfe3f2" }}>
      {layersAt(f).map((l, i) => <ShotView key={i ? "over" : "base"} id={l.id} kit={kit} alpha={l.alpha} />)}
      {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}
      <Overlay />
    </AbsoluteFill>
  );
};
