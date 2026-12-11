// "The Bridge That Fell for a Song": our original 67 s short in the flat-characters-in-a-3D-toon-world style.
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

export const BOMB_FRAMES = TOTAL;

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
  const [handle] = useState(() => delayRender("bombskipped kit"));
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
  { text: "The bomb had to bounce", a: 0.09, b: 1.56 },
  { text: "like a stone,", a: 1.56, b: 2.57 },
  { text: "or the dam would", a: 2.57, b: 3.67 },
  { text: "never break.", a: 3.67, b: 4.68 },
  { text: "In May nineteen forty-three,", a: 4.68, b: 6.42 },
  { text: "Britain tried exactly that.", a: 6.42, b: 8.07 },
  { text: "The target: a German dam,", a: 8.07, b: 9.72 },
  { text: "guarded by torpedo nets", a: 9.72, b: 11.37 },
  { text: "and guns.", a: 11.37, b: 12.2 },
  { text: "A normal bomb exploded", a: 12.2, b: 13.75 },
  { text: "too far away.", a: 13.75, b: 14.85 },
  { text: "A torpedo hit the nets.", a: 14.85, b: 16.5 },
  { text: "Engineer Barnes Wallis had", a: 16.5, b: 18.16 },
  { text: "a stranger answer:", a: 18.16, b: 19.44 },
  { text: "make the bomb skip.", a: 19.44, b: 20.91 },
  { text: "His Upkeep was a four-ton", a: 20.91, b: 22.56 },
  { text: "steel drum, spun backwards", a: 22.56, b: 24.21 },
  { text: "five hundred times a minute.", a: 24.21, b: 26.04 },
  { text: "A Lancaster released it", a: 26.04, b: 27.51 },
  { text: "sixty feet above the water,", a: 27.51, b: 29.34 },
  { text: "at two hundred thirty-two", a: 29.34, b: 30.99 },
  { text: "miles per hour.", a: 30.99, b: 32.09 },
  { text: "Too high, it sank.", a: 32.09, b: 33.38 },
  { text: "Too low, it could", a: 33.38, b: 34.66 },
  { text: "smash the plane.", a: 34.66, b: 35.76 },
  { text: "Then physics took over.", a: 35.76, b: 37.23 },
  { text: "The drum skipped over the nets,", a: 37.23, b: 39.24 },
  { text: "struck the dam, and backspin", a: 39.24, b: 41.08 },
  { text: "hugged the wall as it sank.", a: 41.08, b: 42.91 },
  { text: "Underwater, beside the base,", a: 42.91, b: 44.75 },
  { text: "it exploded.", a: 44.75, b: 45.85 },
  { text: "That night, the Möhne and", a: 45.85, b: 47.5 },
  { text: "Eder dams broke.", a: 47.5, b: 48.78 },
  { text: "The Sorpe survived.", a: 48.78, b: 50.25 },
  { text: "Eight of nineteen Lancasters", a: 50.25, b: 51.9 },
  { text: "never returned.", a: 51.9, b: 53.18 },
  { text: "It worked because a bomb behaved", a: 53.18, b: 55.02 },
  { text: "like a skipping stone.", a: 55.02, b: 56.3 },
  { text: "Subscribe for machines", a: 56.3, b: 57.4 },
  { text: "that sound fake,", a: 57.4, b: 58.5 },
  { text: "but are real.", a: 58.5, b: 59.6 },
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

export const BombSkippedShort: React.FC = () => {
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
