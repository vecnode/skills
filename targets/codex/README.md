# Codex

Status: planned; installer not included.

Codex discovers repository skills under `.agents/skills` and user-level skills
under `~/.agents/skills`. See the
[Codex skills documentation](https://developers.openai.com/codex/skills).

The target starts with no enabled skills. Before adding one to
`enabledSkills`, check that it works without DSH-specific tools and resources.
DSH also scans `~/.agents/skills`, so a future installer must avoid registering
the same DSH skill twice.
