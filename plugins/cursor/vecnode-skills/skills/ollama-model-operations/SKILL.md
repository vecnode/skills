---
name: ollama-model-operations
description: Manage Ollama models on this machine with ollama_status and ollama_models. Inventory models, inspect capabilities and architecture, preview and confirm pulls, unload models, benchmark changes, and delete only with explicit approval.
whenToUse: Use when choosing, pulling, inspecting, changing, benchmarking or removing a local Ollama model, or when a model referenced by ollama_run or ollama_embed is missing or does not fit the machine.
---

# Ollama model operations

The API skill teaches requests; the metrics skill teaches measurement; the
Python skill teaches the client library. This skill is the **model lifecycle**:
what is installed, whether it can do the job, whether it fits, how to change it,
and how to remove it without making an expensive mistake.

## Start from the machine's inventory

Call `ollama_status` first. It is read-only and tells you whether the daemon
answers, which CLI is available, which models exist on disk (tag, family,
parameter size, quantization, bytes and digest) and which are loaded now (context
length, processor split and expiry). A daemon that is down is an answer: report
the address, the CLI version if known, and `ollama serve`. This row never starts
the daemon.

Then inspect a candidate with `ollama_models({ action: "show", model: tag })`.
Read the capabilities, parameter size, quantization, context/architecture facts
and template before assuming it can chat, reason or embed. A model is a large
binary artifact: the `bytes` column is its disk footprint, not its resident
memory. `ollama_status` reports the currently loaded model's context and VRAM
share, but only a real call or benchmark can tell you whether a new model fits
comfortably.

Use `ollama_models({ action: "list" })` when you need the flat list and total
bytes. When no model is installed, say so and pull one only after the person
chooses the tag.

## Pull a model without surprised downloads

1. Call `ollama_models({ action: "pull", model: tag })` **without** `confirm`.
   Nothing is downloaded. Read what the tool says it would download, including
   the size if the tag is already known, and the exact command.
2. Tell the person the model tag and estimated download size. Pulling writes
   gigabytes to disk and may take minutes. Proceed only after they agree.
3. Call it again with the same `model` and `confirm: tag`. The confirmation must
   repeat the exact tag. Raise `timeoutSeconds` up to 3600 for a slow connection
   when appropriate, and never start several pulls at once.
4. After a successful pull, call `ollama_models({ action: "show", model: tag })`
   or `ollama_status` to confirm the model is present and read its digest. A CLI
   exit or a progress line is not a substitute for the final list.

If the pull fails partway, report the daemon's error and what remains on disk.
Do not delete a partially downloaded model unless the person asks for cleanup.

## Change a model, or create one from a Modelfile

The five `dsh-ollama` tools expose `list`, `show`, `pull` and `delete` on
`ollama_models`; they do **not** create, copy or push models. For a Modelfile
change, use the `ollama` CLI or the REST endpoints documented in `ollama-api`
(`/api/create`, `/api/copy`) only when the task asks for it. For example, a
Modelfile-based build is the CLI operation `ollama create <new-name> -f Modelfile`.
Inspect the resulting model with `ollama_models show` afterward.

State the template and parameters that changed. Do not silently overwrite an
existing tag that another workflow may use; prefer a new tag unless the person
names the existing one and confirms the replacement. Quantization or a larger
context can change the model's accuracy, memory use and speed; record which one
you changed.

## Benchmarks are the proof, not the model card

After pulling, changing or switching a model, use `ollama_bench` when the
question is speed or fit. A single `ollama_run` is a sample, not a benchmark.
Report at least the median and spread from 3 or more measured runs (5 or more
when practical), with the same prompt, model digest, `num_ctx`, temperature and
seed across comparisons. Keep cold and warm runs separate; `cold: true` unloads
the model first so the first measured run pays the load. Change one variable at a
time, such as model, quantization or context, and compare only on the same
machine and prompt. Use `ollama-inference-metrics` for the arithmetic and the
wording of tok/s and TTFT.

## Unload, delete and free disk

- `ollama_run` and `ollama_embed` accept `keep_alive`; `0` unloads after the
  call, while a longer duration or `-1` keeps the model resident. Use
  `ollama_status` to confirm what is loaded and its expiry. Do not leave a model
  pinned with `-1` unless the person wants it kept resident.
- To delete, first call `ollama_models({ action: "delete", model: tag })`
  without `confirm` to get the read-only preview. Then explain that deletion is
  irreversible without re-downloading. Require explicit agreement for that exact
  tag before calling again with `confirm: tag`. Never delete a model merely
  because it is unused. Never pass a different model's tag as confirmation.
- After deletion, call `ollama_status` or `ollama_models list` to verify the tag
  is gone and report the remaining catalog. A successful command is not evidence
  that the disk was freed.
- Treat `ollama pull`, `ollama delete`, and model creation as writes. If a
  request is only exploratory, leave the catalog untouched.

## Read failures before changing anything

| Result | What to check |
|---|---|
| Daemon unreachable | `ollama_status` names the address and `ollama serve`; the tools do not start it for you. A remote `OLLAMA_HOST` is refused unless the person explicitly enables it. |
| Model tag not found | Run `ollama_models list`; choose an existing tag or ask before pulling. Do not guess a similar tag. |
| Capability refused | `ollama_models show` reports whether it is a completion or embedding model; choose a model with the needed capability. |
| Out of memory or slow decode | Compare smaller quantizations, lower `num_ctx`, loaded models, and the processor split in `ollama_status`; benchmark the change before claiming an improvement. |
| Pull or call timeout | Check disk space and the daemon, then retry once with an appropriate timeout after explaining why; do not launch parallel downloads. |

The whole job is inspect, take the smallest authorized action, then verify the
new state with the tool that measured it.
