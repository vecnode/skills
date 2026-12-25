---
name: deckcraft-accessibility
description: Make a DeckCraft presentation accessible and readable across slides and exports. Covers contrast, type size, reading order, alt text, chart descriptions, slide notes, captions and checking the actual rendered or exported deck.
whenToUse: Use before delivering a deck, when a theme or layout makes text hard to read, when charts or images need text alternatives, or when a printable or accessible slide export must be reviewed.
---

# Accessible DeckCraft decks

This skill pairs with `deckcraft-deck` (layout and content),
`deckcraft-commands` (safe edits) and `deckcraft-export` (render and export).
Accessibility is not a separate theme added at the end: it depends on what is
actually placed on each slide and whether the exported file preserves it. Review
the built deck, not only the source outline.

## Start from the content and audience

Clarify whether the deck will be presented live, read as a handout, converted
to PDF/PPTX or consumed by a screen reader. A live talk can use speaker notes
for detail while the slide remains minimal; a handout needs enough context
without the speaker. Ask for any required accessibility standard or house style,
and record it rather than assuming a legal requirement.

Read the deck's theme and layouts before editing. Prefer placeholders and real
title/body structures over text boxes: placement alone does not tell an export
or assistive technology what a heading is. Keep one main idea per slide and use
clear, distinct titles so a reader can skim the deck in order.

## Check the visual floor

Build or render the deck with `deck_export` and inspect the PNGs at the actual
presentation or handout size. For every slide check:

- **Contrast:** body text, muted text, links, table headers and chart labels
  have sufficient contrast against their actual background. Dark and light
  themes need separate checks; a pretty palette is not evidence.
- **Type size:** body copy is readable at the back of the room and at the rendered
  image's real size. Avoid tiny footnotes or ten-line paragraphs; move detail to
  speaker notes or a handout.
- **Density and spacing:** no clipping, overlap, off-slide content, cramped
  margins or text that only fits by shrinking below readability.
- **Color is not the only carrier:** status, series and emphasis must also use
  labels, patterns, position or text. Do not rely on red/green alone.
- **Motion and transitions:** avoid automatic flashing or motion that competes
  with speech; respect any reduced-motion option the output supports.

When contrast or readability fails, fix the theme/role or content rather than
overlaying a local patch on one slide if the same token affects many slides.

## Add text alternatives and structure

For every image, diagram, icon that carries meaning and chart, provide a useful
text alternative or adjacent explanation. Describe the insight, not "image of a
chart": say what the axes, units, key comparison and takeaway are. Decorative
shapes do not need verbose alt text. If the deck format's image field supports
alt text, use it; otherwise put the description in the slide notes and visible
caption so the information is not lost.

Tables need a clear header row and simple enough structure to read in the
rendered export. Avoid merging cells merely for decoration; if a table is too
complex, split it or move the raw data to an appendix. Charts need readable
labels, a stated legend/units and a short sentence highlighting what the viewer
should notice.

Speaker notes are part of accessibility and comprehension: they can carry the
spoken explanation, full source citations, pronunciation notes and descriptions
that do not fit on the slide. Do not hide essential instructions only in notes if
the deck will be read without them.

## Check the exported artifact

Export and inspect the format the audience will receive:

- **PNG previews:** check the visible slide content, safe margins, contrast and
  clipping. `deck_export` images prove appearance, not the semantic structure of
  an editable/exported file.
- **PDF/handout:** check page order and that text is selectable where the tool
  provides that; rendered images do not contain alt text or heading semantics.
  Verify captions and notes were not cut off.
- **PPTX/editable output:** if the tool supports it, confirm titles, reading
  order, alt text and notes survived the round trip. Check at least the first,
  a chart-heavy and the final slide.

If the available export cannot carry alt text or semantic headings, say so
plainly and provide the missing descriptions in the accompanying notes or handout.
Never call a deck "screen-reader ready" merely because it looks clean.

## Make changes safely and re-check

Use `deck_commands` and `deck_run` for edits; discover the ids of the current
DeckCraft build instead of inventing them. Prefer a theme-level color/type change
plus targeted layout/content fixes. After editing, export again and compare the
affected slides. Report:

1. the deck/version and what was reviewed (live slides, handout, PDF or PPTX);
2. concrete issues fixed, grouped by slide or theme role;
3. items that still need a human, such as a missing caption or an export that
   cannot preserve alt text;
4. whether the final rendered check was actually run.

A deck with strong contrast, clear language, described visuals and a usable
handout is accessible in practice; the claim should name the checks that support it.
