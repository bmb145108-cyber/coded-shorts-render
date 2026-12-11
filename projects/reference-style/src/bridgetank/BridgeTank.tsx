// Tank Lays Bridge (M104 Wolverine AVLB): coded 3D Short, fork of panama/Panama.tsx.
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

export const BRIDGE_TANK_FRAMES = TOTAL;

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
  const [handle] = useState(() => delayRender("bridgetank kit"));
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
// caption chunks timed to script beats until Kokoro word timings exist
const CHUNKS: { text: string; a: number; b: number }[] = [
  ["The river stopped", 0, 1.2], ["the army.", 1.2, 2.0],
  ["So this tank", 2.0, 2.9], ["unfolded a bridge.", 2.9, 4.2],
  ["It sounds fake,", 4.2, 5.4], ["but this is an", 5.4, 6.3],
  ["armoured vehicle-", 6.3, 7.4], ["launched bridge,", 7.4, 8.6],
  ["or AVLB.", 8.6, 9.8],
  ["Engineers took a tank,", 10, 11.4], ["removed its turret", 11.4, 12.7],
  ["and gun,", 12.7, 13.5], ["and stacked a folding", 13.5, 14.9],
  ["steel bridge on top", 14.9, 16.2], ["instead.", 16.2, 17.2],
  ["At the gap,", 17.2, 18.1], ["the crew stays", 18.1, 19.1],
  ["inside the armour.", 19.1, 20.5], ["A spade digs in,", 20.5, 21.8],
  ["hydraulics lift,", 21.8, 23.0], ["and the bridge opens", 23.0, 24.4],
  ["like a pocketknife.", 24.4, 25.8],
  ["In under five minutes,", 26, 27.5], ["a twenty-six metre span", 27.5, 29.2],
  ["drops across a ditch", 29.2, 30.6], ["up to twenty-four", 30.6, 31.8],
  ["metres wide.", 31.8, 32.9],
  ["Then seventy-ton tanks", 33, 34.5], ["roll over it,", 34.5, 35.6],
  ["one after another,", 35.6, 37.0], ["while the bridge", 37.0, 38.1],
  ["sits there", 38.1, 39.0], ["and takes it.", 39.0, 40.1],
  ["When the army", 40.5, 41.5], ["is across,", 41.5, 42.4],
  ["the bridge tank drives", 42.4, 43.8], ["over its own bridge,", 43.8, 45.2],
  ["turns around,", 45.2, 46.2], ["and picks the whole", 46.2, 47.5],
  ["thing back up.", 47.5, 48.6],
  ["In under ten minutes,", 49, 50.5], ["the road is gone,", 50.5, 51.7],
  ["and it is ready", 51.7, 52.8], ["for the next river.", 52.8, 54.2],
  ["The strongest tank here", 54.5, 56.0], ["never fired a shot.", 56.0, 57.3],
  ["It just carried", 57.3, 58.4], ["the way across.", 58.4, 59.6],
  ["Subscribe for machines", 59.8, 61.0], ["that sound fake,", 61.0, 61.8],
  ["but are real.", 61.8, 62],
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

export const BridgeTankShort: React.FC = () => {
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
