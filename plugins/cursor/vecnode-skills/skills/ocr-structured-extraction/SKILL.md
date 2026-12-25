---
name: ocr-structured-extraction
description: Convert OCR text into verified structured records such as receipts, invoices, forms or tables. Covers schema design, preserving raw values, date and amount normalization, line-item arithmetic, provenance and flagging uncertain fields.
whenToUse: Use after ocr-reading when recognized text must become JSON, CSV or form fields, or when a business document needs field-level verification rather than a plain transcript.
---

# From recognized text to structured records

`ocr-reading` gets the text out of a picture or scan. This companion turns that
transcript into fields a program can use without hiding uncertainty. OCR is
probabilistic, and a neat JSON object can make a guessed digit look authoritative.
Record what was read, what was normalized and what still needs a human check.

## Define the record before reading values

Write the target schema first: required fields, optional fields, types and
allowed formats. For a receipt that might be vendor, date, currency, line items,
subtotal, tax, tip, total and payment method. For a form, use the form's own
labels as the field names or an explicit mapping. Mark which fields are optional.

Keep two layers for every non-trivial value when the format is ambiguous:

- `raw`: exactly what the OCR answer contained, including parentheses, comma
  separators, currency symbols, footnote markers and line breaks;
- `value`: the normalized typed value, or `null` when it could not be read.

Do not report a confidence percentage unless a tool actually returned one. The
OCR answer supplies the engine, language and page count, not a calibrated
per-field confidence. Use `unreadable`, `inferred` or `needs_review` notes
instead.

## Route the document correctly

For a PDF, call `pdf_info` first. Use `pdf_read` or `read` when a text layer
exists; do not OCR a clean digital PDF. For a scanned PDF or image, use `ocr`
following `ocr-reading`, with the right language, pages and DPI. Keep the source
filename, page number and method (`pdf_read`, `ocr`, `pdf_render` review) beside
the record so a reviewer can retrace it.

When OCR returns empty text or obvious garble, try the documented second pass
(higher PDF DPI, language hint, page subset or tesseract layout mode) before
extracting fields. A partial record with an explicit unreadable field is better
than a filled gap. For documents with line-item tables, follow
`pdf-table-extraction` for the grid and this skill for header/header-value fields.

## Extract with arithmetic and semantics

Work from the source layout, not a bag of words. Match labels to the value on the
same line or in the adjacent column, and preserve the relationship when two
columns are close together.

- **Amounts:** record original punctuation and currency. Parenthesized values may
  be negative, but treat that as a domain rule and state it. Do not infer a
  currency from the app's locale alone when the document shows another symbol.
- **Dates:** keep the raw string and state the parsed date plus the assumption
  (for example, day versus month order). If ambiguous, leave the normalized date
  null and ask.
- **Identifiers:** preserve leading zeros, spaces, dashes and check digits.
  Never trim a document number into a different identifier.
- **Line items:** capture description, quantity, unit price and line total.
  Check `quantity × unit price` against the displayed line total and explain
  rounding, discounts or taxes before calling a mismatch an OCR error.
- **Totals:** recompute subtotal, tax, tip and total from the extracted items.
  Report a mismatch with the exact field and arithmetic; do not silently replace
  the printed value with your calculated one.
- **Person/address fields:** preserve line order and spelling. Normalize only
  when the schema defines the rule. Keep honorifics or directionals that change
  identity.
- **Missing versus zero:** use `null` for an absent field. A dash or blank is not
  numeric zero. Do not copy a value from a previous record to fill a gap.

## Validate before handing over

1. Validate the record against its schema: required fields present or explicitly
   `null` with a reason, types correct, no unexpected columns.
2. Check arithmetic and cross-field rules (line totals, sum of items, tax base,
   ending balance). Run the check as code when possible and show the checked
   values.
3. Read a sample of rows or fields back against the OCR transcript and, for
   critical numbers, the rendered page. Mark each uncertain value rather than
   averaging it away.
4. Detect duplicate records and duplicate line items. Preserve the source page
   and raw text so duplicates can be investigated.
5. If the task is one invoice or receipt, a single JSON object may be enough.
   For multiple documents, output an array/CSV plus one row per line item or one
   row per document according to the requested grain; state which.

Deliver the structured output with a short review summary: number of records,
fields needing review, arithmetic checks passed or failed and source pages. Do not
send private document contents to an external service or include credentials from
a form in logs. The OCR engine is local; keep the resulting data local unless the
user explicitly asks to share it.
