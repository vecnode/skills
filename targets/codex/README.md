# Codex

Status: ready.

The plugin lives at [`plugins/codex/vecnode-skills/`](../../plugins/codex/vecnode-skills/).
It uses the portable [Agent Plugins layout](https://developers.openai.com/plugins/build/plugins):
a root `plugin.json` and all skills under root `skills/`. The repository
marketplace is [`.agents/plugins/marketplace.json`](../../.agents/plugins/marketplace.json).

```sh
codex plugin marketplace add vecnode/skills
codex plugin add vecnode-skills@vecnode
```

The plugin reuses the shared skill set as-is; skills that call DeepSeek
Harness-specific tools still require those tools.
