# Skills /~ 🔨

<!-- badges:start -->
![Platforms: Windows, macOS, Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-4D4D4D?style=flat-square) ![Skills: 77](https://img.shields.io/badge/skills-77-2F6FEB?style=flat-square) ![Plugins: 29](https://img.shields.io/badge/plugins-29-8250DF?style=flat-square) [![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](#license)
<!-- badges:end -->

A distribution of agent plugins and skills for professional work.

## Plugins

| Package | Skills |
|---|---|
| `dsh-comfyui` | `comfyui-api`, `comfyui-cli`, `comfyui-fundamentals`, `comfyui-node-class`, `comfyui-projects`, `comfyui-workflow-json` |
| `dsh-deckcraft` | `deckcraft-commands`, `deckcraft-deck`, `deckcraft-export` |
| `dsh-diagrams` | `diagram-design`, `mermaid-diagrams`, `paper-figures`, `tikz-diagrams` |
| `dsh-docker` | `docker-cli`, `docker-compose` |
| `dsh-frontend-craft` | `frontend-craft` |
| `dsh-gridcraft` | `gridcraft-commands`, `gridcraft-export`, `gridcraft-sheets` |
| `dsh-huggingface` | `huggingface-cache`, `huggingface-hub` |
| `dsh-hyperframes` | `html-ui-animation`, `hyperframes-composition`, `hyperframes-render` |
| `dsh-image-upscale` | `image-upscale` |
| `dsh-media` | `ffmpeg-cli`, `ffprobe-cli` |
| `dsh-ocr` | `ocr-reading` |
| `dsh-ollama` | `ollama-api`, `ollama-inference-metrics`, `ollama-model-operations`, `ollama-python` |
| `dsh-openframeworks` | `openframeworks-prototypes` |
| `dsh-p5js` | `p5js-prototypes` |
| `dsh-pdf` | `pdf-analysis` |
| `dsh-rea` | `rea-ethics`, `rea-investigate`, `rea-javascript`, `rea-native`, `rea-rebuild` |
| `dsh-research` | `research-ethics`, `research-formats`, `research-methods`, `research-project`, `research-review`, `research-sources`, `research-verification`, `research-writing` |
| `dsh-rust-dev` | `rust-debugging`, `rust-diagnostics`, `rust-ui-apps`, `rust-workspaces` |
| `dsh-screenshot` | `app-tour`, `readme-media`, `screenshot-surfaces` |
| `dsh-sculta` | `sculta-delivery`, `sculta-engineering-checks`, `sculta-modeling`, `sculta-visual-refinement` |
| `dsh-shaders` | `fragment-shaders`, `glsl-fundamentals`, `shader-debugging`, `shader-isf-ffgl`, `shader-web` |
| `dsh-sql-server` | `sql-query-review`, `sql-script-ingest`, `sql-server-ops` |
| `dsh-supercollider` | `supercollider-language`, `supercollider-live-coding`, `supercollider-projects`, `supercollider-scout-docs`, `supercollider-synthdefs` |
| `dsh-tables` | `paper-tables`, `table-qa` |
| `dsh-wordcraft` | `wordcraft-commands`, `wordcraft-documents`, `wordcraft-export` |

## Use

The DSH bundles are installed through DeepSeek Harness's native bundle mechanism. The Codex, Claude Code, Cursor and GitHub Copilot plugins use each assistant's native marketplace format.

Codex, Claude Code and GitHub Copilot are installed from a shell:

```sh
# Codex
codex plugin marketplace add vecnode/skills
codex plugin add vecnode-skills@vecnode

# GitHub Copilot
copilot plugin marketplace add vecnode/skills
copilot plugin install vecnode-skills@vecnode

# Claude Code
claude plugin marketplace add vecnode/skills
claude plugin install vecnode-skills@vecnode
```

Cursor's marketplace is added inside an interactive Cursor agent session:

```text
/plugin marketplace add https://github.com/vecnode/skills
```

Install `vecnode-skills` from `/plugin` after adding the marketplace, or import the repository as a marketplace from **Customize → Plugins** in the app.

The Codex, Claude Code, Cursor and GitHub Copilot plugins reuse every skill from `skills/`. Skills that call DeepSeek Harness-specific tools still require those tools.

## Sync

Requires Node.js 22+ and a local vn-code checkout.

```sh
node scripts/sync-from-vn-code.mjs --source ../vn-code
node scripts/verify.mjs
```

Sync copies the curated DSH packages and skills, regenerates `skills/`, the native plugins and marketplaces, the catalog and this README's badge counts. It never edits vn-code.

## Third-party content the pack vendors

Some bundles carry somebody else's work inside them. Nothing is fetched at run
time except an explicit download tool the user asks for (`dsh-sculta`'s temporary
Sculta engine is one) — the profile installs a bundle as a live link, so an
engine the plugin needs on both sides of the app has to be on disk — and every
vendored tree keeps its upstream `LICENSE` beside its bytes. The full record,
including runtime downloads and redistributor obligations, is in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

| what | bundles | how it is kept honest |
|---|---|---|
| **Mermaid** 11.17.2 (`lib/vendor/mermaid.min.js`) | `dsh-diagrams` | `node plugins/dsh/dsh-diagrams/vendor/build.mjs --check` re-hashes the recorded sha256 |
| **Diagram Design** — 204 worked examples, 44 documented visual types, 62 reference documents, MIT, [`cathrynlavery/diagram-design`](https://github.com/cathrynlavery/diagram-design) | `dsh-diagrams` | `node plugins/dsh/dsh-diagrams/vendor/design/build.mjs --check` re-hashes the whole 277-file tree OFFLINE against a pinned commit |
| **pdf.js** 6.3.289 (`lib/vendor/pdf.min.mjs` + worker, cmaps, fonts, wasm) | `dsh-pdf` | `node plugins/dsh/dsh-pdf/vendor/build.mjs --check`, per-file hashes plus a digest per tree |
| **Impeccable** 4.6.0 (`@2f46b7a`, Apache-2.0) — the 24-command skill corpus and 41 references, the 61-rule registry, and the detector built from the same `crates/core` + `crates/foundation` to `detect_bg.wasm` (4,558,054 bytes) + its CommonJS glue | `dsh-frontend-craft` | `node plugins/dsh/dsh-frontend-craft/vendor/impeccable/build.mjs --check` re-hashes every vendored file offline against a pinned commit; the engine is built HERE from that pin (`build-engine.mjs`, 54 s cold) with its Apache `LICENSE` and `NOTICE.md` beside it, and `VERSION.json` records the four textual transforms as well as every byte |
| **Radiant** — 106 shader pages, 79 extracted fragment sources, MIT, [`pbakaus/radiant`](https://github.com/pbakaus/radiant) | `dsh-shaders` | `node plugins/dsh/dsh-shaders/vendor/radiant/build.mjs --check` re-derives the catalogue from the committed pages OFFLINE; pages are byte-identical, and the two that are not statically extractable are named with the reason |
| **shader-skills** — 20 GLSL modules, 11 templates, 11 gallery pieces, 14 references, MIT, [`gokayfem/shader-skills`](https://github.com/gokayfem/shader-skills) | `dsh-shaders` | `node plugins/dsh/dsh-shaders/vendor/shader-skills/build.mjs --check` re-derives the dependency closure offline, and the catalogue records which gallery piece proves each template |
| **awesome-glsl** — a 48-link curated index (no shader code), MIT, [`vanrez-nez/awesome-glsl`](https://github.com/vanrez-nez/awesome-glsl) | `dsh-shaders` | `node plugins/dsh/dsh-shaders/vendor/glsl-links/build.mjs --check` proves `links.json` still matches the vendored markdown |
| **p5.js** 1.11.13 (`lib/vendor/p5.min.js`, LGPL-2.1) | `dsh-p5js` | `node plugins/dsh/dsh-p5js/vendor/build.mjs --check` re-hashes the recorded bytes offline. 1.x on purpose: it is the last line with a self-contained classic-script browser build, which is what a run opened straight off the filesystem needs |
| **Academic presentation best practices** — David Hirshleifer's checklist (PDF) plus a distilled reference, MIT, [`Gabberflast/academic-pptx-skill`](https://github.com/Gabberflast/academic-pptx-skill) | `dsh-deckcraft` | `node plugins/dsh/dsh-deckcraft/checks/check-deck.mjs` re-hashes the committed PDF against `reference/SOURCE.md` and asserts the distillation still cites the source |

A vendored tree names its pin in a `SOURCE.json`/`VERSION.json` and — where the
copy differs from upstream at all — says so in a `NOTICE.md`: the Diagram Design
kit is line-ending-normalized to LF so a Windows checkout cannot report phantom
drift, and that is the only change to it. A pin bump is deliberate — `--update-pin`,
rebuild, review the diff, run the package's own check.

## License

Vecnode-authored code and documentation in this distribution are released under the [MIT License](LICENSE). The upstream [vn-code project](https://github.com/vecnode/vn-code) remains separately available under the [AGPL-3.0-only license](https://github.com/vecnode/vn-code/blob/main/LICENSE). Third-party components vendored inside the bundles keep their original licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and the license files retained beside those components, such as the [Impeccable license](plugins/dsh/dsh-frontend-craft/lib/vendor/impeccable/LICENSE) and the [pdf.js license](plugins/dsh/dsh-pdf/lib/vendor/LICENSE).
