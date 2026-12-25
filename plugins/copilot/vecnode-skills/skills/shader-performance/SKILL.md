---
name: shader-performance
description: Diagnose and improve shader performance with evidence. Covers frame-time measurement, overdraw and fill rate, texture bandwidth, expensive per-fragment math, branching and precision, resolution scaling, passes and visual regression checks.
whenToUse: Use when a shader is slow, stutters or overheats the GPU, when choosing between visual approaches under a frame budget, or when claiming that an optimization actually improved performance.
---

# Shader performance with evidence

This companion to `fragment-shaders`, `shader-debugging`, `shader-web` and
`glsl-fundamentals` is about cost under a real budget. The DSH shader tools can
compile, render and compare frames; they cannot turn a plausible optimization
into a measured speedup. Measure on the target GPU and browser/driver, state the
conditions, and keep a visual reference.

## Measure before rewriting

Define the budget in the target runtime: resolution and device pixel ratio,
viewport size, frame rate, number of passes and maximum acceptable GPU time.
Capture a baseline with the unmodified shader using the same input time, texture
resolution, canvas size and compiler dialect. Take repeated samples after warmup
and report median and worst/p95 frame time (not a single fast run). Separate
first-frame compile/upload cost from steady-state drawing.

Use the runtime's own GPU timer or browser profiler when available. CPU
`performance.now()` around a requestAnimationFrame gives frame pacing, not exact
GPU cost; use it as a smoke signal and say so. Test at the device's real DPR, not
only at a small preview. On SwiftShader or a headless software renderer, record
the performance only as relative evidence for visual changes; do not present it
as the user's GPU speed. A smaller render is not automatically a smaller cost if
it is later upscaled through an expensive pass.

## Find the dominant cost

For a full-screen fragment shader, cost is usually driven by **how many samples
run**, **how much work each sample does**, and **how much memory each sample
reads**:

| Suspect | Evidence to collect | Typical response |
|---|---|---|
| Fill rate / overdraw | frame time rises with canvas area; transparent layers stacked | shrink intermediate targets, early stencil/depth rejection, draw opaque first, remove transparent passes |
| Texture bandwidth | cost scales with texture size or taps | reduce taps/resolution, use mipmaps and sensible filtering, pack channels, avoid repeated identical fetches |
| Per-fragment math | cost follows resolution and not geometry; complex `pow`, trig, loops | simplify algebra, precompute into uniforms/lookup, move view-independent terms out, reduce octaves/steps adaptively |
| Branching | result varies by pixels; profiling shows divergence | replace simple branches with arithmetic or a small LoD strategy; branch on coherent uniforms, not noisy per-pixel values |
| Precision | mobile/ANGLE differences, banding | test `mediump` where safe and keep high precision for coordinates/depth; verify dark gradients and seams |
| Pass count / FBO ping-pong | each extra target adds bandwidth and clears | fuse passes when possible, reduce readback/state changes, only ping-pong when required by the algorithm |

Test one hypothesis at a time. A cheaper-looking formula that increases texture
samples can be slower. A lower-resolution pass that looks almost the same can be
a win, but it needs a measured frame-time drop and a visual diff.

## Practical optimization patterns

- **Budget by pixels:** trace actual canvas pixel count. Halving width and height
  is a four-times pixel reduction; render a costly low-frequency effect at half
  resolution and composite it only if the visual change is acceptable.
- **Avoid recomputing constants:** hoist values that do not vary per fragment
  into uniforms or vertex outputs when interpolation is equivalent. Do not hoist
  something whose result visibly changes when linear interpolation differs.
- **Simplify noise and raymarching:** fewer octaves/steps, early termination
  with a valid conservative bound, adaptive step count by screen region, and a
  cheaper base shape before detail. Keep temporal stability in mind; flicker is
  a visual regression even if timing improves.
- **Reduce dependent texture reads:** combine masks/channels, avoid sampling the
  same texel multiple times, use mipmaps where minification occurs and check the
  cost of `textureLod`/derivative operations on the target. Verify colors in each
  supported dialect.
- **Control transparency:** overdraw from blended full-screen layers is often
  more expensive than the math that made them. Replace stacked transparent passes
  with a single pass, stencil, depth test or opaque approximation when visually
  acceptable.
- **Make constants explicit:** loop counts that must be compile-time constants
  should be visibly fixed; avoid dynamic loops whose iteration count varies per
  fragment unless the target's compiler handles them well. Measure, not assume.

Every candidate change must still compile in every dialect the output promises
and render in a real browser. Use `shader_verify` and `shader_render` (or the
equivalent local target) before and after; render at several times to verify the
animation did not freeze or alias. The `shader_target` export should be tested in
the actual viewer when one is available.

## Report honestly

Give the baseline and candidate numbers under identical conditions, the metric
(median/p95 GPU or frame time) and the measured improvement or regression. Show
the visual tradeoff and any platform caveat. If the evidence is only "looks
faster" or came from a software renderer, say that; do not promise universal GPU
speedups. A correct optimization is measured, visually checked and compile-clean
in the target dialect.
