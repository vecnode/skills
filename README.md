# Skills

<!-- badges:start -->
![Platforms: Windows, macOS, Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-4D4D4D?style=flat-square) ![Skills: 69](https://img.shields.io/badge/skills-69-2F6FEB?style=flat-square) ![DSH plugins: 41](https://img.shields.io/badge/DSH%20plugins-41-8250DF?style=flat-square) ![License: MIT](https://img.shields.io/badge/license-MIT-2EA043?style=flat-square)
<!-- badges:end -->

A personal distribution of the DeepSeek Harness plugins and skills I use across repositories. [vn-code](https://github.com/vecnode/vn-code) is the authoring source; this repository holds generated snapshots and the installation plan for each assistant.

## Layout

| Path | Purpose |
|---|---|
| [`plugins/dsh/`](plugins/dsh/) | DSH bundles copied from vn-code's `packages/dsh-*` packages. |
| [`skills/`](skills/) | Flat, generated copy of every skill for browsing and other assistants. |
| [`targets/`](targets/) | Per-assistant discovery paths, enabled skills and delivery notes. |
| [`catalog.json`](catalog.json) | Generated index of plugins, skills, versions and target support. |
| [`upstream.json`](upstream.json) | Source commit, DSH pin and snapshot license changes. |
| [`scripts/`](scripts/) | Sync and verification only. Installer scripts are not included yet. |

## Sync

Requires Node.js 22+ and a local vn-code checkout.

```sh
node scripts/sync-from-vn-code.mjs --source ../vn-code
node scripts/verify.mjs
```

The sync copies only `packages/dsh-*` and their skills, regenerates the catalog and snapshots, and updates this README's badge counts. It never edits vn-code. License metadata for vecnode-authored material is normalized to MIT in the snapshot; third-party license files are preserved.

## Targets

| Target | Status | Delivery |
|---|---|---|
| [DeepSeek Harness](targets/dsh/) | Ready | Full 41-bundle pack, installed through DSH's native bundle mechanism. |
| [Codex](targets/codex/) | Planned | Audited portable skills linked into its skill root. |
| [Claude Code](targets/claude-code/) | Planned | Audited portable skills linked into its skill root. |

DSH receives every skill through its bundle. Codex and Claude Code start with no enabled skills until each skill is checked for DSH-only dependencies. The full DSH pack also applies profile-wide interface and privacy settings, including disabling telemetry and the bundled browser.

## License

Vecnode-authored code and documentation in this distribution are released under the [MIT License](LICENSE). The upstream vn-code project remains separately available under AGPL-3.0-only. Third-party components vendored inside the bundles keep their original licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and the license files retained beside those components.
