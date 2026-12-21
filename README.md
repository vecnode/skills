# Skills

<!-- badges:start -->
![Platforms: Windows, macOS, Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-4D4D4D?style=flat-square) ![Skills: 69](https://img.shields.io/badge/skills-69-2F6FEB?style=flat-square) ![Plugins: 43](https://img.shields.io/badge/plugins-43-8250DF?style=flat-square) [![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](#license)
<!-- badges:end -->

A distribution of agent plugins and skills for professional work.

[vn-code](https://github.com/vecnode/vn-code) is the authoring source for the DeepSeek Harness pack. The same skills are packaged here as standard Codex and Claude Code plugins.

## Layout

| Path | Purpose |
|---|---|
| [`plugins/dsh/`](plugins/dsh/) | All 41 DeepSeek Harness bundles, copied from vn-code. |
| [`plugins/codex/vecnode-skills/`](plugins/codex/vecnode-skills/) | Codex plugin: portable `plugin.json` and the shared skills. |
| [`plugins/claude-code/vecnode-skills/`](plugins/claude-code/vecnode-skills/) | Claude Code plugin: `.claude-plugin/plugin.json` and the shared skills. |
| [`.agents/plugins/marketplace.json`](.agents/plugins/marketplace.json) | Repository marketplace for Codex. |
| [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) | Marketplace for Claude Code. |
| [`skills/`](skills/) | Flat, generated copy of every skill. |
| [`targets/`](targets/) | Per-assistant descriptions and delivery notes. |
| [`catalog.json`](catalog.json) | Generated index of plugins, skills, versions and target support. |
| [`scripts/`](scripts/) | Sync and verification only. Installer scripts are not included yet. |

## Use

The DSH bundles are installed through DeepSeek Harness's native bundle mechanism. The Codex and Claude Code plugins use each assistant's marketplace format:

```sh
# Codex
codex plugin marketplace add vecnode/skills
codex plugin add vecnode-skills@vecnode

# Claude Code
claude plugin marketplace add vecnode/skills
claude plugin install vecnode-skills@vecnode
```

The Codex and Claude Code plugins reuse every skill from `skills/`. Skills that call DeepSeek Harness-specific tools still require those tools.

## Sync

Requires Node.js 22+ and a local vn-code checkout.

```sh
node scripts/sync-from-vn-code.mjs --source ../vn-code
node scripts/verify.mjs
```

Sync copies the DSH packages and skills, regenerates `skills/`, both native plugins, both marketplaces, the catalog and this README's badge counts. It never edits vn-code.

## License

Vecnode-authored code and documentation in this distribution are released under the [MIT License](LICENSE). The upstream [vn-code project](https://github.com/vecnode/vn-code) remains separately available under the [AGPL-3.0-only license](https://github.com/vecnode/vn-code/blob/main/LICENSE). Third-party components vendored inside the bundles keep their original licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and the license files retained beside those components, such as the [Impeccable license](plugins/dsh/dsh-frontend-craft/lib/vendor/impeccable/LICENSE) and the [pdf.js license](plugins/dsh/dsh-pdf/lib/vendor/LICENSE).
