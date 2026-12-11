// Train That Bends (Big Boy): coded 3D Short, fork of panama/Panama.tsx.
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

export const BIGBOY_FRAMES = TOTAL;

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
  const [handle] = useState(() => delayRender("bigboy kit"));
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
  ["This locomotive is", 0, 1.1], ["one hundred thirty-three", 1.1, 2.3], ["feet long,", 2.3, 3.1],
  ["so it bends", 3.1, 4.0], ["in the middle.", 4.0, 5.0],
  ["Union Pacific needed", 5.2, 6.4], ["one engine to haul", 6.4, 7.6], ["thirty-six hundred tons", 7.6, 8.9],
  ["over Utah's", 8.9, 9.7], ["Wasatch Mountains,", 9.7, 10.8], ["without helpers.", 10.8, 11.9],
  ["Their answer weighed", 12.1, 13.2], ["one point two", 13.2, 14.1], ["million pounds", 14.1, 15.1],
  ["and stood taller", 15.1, 16.1], ["than a two-story", 16.1, 17.1], ["house.", 17.1, 17.8],
  ["But a rigid frame", 18.0, 19.1], ["that long would jam", 19.1, 20.2], ["on curves,", 20.2, 21.0],
  ["climbing rails or", 21.0, 22.0], ["tearing the track", 22.0, 23.0], ["apart.", 23.0, 23.7],
  ["So engineers split", 24.0, 25.0], ["the driving wheels", 25.0, 26.0], ["into two separate", 26.0, 27.0],
  ["engines under one", 27.0, 28.0], ["giant boiler.", 28.0, 28.9],
  ["The front engine pivots", 29.1, 30.3], ["beneath the boiler,", 30.3, 31.4],
  ["while the rear engine", 31.4, 32.5], ["stays with the cab.", 32.5, 33.6],
  ["Four small wheels", 33.8, 34.8], ["guide it in,", 34.8, 35.7],
  ["sixteen huge drivers", 35.7, 36.9], ["pull, and four more", 36.9, 38.0], ["carry the firebox.", 38.0, 39.1],
  ["That is the", 39.3, 40.0], ["four-eight-eight-four,", 40.0, 41.4],
  ["the only locomotive", 41.4, 42.5], ["ever built this way.", 42.5, 43.7],
  ["A worker chalked", 44.0, 45.0], ["Big Boy on", 45.0, 45.9], ["the first one,", 45.9, 46.8],
  ["and the name stuck.", 46.8, 47.9],
  ["Twenty-five hauled freight", 48.2, 49.5], ["through the mountains", 49.5, 50.6],
  ["during the Second", 50.6, 51.6], ["World War.", 51.6, 52.4],
  ["Today, number", 52.7, 53.6], ["forty fourteen", 53.6, 54.6], ["still runs,", 54.6, 55.4],
  ["bending around curves", 55.4, 56.7], ["like a steel snake.", 56.7, 58.0],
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

export const BigBoyShort: React.FC = () => {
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
