# Skills /~ 🔨

<!-- badges:start -->
![Platforms: Windows, macOS, Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-4D4D4D?style=flat-square) ![Skills: 77](https://img.shields.io/badge/skills-77-2F6FEB?style=flat-square) ![Plugins: 29](https://img.shields.io/badge/plugins-29-8250DF?style=flat-square) [![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](#license)
<!-- badges:end -->

A distribution of agent plugins and skills for professional work.

## DSH plugins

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

## License

Vecnode-authored code and documentation in this distribution are released under the [MIT License](LICENSE). The upstream [vn-code project](https://github.com/vecnode/vn-code) remains separately available under the [AGPL-3.0-only license](https://github.com/vecnode/vn-code/blob/main/LICENSE). Third-party components vendored inside the bundles keep their original licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and the license files retained beside those components, such as the [Impeccable license](plugins/dsh/dsh-frontend-craft/lib/vendor/impeccable/LICENSE) and the [pdf.js license](plugins/dsh/dsh-pdf/lib/vendor/LICENSE).
