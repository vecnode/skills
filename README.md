# Skills

<!-- badges:start -->
![Platforms: Windows, macOS, Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-4D4D4D?style=flat-square) ![Skills: 69](https://img.shields.io/badge/skills-69-2F6FEB?style=flat-square) ![Plugins: 44](https://img.shields.io/badge/plugins-44-8250DF?style=flat-square) [![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](#license)
<!-- badges:end -->

A distribution of agent plugins and skills for professional work.

[vn-code](https://github.com/vecnode/vn-code) is the authoring source for the DeepSeek Harness pack. The same skills are packaged here as native Codex, Claude Code and Cursor plugins.

## Use

The DSH bundles are installed through DeepSeek Harness's native bundle mechanism. The Codex, Claude Code and Cursor plugins use each assistant's native marketplace format.

Codex and Claude Code are installed from a shell:

```sh
# Codex
codex plugin marketplace add vecnode/skills
codex plugin add vecnode-skills@vecnode

# Claude Code
claude plugin marketplace add vecnode/skills
claude plugin install vecnode-skills@vecnode
```

Cursor's marketplace is added inside an interactive Cursor agent session:

```text
/plugin marketplace add https://github.com/vecnode/skills
```

Install `vecnode-skills` from `/plugin` after adding the marketplace, or import the repository as a marketplace from **Customize → Plugins** in the app.

The Codex, Claude Code and Cursor plugins reuse every skill from `skills/`. Skills that call DeepSeek Harness-specific tools still require those tools.

## Sync

Requires Node.js 22+ and a local vn-code checkout.

```sh
node scripts/sync-from-vn-code.mjs --source ../vn-code
node scripts/verify.mjs
```

Sync copies the DSH packages and skills, regenerates `skills/`, the native plugins and marketplaces, the catalog and this README's badge counts. It never edits vn-code.

## License

Vecnode-authored code and documentation in this distribution are released under the [MIT License](LICENSE). The upstream [vn-code project](https://github.com/vecnode/vn-code) remains separately available under the [AGPL-3.0-only license](https://github.com/vecnode/vn-code/blob/main/LICENSE). Third-party components vendored inside the bundles keep their original licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and the license files retained beside those components, such as the [Impeccable license](plugins/dsh/dsh-frontend-craft/lib/vendor/impeccable/LICENSE) and the [pdf.js license](plugins/dsh/dsh-pdf/lib/vendor/LICENSE).
