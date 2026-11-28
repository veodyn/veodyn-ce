CAPTURE_SEMANTICS = """How these tables are written:

Every table is an append-only capture. Each scheduled run of the source query
re-inserts its whole result set, stamped with one `captured_at` per run. So:

- The CURRENT state is the rows at `max(captured_at)`, never the whole table.
- `count(*)` over the whole table counts rows times snapshots. It never counts
  stations, vehicles or incidents.
- `avg(x)` over the whole table is weighted by how often the capture ran, not by
  time. Aggregate within a snapshot, or group by a rounded `captured_at` first.
- A series over history groups by a rounded `captured_at`. One point per period,
  not one point per captured row.

The two statements this makes correct:

    -- the current state
    SELECT * FROM <table> WHERE captured_at = (SELECT max(captured_at) FROM <table>)

    -- a series over history
    SELECT toStartOfHour(captured_at) AS bucket, avg(<measure>) AS value
    FROM <table> GROUP BY bucket ORDER BY bucket"""
