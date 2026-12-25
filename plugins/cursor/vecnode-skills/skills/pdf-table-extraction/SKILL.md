---
name: pdf-table-extraction
description: Extract tables from text or scanned PDFs into verified rows using pdf_info, pdf_read layout, pdf_render and OCR. Covers multi-page headers, merged cells, totals, footnotes, provenance and structured handoff to table tools.
whenToUse: Use when a PDF contains a table whose values must become rows for a spreadsheet, CSV, paper table or analysis, and when the table must be reconciled against the rendered page before trusting the numbers.
---

# Turning a PDF table into data

The PDF tools read pages and reconstruct layout; they do not have a native
structured table extractor. This skill is therefore an evidence-preserving
workflow: find the right pages, transcribe the grid deliberately, check it
against the page, and only then write structured data. `pdf-analysis` teaches
reading a document; this skill teaches how to turn one table into rows without
inventing cells.

## 1. Find the table and its pages

Call `pdf_info` on the document. Confirm the page count, whether the relevant
pages have a text layer, and the page size/orientation. Wide or rotated tables may
need `pdf_render` to see the geometry. If a table spans pages, locate its start,
continuation pages and end before extracting anything.

For a text-layer PDF, read the relevant page range with `pdf_read` using
`mode: "layout"`. Reading order is not a table parser: layout preserves lines and
columns better, but a multi-column table can still merge values, lose a blank
cell or split one row across lines. Start with one page and verify the shape
before batching the rest.

For a scanned or image-only page, `pdf_scan`/`ocr` can recognize text but only a
rendered image lets you check columns and merged cells. Use `pdf_render` at an
appropriate DPI, keep the page image as evidence, and follow `ocr-reading` for
the OCR caveats. OCR text is a transcription, not extracted cell data.

## 2. Describe the table before transcribing

Write down the table's anatomy from the page image or layout:

- caption, table number, page(s) and unit/currency;
- every header level, including spans and merged header groups;
- which column is the row label and whether row spans repeat a group name;
- what each value means, including denominator, sample size and rounding;
- footnote markers and what they qualify; dash versus zero versus blank.

Choose a flat target schema for the rows. A nested header can become explicit
columns such as `Model`, `Benchmark`, `Metric`, `Value`, `Unit`, `Group`, and
`SourcePage`. Record the original header text and its colspan/rowspan structure
in a note or mapping; do not discard the fact that two columns belonged to one
group.

## 3. Transcribe one page, then reconcile

Create rows by column key, not by splitting arbitrary whitespace. Keep a raw
spelling and a normalized value when they differ:

| Raw cell | Normalized | Why |
|---|---|---|
| `(12.4)` | `-12.4` | accounting parentheses mean negative |
| `1,234.50` | `1234.50` | thousands separator, decimal point recorded |
| `—` or `–` | missing (`null`) | not zero |
| `3.2 ± 0.4` | value `3.2`, uncertainty `0.4` | uncertainty is a separate field |
| `45.1%` / `45.1` | preserve unit | percentage versus percentage points matters |
| `[a]`, `*`, footnote marker | attach marker to the cell note | do not drop qualification |

If a header spans several child columns, repeat the resolved header path on
each data row. If a cell spans rows, repeat its value only after checking that
the repetition means the same group; keep `rowSpan`/`colSpan` in the structural
record when rebuilding a table. A blank data cell is `null`, not `""` or `0`.

Read continuation pages and append only rows that are new. Repeated headers on
the next page are not extra data rows. If a row breaks across pages, join it
only when the row keys and column alignment support the join; otherwise report
the split explicitly.

## 4. Verify against the page and arithmetic

Before presenting the extracted table:

1. Every row has the same resolved columns, or an explicit reason for an
   exception. Every required header has a unique key.
2. Recompute row totals, column sums, percentages and derived averages from the
   extracted values. Compare with printed totals and differences; isolate any
   mismatch instead of forcing it to agree.
3. Check units, decimal precision, signs, duplicated labels and missing values.
4. Review the rendered page alongside the rows: header alignment, a sample of
   rows, the last row, totals and every footnote. For OCR, flag uncertain digits
   and names rather than guessing.
5. Preserve `sourceFile`, `pages`, extraction method (`text`, `layout`, `ocr`),
   any normalization applied and unresolved caveats beside the data.

If a table cannot be recovered reliably (mixed columns, unreadable scan,
overlapping text, handwritten edits), stop at the rows you can support and name
the blocked cells. Do not output a clean-looking matrix with invented values.

## 5. Hand off to the right structured writer

Use a typed table interchange rather than a free-form Markdown dump:

- for a paper or report table, use `table-qa` and `paper-tables` with a JSON spec;
  keep numeric cells as numbers, not quoted strings;
- for a spreadsheet, use `gridcraft`/`grid_run` to write a workbook and then
  `grid_read` or `grid_export` to verify the written cells and formulas;
- for a general data file, write CSV/JSON with explicit column names and types,
  then read it back and count rows before handing it off.

When the extracted table is transformed for a different destination, keep the
source mapping (column renames, unit conversions, rounded values) with the
result. A publication-ready table proves the layout compiled; this skill also
requires the values to be traceable to a page.
