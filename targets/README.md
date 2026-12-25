# Targets

Each target describes how an assistant receives the shared skills. Installer
scripts are intentionally not included.

| Target | Status | Delivery |
|---|---|---|
| `dsh` | Ready | 25 curated, general-purpose mirrored DSH bundles, installed through DSH's native bundle mechanism. |
| `codex` | Ready | Native Agent Plugins package at `plugins/codex/vecnode-skills/`, exposed by `.agents/plugins/marketplace.json`. |
| `claude-code` | Ready | Native Claude Code plugin at `plugins/claude-code/vecnode-skills/`, exposed by `.claude-plugin/marketplace.json`. |
| `cursor` | Ready | Native Cursor plugin at `plugins/cursor/vecnode-skills/`, exposed by `.cursor-plugin/marketplace.json`. |
| `copilot` | Ready | Native Agent Plugins package at `plugins/copilot/vecnode-skills/`, exposed by `.github/plugin/marketplace.json`. |

Every target reuses the same skill folders. DSH receives them inside its bundles;
Codex, Claude Code, Cursor and GitHub Copilot receive generated copies inside their
standard plugin layouts. Skills that call DeepSeek Harness-specific tools still
require those tools.

To add an assistant, copy [`_template/target.json`](_template/target.json) into a
new folder, set its `id` to the folder name, and document its discovery
locations. A future native plugin needs a manifest builder in
`scripts/lib/plugin-formats.mjs` and a verification branch.
