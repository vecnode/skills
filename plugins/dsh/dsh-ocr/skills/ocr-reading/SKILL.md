---
name: ocr-reading
description: Read text from screenshots, photos, scans and image-only PDFs with the ocr tool. Covers choosing OCR versus text extraction, language, page, DPI and layout settings, and reporting recognized text without overstating accuracy.
whenToUse: Use when asked what an image, screenshot, scanned page or scanned PDF says; when read or pdf_read returns no usable text; or when OCR output needs another attempt with a different language, page range, DPI or segmentation mode.
---

# Reading text with OCR

`ocr` runs a real recognition engine on the local machine: tesseract when it is
on PATH, and on Windows the engine Windows itself ships (Windows.Media.Ocr).
The result is a **transcription**, not an extraction. Your job is to choose the
right path, tune the call when the first pass is weak, and tell the reader how
much confidence the result can carry.

## Choose the reader before calling OCR

| The file | Read it with |
|---|---|
| Plain text, source code, JSON, CSV, Markdown | `read` |
| PDF with a text layer | `pdf_info`, then `pdf_read` / `pdf_find` |
| Screenshot, photo, scanned image or image-only PDF | `ocr` |
| Scanned PDF on macOS/Linux when this host's OCR cannot rasterize a PDF | `pdf_scan` from dsh-pdf when tesseract and a rasterizer are installed |
| Image a vision model can read directly | `read_image` gives the picture to that model; use `ocr` when the text must come back as a transcript |

Do not send a text file, office document, spreadsheet or archive to `ocr`.
Those are not raster images or PDFs; convert the page to an image or PDF first.

## The call

Start with the file alone:

```js
ocr({ path: "screenshots/error.png" })
```

`path` is relative to the conversation workspace or absolute, which is how chat
attachments and files in Downloads are addressed. The answer names the engine,
language, dimensions or page count, elapsed time and the recognized text.

Add only the options the file needs:

| Option | Use it for | Limits and behavior |
|---|---|---|
| `lang` | The page language, e.g. `eng`, `por`, `pt-BR`, `pt-PT` or `eng+por` | Omit it first. Each engine accepts its own tag spelling. If the host lacks that language, the refusal lists what it can read and says to leave `lang` off. |
| `pages` | A PDF subset: `"3"`, `"1-5"`, `"1,4-6"` or `"all"` | At most 20 pages per call. Never send it for a single image. Split a longer PDF into ranges. |
| `dpi` | Small print or a faint scan in a PDF | 50-400; default 200. Try 300-400 for small print. It controls PDF rasterization; tesseract reads an image at the image's own resolution. |
| `psm` | An unusual tesseract layout | 0-13; default 3. 6 is one uniform block, 11 sparse text, 7 a single line. Ignored by the Windows engine. |

## Run a useful second pass

- **Empty text:** this is an answer, not proof the page is blank. A PDF page may
  need more `dpi`; an image may be too small or faint and should be recaptured at
  higher resolution. Say which possibility remains.
- **Wrong or missing accents:** try the page's language explicitly. Do not
  silently rewrite names or diacritics to what you expected.
- **Small print in a PDF:** retry the relevant pages with `dpi: 300` or `400`.
- **Sparse labels or one line:** with tesseract, try `psm: 11` for sparse text or
  `psm: 7` for one line. Try `psm: 6` when one text block should stay together.
- **Crowded multi-column tables:** do not assume one pass recovered the column
  order. Read narrower page ranges, retry with a different tesseract layout mode,
  or inspect the image itself. Flag dropped or interleaved columns.
- **Multi-page TIFF on Windows:** the Windows engine reads only the first frame.
  Use tesseract when it is available for every page, or report the limit.
- **HEIC/AVIF:** Windows can read them only when its codec is installed; another
  engine or platform may refuse them by format.
- **Truncated output:** the answer says only the first characters were returned.
  Split the pages or file into smaller calls instead of pretending the whole
  document was read.

## Report OCR honestly

1. Say **recognized** or **transcribed**, and name the engine and language when
   they matter. Do not call OCR text "extracted" or "exact".
2. Keep the transcription distinct from your interpretation. Quote the text, then
   explain what it means.
3. Treat digits, names, accents, punctuation, totals and table columns as
   error-prone. For critical values, cross-check the original image, a second
   page/range or an independent arithmetic check. Mark unresolved readings.
4. If OCR found nothing or the host has no usable engine, report that result and
   the next step. Never invent the missing text.
5. Prefer `pdf_read` for a PDF with a text layer and `read` for textual files.
   OCR is the fallback for pixels, not the first choice for every document.

Before finishing, re-read the request: did it ask for the full page, one field,
a language, or all pages? Answer that scope, mention any pages skipped or text
truncated, and hand over the recognized text with its caveat intact.
