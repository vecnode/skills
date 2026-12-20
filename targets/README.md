# Targets

Each target describes where an assistant looks for skills or plugins. The
descriptors are installation metadata; installer scripts are intentionally not
included yet.

| Target | Status | Delivery |
|---|---|---|
| `dsh` | Ready | Install the mirrored DSH bundles through DSH's bundle mechanism. Skills arrive inside the bundles. |
| `codex` | Planned | Link audited, non-DSH-only skills into its user or project skill root. |
| `claude-code` | Planned | Link audited, non-DSH-only skills into its user or project skill root. |

The `dsh` target receives every skill because each skill ships with its DSH
bundle. Other targets start with an empty `enabledSkills` list: a skill is
enabled there only after its instructions are checked for DSH-only tools.

To add an assistant, copy [`_template/target.json`](_template/target.json) into a
new folder, set its `id` to the folder name, document its discovery locations,
and add only verified skills to `enabledSkills`.
