# GitHub Copilot

Status: ready.

The plugin lives at
[`plugins/copilot/vecnode-skills/`](../../plugins/copilot/vecnode-skills/).
It uses the portable [Agent Plugins 1.0 layout](https://docs.github.com/en/copilot/concepts/customizations/plugins):
a root `plugin.json` with the canonical `$schema` and all skills under root `skills/`.
The repository marketplace is
[`.github/plugin/marketplace.json`](../../.github/plugin/marketplace.json).

Install through Copilot CLI:

```sh
copilot plugin marketplace add vecnode/skills
copilot plugin install vecnode-skills@vecnode
```

For local testing without installing, run
`copilot --plugin-dir ./plugins/copilot/vecnode-skills` and confirm the skills
with `/skills list` in the session.

The plugin reuses the shared skill set as-is; skills that call DeepSeek
Harness-specific tools still require those tools.
