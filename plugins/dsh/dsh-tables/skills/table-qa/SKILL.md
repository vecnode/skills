---
name: table-qa
description: Verify an existing table spec and its generated artifacts before delivery. Reconcile numbers and groups with source data, check spans, best-value marks, rungs and cross-format parity, then regenerate from the spec to fix defects.
whenToUse: Use before publishing or revising a table built with table_write, when checking whether a table's numbers, totals, winners or formatting are correct, or when a reviewer asks whether the generated PNG, LaTeX, Markdown, DOCX and CSV agree.
---

# Table quality review

`paper-tables` teaches how to build a table. This skill checks one before it is
delivered: does the grid say what the source says, does every format agree, and
how far did the build actually get? Use `table_read` to inspect, `table_write` to
rebuild from a corrected spec, and never hand-edit generated outputs.

## Locate the table and its proof

Call `table_read` with no id to list tables in the workspace, or with an id to
read its `spec.json` and the last build receipt. Pass `includeSource: false` when
you only need the receipt. The normal output folder is `tables/<id>/`; a table
may have been written under a custom `out` folder, so use the path the listing
shows.

The files have different jobs:

| File | It is |
|---|---|
| `spec.json` | The source of truth — edit this, then rebuild |
| `table.csv` | The resolved data with spanned values repeated |
| `table.md` / `table.tex` / `table.docx` | Generated presentations of the same grid |
| `table.png` | A preview of the compiled LaTeX when everything needed was installed |
| build receipt | The rung reached, warnings and what could not be built |

## Review in this order

1. **Restate the claim.** Read the caption, notes, column titles and units. One
   table should make one claim; the bold meaning must be stated in the note.
   A missing value belongs as `null` (rendered as a dash), never as `0` or `""`.
2. **Reconcile with the source data.** Compare every reported value with the
   actual data, log or paper table the user provided. Recompute totals, means,
   deltas and percentages instead of copying them from a summary. Check row and
   column counts, filters, units, rounding and the order of categories. If the
   source is unavailable, say the values are unverified — do not invent a review.
3. **Check the spec's structure.** Every `row.group` refers to a declared group;
   each row covers the required columns; spans cover only the cells they claim,
   with no value hidden under a span. `best: "max"` or `"min"` is compared
   within each column and row group, and ties are real ties. Whole-row emphasis
   is intentional. A quoted number is a string, not a number, and will not be
   formatted or win a best mark.
4. **Read the rung.** `t0-spec` and `t1-grid` prove only parsing; `t2-data` adds
   formatting and winners. `t3-typeset` means LaTeX actually compiled, and
   `t4-drawn` means a PNG came from that compiled output. Do not call a table
   typeset or visually verified below the matching rung. If TeX is absent, report
   the missing preview as a limit.
5. **Compare the formats, not just one preview.** CSV repeats values across spans
   so it is self-contained; Markdown flattens spans and row groups; DOCX uses
   real table spans but writes maths as plain text and reports that degradation;
   the PNG is the tabular only, without caption or notes. Spot-check numbers,
   headers, row order and span labels in the format the user will actually use.
   A DOCX formula or a PNG caption that does not exist is a format limit, not a
   value you should type in by hand.

## Fix from the spec

When you find a defect, change the JSON spec, not `table.md`, `table.tex`,
`table.csv`, `table.docx` or the PNG. Call `table_write` with the corrected
source and the same `id` (and `out` if it was custom) so the artifacts are
regenerated together. Keep `preview: true` unless the person only wants data
formats; if the rung is below `t4-drawn`, explain why. Read the table back with
`table_read` and check the receipt again. If a change moves values into different
groups, re-check winners after the rebuild because best marks are per group.

## Report the verdict

Give the table id, the rung reached and what you verified against which source.
List concrete defects that were fixed, and any limits that remain: unverified
source values, a missing TeX preview, DOCX maths degradation, or a warning about
width/page breaks. A clean-looking image proves the layout compiled; it does not
prove the numbers are true. Keep those two statements separate.
