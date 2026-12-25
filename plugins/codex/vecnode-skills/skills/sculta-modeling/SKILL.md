---
name: sculta-modeling
description: Design and change watertight 3D parts with Sculta as source files - units and coordinates, named parts, strict evaluation, parametric edits, the sculta_* tools, and their CLI fallback. Use when starting a model, repairing a strict failure, or deciding which Sculta operation or reference to consult.
whenToUse: Starting or editing a .sculta model, choosing a modeling workflow, interpreting strict or critique results, or working with Sculta outside the DeepSeek Harness tools.
---

# Modeling with Sculta

Sculta evaluates a small declarative program into polyhedral geometry. The
program is the project: keep it in a workspace `.sculta` file and treat every
preview or mesh as an output someone can regenerate. Do not hide the design in
chat history, a tool session, or a database.

## Surface

Prefer the `sculta_*` tools when they are present:

- `sculta_status` says which engine and CLI surface is selected.
- `sculta_spec` prints the reference compiled into that engine. Use it for exact
  syntax before guessing; topics include patterns, stdlib, limits, scene,
  deform, curves, uv, remesh and normals.
- `sculta_eval` checks source and returns per-part invariants.
- `sculta_render`, `sculta_export`, `sculta_inspect` and `sculta_convert` make
  and check files.

Outside the plugin, call the installed `sculta` CLI. The equivalent of a strict
check is:

```sh
sculta eval --json --strict --critique --no-fs model.sculta
```

Use the engine that is already installed, and never use `npx` from a tool or
skill. If Sculta is missing in the Harness, `sculta_status` reports it. Only
after the user agrees, `sculta_engine` with `action: "install"` and
`confirm: "install"` downloads the official native release into OS temporary
storage. The plain CLI fallback needs an existing official installation.

## Start from a file

1. Put the source in the current workspace, for example `models/bracket/model.sculta`.
   Write generated files under a separate folder such as `models/bracket/out/`.
2. Choose a unit before dimensions. Sculta defaults to metres and is Z-up.
   Declare `units("mm")` (or the appropriate unit) at the top when the design is
   in millimetres; keep every related dimension in that unit.
3. Build named parts from primitives and operations. Use helper names and a
   small number of clear statements rather than one unreadable expression.
4. Call `sculta_eval` (or the CLI check above) and read the whole observation.
   When it fails, fix the cause before rendering or exporting.
5. Render a preview with `sculta_render` or `sculta render`, look at the PNG,
   and use the visual-refinement skill for changes.

A compact starting point for a millimetre bracket:

```sculta
units("mm")
bracket = box(60, 30, 4, z0=0)
  | cut(cyl(3.2, 8), at=[(-22, -10, 2), (22, -10, 2), (-22, 10, 2), (22, 10, 2)])
  | cut(cyl(9, 8), at=[(0, 0, 2)])
  | mat("satin_aluminium", color=(0.62, 0.67, 0.72), metallic=0.85, roughness=0.3)
```

This is an example, not a substitute for the installed reference. Ask
`sculta_spec` about selectors, transforms, patterns, lofts, booleans and
materials when the design needs them.

## Reading a check

Strict mode is the default. An invalid solid is a failure, not a slightly
smaller success. For each part, the observation reports invariants such as:

- `watertight`, `boundary_edges`, `non_manifold_edges` and `components`;
- `faces`, `verts`, `volume`, `surface_area` and bounding-box `size`;
- `boolean_approximate`, which must not be silently ignored.

Strict failure has exit code 3. Do not reach for `--no-strict` or
`strict: false` to make a red result green. Permissive evaluation is useful
only to inspect what the failed operation produced; report that state as
non-strict.

`critique: true` (CLI `--critique`) adds deterministic lint and pairwise
assembly contacts. `clean: true` is narrow evidence: the requested lint found
nothing. It does not establish aesthetic quality, dimensional correctness,
printability, or fitness for a load.

## Files and safety

Source evaluation is fenced with `--no-fs` by default. If a script genuinely
needs to read an imported asset, pass `fsRoot` naming a directory inside the
workspace (or one the call authorizes) and keep that directory narrow. Do not
disable the fence permanently to make an import convenient.

The tools validate their own path arguments, but the engine still runs as your
user. A `.sculta` script is code, not a passive data file: do not execute a
script whose provenance you distrust.

## When changing an existing model

Read the source before editing it. Keep part names that other operations refer
to. Apply targeted changes where possible and re-run the same check so the
diff in volume, size and invariants is meaningful. If a change adds a part to a
scene, remember that previews and exports default to the whole scene in these
tools; the bare CLI needs `--scene` to include every named part.

If a strict operation fails after a Boolean, a shifted cutter or a tiny
coincident overlap is more likely than a mysterious kernel bug. Inspect the
actual dimensions and overlap before rewriting the model. Use the engine's own
failure text rather than guessing from a rendered picture.
