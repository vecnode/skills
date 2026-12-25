---
name: sculta-visual-refinement
description: Review and improve a Sculta model through actual rendered previews - view and diagnostic-mode choices, material and silhouette iteration, critique findings, and when a design is ready to export. Use after geometry is valid and the task is about how the object reads, not only whether it is manifold.
whenToUse: Iterating on an open-ended prop, checking a dimensioned part visually, reading a Sculta render, deciding between quad, iso, front, top, section, wire or scale modes, or responding to critique findings.
---

# Make the model look like the intended object

A passing strict check only says the geometry is well formed. A crisp render
only says a picture was produced. For any design without a complete dimensional
specification, plan to look at the object, change it, and look again.

## Render the thing you mean to judge

With the plugin use `sculta_render`. With the CLI:

```sh
sculta render --scene --strict --no-fs --out previews/model.png --view quad --size 1024 --mode shaded model.sculta
```

In the bare CLI, `--scene` is essential for a multi-part model; without it the
render shows only the last-modified part. The plugin's render/export tools
default to the whole scene. Existing preview files are not overwritten unless
you pass `overwrite: true` in the tool.

Actually open the resulting file with the host's image reader before saying
anything about it. A path in the result is not a review. If only a local CLI is
available, open the PNG in the normal image viewer for the host.

Choose the view for the question:

- **quad** gives front, right, top and isometric coverage for a first look.
- **iso** gives one readable three-quarter view of an assembly.
- **front / top / right / left / back** check the silhouette and alignment a
  three-quarter view hides.
- **section** is a diagnostic cutaway; use it to find interior walls, cavities
  and places where the visible shell tells you nothing.
- **wire** overlays the mesh edges; use it when shading hides a topology change.
- **scale** adds rulers and a scale bar; use it when proportions or dimensions
  are the question.

`size` controls pixels, not model dimensions. A larger image is sharper, not
more correct. Add `aa` for a final clean PNG when the edges are distracting.

## A short review loop

1. Render one baseline. Read the whole object before editing.
2. Name the two or three most significant problems: wrong proportions, an
   unreadable silhouette, a floating or buried component, a flat surface that
   needs a bevel or a recess, or a material that reads like the wrong substance.
3. Make a targeted source edit. Keep functional dimensions and named parts
   stable unless the design intent changed.
4. Evaluate again strictly. Then render the same view or a better diagnostic
   view and compare.
5. Stop when the main forms and their relationship are clear at the intended
   viewing distance. Do not keep adding detail to hide a weak primary shape.

For an open-ended prop, expect two or three visual passes rather than stopping
at the first valid primitive blockout. For a fully dimensioned engineering
part, the dimensional checks outrank decorative detail.

## Using critique without over-reading it

`sculta_eval` with `critique: true` (or CLI `--critique`) reports deterministic
findings and assembly contacts. Treat the individual finding codes as leads
worth checking against the geometry:

- thin-wall and extreme-aspect reports depend on the chosen profile and a
  bounding-box or thickness estimate;
- intersecting or near-gap contacts can be intended, but say which is intended;
- a clean report does not mean a part is printable, safe or manufacturable.

The engine's `--profile visual` is a useful threshold set for appearance work.
Changing a profile changes what is reported, not the geometry.

## Materials and surfaces

Use materials to separate functional areas and make a preview readable. A
material statement affects a render's colour, metallic look, roughness,
transmission and related appearance; it does not repair geometry, change
dimensions, or guarantee that a target format exports the whole shading model.
Name finishes after what they mean (steel, rubber, anodized aluminium, glass)
instead of using random colours.

Bevels, shells, recesses and small hardware should support the silhouette and
the object's function. Add repeated fasteners or ticks with a pattern only
after the main forms read correctly. Check that details do not create
non-manifold edges or unintended intersections; return to the modeling skill
when strict evaluation fails.

## Before handing the model on

Render the view that best explains the object, and optionally a diagnostic
view that answers an engineering question. Say what the images do and do not
show. A PNG is a studio preview, an SVG from `draw` is an orthographic
blueprint, and neither is a certification. Export only after the geometry passes
the checks appropriate to the task; the delivery skill covers formats.
