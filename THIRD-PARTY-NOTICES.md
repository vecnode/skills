# Third-party notices

Vecnode-authored skills and code in this repository are released under the **MIT License** (see [LICENSE](LICENSE)). The repository also
**vendors** other people's work, because a bundle is installed as a live link and
an engine the plugin needs on both sides of the app has to be on disk. Those
third-party components keep their own licenses, and each license's own file
travels beside its bytes inside the package.

This file exists so a reader can see the whole picture in one place. It is a
notice, not a replacement for the files it names.

## What is vendored, and under what

| Component | Where | License | Terms this project relies on |
|---|---|---|---|
| **Mermaid** 11.17.2 | `plugins/dsh/dsh-diagrams/lib/vendor/mermaid.min.js` | MIT | attribution kept in the generated file's own header and `VERSION.json`; `node plugins/dsh/dsh-diagrams/vendor/build.mjs --check` re-hashes the recorded sha256 |
| **Diagram Design** @ `7a2e221` (204 examples, 44 documented visual types, 62 references) | `plugins/dsh/dsh-diagrams/lib/vendor/design/` | MIT | upstream `LICENSE`, `THIRD_PARTY_LICENSES.md` and `NOTICE.md` beside the tree; the only change is LF normalization, recorded in `VERSION.json`; `node plugins/dsh/dsh-diagrams/vendor/design/build.mjs --check` re-hashes the 277-file tree offline against the pinned commit |
| **pdf.js** 6.3.289 (`pdfjs-dist`) | `plugins/dsh/dsh-pdf/lib/vendor/` | Apache-2.0 | `LICENSE` and the component license files (`LICENSE_FOXIT`, `LICENSE_LIBERATION`, `LICENSE_JBIG2`, `LICENSE_OPENJPEG`, `LICENSE_PDFJS_JBIG2`, `LICENSE_PDFJS_OPENJPEG`, `LICENSE_PDFJS_QCMS`, `LICENSE_QCMS`) beside the bytes; the tree is unmodified and `node plugins/dsh/dsh-pdf/vendor/build.mjs --check` re-hashes every file plus a digest per tree |
| **Impeccable** 4.6.0 @ `2f46b7a` (the skill corpus and 41 references, the 61-rule registry, and `detect_bg.wasm` + its CommonJS glue) | `plugins/dsh/dsh-frontend-craft/lib/vendor/impeccable/` | Apache-2.0 | **`LICENSE` and `NOTICE.md` are both kept** beside the tree, as section 4(d) requires. The corpus is transformed in four recorded ways (path rewrite, name rewrite, `.impeccable/` rewrite and `SKILL.md` assembly) and those changes are stated in the package README and `VERSION.json`. `node plugins/dsh/dsh-frontend-craft/vendor/impeccable/build.mjs --check` re-hashes every vendored file offline; `build-engine.mjs` rebuilds the detector from the pinned crates |
| **platform-design-skills** (upstream of part of the Impeccable corpus) | inside `plugins/dsh/dsh-frontend-craft/lib/vendor/impeccable/NOTICE.md` | MIT | its notice travels in upstream's `NOTICE.md` |
| **p5.js** 1.11.13 | `plugins/dsh/dsh-p5js/lib/vendor/p5.min.js` | **LGPL-2.1** | shipped **unmodified**, with upstream's `LICENSE` beside the bytes and its source pointer in `VERSION.json`. Under LGPL-2.1 section 6 you may obtain the corresponding source from <https://github.com/processing/p5.js> at the tag recorded there, or from the package's `vendor/` build, which copies the file byte for byte; `node plugins/dsh/dsh-p5js/vendor/build.mjs --check` re-hashes the recorded bytes offline |
| **Radiant** @ `59e9f48c` (106 pages, 79 extracted fragment sources) | `plugins/dsh/dsh-shaders/lib/vendor/radiant/` | MIT | upstream `LICENSE` beside the tree; pages are byte-identical, fragment sources are extracted from them, and `catalog.json` records every file's bytes and sha256. `node plugins/dsh/dsh-shaders/vendor/radiant/build.mjs --check` re-derives the catalogue from the committed pages **offline**; the two pages that are not statically extractable are named with the reason, and the 91 gallery previews are not vendored |
| **shader-skills** @ `e09bc99` (20 GLSL modules, 11 templates, 11 gallery pieces, 14 references) | `plugins/dsh/dsh-shaders/lib/vendor/shader-skills/` | MIT | upstream `LICENSE` **and `CREDITS.md`** beside the tree; `node plugins/dsh/dsh-shaders/vendor/shader-skills/build.mjs --check` re-derives the dependency closure offline, and the catalogue records which gallery piece proves each template |
| **awesome-glsl** @ `287c2ea` (a 48-link curated index; **no shader code**) | `plugins/dsh/dsh-shaders/lib/vendor/glsl-links/` | MIT | `README.md` and `LICENSE` verbatim, plus `links.json` derived from the markdown and checked against it; `node plugins/dsh/dsh-shaders/vendor/glsl-links/build.mjs --check` proves `links.json` still matches the vendored markdown |
| **Academic presentation best practices** — David Hirshleifer's checklist (PDF) plus a distilled reference | `plugins/dsh/dsh-deckcraft/skills/deckcraft-deck/reference/` | MIT (Copyright (c) 2026 Gabberflast, from [`Gabberflast/academic-pptx-skill`](https://github.com/Gabberflast/academic-pptx-skill)) | stored **byte-identical** with `UPSTREAM-LICENSE.txt` beside it; `SOURCE.md` records the URL and SHA-256, and `node plugins/dsh/dsh-deckcraft/checks/check-deck.mjs` re-hashes the PDF and asserts that the distillation still cites the source |

