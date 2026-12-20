# DeepSeek Harness

The DSH target is the full plugin pack mirrored from
[`vecnode/vn-code`](https://github.com/vecnode/vn-code). Bundles live under
[`plugins/dsh/`](../../plugins/dsh/) in the order listed by `bundleOrder`.
`dsh-vn-master` is last because it is the pack's final profile layer.

Installation uses DSH's native bundle mechanism; this repository does not
include an installer yet. The complete pack changes the DSH interface and
includes profile-wide decisions, including disabling telemetry and the bundled
browser. It is therefore not a neutral skills-only set.

Skills are delivered by the bundles themselves. The generated flat copies in
[`skills/`](../../skills/) are not a second DSH registration path.
