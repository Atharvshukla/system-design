import type { Chapter } from "../types";

export const scalability: Chapter[] = [
  {
    slug: "consistent-hashing",
    title: "Consistent Hashing",
    subtitle: "The ring, virtual nodes, bounded load, and four rival algorithms",
    district: "scalability",
    position: [20, -14],
    height: 8.0,
    footprint: [3.2, 3.2],
    shape: "tower",
    teaser: "Add a node, move ~K/N keys. Don't invent your own.",
    floors: [
      {
        id: "problem",
        label: "The problem that provoked it",
        body: `Naïve sharding hashes a key with \`hash(k) mod N\` where N is the server count. Clean, O(1) dispatch, great for fixed topologies.

Now consider a cache fleet. \`N\` changes every time a node crashes, is replaced, or is added. In \`hash(k) mod N\`, **every single key's owner changes** when N changes (except for a handful by luck).

Consequences in a real system:
- A cache going from 10 → 11 nodes invalidates ≈ **10/11 ≈ 91%** of keys.
- 91% of hot reads now miss, stampede the database, and the cluster collapses under the thundering herd.
- Your deploy of "just one extra cache node" is now a production incident.

The ask: a hashing scheme where adding or removing a node moves only **K/N keys** (the keys owned by one node), leaving the rest untouched.`,
      },
      {
        id: "the-ring",
        label: "The ring construction",
        body: `Karger et al. (1997) introduced the ring. It is so clean that it became the default answer:

1. Hash each **server** onto a circular 64-bit (or 128-bit) address space.
2. Hash each **key** onto the same circle.
3. A key is owned by the **first server clockwise** from the key's position.

\`\`\`
         0 ─┐
       ┌────┴────┐
       │         │
   server-A      k1 ── owned by B (next clockwise)
       │         │
       │   k2    server-B
       │         │
   server-C      │
       │         │
       └────┬────┘
          2⁶⁴
\`\`\`

Adding server-D at angle θ steals only the arc between server-D and its clockwise neighbor — approximately \`K/N\` keys. Removing a server hands its arc to its clockwise neighbor; only that node sees extra load.

The hash function must be uniform (MurmurHash3, xxHash, SHA-256 truncated). MD5 is popular for legacy reasons and fine for cache keys (its cryptographic weakness is irrelevant here).`,
      },
      {
        id: "vnodes",
        label: "Virtual nodes — fixing the load imbalance",
        body: `The bare ring has a flaw: with one hash position per server, load is **very unbalanced**. The variance in arc lengths is high; one node ends up owning 3× the load of another.

Fix: each physical server is represented by **V virtual nodes** (usually 100–200). Each vnode is hashed independently, so load evens out by the law of large numbers.

\`\`\`
server-A registers hashes for A-0 .. A-149 → 150 points on the ring
server-B registers hashes for B-0 .. B-149 → 150 points on the ring
\`\`\`

Standard deviation of load drops approximately as **1/√V**. At V=150, the heaviest vs lightest node differ by ~**10%**. At V=1000, ~3%.

Vnodes also give a **weight knob**: a 2× bigger server gets 2× vnodes. This is how DynamoDB handles heterogeneous hardware.

**Cost:** the lookup structure (typically a sorted tree map or SkipList) grows to N×V entries. At N=1000 nodes × V=150, that's 150K entries — still fits in a few MB, fast to binary-search. Even at 10× that, it's negligible RAM.

Ring lookup pseudocode:

\`\`\`python
def owner(key):
    h = hash(key)
    idx = ring.upper_bound(h)           # binary search
    return ring[idx % len(ring)].node   # wrap around at 2^64
\`\`\``,
      },
      {
        id: "replication-on-ring",
        label: "Replication on the ring",
        body: `For N-way replication, the key's **first N distinct physical nodes walking clockwise** become its replica set.

\`\`\`
k → vnode-42 (server-A) ─ primary
  → next vnode-17 (server-B) ─ replica 1
  → next vnode-9  (server-C) ─ replica 2
\`\`\`

Why distinct physical nodes: you don't want two replicas of the same data on the same physical box when vnode positions collide. Walk past any vnode belonging to a server you already have.

Additional guarantees common in production:
- **Rack awareness** — the N replicas should span at least 2 racks so a single rack power failure doesn't lose data.
- **Availability-zone awareness** — replicas across AZs for cloud resilience.
- **Region pinning** — the first replica stays in the user's region for low-latency reads.

When a node fails, its N-1 successor servers all gain one primary-owner range each. Load roughly balances — no single neighbor is crushed. Compare against modulo hashing, where a failure would shift keys onto arbitrary servers.`,
      },
      {
        id: "rebalancing",
        label: "Rebalancing and data motion",
        body: `Adding a new node **moves data**. The ring makes this motion bounded, but you still need a streaming-rebalance procedure.

Production flow when node-D joins the ring:
1. **Assign vnodes** to D (150 hashes). D now claims 150 small arcs.
2. For each claimed arc, identify the **current owner** (the neighbor that owned it pre-join) and **replica tail** (the N-1 successors).
3. **Stream data** from the old owner to D in background. During this, reads go to the **old owner** (still has the data); writes go to **both** (so D builds a live view).
4. When D has caught up (checksum matches, or streaming sequence ≥ live tail), **flip ownership**: new reads hit D, D takes the primary role, old owner drops its copy.

This is a live **dual-write** pattern. It is the hardest code in any KV store to get right — see **Apache Cassandra's nodetool rebuild** for a mature implementation.

For caches, it's easier: you don't stream. The new node simply misses keys until they get repopulated. Expect a **cache miss spike** during the rebalance window; ramp slowly to avoid a DB overload.`,
      },
      {
        id: "bounded-load",
        label: "Consistent Hashing with Bounded Loads",
        body: `Mirrokni, Thorup, Zadimoghaddam (2016) patched a real problem with naïve consistent hashing: **one key can still be hot**.

If a single key is queried 1M times/sec, the node that owns it gets 1M QPS even if every other node is idle. Virtual nodes don't help — they balance *keys*, not *traffic*.

**Bounded load** adds a constraint: no node owns more than \`(1 + ε) × (average load)\`. If assigning a key would exceed the cap, you **walk further clockwise** and assign it to the next under-capacity node.

\`\`\`
owner(key):
    h = hash(key)
    start = ring.upper_bound(h)
    for i in 0..ring.size:
        node = ring[(start + i) % ring.size].node
        if load[node] + 1 <= cap:
            load[node] += 1
            return node
    raise "no capacity"
\`\`\`

At **ε = 0.25**, a node owns at most 1.25× the average. Most keys still land on their primary; only the overflow cascades to neighbors.

Google uses this on Vimeo's CDN and on internal load balancers. It's also how modern request-routing systems (Envoy with its "bounded load" LB policy) avoid hot targets while keeping cache affinity high.`,
      },
      {
        id: "jump-hash",
        label: "Jump consistent hash — when you have no ring",
        body: `Lamping & Veach (2014, Google). A radically different approach: **O(ln N) time, 0 memory, no ring**.

\`\`\`python
def jump(key, num_buckets):
    b, j = -1, 0
    while j < num_buckets:
        b = j
        key = key * 2862933555777941757 + 1
        j = int((b + 1) * (1 << 31) / ((key >> 33) + 1))
    return b
\`\`\`

Given a 64-bit \`key\` and a bucket count N, it returns a bucket in \`[0, N)\`. Mathematically elegant: roughly \`⌊ln(N)⌋\` iterations.

**Properties:**
- Zero state. No need to broadcast node-join events.
- Adding a bucket (going from N to N+1) moves exactly **1/(N+1) of keys**.
- Extraordinarily fast: faster than a ring lookup by ~10×.

**Limitations:**
- Only **contiguous bucket IDs** — you can't represent arbitrary server hostnames. You need a mapping from bucket → server.
- Works for N → N+1, but **arbitrary node removal is not supported directly**. If node 3 dies, you can't "shrink to N-1" without renumbering. Workarounds: use a ring of buckets, or map dead buckets to a replacement.

Use cases: sharding a log stream across worker slots where the slot count grows monotonically; consistent hash of queries to cache layer where all nodes are fungible.`,
      },
      {
        id: "rendezvous-hashing",
        label: "Rendezvous (HRW) hashing",
        body: `Thaler & Ravishankar (1996). Also called **Highest Random Weight**.

For each key, compute \`hash(key, node_id)\` for **every node** and pick the node with the highest score:

\`\`\`python
def owner(key, nodes):
    return max(nodes, key=lambda n: hash(key + n.id))
\`\`\`

**Properties:**
- O(N) per lookup. Fine for N < 100; untenable for N > 10K.
- Adding/removing a node moves only **1/N** of keys — same guarantee as consistent hashing.
- **No ring** — nothing to pre-compute. The algorithm is stateless.
- Weighted variant: multiply scores by \`-weight / ln(hash)\` (Weighted Rendezvous Hashing).

HRW is popular for **small clusters with many keys** where the O(N) cost per lookup is dominated by hash cost (cheap) rather than tree-traversal cost (cache misses). It's the default in **CRUSH** (Ceph's placement algorithm), where the "nodes" form a hierarchy and the hash walks the tree.

**Comparison table** of N=100 cluster, 1B keys/sec workload:

| Scheme | Lookup cost | State size | Keys moved on +1 node |
|---|---|---|---|
| modulo | O(1) | 0 | ~99% |
| Ring (vnode) | O(log N×V) | ~1 MB | ~1/N |
| Jump hash | O(log N) | 0 | ~1/N |
| Rendezvous | O(N) | 0 | ~1/N |`,
      },
      {
        id: "maglev",
        label: "Maglev hashing",
        body: `Eisenbud et al. (2016, Google). Designed for Google's L4 software load balancer, optimizing **connection persistence** under load-balancer churn.

The problem with ring/vnode/HRW for LB: when a backend is added or removed, some flows **shift to a new backend mid-connection** — which breaks the TCP state. Maglev guarantees that **virtually no flows move** on small backend changes.

**Construction:** build a **lookup table of size M** (M prime, e.g., 65537). Each backend proposes a permutation of table slots; backends take turns claiming unfilled slots based on their permutation.

\`\`\`
for backend b:
    permutation[b] = pseudo-random permutation of [0..M) seeded by b
slot = 0 per-backend pointers
loop until table is full:
    for each backend b in round-robin:
        while table[permutation[b][slot[b]]] != EMPTY:
            slot[b] += 1
        table[permutation[b][slot[b]]] = b
        slot[b] += 1
\`\`\`

**Lookup is O(1)** — just \`table[hash(key) % M]\`. Memory is M × sizeof(backend_id) ≈ 256 KB for M=65537, 32-bit IDs. Trivial.

**Disruption bound:** removing one backend of N moves only **1/N of slots**, and the unchanged backends keep their slots in place. Empirically: ≈99% of flows remain on the same backend on a single-node removal.

**Why Google built it:** their LB fleet sees hundreds of thousands of new backends joining and leaving per second. Ring-based schemes would churn too many flows. Maglev preserves connection identity at massive scale.`,
      },
      {
        id: "pitfalls",
        label: "Pitfalls in production",
        body: `**1. Using a weak hash.** Java's default \`String.hashCode()\` has awful uniformity and famously caused hot shards at Twitter. Use MurmurHash3, xxHash, or cryptographic hashes if you're paranoid.

**2. Hashing the raw user_id.** If user_ids are sequential (1, 2, 3…), low-entropy hashes can cluster. Always hash the **full string representation** or prepend a salt.

**3. Not thinking about replica coordination.** If reads go to any replica but writes go to the primary, you'd better make sure the "primary" mapping is agreed across the fleet. Otherwise two clients disagree about whose write wins.

**4. Rebalancing during peak traffic.** Even with consistent hashing, rebalancing consumes bandwidth and cache warmup capacity. Schedule for low-traffic windows.

**5. Not testing shard-join under load.** Most bugs in consistent hashing code appear during the **transition** — the 30-second window where some clients see the new topology and others don't. Simulate this explicitly.

**6. Building it yourself in 2025.** Every mature language has a battle-tested library: **jump-consistent-hash**, **hashring** (Go), **ConsistentHash** in Netflix's Ribbon, **xxh3-rs**. The algorithm is 100 lines; the tests and benchmarks that actually matter are 5000.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — How Dynamo uses the ring end-to-end",
        body: `Amazon's Dynamo paper (DeCandia et al., 2007) is the clearest end-to-end reference for consistent-hashing-in-anger. A walkthrough of a single \`put(k, v)\`:

**Step 1 — Coordinator selection.** Client sends \`put\` to any node. The receiving node is the **coordinator** for this request. It inspects its local ring view and computes \`hash(k)\` → finds the **preference list**: the first N=3 distinct physical nodes clockwise. Say \`[A, B, C]\`.

**Step 2 — Vector clock generation.** Coordinator attaches a **vector clock** to the value: \`[A:7, B:3]\` (A has written this key 7 times, B has 3). If the incoming put has a vector clock from a prior read, the coordinator increments its own entry; otherwise it starts fresh.

**Step 3 — Parallel fan-out.** Coordinator sends the put to all N=3 preference-list nodes in parallel with their respective TCP connections. Each node persists to its local **write-ahead log** (sequential disk IO), then writes the **SSTable** / **memtable** (LSM tree structure — see Key-Value Store chapter).

**Step 4 — Ack accumulation.** Coordinator waits for **W=2** acks. As soon as 2 replicas confirm, return success to the client. The 3rd replica may still be writing; that's fine (it'll catch up via anti-entropy).

**Step 5 — Hinted handoff on failure.** Suppose node C is down. Its position in the preference list is **skipped**: the coordinator tries the next clockwise node, D, and sends C's copy there **with a hint**: "this really belongs to C; deliver it when C returns." D stores it in a special hinted-handoff buffer. When C rejoins the ring, D streams the hints back.

**Step 6 — Anti-entropy.** Periodically, each pair of replicas for the same key range exchanges **Merkle trees** — a tree of hashes over the key range. Differences bubble up to specific leaves, revealing which keys diverge. The divergent keys are reconciled (vector clock ordering, or client-side merge for concurrent writes).

**What Dynamo taught a generation of system designers:**
- **AP over CP** when the product tolerates it (shopping carts do; ledgers don't).
- **Vector clocks** expose concurrent writes so the application can merge them instead of silently losing one.
- **Gossip** for membership beats a centralized registry — no single point of failure, scales to thousands of nodes.
- **Quorum parameters (N, W, R)** are a knob the operator tunes, not a fixed property of the system. W=R=1, N=3 is Dynamo's "always write to one, read from one, let it reconcile" extreme. W=3, R=3, N=3 is strong consistency at the cost of unavailability if any node is slow.
- **The ring is boring.** Dynamo's hard parts are vector clocks, quorums, and anti-entropy. The ring is just the partitioner underneath.

Modern descendants (Cassandra, ScyllaDB, Riak, **DynamoDB itself in its current form**) all use this architecture with variations. DynamoDB today is more sophisticated — it has adaptive capacity, on-demand scaling, and multi-region replication — but the core partitioner is still a ring with vnodes. Understanding Dynamo 2007 is understanding half of modern cloud databases.`,
      },
    ],
  },
  {
    slug: "unique-id-generator",
    title: "Unique ID Generator",
    subtitle: "Snowflake, UUIDv7, ULID, and the tyranny of the clock",
    district: "scalability",
    position: [24, -18],
    height: 6.5,
    footprint: [2.8, 2.8],
    shape: "slab",
    teaser: "64 bits, sortable, globally unique, no coordination.",
    floors: [
      {
        id: "requirements",
        label: "Why IDs are hard",
        body: `Three properties you want, in rough priority order:

1. **Uniqueness** (absolute). Two writes must never receive the same ID. Violating this silently corrupts data.
2. **Sortability / time-ordering**. IDs from the same second should sort roughly together. Enables cheap pagination, time-range queries, and index locality.
3. **Compactness**. A 64-bit integer stores, indexes, and transmits faster than a 128-bit UUID, which stores/transmits faster than a 160-bit base32 string.

You also want:
- **No coordination on the hot path** — no synchronous call to a central ID authority per write.
- **Predictable generation throughput** — bounded, not subject to lock contention or clock drift.
- **Not enumerable** — in user-facing IDs, sequential integers leak business metrics ("they got 100 new signups today").

No scheme maximizes all six. Every scheme is a choice about which properties to trade.`,
      },
      {
        id: "uuid-problems",
        label: "Why UUIDv4 is often wrong",
        body: `UUIDv4 is a random 128-bit integer. Properties:
- ✅ Uniqueness — collision probability is ~0 at any realistic scale (~2⁶¹ IDs before a 50% chance of one collision).
- ✅ No coordination.
- ❌ **Not time-ordered** — every insert lands at a random position in a B-tree, destroying write locality.
- ❌ **128 bits** — 2× the index footprint of a 64-bit integer.
- ❌ Not base10-readable (36-char hex is awkward for logs and URLs).

The B-tree locality issue is the big one. A B-tree index on a clustered key (Postgres doesn't cluster, but InnoDB does; many index implementations benefit from sequential keys). With random UUIDs:
- Every insert is a page-split candidate in a random part of the tree.
- Pages churn between RAM and disk.
- Write throughput at scale drops by **5–10×** compared to sequential IDs.

Real production benchmark from the Instagram engineering blog: switching user IDs from UUIDv4 to sortable 64-bit IDs dropped p99 write latency by **~40%**.`,
      },
      {
        id: "snowflake",
        label: "Twitter Snowflake — the canonical 64-bit design",
        body: `Twitter Snowflake (2010). 64 bits, laid out as:

\`\`\`
 0                       41                  10          12
┌─┬──────────────────────────┬──────────────┬─────────────┐
│0│ timestamp ms (41 bits)   │ machine (10) │ seq (12)    │
└─┴──────────────────────────┴──────────────┴─────────────┘
 sign
\`\`\`

- **Bit 63**: always 0 (sign bit, keeps IDs positive for signed int64 DBs like Postgres).
- **Bits 22–62**: millisecond timestamp relative to a **custom epoch** (e.g., 2010-01-01). 2⁴¹ ms ≈ **69.7 years** of range.
- **Bits 12–21**: **machine ID**. 10 bits = **1024 hosts** max. Split into datacenter (5 bits) + worker (5 bits) to partition ID space across DCs.
- **Bits 0–11**: **sequence** within the millisecond. 12 bits = **4096 IDs/ms per host**.

Throughput:
- Per host: **4096 × 1000 = 4.1M IDs/sec**.
- Fleet of 1024 hosts: **~4.2B IDs/sec**.

Generation pseudocode:

\`\`\`python
def gen():
    now = current_ms()
    if now == last_ms:
        seq += 1
        if seq >= 4096:
            wait_until(now + 1)
            seq = 0
            now += 1
    else:
        seq = 0
    last_ms = now
    return (now - EPOCH) << 22 | machine_id << 12 | seq
\`\`\`

**Why this shape wins:**
- IDs generated at roughly the same time are **numerically close** (the timestamp is in the high bits).
- Two IDs from the same host and same ms differ only in the sequence tail.
- Cross-host ordering at ms resolution is good enough for almost any product; sub-ms ordering is a single-host property.`,
      },
      {
        id: "clock-hazards",
        label: "Clock hazards — what can actually kill you",
        body: `Snowflake's correctness depends on the host's clock **never going backwards**. Things that can cause that:

**1. NTP slew or step.** By default, NTP can step the clock by hundreds of ms if drift is detected. Mitigation: **only run NTP in slew mode** (\`ntpd -x\`) so it gradually adjusts without jumping backwards.

**2. Leap seconds.** June 30 2012 caused widespread outages when Linux kernels double-counted or looped on the inserted second. Mitigation: **leap smearing** (Google, AWS) — spread the leap second over 20 hours so the clock never actually repeats. Today most cloud providers smear by default.

**3. VM live migration.** Moving a VM between hosts briefly hands it a clock from a different machine. Mitigation: forbid Snowflake generators from migrating during normal operation, or use an external time source (atomic clock, PTP).

**4. Monotonic clock only.** Always generate IDs using a **monotonic clock**, not wall time — then translate to wall-time for the ID field. On Linux: \`CLOCK_MONOTONIC\`. On JVM: \`System.nanoTime()\`. These don't go backwards even if wall time does.

**Safety mechanism:** store \`last_ms\` on disk or in memory. On a new ID request:

\`\`\`python
if now < last_ms:
    if last_ms - now < TOLERANCE:   # e.g., 5 ms
        wait_until(last_ms)         # small drift, just wait it out
    else:
        raise "clock went backwards — refusing to generate IDs"
\`\`\`

Refuse rather than generate a possibly-duplicate ID. The caller should retry, giving the clock time to recover. This is better than silent corruption.`,
      },
      {
        id: "machine-ids",
        label: "Assigning machine IDs",
        body: `The 10-bit machine ID must be **globally unique** across your fleet at any point in time. Three common assignment schemes:

**1. Static config.** Machine IDs hardcoded in deployment config. Simple, error-prone. A typo reuses an ID and you get silent collisions.

**2. Lease from ZooKeeper / etcd.** Each host registers an ephemeral sequential znode at boot. Its leased ID is the sequence number. Released on shutdown. Most common in large fleets. Drawback: boot depends on ZooKeeper being up.

**3. Derive from IP / hostname.** \`machine_id = hash(ip) & 0x3FF\`. Simple, stateless. Works until two hosts hash to the same 10-bit slot (birthday paradox: at 45 hosts, ~50% chance of collision in a 10-bit space). **Do not use** for > ~30 hosts.

For cloud deployments with auto-scaling groups (machines come and go in minutes), the ZooKeeper/etcd approach needs a **TTL on the lease** so a dead host's ID becomes reclaimable after a grace period. Otherwise you exhaust the 1024-slot space over days of churn.

**Instagram's variant (Sharding & IDs at Instagram, 2012):** they put the **shard ID** in the machine-ID slot instead of the host ID, so the ID directly encodes "which Postgres shard owns this row". That saves a lookup at query time. It's a beautiful optimization but requires your shard count to be fixed (≤ 1024) and known at gen time.`,
      },
      {
        id: "uuid-v7",
        label: "UUIDv7 and friends — the modern compromise",
        body: `UUIDv7 (RFC 9562, 2024) fixes UUIDv4's sorting problem while keeping 128 bits:

\`\`\`
┌──────────────────────────────┬──────┬──────────┬──────┬──────┐
│  unix_ts_ms (48 bits)        │ ver  │ random   │ var  │ rand │
└──────────────────────────────┴──────┴──────────┴──────┴──────┘
 0                             48    52        64    66   128
\`\`\`

- **First 48 bits**: Unix time in ms. 8912 years of range.
- **Version (4 bits)**: \`0x7\`.
- **62 bits of randomness** — plenty to make collisions astronomically unlikely.
- Text form is standard UUID dashed-hex; first characters encode time, so sort order ≈ chronological order.

Properties vs Snowflake:
- ✅ No coordination, no machine IDs.
- ✅ Sortable.
- ✅ Standard across every language / database.
- ❌ **128 bits** — 2× storage/index vs Snowflake.
- ❌ Cannot generate > ~4B/sec from one host without birthday collisions in the 62 random bits per ms.

**Use UUIDv7** if you don't have a tight storage budget and want standard tooling. **Use Snowflake** if you need the packed 64-bit form (high-QPS logging, streaming, time-series), or if you need deterministic host-level sub-ms ordering.

**ULID** (2016): 128 bits, 48 bits timestamp + 80 bits randomness, base32-encoded to 26 chars. Essentially UUIDv7 with a different text encoding. Popular in Elixir / Rust.

**KSUID** (Segment, 2017): 160 bits, base62-encoded to 27 chars. Slightly larger than ULID; the extra bits reduce collision risk for very-high-throughput generators.`,
      },
      {
        id: "ticket-server",
        label: "Ticket servers — when you really want a counter",
        body: `Some products need **monotonic integer IDs** — not just sortable, but dense and incrementing by 1. Use cases: auction bid numbers, invoice IDs for accounting, sequence numbers in protocols.

**Flickr's ticket server** (2010). A single MySQL table:

\`\`\`sql
CREATE TABLE tickets (
    stub ENUM('a') NOT NULL,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    PRIMARY KEY (stub)
);
-- REPLACE INTO upserts the single row, incrementing id
\`\`\`

\`REPLACE INTO tickets (stub) VALUES ('a')\` atomically increments \`id\` and returns the new value. Clients consume one ID per call. Each MySQL server can do ~10K IDs/sec sustained.

**Scaling:** run **two ticket servers** with different offsets and steps:
- Server A: auto_increment starts at 1, increments by 2 (produces 1, 3, 5, …)
- Server B: auto_increment starts at 2, increments by 2 (produces 2, 4, 6, …)

Clients pick a random server per call; you get ~20K IDs/sec and tolerate one server's death.

Monotonic IDs via **range leases** from a ticket server: a client requests a block of 10,000 IDs at once, then issues them internally for the next few seconds. Amortizes the round-trip cost 10,000×, gives local monotonicity per client. Downside: IDs are **not globally monotonic** — client A might hold IDs 20,001-30,000 and issue slower than client B holding 30,001-40,000.

If you need **strict global monotonicity**, you need consensus (Raft-backed counter) and you'll pay its latency. Almost no real product needs this.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Facebook's ID allocation at the shard level",
        body: `Facebook's "TAO" and messaging infrastructure use a different kind of ID than Snowflake, optimized around their **sharded graph database**.

**Key insight:** IDs encode **shard placement** directly.

\`\`\`
┌─────────────┬──────────┬────────┬─────────────────┐
│ type (16b)  │ shard(14)│ rsvd(4)│ local_counter(30)│
└─────────────┴──────────┴────────┴─────────────────┘
 0           16         30       34                64
\`\`\`

- **Type (16 bits)**: what kind of entity (user, post, comment, photo, …). Used to route to the right service and pick the right schema.
- **Shard (14 bits)**: direct pointer to one of 16,384 logical shards. A lookup service maps shard → physical MySQL host. Remapping is cheap.
- **Local counter (30 bits)**: per-shard monotonic counter. 1B IDs per shard.

**Generation:** local to the shard's MySQL server. The shard's counter sits in a small table; writes take an advisory lock, increment, return. Each shard handles ~50K ID allocations/sec — easily the throughput of the shard itself.

**Why this wins at Facebook's scale:**

- **No global coordination.** Each shard is its own universe.
- **IDs encode routing**. When a service receives "fetch entity 0x01F3_0042_0000_ABCD", it knows to send the request to shard 0x00F3 without consulting a mapping service. This is a latency win at every hop.
- **Easy resharding**. Split shard 100 into 100a and 100b: assign existing rows based on a hash of local_counter; new IDs generated on the new shards. Old IDs still route to 100, which becomes a thin proxy to 100a/100b for a migration window.
- **Type-scoped IDs.** Two entities of different types can share a local_counter without conflict. Messages and comments can both have "ID 42" at shard 7 without ambiguity — the type bits disambiguate.

**What this costs:**

- IDs are **not sortable across shards or types**. You can't globally sort "all events by time" using ID alone; you need a time column.
- IDs **leak shard topology**. Exposing raw IDs to clients reveals how many shards you have and which are heavy. Facebook mitigates with **surrogate public IDs** (opaque base64 strings) in URLs while using the structured ID internally.
- **Shard count is fixed at 16,384**. If they need more, they add another type byte or reinterpret a reserved field.

**Lessons for designing your own ID scheme:**

1. **Decide what the ID is for.** Storage key? URL? Analytics? Different answers → different shapes. Database keys want compactness and locality; URLs want opacity and base32.
2. **Routing metadata is precious.** If your ID can encode the shard, you save one lookup per request. At 1M QPS that is substantial.
3. **Version your format.** Reserve 2-4 bits for a format version. You **will** change the layout; upgrading a non-versioned ID space is a multi-year migration.
4. **Test the pathological case.** Two hosts with the same machine ID. Two hosts with clocks 1 hour apart. A host that wakes up from sleep with a stale counter. Production bugs come from these, not from the happy path.

Twitter's Snowflake, Facebook's entity IDs, Google's **Spanner TrueTime commit timestamps**, Discord's Snowflake-derivative, Instagram's shard-encoded IDs — every large-scale system ends up with a **purpose-built ID** because the off-the-shelf UUID was the wrong shape for their join pattern. If your product has 10B entities, budget a week to design your ID. If it has 10M, use UUIDv7 and move on.`,
      },
    ],
  },
  {
    slug: "load-balancers",
    title: "Load Balancers",
    subtitle: "L4, L7, algorithms, and the one that quietly runs the internet",
    district: "scalability",
    position: [17, -20],
    height: 7.0,
    footprint: [3.0, 3.0],
    shape: "tower",
    teaser: "Round-robin is the boring answer. The interesting answers live here.",
    floors: [
      {
        id: "layers",
        label: "L3 / L4 / L7 — what you're actually balancing",
        body: `Load balancing happens at different OSI layers, each with different capability and cost.

**L3 (network layer, IP).** Forwards raw IP packets based on destination IP. ECMP routing on routers is L3 load balancing. Cheapest, no state, can't see TCP or HTTP. Used for DDoS scrubbing and anycast.

**L4 (transport layer, TCP/UDP).** Sees source/dest IP and port. Forwards packets to backends without terminating TCP. Stateful (needs a connection table) but extremely fast — kernel-bypass implementations push **millions of packets/sec per core**. Examples: AWS NLB, Google Maglev, LVS/IPVS.

**L7 (application layer, HTTP/gRPC).** Terminates TCP+TLS, parses the request, routes based on URL path, host header, cookies, gRPC method. Much smarter, much slower — tens of thousands of RPS per core. Examples: AWS ALB, nginx, HAProxy, Envoy, Cloudflare.

**Typical production stack:**

\`\`\`
[Client]
   │  DNS → anycast IPs
   │
[Edge POP] ── L3 anycast + L4 forwarding (for DDoS resilience)
   │
[L7 LB]  ── TLS termination, routing, rate limiting, auth
   │
[App fleet]
\`\`\`

The L3/L4 tier gives you **cheap horizontal scale** and a single virtual IP. The L7 tier gives you **routing intelligence** and is where your WAF, request coalescing, and observability live.`,
      },
      {
        id: "algorithms",
        label: "The six algorithms you should know",
        body: `The "dumb" ones first, increasing in sophistication:

**1. Round-robin.** Rotate through backends. O(1). Fine when backends are homogeneous and requests are cheap and uniform. Fails hard when one request is 100× heavier than the next — slow requests pile on one backend.

**2. Random.** Pick a backend uniformly at random. Good statistical properties; no shared state across LB nodes (important in a multi-LB fleet). In practice, indistinguishable from round-robin at high RPS.

**3. Least connections.** Send the next request to the backend with the fewest active connections. Handles slow requests: a backend stuck on a big query naturally gets less new work. Requires per-backend connection counts — easy for a single LB, harder for a fleet (connection counts are per-LB, not global).

**4. Power of Two Choices (P2C).** Pick **two backends at random**, send to the less-loaded of the two. *Magically* close to optimal (Mitzenmacher 1996). Near-O(1), no coordination, very low tail latency. **Default in Envoy and Linkerd.**

**5. Weighted least connections.** Each backend has a weight reflecting its capacity; pick the backend with lowest \`active_conn / weight\`. Handles heterogeneous hardware.

**6. EWMA of latency.** Track exponentially-weighted moving average of response time per backend; pick the lowest. Responsive to gray failures (a backend whose latency is spiking but who still answers). Used in Netflix's load balancer.

**Comparison under a load spike** (one backend becomes 10× slower, rest are healthy):

| Algorithm | p99 during spike | Recovery time |
|---|---|---|
| Round-robin | Doubles (spike backend still gets 1/N share) | Forever |
| Least conn | Near-unchanged (slow backend accumulates conns, gets less work) | Automatic |
| P2C | Near-unchanged (slow backend loses 2/N coin flips) | Automatic |
| EWMA | Best (slow backend actively penalized) | Automatic |`,
      },
      {
        id: "consistent-lb",
        label: "Consistent-hash load balancing",
        body: `Some workloads want **request affinity**: the same user, session, or cache key goes to the same backend every time.

**Why affinity matters:**
- **Cache hit rate.** Backend-local caches see repeat hits. Without affinity, every backend has a cold cache for every user.
- **Session state.** If the app has in-memory session state, the user must land on the right host. (Bad pattern — prefer external sessions — but it exists.)
- **Connection pooling.** If a backend keeps expensive stateful connections to an upstream (e.g., a WebSocket hub), affinity amortizes the setup cost.

**The naive approach** — hash the key mod N backends — has the same problem as naive shard sharding: every backend change reshuffles affinity.

**Consistent-hash LB** uses a ring (or Maglev, for Google) to map keys to backends with minimal churn. Envoy's \`ring_hash\` policy, HAProxy's \`hash\` with \`consistent\`, nginx's \`hash ... consistent\`.

The LB hashes some part of the request — usually the \`X-User-ID\` header, a cookie, or the source IP — and routes to the owning backend.

**Problem with pure consistent hash in LB:** hot keys. One user with 100× the traffic pins one backend. **Fix: bounded-load consistent hashing** (Envoy's \`maglev\` policy with \`min_ring_size\` + "overloaded" overflow). See Consistent Hashing chapter for the algorithm.`,
      },
      {
        id: "health-checks",
        label: "Health checks and graceful drain",
        body: `A load balancer's second job (after dispatching) is **knowing who's alive**.

**Active health checks.** LB sends a request to each backend on an interval (\`/healthz\`, typically every 2-10 seconds). Backend returns 200 if healthy.

A good health check:
- **Cheap** — doesn't touch the DB or downstream services.
- **Meaningful** — the 200 means the backend can serve real traffic, not just that the process is up.
- **Graceful degradation-aware** — a backend failing its dependency should return non-200 quickly so the LB re-routes.

**Passive health checks.** Watch real request outcomes: if X% of recent requests to a backend failed with 5xx or timeouts, temporarily mark it unhealthy.

Best practice: **combine both**. Active checks catch silent backends (segfaulted, hung); passive checks catch backends that lie (return 200 on /healthz but 500 on real requests).

**Graceful drain.** When a backend is deploying or being replaced, you need to stop giving it new requests while **letting in-flight requests finish**.

\`\`\`
Deploy sequence per backend:
1. /healthz starts returning 503 (or LB marks it draining)
2. LB stops new requests, but existing connections continue
3. Wait drain_timeout (30-60s, longer than slowest request)
4. Terminate the process
5. Replace, warm up, /healthz returns 200
\`\`\`

Skipping drain → 5xx spikes on every deploy. This is probably the single most common deploy-time outage cause at mid-scale companies.`,
      },
      {
        id: "slow-start",
        label: "Slow-start, warmup, and cold caches",
        body: `A fresh backend shouldn't immediately receive its full share of traffic. A cold JVM does JIT compilation for minutes; a cold cache takes minutes to warm up; a cold DB connection pool takes seconds.

**Slow-start LB** ramps traffic to a new backend linearly over a window (typically 30-120 seconds):

\`\`\`
target_weight(t) = full_weight × min(1, t / warmup_duration)
\`\`\`

At t=0, the backend gets ~0 traffic; at t=60s, full share. Nginx calls this \`slow_start\`; Envoy's \`LEAST_REQUEST\` has a \`slow_start_config\`.

**Why this is load-bearing:**
- In a rolling deploy, if every new backend immediately takes 1/N of traffic, the deploy sees waves of latency spikes as caches warm up.
- Without slow-start, a single backend restarting can spike p99 for the whole cluster.
- During a canary deploy, you want the canary to see *less* traffic than its "share" would suggest — slow-start gives you this for free.

**Related:** **connection pre-warming**. For backends that maintain expensive connections (e.g., DB pools), the LB can be configured to open connections ahead of sending traffic, so the first real request doesn't pay the handshake cost.`,
      },
      {
        id: "tls-termination",
        label: "TLS termination and the 1% overhead",
        body: `Where you terminate TLS has big implications.

**Edge (CDN) termination.** TLS ends at the CDN; internal traffic is HTTP or a cheaper mutual-TLS. Pros: low latency (TLS handshake happens at the nearest edge, ~10 ms RTT); CDN handles cert rotation. Cons: traffic between CDN and origin can be snooped by anyone on that path — not acceptable for PCI or healthcare.

**L7 LB termination.** TLS ends at your L7 LB (ALB, Envoy). Internal traffic is plaintext HTTP. Simplest, most common. Needs cert management on the LB.

**Backend termination.** TLS goes end-to-end to the backend. Required for zero-trust architectures where the LB cannot be trusted to see plaintext. Each backend bears TLS cost (~1-5% CPU per TLS connection). Use \`TLS 1.3 + ECDSA\` to minimize.

**mTLS between LB and backend.** The LB verifies the backend's cert; the backend verifies the LB's cert. Common in service-mesh architectures (Istio, Linkerd). Cost: more handshakes but stronger isolation.

**Performance numbers worth knowing:**
- **TLS 1.2 handshake (new):** ~2 RTTs + CPU ~1 ms/handshake.
- **TLS 1.3 handshake (new):** ~1 RTT + CPU ~0.5 ms.
- **TLS 1.3 resumption:** ~0 RTT (early data).
- **Per-byte encrypt/decrypt cost (AES-GCM with AES-NI):** negligible, ~5 Gbps/core.

Always enable **session resumption** and **HTTP/2** so you amortize handshakes across many requests on one connection.`,
      },
      {
        id: "maglev-internals",
        label: "Maglev — the LB that runs Google",
        body: `Before 2016, Google's software LB was built on the Linux kernel's LVS. Maglev replaced it with a **user-space, kernel-bypass LB on commodity hardware** serving the majority of Google's traffic.

**Architecture:**
- Runs on plain Linux servers, no special hardware.
- Receives packets via **Receive Packet Steering** (RPS) — NIC hashes 5-tuple to CPU core.
- **Kernel bypass**: uses a custom packet ring buffer (like DPDK) to skip kernel networking for speed. Packet handling at **10M pps per core**.
- Forwards packets to backends via **GRE or IPIP encapsulation** — no flow state, no NAT, no TCP termination.
- Uses **consistent hash on 5-tuple** (Maglev hashing, see Consistent Hashing chapter) to map flows to backends.

**Connection tracking without state.** The 5-tuple hash is deterministic, so two packets in the same TCP flow hash to the same backend even if the LB is totally stateless. This is magic: Maglev instances can be added/removed without affecting in-flight connections (as long as backends don't change).

**Scale.** Google has published that Maglev handles load balancing for "all of Google": gmail, search, YouTube, GCP. Hundreds of Gbps per machine, deployed across every edge POP.

**Why this matters to you.** You won't build Maglev, but understanding it explains:
- Why **AWS NLB** has flow-preservation guarantees under scaling events.
- Why **eBPF-based LBs** (Cilium, Katran) are the modern replacement.
- Why **kernel bypass** is the only path to > 1 Mpps per core.
- Why **ECMP + anycast + L4 LB fleet** is how every hyperscaler serves its public IPs.`,
      },
      {
        id: "lb-choice",
        label: "Picking an LB for your situation",
        body: `A decision matrix based on workload:

| Situation | Recommended LB |
|---|---|
| Static website | CloudFront / Cloudflare, no extra LB |
| Single-region API, < 10K RPS | ALB or nginx |
| Multi-AZ API with routing rules | ALB + Lambda@Edge for path rules, or Envoy |
| WebSockets / long-lived connections | NLB (L4) or HAProxy with long timeouts |
| gRPC | ALB (HTTP/2), or Envoy (best gRPC support) |
| Service mesh | Envoy (via Istio/Linkerd) |
| Need sub-ms LB overhead | NLB, or custom with DPDK/eBPF |
| Need high programmability (WASM filters, Lua) | Envoy or OpenResty/nginx-plus |
| On-prem hardware | HAProxy, nginx, or F5 BIG-IP |

**Common mistakes:**
- Using ALB for heavy WebSocket fleets (idle timeout + reconnect storms are painful).
- Terminating TLS at the L7 LB for internal gRPC traffic, eating all the CPU for AES-GCM that the backend doesn't need.
- Putting an LB in front of a DB. Don't — use a **connection pooler** (PgBouncer, ProxySQL) that understands the protocol.

**Always have health checks and always test the drain path.** An LB you haven't tested in failover is not an LB, it's a single point of failure with extra steps.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — A full L7 request, step by step",
        body: `What actually happens when \`https://example.com/api/orders\` hits a modern load-balanced stack. Time-annotated from a browser in San Francisco to an API server in us-east-1.

**T+0 ms — DNS.** Browser resolves \`example.com\`. DNS returns an **anycast VIP** — a single IP advertised from multiple Google/AWS POPs via BGP. The user's ISP routes to the topologically-nearest POP (usually San Jose or Oakland POP for SF). **~10 ms**.

**T+10 ms — TCP SYN at the edge.** SYN arrives at an edge router in SF. Router ECMP-hashes the 5-tuple and forwards to one of N edge L4 LB instances. **~1 ms**.

**T+11 ms — L4 LB (Maglev-style).** Maglev consistent-hashes the 5-tuple, picks an edge Envoy, GRE-encapsulates the packet, forwards. Maglev adds ~50 μs.

**T+11 ms — TLS handshake begins.** Edge Envoy accepts the TCP connection and sees the ClientHello. TLS 1.3 1-RTT handshake: ServerHello + cert + finished in one round-trip. **~20 ms** round trip to SF.

**T+30 ms — HTTP request on the wire.** Envoy reads the HTTP/2 request, inspects the \`Host\` header, looks up routing: "\`example.com/api/*\` → origin cluster us-east-1".

**T+30 ms — Origin selection.** Envoy has a list of origin IPs (from service discovery — Consul, xDS, DNS SRV). It picks one via **P2C (Power of Two Choices)** on least-request. Envoy opens a new TCP connection to the origin (or reuses a pooled one).

**T+30 ms — Cross-country hop.** Packet from San Jose edge to us-east-1 origin — **~65 ms**. This is the latency floor; there is no optimizing past the speed of light (c × 5000 km ≈ 17 ms one-way minimum; the real internet is ~4× that due to routing overhead and fiber routing).

**T+95 ms — Origin L7 LB.** Request arrives at the us-east-1 API Gateway (ALB, or internal Envoy). Authenticates the request (verifies the Edge-signed header), applies **rate limiting** (is this client over its quota?), **authorization** (does this user have permission?). Picks an app backend via **least-request**. **~2 ms**.

**T+97 ms — App server.** Express / FastAPI / Spring parses the request, issues:
- A Redis GET (cache check): **~1 ms** round-trip inside the DC.
- On cache miss, a Postgres query: **~3 ms** for a hot query with an index in cache.

Then serializes a response.

**T+105 ms — Response path back.**
- App → Envoy: 1 ms.
- Envoy → Edge: **~65 ms** cross-country.
- Edge → user: **~20 ms**.

**Total: ~200 ms** for a simple request. The cross-country hop dominates; everything else is incremental.

**Where you can actually speed this up:**
- **Cache at the edge**. If the \`/api/orders\` response is public and stale-tolerable, return from the CDN. Cuts p99 from 200 ms to 30 ms.
- **Move the origin closer**. Multi-region origin with global load balancing. Now a SF user hits us-west-2, saves the 65 ms cross-country.
- **Collapse handshakes**. HTTP/3 (QUIC) merges TCP + TLS handshakes into 0-RTT on resumption, saving 20 ms on repeat connections.
- **Kill the origin trip entirely** for read-only data. Cloudflare Workers and AWS Lambda@Edge let you run code at the edge so there is no origin trip for cached or computed responses.

**Where you cannot speed it up:**
- Speed of light (SF → Virginia ≈ 17 ms one-way minimum).
- Cross-origin round-trips your app forces (N+1 query patterns, synchronous external calls per request).

This map of where time goes is the thing experienced engineers have internalized. When someone asks "why is the API slow", the first question is **"where is time actually being spent"** — and the answer is almost always a network hop that could have been avoided by caching or co-location, not CPU time in the app.`,
      },
    ],
  },
];
