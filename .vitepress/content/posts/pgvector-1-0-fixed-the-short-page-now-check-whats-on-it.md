---
date: "2027-01-01T02:16:29.000-08:00"
tags: ["ai", "rag", "embeddings", "typescript", "pgvector"]
draft: false
title: "pgvector 1.0 Fixed the Short Page. Now Check What's on It"
image: "/images/posts/pgvector-1-0-fixed-the-short-page-now-check-whats-on-it.jpg"
topic: "ai"
description: "pgvector 1.0 stops filtered searches from returning too few rows, but a full page can still miss the best matches. Measure recall per tenant and fix it."
---

Here's a classic pgvector bug. You add an HNSW index, search gets fast, and then one customer reports that it barely finds anything. You asked for 10 chunks and got one. Their documents are in the table. The query is correct. No error is logged.

pgvector 1.0, [released December 8](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md), changes a default that makes this much rarer. That's good news with a catch: a short page was at least a symptom you could see. What's left is a full page of results that isn't quite the right one.

## Why filters and HNSW don't get along

Here's the query behind most multi-tenant RAG features:

```sql
select id, content
from chunks
where tenant_id = $1
order by embedding <=> $2
limit 10;
```

It reads as "filter, then find the nearest." With an HNSW index, Postgres does the reverse. The index knows about vectors and nothing about tenants, so it returns nearby candidates from everyone, and the `where` clause discards the rest.

The index collects about 40 candidates by default (`hnsw.ef_search`). If a tenant owns 10% of the table, roughly 4 survive.

Version 0.8 added iterative scans, which keep pulling candidates until the limit is met, but you had to turn them on. In 1.0 they're on by default for HNSW, using `strict_order`. Check what you're running, because a hosted database may well be behind:

```sql
select extversion from pg_extension where extname = 'vector';

-- On 0.8.x, opt in yourself:
alter database mydb set hnsw.iterative_scan = 'strict_order';
```

## Ten rows is not the right ten rows

I wanted to see what the new default buys, so I ran pgvector 1.0 in [PGlite](https://pglite.dev) with 20,000 synthetic 128-dimension vectors and 100 queries. Recall here means the share of the true top 10 that came back. These are the results for a tenant owning 1% of the rows:

| Setup                            | Avg rows returned | Recall |
| -------------------------------- | ----------------- | ------ |
| Iterative scan off (old default) | 0.6               | 6%     |
| `strict_order` (1.0 default)     | 10                | 83%    |
| `relaxed_order`                  | 10                | 95%    |
| B-tree index on `tenant_id`      | 10                | 100%   |

The new default is a huge improvement. It also returned a full page every time while missing about one in six of the best matches. Your numbers will differ with real embeddings, so treat mine as a reason to measure, not a benchmark.

Measuring is cheap, because Postgres can compute the exact answer. Turn off index scans for one transaction and compare:

```ts
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

const SEARCH = `
  select id from chunks
  where tenant_id = $1
  order by embedding <=> $2::vector
  limit 10`;

export async function recallAt10(tenantId: number, embedding: number[]) {
  const params = [tenantId, JSON.stringify(embedding)];
  const client = await pool.connect();
  try {
    const approx = await client.query(SEARCH, params);

    await client.query("begin");
    await client.query("set local enable_indexscan = off");
    const exact = await client.query(SEARCH, params);
    await client.query("commit");

    if (exact.rows.length === 0) return null; // tenant has no chunks
    const found = new Set(approx.rows.map((r) => r.id));
    const hits = exact.rows.filter((r) => found.has(r.id)).length;
    return hits / exact.rows.length;
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
```

Run it over a sample of real queries, and report it per tenant size. An average across all traffic is dominated by your biggest customers, who have the least to worry about. The exact query scans the table, so point it at a replica or run it off-peak.

## Fixes, in the order I'd try them

**Index the filter column.** It's the first thing [pgvector's docs](https://github.com/pgvector/pgvector#filtering) suggest, and it's easy to skip because it isn't a vector feature:

```sql
create index on chunks (tenant_id);
analyze chunks;
```

Now Postgres has a choice. For my 1% tenant it stopped using HNSW, fetched that tenant's 200 rows, and sorted them exactly. Perfect recall, and faster too. For a tenant with 10% of the rows, it stayed on HNSW, where recall was already 97.5%. Confirm which plan you're getting with `explain analyze`.

**Try `relaxed_order`.** It trades strict distance ordering for better recall. Rows can come back slightly out of order, which rarely matters if you're pasting them into a prompt or reranking them anyway.

**Partition when tenants are the whole design.** With `partition by list (tenant_id)`, each partition gets its own HNSW index, so other tenants' vectors can't crowd out yours. It suits dozens of large tenants better than a hundred thousand tiny ones, and primary keys have to include `tenant_id`.

Two limits to know about before you call it done:

- **Iterative scans give up.** They stop after roughly 20,000 tuples (`hnsw.max_scan_tuples`) or when they hit a memory cap. My whole table was 20,000 rows, so I never reached it. When I lowered the cap to 2,000, a tenant with 0.1% of the rows went back to getting about 2 results. On a table with millions of rows, the default cap can do the same to your small tenants.
- **Distance filters can get slower.** The [upgrade notes](https://github.com/pgvector/pgvector#upgrade-notes) warn about queries with something like `where embedding <=> $1 < 0.5`. Move that condition outside a materialized CTE before you upgrade.

## Do you need a vector database instead?

Maybe, but not because of this. Filtered approximate search is a hard problem everywhere, and a dedicated store gives you a second system to keep in sync. If most of your tenants have a few thousand chunks each, you may not need an approximate index at all. A B-tree and an exact sort will do.

So upgrade, add the boring index, and then run the recall check on your smallest paying customer. If you're also missing exact strings like error codes, that's a different problem, and [hybrid search](/posts/hybrid-search-in-postgres-when-embeddings-miss-the-exact-match) is the fix for it.
