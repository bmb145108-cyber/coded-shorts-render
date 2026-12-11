// Tsar Tank: 62 s coded short, fork of ../ddtank/DDTank.tsx (post chain identical).
// One three.js world (world.ts) posed per frame from the story timeline (story.ts). Post chain (look-match pass):
//   InkPass (world ink lines, own pass) -> lens blur pre + main (thin-lens DOF per shot from dofAt) ->
//   [bloom (emissive only) + NEUTRAL tone mapping + colour grade] (one merged EffectPass), MSAA 4.
// Ink runs before the DOF so lines blur with what they belong to; bloom after the DOF so glows defocus with their
// source; the grade is display-referred, so it comes after tone mapping. Every pixel-sized parameter is specified at
// 1080x1920 and scaled with the output size, so stills at --scale 0.5 and the 1440x2560 final match.
// Place changes crossfade by stacking a second canvas for the fade frames; the hook ends on a 4-frame white flash.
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

export const TSAR_FRAMES = TOTAL;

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
  const [handle] = useState(() => delayRender("tsar kit"));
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
// TODO(voice): replace estimated chunk timings with faster-whisper words.json
// once Kokoro voice is generated (Panama pattern). Text = script narration.
const CHUNKS: { text: string; a: number; b: number }[] = [
  { text: "Russia built a tank", a: 0.1, b: 1.3 },
  { text: "on bicycle wheels", a: 1.3, b: 2.5 },
  { text: "taller than a house.", a: 2.5, b: 3.8 },
  { text: "It got stuck", a: 3.8, b: 4.8 },
  { text: "in minutes.", a: 4.8, b: 5.7 },
  { text: "It sounds fake, but in", a: 5.7, b: 7.3 },
  { text: "nineteen fifteen, this was", a: 7.3, b: 9.0 },
  { text: "the Tsar Tank.", a: 9.0, b: 10.1 },
  { text: "Engineer Nikolai Lebedenko", a: 10.1, b: 12.0 },
  { text: "skipped tracks.", a: 12.0, b: 13.1 },
  { text: "Two spoked wheels stood", a: 13.1, b: 14.7 },
  { text: "nine metres tall, meant", a: 14.7, b: 16.3 },
  { text: "to roll over trenches", a: 16.3, b: 17.8 },
  { text: "and barbed wire.", a: 17.8, b: 19.0 },
  { text: "Between them hung an", a: 19.0, b: 20.4 },
  { text: "armoured hull, twelve metres", a: 20.4, b: 22.1 },
  { text: "wide, about sixty tons.", a: 22.1, b: 23.8 },
  { text: "Two Maybach engines,", a: 23.8, b: 25.2 },
  { text: "two hundred forty horsepower", a: 25.2, b: 27.0 },
  { text: "each, should have driven it", a: 27.0, b: 28.7 },
  { text: "at seventeen kilometres", a: 28.7, b: 30.1 },
  { text: "an hour.", a: 30.1, b: 30.9 },
  { text: "But steering depended on", a: 30.9, b: 32.5 },
  { text: "one tiny rear roller,", a: 32.5, b: 34.0 },
  { text: "one and a half", a: 34.0, b: 35.1 },
  { text: "metres high.", a: 35.1, b: 36.1 },
  { text: "At its first test", a: 36.1, b: 37.5 },
  { text: "near Moscow, that roller", a: 37.5, b: 39.1 },
  { text: "sank into soft ground", a: 39.1, b: 40.6 },
  { text: "almost immediately.", a: 40.6, b: 41.9 },
  { text: "The giant wheels spun,", a: 41.9, b: 43.4 },
  { text: "engines strained, and sixty", a: 43.4, b: 45.2 },
  { text: "tons went nowhere.", a: 45.2, b: 46.6 },
  { text: "The project was cancelled", a: 46.6, b: 48.2 },
  { text: "within weeks. The tank", a: 48.2, b: 49.8 },
  { text: "rusted in the forest until", a: 49.8, b: 51.5 },
  { text: "nineteen twenty-three, then cut", a: 51.5, b: 53.3 },
  { text: "up for scrap.", a: 53.3, b: 54.3 },
  { text: "The biggest wheels ever", a: 54.3, b: 55.8 },
  { text: "fitted to a tank were", a: 55.8, b: 57.3 },
  { text: "defeated by the smallest one.", a: 57.3, b: 59.2 },
  { text: "Subscribe for machines", a: 59.2, b: 60.4 },
  { text: "that sound fake,", a: 60.4, b: 61.3 },
  { text: "but are real.", a: 61.3, b: 62.0 },
];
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

export const TsarShort: React.FC = () => {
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
