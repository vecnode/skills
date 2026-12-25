---
name: rust-async
description: Work with async Rust beyond syntax. Covers futures and runtimes, Send and 'static across await points, blocking work, spawning and cancellation, timeouts, channels, bounded concurrency, graceful shutdown and async debugging.
whenToUse: Use when writing or reviewing Tokio or other async Rust, fixing Send or lifetime errors around await, diagnosing a stalled or leaking task, or designing bounded concurrency and shutdown for services and tools.
---

# Async Rust that behaves

`rust-workspaces`, `rust-diagnostics` and `rust-debugging` teach Cargo, compiler
messages and triage. This companion covers the runtime model that makes async
Rust different: a future does nothing until polled, `.await` yields to an
executor, and every task boundary adds ownership and cancellation rules.

Use `rust_status` to see whether the workspace already depends on an async
runtime, `cargo_check` to read the real error, and `cargo_test` to prove a
concurrency fix. The examples below are illustrations only; the crate API in
the workspace is the source of truth for the runtime version it actually uses.

## The mental model

A future is a lazy state machine. Creating it performs no work; the runtime polls
it until it is ready. An `.await` inside an async block yields control while
waiting, but it does **not** create a thread. CPU-heavy work and blocking system
calls still block the executor thread they run on.

There are several runtimes (Tokio, smol, async-std and custom executors), and
their APIs and cancellation behavior are not identical. Do not add a second
runtime or mix runtime-specific handles without a reason. Read `Cargo.toml` and
`rust_status` first. Runtime macros such as `#[tokio::main]` require the matching
dependency and feature; a review must not assume it is present because the code
is async.

## Errors that are really ownership or Send problems

- **A value held across `.await` must fit the future's `Send` requirement.**
  A standard-library mutex guard usually is not `Send`; holding it across an
  await makes the future non-`Send`. Prefer narrowing the guard to a short
  non-async block. If a lock truly must be held across await, use the async-aware
  lock from the chosen runtime and keep the critical section short.
- **Do not hold `Rc`, `RefCell` or other non-thread-safe handles across a task
  spawn.** Use `Arc` and the appropriate interior mutability when ownership is
  shared, or keep the value local to one task.
- **Spawned tasks require `'static` ownership.** Move or clone owned data into
  the task; borrowing a local variable in a long-lived `spawn` cannot work.
  Prefer explicit owned messages over wrapping references in lifetime tricks.
- **Borrowed futures and `select!`/timeouts:** dropping a future cancels it.
  If an await point is not cancellation-safe, a timeout or select branch can
  discard partial work. Check the API's cancellation behavior before racing
  operations, and buffer reads that must not lose bytes.

## Keep the runtime responsive

Blocking calls (`std::fs`, synchronous database drivers, CPU-heavy loops,
hashing large files, `std::thread::sleep`) must not sit on the async reactor.
Move them to the runtime's blocking pool or a dedicated worker thread, and bound
the number of concurrent blocking jobs. `spawn_blocking` work cannot be
force-cancelled; if the underlying call may outlive the request, document that
and choose a worker/cancellation design that actually stops it.

Yield between long CPU phases only as cooperation, not as a substitute for a
worker thread. Keep locks out of loops that also await I/O. Avoid spawning one
unbounded task per item; put a semaphore or a fixed worker pool in front of it.

## Concurrency is a design decision

- **Join a known set:** waiting for two independent futures concurrently is not
  the same as awaiting them sequentially. Use the runtime's join primitive when
  the workspace already has it, or a small owned task set.
- **Join many dynamic tasks:** a `JoinSet`-style structure lets you observe
  completions and errors without losing tasks. Each handle must be awaited or
  explicitly detached; dropping a handle does not magically stop a spawned task.
- **Channels provide backpressure only when bounded.** Prefer bounded queues for
  producer/consumer pipelines. Decide what the producer does when the queue is
  full: wait, drop, coalesce or reject. An unbounded channel can turn a slow
  consumer into unbounded memory growth.
- **Shared state:** a mutex protects data, not business ordering. Check whether a
  channel and a single owner would avoid lock contention and lost wakeups.
  Never hold a synchronous lock across an await; prefer actor-style ownership when
  state changes span multiple awaits.
- **Timeouts and retries:** set a deadline for each externally visible operation,
  distinguish cancellation from a timeout, and bound retries with jitter and a
  budget. Do not retry non-idempotent writes without an idempotency key.

## Shutdown and cancellation

Cancellation in async Rust is usually cooperative: dropping a future stops
polling it, but a spawned task keeps running until it is cancelled or aborted.
Design a shutdown path:

1. signal cancellation through a token/channel the task actually observes;
2. stop accepting new work and drain or reject in-flight work with a deadline;
3. await task handles so errors and panics are observed;
4. abort only when the deadline has passed, and report what was abandoned.

Cancellation must not lose acknowledged work or leave a lock/transaction in an
inconsistent state. Prefer committing or rolling back explicitly before an await
point that can be cancelled. Guard cleanup with RAII types that perform only
non-blocking drops; a blocking drop still runs on the reactor thread.

## Diagnose with evidence

Use `cargo_check` first: many async problems are ordinary lifetime or `Send`
errors shown with the offending await span. Read the first error and the note
that points to the held value. For a runtime stall, capture where tasks are
waiting (runtime tracing/console only if the crate already supports it) and
check for blocking calls, lock contention, unbounded queues or a missing wakeup.
Write a minimal `cargo_test` that reproduces cancellation, timeout or channel
closure rather than relying on timing. When comparing performance, state the
runtime, thread count, worker features, build profile and workload; one stopwatch
reading is not evidence.

Before handing over, state the chosen runtime assumption, the ownership and
boundedness of every task group, the cancellation path and what tests actually
passed. Do not add dependencies merely to demonstrate an API; the tools run
`cargo` offline by default and the workspace's lockfile is the contract.
