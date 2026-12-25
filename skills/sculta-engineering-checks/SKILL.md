---
name: sculta-engineering-checks
description: Verify dimensioned Sculta parts and assemblies - units, invariants, strict failures, clearances and contact checks, sections, and what native mesh inspection can add. Use when an object must fit something, meet a tolerance, carry a load, or be prepared for fabrication.
whenToUse: Making dimensioned brackets, enclosures, mounts or assemblies, reading watertight and manifold invariants, investigating strict failures, checking clearances or contacts, or deciding whether a model is ready for manufacturing review.
---

# Engineering checks for a Sculta model

Sculta can reject bad geometry quickly and report useful measurements. The
skill is to use that evidence correctly: separate an engine check from a design
requirement, and never turn a studio render or a clean lint into a guarantee.

## Start with stated dimensions

Write down the dimensions that matter before modeling: overall envelope, hole
diameters and positions, wall or rib thickness, clearances, and the faces that
must sit on or clear each other. Put the unit in the script, normally
`units("mm")` for mechanical work, and keep every dimension in that unit.
Sculta is Z-up; do not let a Y-up asset pass through conversion without
recording the change.

You can express important relations as executable contracts in the source
where the language supports them. Ask `sculta_spec` for the current assertion,
clearance and query forms rather than remembering old syntax. A failed
assertion is useful evidence even when the mesh itself is watertight.

## Use the engine's checks

`sculta_eval` runs strict mode by default. Read all of the following for each
part and for the scene when it is relevant:

| Field | Meaning |
|---|---|
| `watertight`, `boundary_edges` | Is the solid closed? Open boundary edges are a failure in strict mode. |
| `non_manifold_edges`, `non_manifold_verts` | Does the mesh have invalid local topology? |
| `consistent_winding`, `degenerate_faces`, `nan_verts` | Are faces consistently oriented and usable? |
| `components` | Is this really one body, or several shells? More than one may be intentional. |
| `volume`, `surface_area`, `size`, `bbox_min`, `bbox_max` | Compare magnitude and placement with the design intent. |
| `boolean_approximate` | A Boolean needed a shifted tool. Treat that operation and the result as approximate; do not hide it with non-strict evaluation. |

Exit code 3 is the strict-invariant failure. Exit 1 is a script or I/O error,
and exit 2 is invalid CLI usage. Diagnose the right category before editing;
switching to non-strict mode only exposes an observation and is never the fix
for a failed acceptance check.

With `critique: true` the result also has deterministic lint and pairwise
contacts. Choose the profile that matches the question: general, mechanical,
print or visual. These thresholds are heuristics. A report of `clean` does not
mean the part will survive a load, fit a real fastener, or print without
supports. Use the current engine documentation, not invented commands.

## Check the assembly, not only each part

Two individually watertight parts can still interpenetrate, miss each other, or
touch at one brittle point. Use the critique contact graph to distinguish
contact from a near gap, an intersection, and a disjoint pair, then check the
intended relationship explicitly. Move a component or change its mating
feature; do not merely describe the bad contact as "close enough".

If a part is floating, check its world transform and the measured bounding box
first. If a cut appears to do nothing, check that the cutter actually passes
through the material. If a strict Boolean fails, look for nearly coincident
faces or a tool shifted by a small amount; adjust the construction and verify
the actual size and volume again. A slightly overlapping additive join can be
intentional, while an unintended intersection in the contact graph must be
resolved.

Use a **section** render to examine interior walls and a **scale** render to
spot gross proportion errors. These pictures guide attention. The numeric
invariants, the source dimensions and, where available, native mesh inspection
are the evidence.

## Read an exported mesh back

The native CLI includes `sculta_inspect`. The plugin exposes it as
`sculta_inspect`; with the CLI:

```sh
sculta inspect --json exported-part.glb
```

It reports invariants and geometric features such as planes, cylindrical
bores or bosses, symmetry and wall-thickness estimates. Use it after export
when format conversion, unit scaling or a second tool touched the file. The
`sculta_export` tool runs a read-back automatically when the engine is native
and the format is inspectable. The npm/WASM CLI does not have `inspect` or
`convert`, so report that they were unavailable instead of implying they ran.

Wall-thickness output is an estimate from the mesh, not a substitute for a
drawing, tolerance analysis, finite-element analysis or physical measurement.
For fabrication, state the actual requirement and have a qualified person
review the model and process. Do not call a part printable or safe merely
because the engine accepted it.

## Units and conversions

When an input's unit or up-axis is not encoded in the file, supply `fromUnit`
and `fromUp` to `sculta_convert` (CLI `--from-unit`, `--from-up`) and record the
target unit and axis. Use `repair` for a known topology problem in an imported
mesh, not as a routine step that hides a modeling error. `merge` changes
assembly structure; keep it off when named parts matter. Reinspect after
conversion and compare size, volume and part count with the intended values.
