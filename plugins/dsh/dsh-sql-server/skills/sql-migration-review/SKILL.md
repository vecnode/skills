---
name: sql-migration-review
description: Plan and review SQL Server schema and data migrations with sql_query and sql_database. Covers expand-contract rollout, idempotent guards, batched backfills, locking, rollback, verification and application compatibility.
whenToUse: Use before changing a table, constraint, index or data set in a deployed database, or when reviewing a migration script for safety, reversibility and compatibility with the running application.
---

# Reviewing a SQL Server migration

`sql-query-review` handles a single query; `sql-server-ops` and
`sql-script-ingest` cover connection and bulk loading. A migration is a
coordinated change over time: schema, existing rows and the application may be
on different versions during rollout. Review the plan before executing any DDL or
bulk update.

## 1. Establish the current state

Call `sql_status` if the connection is unknown, then use `sql_database` to
confirm the database, tables and exact columns. Read the current constraints,
indexes, views and procedures that reference the object before changing it.
`sql_query` can return definitions from the catalog; use a narrow query and
record the database and schema explicitly.

Measure size and risk with `sql_database({ action: "count", ... })` or a
`COUNT_BIG(*)` query. Note whether the table is empty, large, hot, or written by
multiple services. Check the server version/edition when a feature depends on
it. Confirm maintenance windows, backup/restore expectations and whether the
user wants a reversible change. `sql_script` is the tool for a reviewed .sql
file; `sql_query` is for a short statement or batch.

## 2. Choose an expand-contract shape

Prefer small, compatible steps over a single destructive megamigration:

1. **Expand:** add the new nullable column/table/index without removing the old
   shape. Keep old and new writes compatible during rollout.
2. **Backfill:** copy existing values in bounded, restartable batches. Record
   the key range or watermark used for each batch and the number of rows changed.
3. **Dual-write or compatibility layer:** make the application write both shapes
   or read the new shape with a fallback, in a deploy that is independent of the
   DDL.
4. **Verify and switch reads:** check row counts, nulls, duplicates and business
   invariants; switch the application to the new path only after verification.
5. **Contract:** remove the old column or compatibility code in a later,
   separately reviewed deploy. Destructive `DROP` is not part of a first rollout.

For a rename, consider adding the new name plus a compatibility view or retained
old column rather than renaming in place. For a type or nullability change,
expand to a new column when an in-place `ALTER` would rewrite or lock a large
table unpredictably, then validate and swap in stages.

## 3. Make every batch idempotent and bounded

- Guard DDL with existence checks so a retried migration does not fail halfway or
  create a second index/constraint. Put the same guard at the right object scope
  (schema, table, constraint, index).
- Use `SET XACT_ABORT ON` for a transaction that must fail atomically, and a
  sensible lock/session timeout. A blocked DDL statement can hold locks for the
  whole table; test the lock profile, not only syntax.
- Backfill in deterministic key order with batch sizes matched to log growth and
  transaction log capacity. Commit each batch or use a clearly documented
  restart strategy; avoid one million-row transaction unless the risk is known.
- Make the predicate for each batch explicit and record the last processed key.
  Re-running a batch must not double-update or duplicate rows. Check `@@ROWCOUNT`
  after each write; `sql_query` prepends `SET NOCOUNT ON`, so do not depend on
  row-count messages.
- Prefer set-based statements for normal updates, but do not trade away
  restartability. Avoid cursors unless the per-row operation truly needs them.

An illustrative guard shape follows; adapt identifiers to the reviewed schema:

```tsql
IF COL_LENGTH('dbo.Example', 'NewColumn') IS NULL
BEGIN
  ALTER TABLE dbo.Example ADD NewColumn int NULL;
END;
```

## 4. Rehearse and verify

Run the migration first in a scratch database or a transaction that you can roll
back after inspecting results, when that matches the risk. Use
`sql_database({ action: "create", ... })` only when the user agrees to creating a
scratch database; do not overwrite a restore target. For each step check:

- before/after row counts, null count in new columns and duplicate keys;
- `@@ROWCOUNT` per write batch and whether a retry changes zero rows;
- constraints, indexes and dependent objects are valid and enabled;
- totals or checksums of transformed values match the source;
- a representative application query using the new shape returns the expected
  rows with acceptable plan/performance.

If a check fails, stop and report the exact batch/statement. Do not continue to
the contract phase or hide a partial rollout. Remember that `sql_query`'s grid
output can make tabs/newlines/`NULL` ambiguous; use aggregate checks or a JSON
projection when exact values matter.

## 5. Always have a way back

Record the rollback for each phase:

- **Expand/backfill:** stop before switching reads; drop the new object only if
  the user confirms no application depends on it, or leave it dormant.
- **App switch:** redeploy the old code path; do not drop the old shape until the
  rollback window has passed.
- **Contract:** a dropped column or deleted data cannot be undone by a script
  without a verified backup. That is a separate destructive change with explicit
  approval and a tested restore.

Never call a backup a rollback unless a restore was actually tested. The tools
can restore a `.bak` with explicit `MOVE` clauses, but they do not take backups.

## Report the review

Give the reviewed object and database, the migration phases, the rollback for
each phase, the batch/predicate and expected row counts, the checks that passed,
and any checks that remain unrun (for example a production-size rehearsal). Say
what was executed and what is only a proposal. A syntactically valid script is
not a safe migration until its compatibility and data effects are stated.
