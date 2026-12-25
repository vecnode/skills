---
name: docker-image-hardening
description: Review and harden Dockerfiles and container images. Covers reproducible base-image pins, multi-stage builds, small build contexts, non-root users, secret handling, layer hygiene, runtime defaults and verification.
whenToUse: Use when writing or reviewing a Dockerfile or image build, when an image is unexpectedly large or slow to rebuild, or when checking that a container can run least-privilege in development or production.
---

# Hardening a Docker image

This is the build-time companion to `docker-cli` and `docker-compose`. Those
skills operate and inspect a running engine; this one reviews the recipe that
produced the image. A hardened image is reproducible, contains only what the
runtime needs, does not bake in credentials, and starts with the least privilege
the application can tolerate.

## Read before changing

Read the Dockerfile, every build stage it references, `.dockerignore`, the relevant
Compose service, and the dependency lockfiles. Identify:

- the base image and whether its tag is mutable (`latest`, a moving minor tag);
- build arguments and `ENV`/`ARG` values that could be secrets;
- the build context and what `.dockerignore` excludes;
- the final-stage files, package-manager caches, compilers and test assets;
- the declared `USER`, `WORKDIR`, `EXPOSE`, `HEALTHCHECK` and entrypoint;
- whether the app writes to the filesystem or needs a port below 1024.

Do not print `.env` values or secret build args in the review. Do not build,
pull or push an image unless the user asks for it; the `docker_*` tools have no
build verb, so an explicit `docker build` belongs in the shell under approval.

## The hardening checklist

### Reproducibility and provenance

Pin base images to a version and ideally a digest. A readable tag can stay in a
comment for humans, while the `FROM` line carries the immutable pin. Prefer
official or verified publisher images with a narrow distro surface. If the
project has a policy for signed images or provenance attestations, verify it
before relying on the image; otherwise report that policy as unverified.

Use one clear runtime target in multi-stage builds. Build stages may carry
compilers, headers, package caches, test fixtures and source maps; the final
stage should copy only the binary, runtime libraries, static assets and required
configuration. Order commands from least to most frequently changed so dependency
layers cache well.

### Build context and secrets

Keep `.dockerignore` tight: `.git`, local virtualenvs, `node_modules` when it is
rebuilt, test artefacts, editor files, dumps, private keys, `.env*` files and
large media that the build does not need. A smaller context is faster and avoids
accidentally sending credentials to the daemon.

Never put secrets in `ARG`, `ENV`, `RUN` arguments or a layer. Build arguments
are visible in image metadata and history; `ENV` persists in the image. Use the
builder's secret-mount facility for a transient credential, or perform the
authenticated step outside the image. Remove temporary downloads in the same
layer and do not rely on a later `RUN rm` to erase a prior layer.

Prefer downloading release artifacts with checksum verification over piping a
remote script into a shell. Avoid `ADD` from an arbitrary URL when a checked
archive copied into the context is clearer. Do not copy the whole repository
after installing dependencies if a lockfile-only copy would cache correctly.

### Runtime identity and filesystem

Create a dedicated unprivileged user and switch to it before the final
`ENTRYPOINT`/`CMD`. Do not run the application as root merely because the base
image defaults to it. Bind to an unprivileged port unless the process genuinely
needs a privileged one; map the external port in Compose or `docker_run`.

Set an explicit `WORKDIR`; copy files with ownership that matches the runtime
user. Do not `chown -R` a large dependency tree after installing it if the build
can assign ownership cleanly in the copy step. Make only the directories the app
actually writes writable; a read-only root filesystem plus a volume or tmpfs is
often appropriate, but confirm the runtime flags supported by the target
orchestrator.

Keep an explicit `HEALTHCHECK` only when it checks a real readiness endpoint
within a bounded time. Do not add a shell-based healthcheck to a distroless image
that has no shell. Document the expected process and liveness behaviour instead
of copying a generic `curl` probe that cannot work.

### Size and cache hygiene

Remove package-manager caches and compiler downloads in the same `RUN` layer that
creates them. Combine related `apt`/`apk` operations, use `--no-install-recommends`
where appropriate, and delete lists after installation. For Python, avoid copying
a host virtualenv with absolute paths into the image; install from a pinned
lock/requirements file. For Node, copy the lockfile first, use the reproducible
`npm ci`/pnpm frozen-lockfile equivalent, and prune dev dependencies in a build
stage when the runtime does not need them.

Do not chase a smaller image with `:latest`-style unpinned tools. Check whether a
distroless or slim runtime still has the CA certificates, timezone data, locales
and native libraries the application actually uses. Missing CA certificates or
libc compatibility can turn a size win into a runtime failure.

## Review and verify

Produce concrete, minimal patches to the Dockerfile or `.dockerignore`; do not
rewrite the application's build system without need. Explain the risk each change
addresses. When the user asks to run the build, use the shell:

```sh
docker build -t <local-name> <context>
```

The `dsh-docker` tools can inspect the result: `docker_images` confirms the local
image and size, `docker_inspect` reports its configuration and metadata, and
`docker_run` can smoke-test a simple container when its schema accepts the needed
ports, environment and volumes. Do not use `docker_run` to bypass stricter
runtime flags that it cannot express; use a reviewed Compose service or shell
command for those.

For a smoke test, check process startup, a real request or command, logs and exit
status. If the image is intended for Compose, run `docker-compose` checks as
well. Report what was verified and what was not: an image that builds and starts
is not thereby vulnerability-free, signed or compliant with a deployment policy.

## Common findings

| Finding | Safer replacement |
|---|---|
| `FROM image:latest` | A versioned tag plus a digest pin, updated deliberately |
| `RUN curl ... | sh` | Download a release, verify its published checksum, then run it |
| Secret passed as `--build-arg` or `ENV` | Builder secret mount or a runtime secret injection mechanism |
| Build tools in the final stage | Multi-stage build with a minimal runtime artifact |
| App runs as root | Create and switch to a dedicated non-root user |
| Whole repo copied before dependency install | Copy lockfiles first and install from them |
| Cache cleaned in a later layer | Clean in the same layer that populated the cache |
| Generic healthcheck in a distroless image | No shell probe; use an application-level endpoint or omit it |

State the base-image update policy and how the pin will be refreshed. A secure
tag that nobody updates becomes stale; make the refresh deliberate rather than
silently mutable.