A vendored tree names its pin in a `SOURCE.json`/`VERSION.json` and — where the
copy differs from upstream at all — says so in a `NOTICE.md`: the Diagram Design
kit is line-ending-normalized to LF so a Windows checkout cannot report phantom
drift, and that is the only change to it. A pin bump is deliberate — `--update-pin`,
rebuild, review the diff, run the package's own check.

## Downloaded at run time, never committed

| Component | Where | License |
|---|---|---|
| **ffmpeg** (BtbN/FFmpeg-Builds and evermeet.cx builds, pinned by URL + SHA-256) | downloaded to `$DSH_HOME/dsh-media/bin` only on a machine with no ffmpeg of its own | the build's own license (typically **GPL-2.0-or-later** or **LGPL-2.1-or-later** depending on the configuration); the pin names the build and the archive is hashed before anything is executed. `DSH_MEDIA_NO_INSTALL=1` forbids the download |
| **Sculta** official native engine | downloaded to `<os temp>/dsh-sculta/engines/` only by an explicit `sculta_engine` install request; verified against the release `.sha256` and the pinned digests before an engine is run | **GPL-3.0-or-later**; the engine is a separate program from [`wrong-nebula/sculta`](https://github.com/wrong-nebula/sculta), not bundled and not relicensed here (`dsh-sculta` carries only its adapter and skills) |

## Installed on the machine, not shipped

`SuperCollider` (`dsh-supercollider`), a TeX engine (`dsh-diagrams`, `dsh-tables`),
a Chromium-family browser (`dsh-frontend-craft`, `dsh-shaders`, `dsh-screenshot`),
`tesseract` or the OCR engine Windows ships (`dsh-ocr`), and
poppler/mutool/Ghostscript (`dsh-pdf`). Other tools are the user's own programs
(for example Docker/Podman, Ollama, `hf`, `sqlcmd`, the DeckCraft/GridCraft/
WordCraft/Sculta CLIs). None of these is redistributed here; the user installs
them, and their licenses are their own.

## What a redistributor owes

1. **The MIT terms** for vecnode-authored skills and code: keep the [LICENSE](LICENSE)
   and copyright notice with copies of this repository.
2. **The notices above** for third-party components: their license files stay
   beside their bytes, Apache NOTICE files stay with their tree, and the LGPL
   p5.js keeps its source pointer.
3. **No endorsement or relicensing** of third-party work under a different term.

If you believe something here is included without its license, open an issue and
it will be corrected or removed.
