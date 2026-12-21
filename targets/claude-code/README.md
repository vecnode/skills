# Claude Code

Status: ready.

The plugin lives at
[`plugins/claude-code/vecnode-skills/`](../../plugins/claude-code/vecnode-skills/).
It uses the standard [Claude Code plugin layout](https://code.claude.com/docs/en/plugins/create):
`.claude-plugin/plugin.json` and all skills under root `skills/`. The marketplace
is [`.claude-plugin/marketplace.json`](../../.claude-plugin/marketplace.json).

```sh
claude plugin marketplace add vecnode/skills
claude plugin install vecnode-skills@vecnode
```

The plugin reuses the shared skill set as-is; skills that call DeepSeek
Harness-specific tools still require those tools.
