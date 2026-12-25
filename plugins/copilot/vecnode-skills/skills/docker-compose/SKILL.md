---
name: docker-compose
description: Work with Docker Compose projects alongside the dsh-docker tools. Read the compose model, inspect the project's services, logs and health, run lifecycle commands through the shell, and remove stacks without losing volumes.
whenToUse: Use when a repository has compose.yaml, compose.yml, docker-compose.yml or docker-compose.yaml, when a task mentions docker compose up or down, or when dsh-docker already shows containers labelled for a Compose project.
---

# Docker Compose projects

`docker-compose` is the companion to `docker-cli`. The nine `docker_*` tools do
not manage Compose stacks: they have no compose verb, no project model and no
`exec`. Compose belongs to the repository and the shell. Use this skill to join
the two surfaces safely: read the project first, run Compose commands through
the shell under the normal approval policy, and use `docker_*` to verify what
the engine actually did.

## 1. Find the project before changing it

Look for `compose.yaml`, `compose.yml`, `docker-compose.yml` or
`docker-compose.yaml` at the repository root and in the directory the person
names. Note any `-f` overlay files, `--profile` names and the Compose project
name. Read the file before running it: image or build, command, ports, volumes,
bind mounts, `env_file`, `depends_on`, healthchecks and restart policy all change
what a later command means. Do not print secret values from `.env` or `env_file`.

Use the modern `docker compose` plugin, not the legacy `docker-compose` binary,
unless the project or person explicitly requires the old binary. Run from the
project directory or pass the same `-f` and `-p` flags consistently. When a dev
server is involved, host port collisions are common; inspect the published ports
before assuming a service is reachable.

## 2. Check the engine and the existing project

Call `docker_state` first. If the daemon is asleep, `docker_start` is the tool
that can wake Docker Desktop or Podman; a Linux system service that needs sudo is
reported, never started by this plugin.

Then ask Compose what belongs to the project:

```sh
docker compose config --services
docker compose ps --all
```

`docker compose ps --all` shows one-shot and exited services as well as running
ones. For container-level facts, pass a container id or name from that output to
`docker_inspect`, and use `docker_logs` when container logs are the clearest.
Completed containers are expected for migrations and seed jobs; do not restart
them just because they are exited.

Mapping a service to a container: read the `com.docker.compose.project` and
`com.docker.compose.service` labels from `docker_inspect`. Do not guess that a
container named like the service is necessarily managed by this project.

## 3. Run the smallest lifecycle action

- **Start or update:** `docker compose up -d` starts the requested services.
  Build only when an image needs rebuilding, and pull only when the request
  calls for it or the compose file changes the image. Afterward run
  `docker compose ps` and inspect any service that is not healthy.
- **One service:** name it, for example `docker compose up -d api`. Use
  `--profile` only when the person selected that profile; profiles are explicit
  scope, not a default expansion.
- **Logs:** `docker compose logs --tail 200 <service>` follows the Compose
  project. `docker_logs` is equivalent for one known container and separates
  stdout from stderr.
- **Restart or stop:** prefer `docker compose restart <service>` or
  `docker compose stop <service>` over ad hoc removal, so Compose keeps its
  bookkeeping consistent.
- **Rebuild after a code change:** state whether the service uses a bind mount or
  an image. A bind mount can pick up source edits on restart; a Dockerfile-built
  image needs `docker compose build` or `up --build`. Do not rebuild everything
  for one service.
- **One-off commands:** there is no `docker_exec` tool. If the task requires a
  command inside a service, the candidate is `docker compose exec <service> ...`
  (or `run --rm` for a one-shot), executed through the shell under approval. Do
  not use this to bypass the person's permission model.

Do not replace Compose-managed containers with `docker_run`. Compose owns their
names, networks, labels and dependency order; an ad hoc replacement breaks that
record and usually fails on a name or port conflict.

## 4. Verify the result

Run `docker compose ps --all` and inspect the relevant container with
`docker_inspect`. Check state, exit code, health, published ports and mounts.
Read logs when a service is restarting or exited. When the request is about a
reachable service, test from the host at the published port or ask the project's
own health check. Report what is running, what exited and what is still
unhealthy; a successful `up` command alone is not proof the service works.

## 5. Stop, remove and protect data

- `docker compose stop` leaves containers for a later start.
- `docker compose down` removes this project's containers and its default
  network. Named volumes survive; `down -v` also deletes named volumes and is a
  separate, destructive request. Ask before using `-v`, and never use it just to
  clear a startup error.
- `--remove-orphans` can delete containers from an older Compose file. Inspect
  `docker compose ps --all` first and use it only when the person agrees the
  project scope is the whole stack.
- For a single service, `docker compose rm <service>` removes a stopped
  container. For a running one, use `docker compose stop` first and confirm
  before force-removing.
- Do not call `docker_action` to prune or remove containers that Compose owns
  unless the person explicitly asks for direct engine cleanup. Compose will
  recreate them, and a prune can take data or resources beyond the request.

## Recovering from the usual failures

| Symptom | First check |
|---|---|
| `docker compose` is unknown | The Compose v2 plugin is not installed for this engine; report it and use the legacy binary only if the person confirms. |
| Name already in use | `docker_inspect` the existing name and read its Compose labels. It may be another project or a stale standalone container; never delete it to make room without agreement. |
| Port already allocated | `docker_ps` and `docker_inspect` find the listener's owner. Propose a different host port or stop the right project; do not kill an unknown process. |
| Service exits immediately | `docker compose ps --all`, then `docker_inspect` and logs. A migration that exits 0 is normal; a restart loop is not. |
| Environment variable missing | Check the Compose file's `env_file`, variable substitution and the shell environment. Do not print secret values or commit a populated `.env`. |
| Engine says no | `docker_state` is the answer (`NO_CLI` or `ENGINE_DOWN`); follow its next command. |

If the shell is unavailable, do not pretend a Compose action ran. Use `docker_*`
for read-only inspection of containers already present and state the exact
Compose command the person should run.
