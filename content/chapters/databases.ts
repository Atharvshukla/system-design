import type { Chapter } from "../types";

export const databases: Chapter[] = [
  {
    slug: "key-value-store",
    title: "Key-Value Store",
    subtitle: "Dynamo, quorums, vector clocks, LSM-trees, and the shape of cloud storage",
    district: "databases",
    position: [24, 2],
    height: 11.5,
    footprint: [3.8, 3.8],
    shape: "tower",
    teaser: "put(k,v) / get(k): a tiny API over a deep iceberg.",
    floors: [
      {
        id: "api",
        label: "The deceptive simplicity of the API",
        body: `The public surface is two functions:

\`\`\`
put(key, value, [context]) → success | conflict
get(key) → value, [context]
\`\`\`

No joins. No ranges. No queries. And yet the distributed KV store is the hardest piece of infrastructure most companies own, because **everything interesting is a failure story**:

- Two clients write the same key concurrently.
- A replica is temporarily partitioned; writes happen on both sides.
- A node dies mid-write; the caller doesn't know if the write survived.
- The disk corrupts a byte; the value reads back subtly wrong.
- A GC pause of 30 seconds makes a healthy node look dead.

A KV store worth choosing is one that has an **explicit answer** for each of these, not one that says "it'll probably work".

Requirements your design must answer:
- **Value size range**: bytes? MB? How do you handle > RAM values?
- **Durability**: how many copies? Synchronous fsync?
- **Consistency model**: linearizable? read-your-writes? eventual?
- **Availability under partition**: CP or AP? (See CAP/PACELC chapter.)
- **Throughput**: reads/sec, writes/sec per node, per cluster.
- **Tail latency**: p99 matters more than average here.`,
      },
      {
        id: "partitioning",
        label: "Partitioning — the ring and the preference list",
        body: `The canonical partitioner is **consistent hashing with virtual nodes** (see Consistent Hashing chapter).

\`\`\`
partition(k) = preference_list(k, N)
             = first N distinct physical nodes clockwise on the ring
\`\`\`

For N=3, a key lands on 3 nodes. Every node owns thousands of virtual-node arcs and thus a spread of the key space.

**Hot partitions.** The killer problem. If one user has 1000× the writes of others, their shard is a hot spot regardless of how cleverly you hash.

Mitigations:
- **Sub-key partitioning** — add a suffix to hash differently: \`hash(user_id || bucket_id)\`. Reads need to fan out across buckets.
- **Write-path splitting** — for a viral post, shadow-write copies to 10 partitions; reads fan out.
- **Adaptive capacity** — DynamoDB silently re-shards hot partitions by detecting skew in metered traffic.

**Partition-tolerant failure detection.** The coordinator detects a replica is down via RPC timeouts or gossip failure detector. It does not retry forever; it returns failure to the client or falls back to hinted handoff.`,
      },
      {
        id: "replication-quorum",
        label: "Replication and the quorum dial",
        body: `Each key has N replicas. Every write ships to all N in parallel. The client sees success after **W** acknowledge; every read queries **R** replicas and returns the freshest value.

The magic rule: **W + R > N** guarantees at least one read sees every completed write.

Four common operating points:

| N | W | R | Name | Behavior |
|---|---|---|------|----------|
| 3 | 1 | 1 | Fast eventual | Sub-ms, stale reads possible |
| 3 | 2 | 2 | Balanced (quorum) | ~2-5ms, linearizable within a region |
| 3 | 3 | 1 | Read-optimized | Writes wait for all; reads any |
| 3 | 1 | 3 | Write-optimized | Writes wait for one; reads check all |

**Availability of each config under a single node failure:**
- W=1, R=1: 100% available (any node up).
- W=2, R=2: 66% of write capacity, 66% of read capacity (need 2 of 3 nodes).
- W=3 or R=3: loses all writes or reads until the node returns.

**Tail latency cost of quorum.** A W=2 write returns when the **2nd fastest** of 3 replicas acks. That's the 66th-percentile slowest replica. Under a warm, well-tuned fleet, this adds ~1ms; under load, this is where p99 spikes get born.

Google, DynamoDB, and Cassandra all support **local quorum** (within a region) as the default, with **each-quorum** (across regions) available for stronger guarantees.`,
      },
      {
        id: "versioning",
        label: "Versioning — vector clocks vs timestamps",
        body: `Two replicas both accept a write for the same key. On reconciliation, who wins?

**Option 1 — Last-Write-Wins (LWW) by timestamp.** Every write carries \`write_time = current_ms()\`. On read, the value with the highest timestamp wins.

\`\`\`
replica_A: put(k, "blue", ts=100)
replica_B: put(k, "red",  ts=105)   → "red" wins on reconciliation
\`\`\`

Pros: simple. Cons: **clocks lie**. A replica with a clock 1 hour ahead silently wins every conflict, potentially discarding correct writes. Acceptable only if (a) you can tolerate data loss on a clock-skewed replica, and (b) clock-skew bugs are detectable. **Cassandra's default.** Use with caution.

**Option 2 — Vector clocks.** Each write carries a vector \`[A:counter, B:counter, C:counter]\`. A coordinator increments its own entry on each write.

\`\`\`
alice: put(k, "blue", ctx={})  → coord A: ctx=[A:1], value="blue"
bob:   put(k, "red", ctx={})   → coord B: ctx=[B:1], value="red"

On read, both versions exist. [A:1] and [B:1] are incomparable → conflict.
Application decides (or merges, or prompts the user).

alice reads conflict, submits: put(k, "purple", ctx=[A:1, B:1])
                                                      ↓
Now [A:2, B:1] dominates both [A:1] and [B:1] → resolved.
\`\`\`

Pros: never silently loses writes; lets app merge concurrent edits.
Cons: clocks can grow unboundedly (pruning heuristics needed); apps must handle conflicts. **Dynamo's original choice** — Amazon's shopping cart famously prefers "add items from both versions" over "pick one at random".

**Option 3 — CRDTs.** The merge function is baked into the datatype. A counter is \`sum\`; a set is \`union\`; a map is per-key merge. No conflicts ever surface to the app. Covered in Distributed Transactions chapter.`,
      },
      {
        id: "gossip-membership",
        label: "Gossip for membership and failure detection",
        body: `Every node needs to know:
- Which other nodes exist.
- Which are alive.
- Which partition ranges each owns.

Centralized membership (a master tracker) is a single point of failure. Decentralized **gossip** scales to thousands of nodes with no central authority.

**Gossip protocol** (every node runs this):

\`\`\`python
every 1 second:
    peer = random_node_from_membership()
    send_state_to(peer)   # my membership list + heartbeats

on receive(peer, state):
    merge_state(state)    # adopt newer entries (higher timestamps)
\`\`\`

Within **O(log N) rounds** (seconds, for N in thousands), any state change propagates to the whole cluster. Uses \`O(N)\` bandwidth per round per node but only \`O(1)\` peer per round — scales beautifully.

**Failure detection.** Each node attaches a heartbeat counter; peers forward the counter. If a node's counter hasn't advanced in T seconds (Cassandra defaults to ~30s), it's marked suspect, then down.

**Accrual failure detectors** (Cassandra's Φ accrual) generalize this: instead of binary "up/down", output a confidence score. An operator can threshold differently for different operations — a cache lookup tolerates a lower confidence than a payment.

**Trap to avoid:** gossip is fast to learn about **joins**, slow to learn about **deaths**. A decommissioned node can receive ghost traffic for minutes if you don't drain aggressively. Always explicitly drain + remove from the ring before terminating a node.`,
      },
      {
        id: "hinted-handoff",
        label: "Hinted handoff and anti-entropy",
        body: `If a replica is down when a write arrives, you have two choices: **fail the write** (CP) or **hand it off** (AP with eventual consistency).

**Hinted handoff.** Coordinator temporarily stores the write on **the next healthy node** with a hint: "this write belongs to C, deliver when C returns."

\`\`\`
Preference list for key: [A, B, C]
C is down.
Coordinator writes to [A, B, D] where D stores a hint "for C".

When C returns:
D streams hints back to C.
D deletes its local copy once C ack's.
\`\`\`

This keeps N effective replicas **in aggregate**, at the cost of D temporarily holding extra data.

**Limits:** hints are bounded (e.g., Cassandra default: 3 hours). After that, the hint is dropped; C's data is **repaired** via anti-entropy, not replay.

**Anti-entropy via Merkle trees.** Periodically, each pair of replicas for a key range exchanges a **Merkle tree** — a binary tree where each leaf is a hash of a sub-range and each internal node is a hash of its children.

\`\`\`
         root_hash
         /         \\
    hash(l)       hash(r)
     /   \\         /   \\
  keys 0-25  keys 26-50   keys 51-100
\`\`\`

Comparing two Merkle trees:
1. Compare root hashes. Match → fully consistent, done.
2. Mismatch → recurse into subtrees to find divergent leaves.
3. Divergent leaves reveal the exact key ranges that disagree; stream those keys.

**Cost**: a Merkle tree comparison over 1B keys finds all disagreements in **O(log N) round trips and O(diff_count) bytes transferred**. DynamoDB, Cassandra, Riak all use variations.`,
      },
      {
        id: "storage-engine",
        label: "Storage engine — LSM-tree internals",
        body: `Most modern KV stores use an **LSM-tree** (Log-Structured Merge Tree) from O'Neil et al. (1996). The shape:

\`\`\`
writes → [memtable (RAM, sorted skiplist)]
              │ (when full, e.g., 256 MB)
              ▼
        [SSTable L0] ── sequential flush to disk, immutable
              │
        [SSTable L1]
              │  background compaction
        [SSTable L2]
              │
        [SSTable L3, L4, ...]
\`\`\`

**The write path** is sequential-only:
1. Append to **WAL** (write-ahead log) for durability. fsync optional per write.
2. Insert into **memtable** (in-RAM sorted structure).
3. When memtable is full, flush to disk as a new **SSTable** (Sorted String Table, L0).
4. Background **compaction** merges L0 files into L1, L1 into L2, etc. Each level is ~10× the size of the previous.

**Why this is fast:** every disk write is **sequential**. Modern NVMe does 3+ GB/sec sequential; random writes are 10-100× slower. LSM writes are purely sequential until compaction, which is also sequential.

**The read path** is the tradeoff:
1. Check memtable (RAM, fast).
2. Check L0 SSTables (may be many; use **bloom filter** per SSTable to skip non-members).
3. Walk down levels L1, L2, ... until key found (each level has exactly one SSTable that could contain the key, since ranges don't overlap within a level).

**Read amplification:** reading one key may touch multiple SSTables (logarithmic in data size). Mitigated by:
- **Bloom filters**: 10 bits/key gives 1% false-positive rate. A bloom filter for 1B keys is ~1.2 GB in RAM; lookups are O(1).
- **Block cache**: recently-read SSTable blocks in RAM.

**Write amplification:** data is rewritten as it moves levels. With **leveled compaction**, total bytes written ≈ 10-20× logical writes. With **tiered compaction**, lower (~4-8×) but more space amplification.

**Implementations:** RocksDB (LinkedIn, Facebook, everywhere), LevelDB (Google, upstream of RocksDB), Cassandra (custom), DynamoDB (custom with lots of proprietary tweaks).`,
      },
      {
        id: "btree-vs-lsm",
        label: "B-tree vs LSM — when to use which",
        body: `The B-tree is the classic alternative, used by Postgres, MySQL/InnoDB, SQLite, LMDB.

\`\`\`
        [root page]
        /    |    \\
  [internal] [internal] [internal]
   /   |   \\    ...
[leaf] [leaf] ...   → each leaf holds ~100 sorted (key, value) pairs
\`\`\`

Reads: navigate root → internal → leaf. \`O(log N)\` page reads, usually bounded by the tree depth (3-4 levels even at TB scale because each internal page fans out to ~100 children).

Writes: find the leaf, **update in place**. If the leaf is full, **split** and propagate upward. Pages are typically 4-16 KB.

**Comparison:**

| Property | B-tree | LSM-tree |
|---|---|---|
| Point read | Fastest (1 disk seek) | Slower (log N seeks + filters) |
| Range scan | Fast (leaf pages are sorted, sibling-linked) | Slower (merge across levels) |
| Write throughput | Limited by random IO | Very high (all sequential) |
| Write amplification | Low (~1×) | High (10-20× with leveled) |
| Space amplification | Low | Higher (before compaction) |
| Crash recovery | WAL replay | WAL replay + SSTable rebuild |

**Pick B-tree when:**
- Read-heavy workloads with point queries.
- Range scans dominate (analytics, secondary indexes).
- Updates are in-place (banking, gaming state).

**Pick LSM when:**
- Write-heavy workloads.
- Workloads with short-lived keys (TTL'd data) — LSM naturally garbage-collects in compaction.
- Time-series data (sequential writes, append-mostly).

**Hybrid:** ScyllaDB, FoundationDB, and newer engines (Sled, Badger, Pebble) experiment with mixes — LSM for the write path, B-tree-style indexes for hot reads.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — A write from client to fsync",
        body: `Trace a \`put(k, "hello")\` end-to-end through a Dynamo-style KV store with \`N=3, W=2\` and an LSM storage engine.

**T+0 µs — Client → Coordinator.** Client picks a node (any node — they're symmetric) over a persistent TCP connection. Sends \`PUT\` with \`key="user/42"\`, \`value="hello"\`, optional \`context=[A:17, B:13]\` from its last read.

**T+10 µs — Coordinator computes preference list.** Hashes the key on the ring: \`[A, B, C]\`. Increments A's entry in the vector clock → \`[A:18, B:13]\`. Attaches to the value.

**T+20 µs — Parallel RPC fanout.** Coordinator sends the payload via UDP or persistent TCP to A, B, C simultaneously. Each RPC carries the key, value, vector clock, and a \`write_id\` (nonce for idempotency).

**T+25 µs — Replica A receives.** A validates the key ownership; logs the write to its **WAL** (an append-only file, \`O_APPEND | O_DSYNC\` or a group-commit batch).

**T+30 µs — WAL fsync.** If the store is durability-strict (Dynamo default), \`fdatasync\` on the WAL before acknowledging. NVMe latency: ~20 µs. So we're at T+50 µs.

**T+51 µs — Memtable insert.** A updates its in-RAM sorted memtable (skiplist) with the new (key, value, vector_clock). Takes ~1 µs.

**T+52 µs — Ack to coordinator.** A returns success. Round-trip from coordinator ≈ 100 µs end-to-end inside a DC.

**T+55 µs — Replica B similar.** B ack's slightly faster (different disk, different network path).

**T+55 µs — Coordinator sees W=2 acks.** Returns success to the client.

**T+???? — Replica C.** Still writing. It will ack eventually. C's ack is **optional**; the coordinator doesn't wait for it. If C never ack's (partitioned), the coordinator may optionally stash a hint and let anti-entropy repair C later.

**Background — Memtable flush (seconds to minutes later).** Memtable exceeds its threshold (~256 MB). A atomically switches to a fresh memtable and flushes the old one sequentially to disk as an L0 SSTable. The SSTable also gets a **bloom filter** (~1-2% size overhead) and an **index block** (sampled every 4 KB).

**Background — Compaction (minutes to hours).** When L0 has too many tables, compactor selects SSTables from L0 and the overlapping range in L1, merges them (k-way merge, \`O(N)\` sequential IO), writes the result to L1, deletes the inputs.

**Background — Anti-entropy (hours).** A and B exchange Merkle trees for the user/42 key range. If C fell behind, a repair job streams the delta back to C.

**Failure scenarios to name:**

- **Coordinator crashes after ack'ing to client, before C receives.** Client saw success. C may have missed the write. Anti-entropy or hinted handoff eventually catches it. Between now and then, a read from C alone returns stale. **R=2 reads** detect the stale version and the read-repair corrects C inline.

- **C is partitioned when write lands.** Coordinator writes to D instead (next on ring) with a hint for C. When C returns, D's hint-handoff flushes the backlog. If the hint window expires, anti-entropy handles it.

- **Client retries after a timeout.** Network ate the ack. Client resends the put. Because the write carries the same \`write_id\`, replicas deduplicate: second write is a no-op if \`write_id\` is known. Without idempotency keys, retries can corrupt vector clocks — **always include them**.

- **Concurrent writes from two clients.** Both read the same context, both write with \`[A:18]\` entries. The vector clocks are incomparable: \`[A:18]\` vs \`[A:18]\` differ by coordinator — actually no, if the same coordinator A handled both, A would increment to \`[A:19]\` for the second and the first would be logically earlier. If different coordinators A and B, the clocks \`[A:18, B:13]\` and \`[A:17, B:14]\` are **concurrent** and a read surfaces both versions.

**Throughput budget.** With fsync-per-write on NVMe (~25 µs each), one node caps at **~40K writes/sec**. With group commit (fsync every 1 ms amortized over writes that arrive in that window), jumps to **200K+ writes/sec**. At W=2, the cluster throughput is bounded by 2/N fraction of per-node capacity times node count: for 100 nodes, roughly **~7M writes/sec** with group commit, at the cost of **1 ms additional latency**.

This level of mechanical detail is what separates "knows what a KV store is" from "can diagnose why ours is suddenly slower on Tuesdays".`,
      },
    ],
  },
  {
    slug: "database-indexing",
    title: "Database Indexing",
    subtitle: "B-trees, hash indexes, inverted indexes, and why EXPLAIN lies",
    district: "databases",
    position: [28, 6],
    height: 7.0,
    footprint: [3.0, 3.0],
    shape: "slab",
    teaser: "An index is a tradeoff, not a free win.",
    floors: [
      {
        id: "what-is-an-index",
        label: "What an index actually is",
        body: `An index is an **auxiliary data structure** that maps a subset of a table's columns to physical row locations, so lookups that would otherwise scan the full table become logarithmic or O(1).

Fundamental tradeoff: **indexes speed up reads, slow down writes.** Every insert/update must also update every index that covers a changing column.

Rule of thumb:
- Every index costs **~10% on insert throughput**.
- Every index costs **~index_size GB of storage**.
- Every index **can** save orders of magnitude on a matching query. Without matching: waste.

**Types of indexes by structure:**
- **B-tree / B+ tree**: equality + range (default for most SQL DBs).
- **Hash**: equality only, no range (Postgres HASH, Redis keys).
- **Bitmap**: low-cardinality columns (Oracle; rare in modern OLTP).
- **Inverted**: full-text, reverse-mapping word → documents.
- **Geo (R-tree, GIST)**: spatial queries.
- **LSM-style (SSTable + bloom)**: write-optimized.

**Types of indexes by role:**
- **Primary**: identifies the row; every table has one (or a hidden rowid).
- **Secondary**: alternative access path; points back to the primary.
- **Covering**: includes all columns needed by a query, so no primary-key lookup needed.
- **Partial**: only indexes rows matching a predicate (e.g., \`WHERE active = true\`).
- **Expression**: indexes a computed value (\`lower(email)\`).`,
      },
      {
        id: "btree-mechanics",
        label: "B-tree and B+ tree — the workhorse",
        body: `A **B+ tree** (the modern variant used by Postgres, MySQL/InnoDB, SQLite):

\`\`\`
                [root: 50]
               /           \\
          [20 35]          [60 80]
         /   |   \\        /   |   \\
     [leaves with actual data, sibling-linked]
       10→20→30→35→40→50→55→60→70→75→80→90
\`\`\`

Key properties:
- Every internal page holds **~100-200 keys** (depending on key size, page size of 4-16 KB).
- Leaves are **sorted** and **sibling-linked** — range scans walk leaves sequentially.
- Height is **O(log_{fanout}(N))** — at fanout 100 and 1B rows, height is ~5.
- Lookups: 5 disk reads worst case; cached internal pages make it 1-2 in practice.

**Insertion.** Walk to the target leaf. If the leaf has room, insert. If full, **split**: half stays, half goes to a new leaf, a separator key is pushed up to the parent. The split may cascade.

**Deletion.** Mark as deleted (or rebalance if the leaf falls below 50% full — most engines defer rebalancing and reclaim via vacuum/compaction).

**Page utilization.** A random-insert workload leaves leaves ~70% full (the "fill factor" after splits). Sequential inserts leave leaves ~90% full. Use \`CREATE INDEX ... WITH (fillfactor=80)\` if you expect updates to existing pages and want to avoid page splits.

**Crucial for performance:** the top of the B-tree is read on every query. Keep it in cache. A 5-level tree with 8 KB pages has ~20 MB in the top 3 levels covering 1 TB of data — easily cached.`,
      },
      {
        id: "composite-indexes",
        label: "Composite indexes and the prefix rule",
        body: `A composite index on \`(a, b, c)\` sorts by \`a\`, then by \`b\`, then by \`c\`. This is not the same as indexes on \`a\` and \`b\` and \`c\` separately.

**It can accelerate:**
- \`WHERE a = ?\`
- \`WHERE a = ? AND b = ?\`
- \`WHERE a = ? AND b = ? AND c = ?\`
- \`WHERE a = ? AND b BETWEEN ? AND ?\`

**It cannot accelerate (efficiently):**
- \`WHERE b = ?\` — the index is sorted by \`a\` first; \`b\` values are scattered.
- \`WHERE a = ? AND c = ?\` — can use the \`a\` prefix but must filter \`c\` by scanning.

**Column order matters.** General rule: **equality columns first, then range, then sort**.

\`\`\`sql
-- BAD: can't use range on a
CREATE INDEX idx ON orders (created_at, user_id, status);
SELECT * FROM orders WHERE user_id = 42 AND status = 'paid' AND created_at > now() - 1 day;

-- GOOD: equalities first
CREATE INDEX idx ON orders (user_id, status, created_at);
\`\`\`

**Covering indexes.** A query that only needs indexed columns can be answered by the index alone — no primary-key lookup. In Postgres: \`CREATE INDEX ... INCLUDE (col)\` to add non-key payload columns. In MySQL/InnoDB: the primary key is included automatically.

\`\`\`sql
-- Covering index — the query never touches the heap
CREATE INDEX idx ON orders (user_id, status) INCLUDE (total_cents);
SELECT total_cents FROM orders WHERE user_id = 42 AND status = 'paid';
\`\`\`

Covering indexes cost more storage; they save one random IO per matched row. Great for hot paths.`,
      },
      {
        id: "hash-indexes",
        label: "Hash indexes and when they win",
        body: `A **hash index** maps \`hash(key)\` to a bucket holding (key, rowid) pairs. O(1) lookup; cannot support range queries or ORDER BY.

**Where they're useful:**
- Equality-only access patterns on high-cardinality columns (UUIDs, session tokens).
- Huge tables where B-tree height would add overhead.
- **Redis.** Every Redis key is hash-indexed; there is no range scan on the main keyspace.

**Where they fail:**
- **Collision handling** adds CPU on every lookup. High-cardinality keys have low collision rate, but it's non-zero.
- **No range queries.** Not even \`ORDER BY\` on the indexed column.
- **Resize storms.** Doubling the hash table is O(N) and often stalls the DB. Incremental resize (like Redis uses) hides this.
- **Historically, hash indexes in Postgres were not WAL-logged** (fixed in PG 10). Always check your engine's maturity.

**Why B-tree wins in most OLTP:** real workloads have at least some range or ORDER BY queries. Maintaining both a hash and a B-tree on the same column doubles the write cost. Defaulting to B-tree and accepting the O(log N) constant factor is usually the right call.

**Exception:** **InnoDB's adaptive hash index** automatically maintains an in-memory hash for frequently-looked-up B-tree leaves. You get B-tree semantics with hash-table speed for hot keys. Enabled by default; turn off only if you can prove the latch contention hurts.`,
      },
      {
        id: "inverted-indexes",
        label: "Inverted indexes — the shape of search",
        body: `For full-text search, you invert the table: map **word → list of documents containing the word**.

\`\`\`
document 1: "the quick brown fox"
document 2: "quick brown bears"
document 3: "the fox jumped"

inverted index:
  "the":    [1, 3]
  "quick":  [1, 2]
  "brown":  [1, 2]
  "fox":    [1, 3]
  "bears":  [2]
  "jumped": [3]
\`\`\`

Query "quick fox" = intersect([1,2], [1,3]) = [1]. Linear in the size of the smallest posting list.

**Scoring.** Raw intersection gives you matches; ranking needs more:
- **TF-IDF.** Term frequency × inverse document frequency. Favor rare, repeated words.
- **BM25** (Lucene/Elasticsearch default). A tuned TF-IDF variant accounting for doc length.
- **Vector embeddings** (modern). Encode docs and queries as vectors; use **HNSW** or **IVF** for approximate nearest neighbor search.

**Posting list compression.** Each posting list is a sorted list of doc IDs. **Delta encoding + VarInt** (store \`id[i] - id[i-1]\`) + **Roaring bitmaps** for very long lists. A 1-billion-doc index can fit in single-digit GB per common term.

**Engines:**
- **Apache Lucene** — the core of Elasticsearch, Solr, OpenSearch. Segment-based, periodic merge (similar to LSM).
- **MeiliSearch, Typesense** — modern alternatives with better defaults for product search.
- **Postgres GIN** — inverted index inside a relational DB. Fine for small-to-medium corpora (~100M rows).

**Every word in the index costs write time.** For a blog post of 500 words, you're writing 500 postings. High-write corpora (Twitter) use special merge strategies.`,
      },
      {
        id: "query-planning",
        label: "Query planning — why EXPLAIN matters",
        body: `A query planner picks an execution plan by **estimating cardinality** (how many rows match each predicate) and **estimating cost** (IO + CPU for each access method).

**Estimates use statistics:**
- **Histograms** — distribution of values per column (e.g., 10 buckets, each with (bucket_range, count)).
- **Most-common-values (MCV)** list — top-K values and their frequencies.
- **Correlation** — whether physical order matches logical order (affects range-scan IO).

**Pathological cases:**

1. **Stale stats.** Stats gathered before a big bulk insert lie about cardinality. Planner picks the wrong index. Fix: \`ANALYZE\` after bulk loads.

2. **Correlated predicates.** \`WHERE city = 'SF' AND state = 'CA'\` — planner assumes independence, multiplies selectivities, massively under-estimates matches. Postgres's \`CREATE STATISTICS ... (dependencies)\` fixes this; otherwise use a multi-column index and the planner gets the right estimate from the index.

3. **OR vs UNION.** \`WHERE a = 1 OR b = 2\` often falls back to sequential scan; \`SELECT ... WHERE a = 1 UNION SELECT ... WHERE b = 2\` lets the planner use two indexes.

4. **Function on column.** \`WHERE lower(email) = 'alice@foo.com'\` — cannot use an index on \`email\`. Either create \`CREATE INDEX ... (lower(email))\` or store pre-normalized.

**Reading EXPLAIN ANALYZE:**
- **Actual time** and **Actual rows** — what really happened.
- **Rows Removed by Filter** — rows fetched but discarded. High number = wrong index.
- **Heap Fetches** (Postgres index-only scans) — how often the planner had to look up the row after the index.
- **Sort method** — "external merge" = sorted on disk = bad, need more \`work_mem\`.

**Rule**: never deploy a query touching > 100K rows without \`EXPLAIN ANALYZE\` in a prod-like environment.`,
      },
      {
        id: "when-indexes-hurt",
        label: "When indexes actively hurt",
        body: `An index is not free. Cases where adding an index is the wrong call:

**1. Write-heavy tables with low read volume.** An audit log that's written 10M times/day and read twice a week doesn't need an index on timestamp; a full scan of the weekly reads costs less than maintaining the index all week.

**2. Low-selectivity columns.** An index on a boolean or a 3-value enum is rarely useful. The planner often chooses a sequential scan anyway because reading 30% of the table via random IO is slower than a sequential scan.

**3. Columns with skewed distributions.** An index on \`customer_id\` where one customer has 50% of the rows. Queries for that customer will use the sequential scan; queries for small customers can use the index but the planner hesitates because stats are averaged.

**4. Excessive indexes.** More than 6-8 indexes on a heavy-write table is almost always wrong. Writes now do many random IOs; vacuum/compaction takes longer; bloat grows. Use \`pg_stat_user_indexes\` or MySQL's \`sys.schema_unused_indexes\` to find ones never read.

**5. Indexes on columns that change often.** An index on \`last_seen_at\` that updates every session means a write per session amplifies to N index updates. Consider a separate table for the hot column.

**6. Partial indexes where the filter is the common case.** \`CREATE INDEX ... WHERE active = true\` is useful if most rows are inactive; useless if most are active. Know your distribution.

**Anti-advice:** do not index "just in case". Indexes should be added in response to a slow query seen in prod, with EXPLAIN-driven justification, and removed when their \`idx_scan\` count drops to zero.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — How Postgres does a point query",
        body: `A walkthrough of \`SELECT email FROM users WHERE user_id = 42;\` on a Postgres 16 installation with:
- 50M rows in \`users\`
- Primary key on \`user_id\` (B+ tree)
- Standard 8 KB pages
- Buffer cache with hot pages in RAM

**Step 1 — Parser.** SQL text → parse tree. Takes tens of microseconds. Cached for prepared statements.

**Step 2 — Planner.** Uses stats on \`users.user_id\`:
- MCV (most-common values) — checks if 42 is in the frequent list; probably not.
- Histogram — estimates 1 row matches (user_id is a unique key).
- Chooses **Index Scan** on the primary key.

Plan:
\`\`\`
Index Scan using users_pkey on users
  Index Cond: (user_id = 42)
\`\`\`

**Step 3 — Executor begins.** Acquires an \`ACCESS SHARE\` lock on the table (so concurrent writes don't drop it mid-query). Opens the index relation.

**Step 4 — Index descent.** Finds the root page of the primary key:
- \`get_buffer(index_rel, root_pageno)\` — check shared buffer pool.
- Cache hit: root page is in RAM. ~100 ns to return.
- Binary search within the root page to find the child page for \`user_id = 42\`. \`log_2(200) = 8\` compares.

Descends through 3-4 internal levels. Each level is a cached page hit → ~400 ns total for descent.

**Step 5 — Leaf page lookup.** Reaches the leaf containing \`user_id = 42\`. Binary search within the leaf. Finds the (user_id=42, ctid=(page_42, slot_7)) entry.

Wait — ctid? Yes: Postgres's primary key is a **secondary index** pointing back to the heap, not a clustered index. Every lookup costs two page accesses: index + heap. (This contrasts with InnoDB, which clusters rows by primary key and avoids the second lookup.)

**Step 6 — Heap fetch.** \`get_buffer(users_rel, page_42)\`.
- If the page is in the buffer cache: ~200 ns.
- If not: **disk IO**. NVMe random read: ~20 µs. This is the dominant cost of a cache miss.

**Step 7 — Visibility check (MVCC).** Postgres keeps multiple row versions. The row at (page_42, slot_7) has \`xmin\` (inserting transaction) and \`xmax\` (deleting transaction). We check our snapshot:
- Was \`xmin\` committed before our snapshot? Yes → potentially visible.
- Was \`xmax\` committed before our snapshot? No → still visible.

Visibility confirmed. Decode the row; extract the \`email\` column.

**Step 8 — Return.** Row sent to the client over the wire.

**Total for a cache hit**: ~2 µs. **Total for a cold cache**: ~50 µs (two disk IOs dominate).

**What makes this slower in practice:**

- **Bloat.** A heavily-updated row has many dead versions. The index may point to a dead tuple; we have to follow the HOT chain. Vacuum reclaims space; lag causes bloat.
- **Index cache miss.** If the user_id B-tree is > 10 GB and our working set is scattered, internal pages get evicted; descent costs 4 disk IOs instead of 4 cache hits. **10× slowdown.**
- **Lock contention.** If another transaction is writing the same page with an \`EXCLUSIVE\` content lock, we wait. Rare for single-row reads; common for hot update paths.
- **Long-running analytics queries.** They hold snapshots that prevent vacuum from cleaning up dead rows, growing bloat across the whole database.

**Comparison with MySQL/InnoDB for the same query:**
- InnoDB clusters rows by primary key. The B-tree leaves **contain the row data directly**, not a pointer. So a primary-key lookup is one traversal, not two. Index-only.
- Tradeoff: secondary indexes in InnoDB store the primary key, not a rowid. A secondary-index lookup needs a **second lookup** via the PK. For high-read workloads with many secondary-key queries, Postgres's pointer model is actually faster.

This level of engine awareness turns "why is my query slow" from "I'll try another index" into "I know I've got a cold page cache, here's how I warm it".`,
      },
    ],
  },
  {
    slug: "distributed-transactions",
    title: "Distributed Transactions",
    subtitle: "2PC, 3PC, Sagas, and why \"atomic across services\" is a lie",
    district: "databases",
    position: [24, 9],
    height: 8.5,
    footprint: [3.2, 3.2],
    shape: "tower",
    teaser: "There is no free atomicity across machines.",
    floors: [
      {
        id: "problem",
        label: "Why this is hard",
        body: `Single-node transactions are trivially ACID: a log and a lock give you atomicity and isolation. Distributed transactions — multiple resources, possibly different databases, on different machines — are **the hardest correctness problem in distributed systems**.

**The canonical scenario:** a bank transfer. Debit \$100 from account A (on shard 1), credit \$100 to account B (on shard 2). Requirements:
- **Atomic**: both or neither.
- **Isolated**: concurrent transfers don't interleave.
- **Durable**: once committed, survives crashes.

What makes it hard:
- **Partial failures.** Shard 1 commits, network dies, shard 2 never hears. Client times out. Is the money gone?
- **Clock skew.** Two coordinators both think they committed at "T=100" but really differ by seconds.
- **Silent lies.** Shard 2 replies "committed" but the packet was forged by a buggy middlebox. (Unlikely, but real.)
- **Coordinator failure.** The thing that was supposed to decide the outcome is itself a single point of failure.

The Two Generals' Problem proves you **cannot achieve atomic agreement with unreliable messages in bounded time**. Every distributed transaction protocol accepts this limitation and makes tradeoffs.`,
      },
      {
        id: "two-phase-commit",
        label: "Two-phase commit (2PC)",
        body: `**The classical protocol** (Jim Gray, 1978). A **coordinator** drives the transaction across N **participants**.

\`\`\`
Phase 1 — Prepare:
  Coordinator → all participants: "PREPARE txn_42"
  Each participant:
    - Acquires locks
    - Writes changes to WAL (durable but not visible)
    - Replies "YES" (prepared) or "NO" (abort)

Phase 2 — Commit / Abort:
  If all YES:
    Coordinator: writes COMMIT to its log (atomic decision point)
    Coordinator → all participants: "COMMIT txn_42"
    Each participant: flushes, releases locks, acks
  If any NO:
    Coordinator → all participants: "ABORT txn_42"
    Each participant: rolls back WAL, releases locks
\`\`\`

**The good:** atomic commit. Participants that voted YES are bound to honor their vote — they wrote a durable promise.

**The fatal flaw:** if the coordinator crashes **after deciding but before informing everyone**, participants are stuck. They can't commit (maybe coordinator said abort), can't abort (maybe it said commit), can't release locks (they promised not to). **Blocking protocol.**

Recovery in practice: coordinator has a persistent log. On restart, it reads the last decision and resumes sending commit/abort. Good — but until then, participant locks are held. Minutes of blocked writes to a shard is a production incident.

**Where 2PC is still used:**
- XA transactions across relational databases (Postgres's \`PREPARE TRANSACTION\`).
- TCC pattern in some payment systems.
- Within a single well-replicated cluster (Spanner's writes use a 2PC-like protocol for cross-shard txns, combined with Paxos for replication).

**Where it shouldn't be used:**
- Across services owned by different teams.
- Across services with widely varying latency or availability.
- In any setup where a coordinator outage is possible without fencing.`,
      },
      {
        id: "three-phase-commit",
        label: "Three-phase commit (3PC) — mostly a warning",
        body: `**3PC** (Skeen, 1982) tries to fix 2PC's blocking problem by adding a third phase.

\`\`\`
Phase 1 — CanCommit: ask if willing
Phase 2 — PreCommit: coordinator tells everyone to prepare (no locks yet of the "bound" kind)
Phase 3 — DoCommit: coordinator tells everyone to commit
\`\`\`

The claim: if the coordinator crashes after Phase 2 but before Phase 3, participants can **timeout and commit themselves** because they know all others were willing.

**Why it's rarely used in practice:**
- Assumes **synchronous network** — messages take bounded time. Real networks violate this (partitions, delays).
- Under partitions, 3PC can **cause inconsistencies** that 2PC prevents. A participant timing out and committing while another times out and aborts leaves the group split.
- Extra message round adds latency. Since the protocol is less safe, the extra cost isn't worth it.

**Correct non-blocking commit** requires consensus: **Paxos/Raft commit**. Participants replicate the commit decision to a consensus group. The group has its own fault tolerance; coordinator crashes no longer block.

**Spanner** uses exactly this shape: each shard is a Paxos group, the coordinator shard runs 2PC across participant shards, and each shard's Paxos group replicates the 2PC state. Coordinator failure is survived by the Paxos group; it's never actually a single point of failure.`,
      },
      {
        id: "saga",
        label: "Sagas — embrace non-atomicity",
        body: `**Saga** (Garcia-Molina & Salem, 1987): a long-running transaction expressed as a **sequence of local transactions**, each with a **compensating action** for rollback.

\`\`\`
book_trip saga:
  1. reserve_flight   — compensates: cancel_flight
  2. reserve_hotel    — compensates: cancel_hotel
  3. charge_card      — compensates: refund_card
\`\`\`

If step 3 fails, run compensations in reverse: \`cancel_hotel\`, then \`cancel_flight\`.

**Properties:**
- **No global locks.** Each local transaction commits immediately.
- **No two-phase commit** across services.
- **Not atomic** — intermediate states are visible. A user might see their flight booked but no hotel yet. Your UX must handle this.
- **Not isolated** — concurrent sagas can interleave and observe each other's intermediate writes. Additional mechanisms (semantic locks, commutativity) needed for isolation.

**Two execution styles:**

1. **Orchestrated.** A central orchestrator calls each step and triggers compensations on failure. Easy to reason about; orchestrator is a single-point-of-failure (mitigate with durable workflow engines: AWS Step Functions, Temporal, Camunda).

2. **Choreographed.** Each service publishes an event; others subscribe and advance the saga. No single orchestrator. Decentralized but harder to trace end-to-end.

**Compensation gotchas:**
- **Compensation is not always possible.** You can't un-send an email. You can't un-charge a customer who then closed their account. You sometimes apologize and move on.
- **Compensation is not always idempotent.** Test that double-compensation doesn't double-refund.
- **Pivot transactions.** Some saga steps must succeed (they passed a point of no return). Mark these; don't attempt compensation.

Sagas are the **default pattern** for cross-service "business transactions" in microservices. The name is old; the pattern is everywhere.`,
      },
      {
        id: "outbox",
        label: "Transactional outbox — publishing with atomicity",
        body: `**Problem:** you want to update a DB and publish a message (to Kafka, SQS) atomically. If you write to DB, then publish, a crash between gives DB update without message. If you publish first, a DB rollback gives a message without the write.

**Solution: the outbox pattern.**

1. In the **same DB transaction** as your business write, also insert a row into an \`outbox\` table.
2. A separate **publisher process** tails the \`outbox\` table and sends each row to the message broker, then marks it published (or deletes it).

\`\`\`sql
BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = A;
INSERT INTO outbox (topic, payload)
  VALUES ('account.debited', '{"account":A, "amount":100}');
COMMIT;
\`\`\`

Properties:
- **Atomic with the business write** — both commit together or neither does.
- **At-least-once publish.** The publisher may send twice if it crashes after publish but before marking. Downstream consumers must be idempotent.
- **Ordering preserved per key** — if the outbox has a \`created_at\`, publisher processes in order.

**Implementations:**
- **Debezium** (CDC from Postgres/MySQL WAL) + Kafka — the outbox is the WAL itself; no extra table needed.
- **Custom polling process** — simple SQL loop.
- **DB triggers** (for legacy systems) — can publish to a queue directly; fragile.

**Inbox pattern** is the symmetric consumer-side: when consuming a message, insert its ID into an \`inbox\` table in the same transaction as the business write. If the same message arrives twice, the second transaction's INSERT fails on unique constraint. Idempotency achieved.

**Why this is so useful:** it gives you the reliability of messaging without the distributed transaction overhead. Most real-world "event-driven architecture" is outbox + inbox + compensating actions. No 2PC.`,
      },
      {
        id: "ordering-consistency",
        label: "Ordering, linearizability, and read-your-writes",
        body: `A transaction isn't just about commit; it's about **what concurrent transactions see**. Common models, weakest first:

**Read uncommitted.** See others' in-progress writes. Fast but useless for correctness.

**Read committed.** See only committed data, but different reads in the same txn can see different snapshots. Postgres default.

**Snapshot isolation.** All reads in a txn see the same consistent snapshot (as of txn start). Writes conflict if two concurrent txns write the same row (first-committer-wins).

**Serializable.** The effect is **as if transactions ran one after another** in some order. Strongest SQL standard level.

**Strict serializable / linearizable.** Serializable + **real-time order preserved** — if T1 ends before T2 starts (in wall clock), then T1 appears before T2 in the serial order. This is the strongest distributed property and the most expensive.

**Read-your-writes.** After I commit a write, my next read sees it. A **session guarantee**, orthogonal to the above. Crucial for UX — a user who posts a comment and doesn't see it thinks the site is broken.

Implementations:
- Route reads from the same user to the primary (or to a replica that's caught up past the user's last write).
- Tag each write with a **log sequence number (LSN)**; each read includes "I need LSN >= X".

**Concrete example of why linearizability matters:**

\`\`\`
Alice:  deposits $100 at T=10     → ack'd at T=10
Bob:    reads balance at T=11      → sees old balance (not yet replicated)
Carol:  reads balance at T=12      → sees new balance
Bob:    reads again at T=13        → sees old balance again??
\`\`\`

Under weaker models, Bob's two reads can differ; he sees time moving backwards. Linearizability forbids this.

**Linearizable systems** in the wild: etcd, Zookeeper, Spanner, CockroachDB, Jepsen-verified Jepsen has a test suite for this). Most others are snapshot-isolation or weaker.`,
      },
      {
        id: "tccc",
        label: "TCC — Try, Confirm, Cancel",
        body: `A pattern popular in Asian e-commerce (Alibaba, Tencent). Similar to 2PC but participant-driven with business-level compensation.

\`\`\`
Phase 1 — Try:
  Each service "reserves" resources — but does not commit.
  - Payment: freeze $100 (not transfer yet)
  - Inventory: hold 1 unit (not deduct yet)
  - Shipping: reserve label slot

Phase 2a — Confirm (if all Try's succeeded):
  Each service finalizes:
  - Payment: transfer $100
  - Inventory: deduct 1 unit
  - Shipping: consume label slot

Phase 2b — Cancel (if any Try failed):
  Each service releases:
  - Payment: unfreeze
  - Inventory: release hold
  - Shipping: release slot
\`\`\`

**Advantages over 2PC:**
- **No generic coordinator** — each service knows its business-level semantics.
- **No long-held DB locks** — reservations are business objects (e.g., an "order-pending" row), not transaction locks. Other orders can progress.
- **Recoverable via idempotent retries** — if the coordinator crashes, retry Confirm/Cancel safely.

**Disadvantages:**
- Every operation must be split into Try/Confirm/Cancel. That's 3× the API surface.
- Compensation can still fail (payment confirm sent to a dead payment service). Requires queues and retries with dead-letter handling.

Frameworks: **Seata** (Alibaba), **Apache ServiceComb**, **Eventuate Tram**.

TCC is the "production-grade saga": same idea, but with explicit reservation state so you don't leak resources during compensation.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — How Spanner commits a cross-shard transaction",
        body: `Google Spanner is the flagship example of a **globally-distributed, strongly-consistent** DB. Its cross-shard transaction protocol is a masterclass in combining 2PC, Paxos, and TrueTime.

**Setup.**
- Data is partitioned into **directories** (sets of rows with a common prefix), grouped into **Paxos groups** of 3-5 replicas across regions.
- Every write is replicated via **Paxos** within its group — N=5 typical, needs 3 to commit.
- Clocks on every node use **TrueTime** — an API that returns \`[earliest, latest]\` bounds (~7ms uncertainty) backed by GPS + atomic clocks in each DC.

**A cross-shard transaction (say, transfer money from account X on shard 1 to account Y on shard 2):**

**Step 1 — Start transaction.** Client opens a session, sends reads. One of the shards becomes the **coordinator** for this txn (usually the first participant touched).

**Step 2 — Read phase.** The txn reads X's balance, Y's balance. Reads take **read locks** (or use pessimistic/optimistic MVCC; Spanner uses pessimistic).

**Step 3 — Write phase.** Client stages writes (update X, update Y). Buffered client-side, not sent to shards yet.

**Step 4 — Commit — 2PC with Paxos under the hood.**

*Prepare:*
- Client sends **Prepare** to each participant shard.
- Each shard acquires write locks on X (shard 1) / Y (shard 2).
- Each shard runs Paxos to **replicate a PREPARED entry** to a majority of its replica group. This is a durable promise.
- Each shard returns its **prepare timestamp** — a lower bound on the commit time (from TrueTime.now().latest).

*Decide:*
- Coordinator shard picks \`commit_ts\` = max of all prepare_ts, and the current time from its TrueTime API.
- Coordinator runs Paxos in its own group to **replicate a COMMITTED entry** with this timestamp.
- This is the **atomic commit point** — once the COMMITTED entry hits a majority, the transaction is irrevocable.

*Apply:*
- Coordinator notifies all participants of commit_ts.
- Each participant replicates **an APPLY entry** via Paxos, with the commit_ts.
- Once applied, locks release.

**Step 5 — Commit wait.** Before returning success to the client, the coordinator **waits until TrueTime.now().earliest > commit_ts**.

Why? This is how Spanner guarantees **external consistency** (linearizability with real time). The commit_ts is in the past with certainty. A later reader using TrueTime sees commit_ts < their read_ts and reads the committed value.

Cost of commit wait: **~7 ms** (one TrueTime uncertainty window). This is the latency price of globally-consistent commit.

**Reads.**

A read at \`read_ts\` returns all committed writes with commit_ts ≤ read_ts. The read can be served from **any replica** that has applied up to read_ts (even a stale follower), as long as it has the data. This is why Spanner can serve reads globally with low latency despite strong consistency — the **clock** carries the "is this up to date?" question, not a round-trip to the leader.

**What this bought Google:**
- **SQL transactions across the globe** — a single transaction can read/write data in US, Europe, Asia.
- **Strongly consistent secondary indexes.**
- **Zero data loss** — even region-level failures are tolerated because each Paxos group spans regions.
- A database backing Gmail, AdWords, Google Play billing.

**What it cost:**
- ~7ms commit wait per transaction.
- Atomic-clock-equipped datacenters.
- A decade of engineering by a team that rotates through every hard distributed-systems problem.

**CockroachDB, YugabyteDB, TiDB** are open-source Spanner-influenced systems. They skip TrueTime (no GPS hardware) and use **hybrid logical clocks** (HLC) instead — bounded skew tracked in software, achieved by including clock values in every message and nudging them forward. HLC doesn't give you external consistency without an extra wait, but gets you close enough for most workloads.

**Key lesson for system designers:**
When someone says "we need strongly consistent cross-region transactions", the honest answer is:
1. Are you *sure*? Most workloads are fine with eventual consistency + sagas.
2. If yes, Spanner-class systems exist; they cost ~10 ms per commit.
3. Everything else is a creative way to re-derive the same cost.`,
      },
    ],
  },
];
