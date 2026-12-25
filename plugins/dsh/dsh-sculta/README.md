# dsh-sculta

Sculta for 3D making from the chat. Eight `sculta_*` tools and four skills over
the user's own [Sculta](https://github.com/wrong-nebula/sculta) engine, or an
official native build the plugin can download into temporary storage.

## Why this shape

A model is a `.sculta` source file in the workspace. The tools evaluate it,
render it, export from it, and inspect the result. The source is what someone
can read, diff and rebuild; previews and meshes are outputs beside it. There is
no 3D viewer tab, route, client bundle, project database, or background engine.

Sculta is not bundled. It is GPL-3.0-or-later and remains a separate program;
this package contains its own adapter code and skills, no upstream source,
WASM, or copied skill text. The macOS/Linux/Windows archive chosen by the
managed installer is an official release downloaded at the user's request.

## Tools

| Tool | What it answers |
|---|---|
| `sculta_status` | Which engine will run, its version and path, and whether it is native or the npm/WASM CLI. Read-only. |
| `sculta_engine` | Install an official native release into the plugin's OS-temp folder, or erase that folder. Needs `confirm: "install"` or `confirm: "remove"`. |
| `sculta_spec` | The reference and focused topics compiled into the installed engine (`spec`, `--topic`, `--gbnf`). |
| `sculta_eval` | Evaluate a source file; returns per-part invariants, warnings, diff and optional deterministic critique. Strict by default. |
| `sculta_render` | Write a PNG preview (view, size, shaded/section/wire/scale, optional AA) or an SVG blueprint, then return its measured dimensions/path. |
| `sculta_export` | Export a source as GLB, OBJ, STL, 3MF or STEP, defaulting to the whole scene. Checks the written header and reads native-inspectable meshes back. |
| `sculta_inspect` | Read invariants and geometric features from an existing mesh/profile with the native CLI. |
| `sculta_convert` | Convert or repair an existing workspace asset with typed unit, axis, repair, merge, section, extrude, voxel and preview options. |

All eight have closed schemas; there is no arbitrary flag passthrough. Every
engine call is an argv array with `shell: false`.

## The temporary engine

`sculta_status` does not download. Neither does plugin startup or any modeling
tool. The only network operation is an explicit call to `sculta_engine`:

1. `action: "install"`, `confirm: "install"` chooses the official archive for
   this platform and CPU (Windows x64 zip, macOS x86_64/aarch64 tar.gz, or
   Linux x86_64/aarch64 static-musl tar.gz).
2. It downloads that release asset and the release's matching `.sha256` file
   from `github.com/wrong-nebula/sculta`. SHA-256 is checked before extraction.
   The default `v0.5.1` also matches digests pinned in the package; other
   versions use the downloaded release checksum. This is integrity against the
   release, not a separately signed provenance chain.
3. The archive reader extracts exactly `sculta.exe` or `sculta` to a fresh
   staging directory under `<os temp>/dsh-sculta/engines/`. It never extracts
   an archive-controlled path. The new executable must answer `--version` with
   the requested version before it is published.
4. An ownership marker in the temp root and one in the install directory record
   what was installed. `action: "remove"`, `confirm: "remove"` deletes only a
   directory with that marker. It never changes a system install, PATH,
   `DSH_SCULTA_BIN`, project sources, or exports.

The managed copy is an official downloaded archive kept in temporary storage,
not a deliverable of the project. Remove it when finished with that machine or
let OS temp cleanup remove it. A later install with the same version reuses a
healthy copy; a failed verification publishes nothing.

## Discovery

Precedence is `DSH_SCULTA_BIN`, then a plugin-managed temp copy, then `sculta` on
PATH (including an already-installed npm package), then the standard official
install folder. `DSH_SCULTA_BIN` accepts a native executable or a path to the
npm package's `.mjs` CLI. The plugin never runs `npx`.

The native CLI has `inspect` and `convert`. The npm/WASM CLI supports the core
evaluation/render/export loop but lacks those two commands; the tools say so
rather than silently succeeding. `sculta_export` still checks the file header
on WASM and says that no read-back was available.

Requirements: Node.js 22+, and either an existing Sculta install or a user
decision to let `sculta_engine` download the official native release. The
plugin has no npm dependencies and ships no binary.

## What it deliberately does not do

- No `.blend` or `.fbx` bridge, so no implicit Blender launch.
- No STEP input (that needs the separate `sculta-cad` executable) and no
  `.sculta` input to `sculta_convert`. Use `sculta_export` for a source.
- No `npx`, updates, system installation, PATH edits or startup probes that
  contact the network.
- No persistent MCP session, transaction service or background daemon. Source
  files and ordinary copies are the history.
- No claim that a watertight mesh, a clean critique or a PNG is a manufacturable
  or safe design. The skills keep those claims separate.

## Rules the row keeps

- **Workspace scope.** Inputs must exist and resolve inside the session
  workspace, or inside an `allowRoot` authorized for that call. New output
  paths are projected through their nearest existing real parent and checked
  again after parent creation. Symlinks cannot move a path outside the scope.
- **No accidental replacement.** Exports and renders refuse an existing file
  unless `overwrite: true`. Outputs are written to a same-directory stage and
  published only after the engine exits successfully and the header is checked.
- **A script is code.** Source evaluation uses `--no-fs` by default. `fsRoot`
  names a directory inside the allowed scope for `load`/`import` when genuinely
  needed. The plugin confines its own arguments; it cannot make a malicious
  engine invocation run with fewer OS permissions.
- **Small child environment.** The engine gets only the platform variables it
  needs, not the whole environment or API keys.

## Skills

| Skill | Use |
|---|---|
| `sculta-modeling` | Source-file workflow, units, strict evaluation, spec-first syntax, safe iteration. |
| `sculta-visual-refinement` | Actually inspect renders, choose views and diagnostic modes, improve form and materials. |
| `sculta-engineering-checks` | Dimensions, invariants, contacts, sections, inspection limits and conversion checks. |
| `sculta-delivery` | Format choice, scene scope, export read-back, conversion limits, and the temporary engine's boundaries. |

The skills prefer these tools in the Harness and state the equivalent plain
`sculta` CLI workflow for other hosts. Their names are prefixed so they do not
collide with upstream's own `sculta` skill.

## Check

```sh
npm run check
```

The package check drives the schema, path policy, archive readers, discovery,
temporary installer and removal with no network and a fake CLI. If a real engine
is already present it also evaluates both examples and the skill example, writes
and measures a PNG, exports and reads back a GLB, then converts an STL on a
native build. When no engine is present it skips that round loudly; the check
never installs one. Install verification against the official release is a
separate explicit action through `sculta_engine`.
