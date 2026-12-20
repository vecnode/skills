# Claude Code

Status: planned; installer not included.

Claude Code discovers personal skills under `~/.claude/skills` and project
skills under `.claude/skills`. See the
[Claude Code plugins overview](https://code.claude.com/docs/en/plugins/overview).

The target starts with no enabled skills. Before adding one to
`enabledSkills`, check that it works without DSH-specific tools and resources.
A generated Claude plugin or marketplace manifest can be added later without
changing the canonical skill copies in [`skills/`](../../skills/).
