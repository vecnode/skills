# DeepSeek Harness

The DSH target mirrors the general-purpose plugin pack from
[`vecnode/vn-code`](https://github.com/vecnode/vn-code). Bundles live under
[`plugins/dsh/`](../../plugins/dsh/) in the curated order listed by `bundleOrder`.
That list is the include list for syncing, so new upstream bundles are not copied
automatically. Harness UI and profile-only bundles are intentionally omitted.

Installation uses DSH's native bundle mechanism; this repository does not
include an installer yet. Even the curated bundles can change the DSH interface,
so this is not a neutral skills-only set.

Skills are delivered by the bundles themselves. The generated flat copies in
[`skills/`](../../skills/) are not a second DSH registration path.
