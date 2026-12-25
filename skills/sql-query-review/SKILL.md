---
name: sql-query-review
description: Write and review safe T-SQL queries with sql_query and sql_database. Read the schema first, bound results, verify reads and writes, and handle the sqlcmd grid, row limits, timeouts and transaction boundaries.
whenToUse: Use for an ad hoc query, a proposed UPDATE or DELETE, checking a result against the source tables, or reviewing a T-SQL statement before it reaches a real database.
---

# Reviewing a SQL query before it runs

`sql-server-ops` gets the server and client working; `sql-script-ingest` loads a
dump. This skill covers the next step: a short, purposeful T-SQL statement
through `sql_query`, with the target, scope and result checked before anyone
trusts the answer. `sql_query` runs one statement or a short batch through
`sqlcmd`; for a file-sized operation use `sql_script` instead.

## Establish the target and the facts

1. **Which server?** If you do not already know the connection works, call
   `sql_status` and read all four independent facts: a server, a client, the
   listening port and the host ODBC driver. A running container is not proof that
   a login works or that an application can connect.
2. **Which database?** Pass `database` explicitly whenever the query is not for
   `master`. `sql_database({ action: "list" })` lists databases. Before writing a
   query against a table, call `sql_database({ action: "tables", database })` and
   `sql_database({ action: "columns", database, schema, table })`. Do not guess
   column names from a README.
3. **Which shape?** Decide before running whether the answer should be a small
   sample, an aggregate, an existence check, a full export or a write. Use
   `sql_database({ action: "count", database, tables: [...] })` for counts rather
   than a hand-written query unless you need a filtered count.

## Write a bounded, reviewable statement

- Select only the columns needed. Include `TOP (n)` or an appropriate predicate
  when exploring; `sql_query` also has `maxRows` (2000 maximum). A row cap is a
  safety boundary, not a substitute for a sensible query.
- Qualify tables with their schema, for example `dbo.Orders`. Add `ORDER BY` when
  presenting rows; without it SQL Server may return pages in any order.
- Call out `NULL` explicitly in filters (`IS NULL`, `IS NOT NULL`) and handle
  `NULL` in arithmetic and comparisons. Do not treat an empty string like
  `NULL`.
- Use parameters where the client supports them. `sql_query` accepts literal
  T-SQL text; quote strings and escape embedded single quotes. Never paste a
  password or connection secret into the statement.
- `sql_query` prepends `SET NOCOUNT ON`; do not rely on "(1 row affected)" in the
  text output. For a write, add a following `SELECT @@ROWCOUNT AS affected` in
  the same batch when you need the count.
- The displayed result is parsed from `sqlcmd` grid output. Tabs, embedded
  newlines, very wide values and `NULL` can be hard to distinguish from their
  string spellings. When exact machine-readable values matter, return a JSON
  projection (for example `SELECT ... FOR JSON PATH`) and say that the JSON is
  the exact payload, not the grid.
- Default timeout is 120 seconds; raise `timeoutSeconds` for a genuinely long
  read and say why. `maxRows` is capped at 2000. Do not silently export or run
  `sql_script` instead just to get more rows.

## Explore, then verify

Start with a narrow read against the real database:

```tsql
SELECT TOP (10) OrderId, CustomerId, Total, CreatedAt
FROM dbo.Orders
ORDER BY CreatedAt DESC;
```

Then test the logic that the final query relies on. Compare a filtered `COUNT_BIG`
with an independent unfiltered count if the difference matters. Check totals,
distinct keys and duplicates. Look for rows the predicate excludes unexpectedly
(`NULL` is the usual reason). Run a second query that could falsify your claim
before reporting a number as final.

If a query fails, read the server's own `Msg <n>, Level <l>` line and the line
number. Fix the named column, type or syntax; do not retry a destructive or
expensive statement by guessing. If the result is truncated by `maxRows`, say
so and narrow or aggregate it.

## Handle writes with a transaction boundary

1. Restate the intended effect in one sentence and confirm the target, predicate
   and expected row count against a `SELECT` with the same `WHERE` clause.
2. When the statement can partially succeed or touch many rows, wrap it in an
   explicit transaction. Read `@@ROWCOUNT` in the same batch. Leave the
   transaction rolled back while you inspect the affected rows; commit only after
   the person agrees that the change is right.
3. Prefer a scoped `UPDATE`/`DELETE` with a bounded predicate. Do not use
   `WHERE 1=1` or disable constraints to make a statement pass.
4. For removals, inspect references and dependent data first. A successful
   `DELETE` is not proof it deleted only what was intended: verify row counts and
   the remaining related rows.
5. A batch that includes `USE`, `GO` separators or very large scripts belongs in
   `sql_script` as a file. `sql_query` is for a short statement or batch.

## Report the work

State the database and object names, what the query did, the row count or
affected count, and how that count was checked. Distinguish `rows returned` from
`rows affected`, and a server error from an empty result. If the result came from
grid parsing or `NULL` is ambiguous, say so. Never claim that a write committed
unless the transaction actually committed; never claim a load or cleanup is
complete just because the command exited without an error.

Useful follow-ups: `sql_database` for schema and counts, `sql_script` for a
reviewed .sql file, `sql_restore` for a backup with explicit MOVE clauses, and
`sql-server-ops` for connection or ODBC problems.
