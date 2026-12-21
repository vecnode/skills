# Cursor

Status: ready.

The plugin lives at
[`plugins/cursor/vecnode-skills/`](../../plugins/cursor/vecnode-skills/).
It uses the native [Cursor plugin layout](https://cursor.com/docs/reference/plugins):
`.cursor-plugin/plugin.json` and all skills under root `skills/`. The repository
marketplace is [`.cursor-plugin/marketplace.json`](../../.cursor-plugin/marketplace.json).

In an interactive Cursor agent session, add the marketplace and then install
`vecnode-skills` from `/plugin` at user or project scope:

```sh
/plugin marketplace add https://github.com/vecnode/skills
```

In the app, import `https://github.com/vecnode/skills` as a marketplace from
**Customize → Plugins**, then install `vecnode-skills`.

The plugin reuses the shared skill set as-is; skills that call DeepSeek
Harness-specific tools still require those tools.
