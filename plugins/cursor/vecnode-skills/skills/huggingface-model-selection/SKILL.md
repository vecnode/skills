---
name: huggingface-model-selection
description: Choose a Hugging Face model, dataset or Space before downloading it. Covers task fit, licence and gating, architecture, quantisation, context, memory and disk budgets, revision pinning and file selection.
whenToUse: Use when comparing Hub repos, deciding whether a model will fit this machine, checking use terms or formats, or planning a reproducible download rather than pulling the first search result.
---

# Choosing before downloading

A Hub search result is a candidate, not a decision. A model is useful only when
its task, format, licence, context, memory cost and runtime all fit the job and
the machine. Use `hf_search` to discover, `hf_repo` to inspect the shortlist,
and `hf_download` only after the plan is explicit. This skill is the selection
step that complements `huggingface-hub` (CLI mechanics) and `huggingface-cache`
(bytes on disk).

## Write the constraints down first

Before searching, establish the facts that can eliminate a candidate:

- **Task and modality:** chat, instruction following, code, embeddings, reranking,
  vision, speech, image generation, or something else. Match the pipeline/tag and
  the actual files, not the marketing title.
- **Runtime:** Transformers, vLLM, llama.cpp, Ollama, ONNX, a browser runtime, or a
  hosted endpoint. A GGUF file is not a drop-in Transformers checkpoint, and a
  PyTorch checkpoint is not automatically a llama.cpp model.
- **Licence and access:** permissive use, attribution, share-alike, research-only
  restrictions, gated access, or an acceptable-use policy. Licence is a filter,
  not a footnote; do not recommend a gated or restricted model as if it were
  immediately downloadable.
- **Hardware and budget:** accelerator, available VRAM/RAM, free disk, acceptable
  latency, context window and concurrent users. Record whether the budget is a
  guess or a measured value.
- **Reproducibility:** production work should pin a tag or commit, not follow a
  moving branch. Decide whether an exact revision is required before comparing
  versions.

Ask only for the constraints that change the shortlist. If the user has not said,
state the assumption instead of blocking on a questionnaire.

## Discover, then inspect the shortlist

Use `hf_search` with the repo kind (`model`, `dataset` or `space`), a task or
author filter, and a small limit. Search results are a ranked starting point;
download counts and likes are evidence of attention, not proof of quality.

For every serious candidate call `hf_repo`. Read its licence, gated flag,
architecture and parameter count, storage weight, the files a consumer would
actually fetch, and whether a copy is already cached. Confirm the file formats
and sizes instead of trusting the README alone. For example, the CLI can provide
the same repository facts as JSON:

```bash
hf models info Qwen/Qwen2.5-3B-Instruct --format json
hf datasets info HuggingFaceFW/fineweb --format json
```

A useful candidate note is small and explicit:

```json
{
  "repo": "org/model",
  "task": "instruction-following",
  "license": "apache-2.0",
  "gated": false,
  "parameters": "3B",
  "format": "safetensors",
  "revision": "main"
}
```

For a model already on disk, `hf_repo` can also size a load when given the actual
free accelerator memory (`freeBytes`), context lengths and dtype. The KV-cache
rows are an estimate from the cached config; they do not replace a real load or
benchmark, and they cannot be produced for a repo that is not cached.

## Compare on the same terms

Build a short table: candidate, task fit, licence/gating, architecture,
parameters, format, storage, estimated resident memory at the chosen context,
latency evidence, runtime support and exact revision. Compare like with like:

- base versus instruct/chat variants are different products;
- BF16, FP8 and quantised scores are not interchangeable benchmarks;
- a long-context headline is not a guarantee that the weights fit;
- a model card's benchmark may use tools, prompting or hardware you do not have;
- a dataset's download size is not its uncompressed or decoded size.

Prefer the smallest candidate that clearly meets the quality bar for the task.
For a dataset, inspect the task, split, columns, sample files, size and licence;
prefer a bounded sample or `include` pattern before a multi-gigabyte download.
For a dataset repo, record why a particular subset is representative enough for
the evaluation or training job.

## Plan the download

1. Choose the exact repo id, repo type and revision. Keep one primary candidate
   and, when useful, one fallback.
2. Call `hf_download` without `confirm` first: it reports what would be fetched
   and the size before moving bytes. Use `files`, `include` or `exclude` to skip
   duplicate formats and unrelated weights; keep the requested revision.
3. State the plan to the user: disk written, main files, licence/access condition
   and why this candidate beat the alternatives. Pull only after agreement.
4. Call `hf_download` again with `confirm` set to the exact repo id, and a sensible
   `maxBytes`. Afterward verify with `hf_repo` or `hf_cache action=verify`.
5. Recheck that the runtime can read the selected format and that any gated licence
   has been accepted. Never bypass a gate or echo a token.

## Stop conditions and red flags

- **`trust_remote_code` or a custom loader:** treat repo code as executable input.
  Read it before enabling, prefer a standard architecture or safetensors load when
  possible.
- **Only pickle (`pytorch_model.bin`) weights:** `safetensors` is safer when the
  upstream repo publishes it. Do not download an arbitrary pickle just to save a
  conversion step without explaining the risk.
- **`latest` or an unpinned branch:** acceptable for exploration, not for a
  reproducible deployment. Pin a commit or tag in the final recommendation.
- **Gated or restricted licence:** report it before recommending the download.
  The user may need to accept terms in the browser or choose a permissive model.
- **Unclear format/runtime mismatch:** stop and explain the conversion or runtime
  requirement. A smaller quantised file that cannot be loaded is not a saving.
- **Memory estimate is marginal:** benchmark or load with the real context before
  claiming it fits; leave headroom for KV cache, activations and runtime overhead.

Finish with a clear recommendation, the rejected alternatives and one reason for
each, the exact download plan and any remaining uncertainty. Do not describe a
candidate as compatible until its files, revision, licence and runtime have been
checked.
