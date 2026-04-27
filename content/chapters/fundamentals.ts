import type { Chapter } from "../types";

export const fundamentals: Chapter[] = [
  {
    slug: "interview-framework",
    title: "Interview Framework",
    subtitle: "A disciplined way to attack any system design question in 45 minutes",
    district: "fundamentals",
    position: [-5, -2],
    height: 5.5,
    footprint: [2.8, 2.8],
    shape: "slab",
    teaser: "Clarify → Estimate → Design → Deep-dive → Wrap",
    floors: [
      {
        id: "shape-of-the-hour",
        label: "Shape of the hour",
        body: `A 45-minute interview is not long enough to design a real system. It is long enough to demonstrate the **four disciplines** interviewers actually score on: problem framing, quantitative reasoning, architectural fluency, and failure-mode literacy.

Time budget, annotated:

\`\`\`
0–8 min    Clarify requirements & constraints
8–12 min   Back-of-envelope numbers (QPS, storage, bandwidth)
12–22 min  High-level architecture
22–38 min  Deep dive on 1–2 components
38–45 min  Wrap: bottlenecks, monitoring, tradeoffs, evolution
\`\`\`

Junior candidates spend 30 minutes drawing boxes and run out of time on the deep dive. Staff candidates spend 8 minutes on boxes and 25 minutes showing they understand **why** each box is there. That inversion is the mental model to adopt.`,
      },
      {
        id: "clarify",
        label: "Step 1 — Clarify & scope",
        body: `Before you draw a single box, produce a written list of **functional requirements**, **non-functional requirements**, and **explicit non-goals**. Non-goals are as important as goals — they are how you prove you are scoping, not deflecting.

Checklist to work through out loud:
- **Users** — DAU, MAU, concurrent, geography, mobile/desktop mix
- **Traffic shape** — read:write ratio, peak vs average, bursty vs steady
- **Data** — size per record, total corpus, retention period, PII category
- **Latency SLOs** — p50, p99; distinguish **user-facing** from **background**
- **Consistency** — strong? bounded staleness? eventual? Pick per operation
- **Durability** — 9s required (three 9s ≠ eleven 9s in cost)
- **Availability** — regional, multi-region, active-active?
- **Multi-tenancy** — one tenant per user, or thousands?
- **Compliance** — GDPR, HIPAA, PCI, FedRAMP — each reshapes the design

Freeze these with a sentence like: *"I'll design for 10M DAU, 100:1 read:write, <200ms p99, strong consistency on account balance, eventual on feed. I'll skip admin tools, internationalization, and abuse — fair?"* Every decision later points back to one of these numbers.`,
      },
      {
        id: "estimate",
        label: "Step 2 — Back-of-envelope",
        body: `Spend five minutes calculating the **four dominating numbers**: QPS, storage/year, bandwidth, and memory working set. This is the moment interviewers start writing positive signals.

Template:

\`\`\`
Reads/sec (avg)     = DAU × actions/user/day × read_multiplier / 86_400
Reads/sec (peak)    = Reads/sec (avg) × peak_factor      [peak_factor = 2–5]
Writes/sec (avg)    = Reads/sec / read:write ratio
Storage/year        = Writes/sec × avg_record_bytes × 86_400 × 365
Bandwidth (egress)  = Reads/sec × avg_response_bytes
Working set (RAM)   = Hot_fraction × Storage_total
\`\`\`

Worked example for a Twitter-like product at 200M DAU:
- Reads: 200M × 10 tweets read × 1 / 86400 ≈ **23K reads/sec avg**, **~70–100K peak**.
- Writes: 200M × 0.1 tweets posted / 86400 ≈ **232 writes/sec avg**, ~700 peak.
- Row on wire: 300 bytes. Storage: 232 × 300 × 86400 × 365 ≈ **2.2 TB/year raw** → ~7 TB with indexes and 3× replication.
- Working set: hottest 1% of tweets ≈ 70 GB — comfortably in memory on a single node.

These four numbers drive every sizing decision for the next 30 minutes: how many app hosts, how many DB shards, whether Redis is necessary, whether you even need a CDN.`,
      },
      {
        id: "highlevel",
        label: "Step 3 — High-level design",
        body: `Draw the **canonical web stack** first; you can always remove boxes you don't need, and you'll explain why each one is earning its keep.

\`\`\`
  [Client]
      │  HTTPS
  [DNS / Anycast]
      │
  [CDN / Edge] ── static + cacheable API
      │
  [L7 Load Balancer]
      │
  [Stateless API fleet] ── horizontally scalable
      │                    \\
  [Cache: Redis]          [Async queue: Kafka/SQS]
      │                    │
  [Primary DB + replicas]  [Background workers]
      │
  [Cold/blob storage]
\`\`\`

For each box, state out loud: **what it does, what it costs, and what it replaces.** "Redis here absorbs ~90% of the feed reads. Without it, the DB would need 10× the replicas; with it, the DB needs 1×."

Common mistakes that kill signal at this stage:
- Drawing queues you never justify
- Adding a search cluster before you've said what queries it serves
- Using "microservices" as a label instead of naming each one
- Forgetting the client entirely (retry, backoff, and offline queue belong in the client)`,
      },
      {
        id: "deepdive",
        label: "Step 4 — Deep dive",
        body: `The interviewer will now pick 1–2 components and ask "how does this work". Your job is to show **genuine mechanical understanding** — schema, index, failure, recovery.

A useful framework for any deep dive:
1. **Data model** — exact schema, which fields are indexed, why.
2. **Access patterns** — every query you support and its target latency.
3. **Partitioning** — shard key, skew analysis (hot partitions), rebalancing.
4. **Replication** — sync/async, quorum math, failover procedure.
5. **Failure modes** — what breaks first, what silently corrupts, what wakes the oncall.
6. **Evolution** — how this choice looks at 10×, 100×, 1000× scale.

Pick the component most interesting to the problem. For a feed, it's the fan-out. For a payment system, it's the transaction boundary. For a chat, it's the connection registry. If the interviewer doesn't steer, **announce your pick**: "The write path is the interesting part here — let me show you how a tweet reaches a follower."`,
      },
      {
        id: "wrap",
        label: "Step 5 — Wrap",
        body: `Leave 5 minutes. Interviewers grade you on **what you'd do next**, not on what you built.

A strong wrap covers:
- **Bottlenecks** — "the write primary is the first thing to tip over at 5× traffic; I'd shard by user_id next"
- **Monitoring** — "I'd page on p99 > 800ms, cache hit rate < 80%, replica lag > 2s"
- **Failure plan** — "primary dies: the replica promotes via Patroni; RTO ~30s, RPO ~5s"
- **Cost posture** — "Redis is the biggest line item at this scale; we'd pressure-test without it before committing"
- **What I'd revisit** — "my fan-out is too naive for a celebrity with 10M followers; I'd add a hybrid path"

Close with a single **tradeoff you made and would consider reversing**. This is the signal that separates a senior from a staff engineer: you designed a system AND you know where you took shortcuts.`,
      },
      {
        id: "anti-patterns",
        label: "Anti-patterns the interviewer is listening for",
        body: `Red flags that collapse your score, in rough order of severity:

- **Naming frameworks instead of concepts.** "We'll use Kafka" means nothing without "we need durable, ordered, partitioned fan-out with replay". Saying the second buys you Kafka, Pulsar, Redis Streams, or a custom thing — your choice.
- **Inventing unnecessary machinery.** Adding a cache layer to a system that will never exceed a single DB's capacity is noise. Every box costs.
- **Confusing CAP with two choices**. CAP describes behavior **during a partition**, not a steady-state shopping list. More in the **CAP / PACELC** tower.
- **Vague failover stories.** "We have a standby" is not an answer. "Semi-sync replication with Patroni, fenced by etcd consensus, RTO ~20s" is.
- **Forgetting the client.** Real clients do retries, backoff, idempotency, offline caches. These belong in your diagram.
- **Never naming numbers.** "We'd scale it" is uncheckable. "We'd add shards when per-shard write QPS hits 5K" is falsifiable and defensible.

The interview is a conversation about tradeoffs, not a test of trivia. Everywhere possible, pair a choice with a cost.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — How scoring actually works",
        body: `From the rubrics used at several big-tech companies, the dimensions you are scored on:

| Dimension | Junior signal | Senior signal | Staff signal |
|---|---|---|---|
| Problem framing | Restates the prompt | Adds non-goals | Reframes the problem to expose the interesting decision |
| Estimation | Quotes "QPS" without math | Derives QPS from DAU | Derives and then **uses** the number to pick a component |
| Architecture | Names boxes | Names boxes with justifications | Discards boxes that aren't earning their keep |
| Deep dive | Describes what a DB does | Describes schema & sharding | Describes failure modes, recovery, bounded consistency |
| Communication | Monologues | Takes interviewer signal | Pulls the interviewer into decisions |

The gap between senior and staff is almost entirely about **earning every component and knowing where the shortcuts are**. You cannot fake this by memorizing answers; you can only fake it by memorizing *shapes* and hoping the interviewer doesn't probe. The probe always comes.

A final note on meta-process: **interviewers forgive being wrong, they don't forgive being rigid.** If the interviewer says "that won't work because X", your next words should be "you're right — let me revise". Candidates who defend a dying architecture lose more points than candidates who gracefully change course.`,
      },
    ],
  },
  {
    slug: "back-of-envelope",
    title: "Back-of-the-Envelope",
    subtitle: "The orders of magnitude that unlock every sizing decision",
    district: "fundamentals",
    position: [-1, 3],
    height: 4.2,
    footprint: [2.4, 2.4],
    shape: "dome",
    teaser: "Latencies, QPS, bytes, and the arithmetic of scale",
    floors: [
      {
        id: "latencies",
        label: "Numbers every engineer memorizes",
        body: `Jeff Dean's original list, rounded to what you need at the whiteboard:

\`\`\`
L1 cache reference                    0.5 ns
Branch mispredict                     5   ns
L2 cache reference                    7   ns
Mutex lock / unlock                   25  ns
Main memory reference               100   ns
Compress 1 KB with Snappy            3   μs
Send 2 KB over 1 Gbps network        2   μs
SSD random read                     16   μs
Read 1 MB sequentially from memory  9    μs
Round trip within same datacenter   500   μs
Read 1 MB sequentially from SSD     200   μs
HDD seek                            10    ms
Read 1 MB sequentially from HDD     20    ms
Round trip CA → Netherlands        150    ms
\`\`\`

The scale jumps that matter:
- **RAM vs SSD**: ~150× slower for random reads
- **SSD vs HDD**: ~100× slower for random reads
- **Datacenter vs cross-continent**: ~300× slower

When you see a design that does a cross-region round-trip in the hot path, you are looking at a **500 ms** floor per request. No clever engineering rescues that; you have to cache, replicate, or move the computation.`,
      },
      {
        id: "qps-derivation",
        label: "Deriving QPS from DAU",
        body: `The recipe is always the same:

\`\`\`
daily_requests    = DAU × avg_requests_per_user_per_day
avg_QPS           = daily_requests / 86_400
peak_QPS          = avg_QPS × peak_factor       (2–5× for consumer products)
\`\`\`

Peak factor is **larger for social/engagement products** (3–5×), smaller for steady-state APIs (2×), and **extreme for event-driven spikes** (100× for a Super Bowl ad, 20× for a product launch).

Rules of thumb:
- 1M DAU, 10 requests each → **115 QPS avg**, ~500 peak
- 10M DAU, 50 requests each → **5.7K QPS avg**, ~20K peak
- 100M DAU, 100 requests each → **115K QPS avg**, ~500K peak

At 500K peak QPS you cannot serve from one host; you are sharding, caching, and load-balancing across racks. At 500 peak QPS you can still serve from a single beefy VM if you wanted to — though you won't, because one VM gives you zero fault tolerance.

The single most useful derived number is **QPS per shard**. Once you decide the tolerance (say, 5K QPS per shard to stay under CPU saturation), you have also decided how many shards you need: \`peak_QPS / 5000\`.`,
      },
      {
        id: "storage",
        label: "Storage sizing",
        body: `Work from the row up:

\`\`\`
row_bytes_on_wire      = sum of field sizes + protocol overhead (~40 B)
row_bytes_on_disk      = row_bytes_on_wire × storage_overhead (~1.5–2×)
rows_per_year          = writes/sec × 86_400 × 365
raw_storage/year       = rows_per_year × row_bytes_on_disk
physical_storage/year  = raw_storage/year × replication_factor (3× typical)
                                          × backup_factor (1.3–2× for PITR)
\`\`\`

A tweet:
- id (8) + user_id (8) + ts (8) + text (280) + metadata (~100) = **~400 B on wire**
- On disk with indexes: ~600 B
- At 200K tweets/day per average user… no, wait, 100M tweets/day total: 100M × 600 B × 365 ≈ **22 TB/year**
- × 3 replicas × 1.5 backup = **~100 TB physical**

That is not a huge number. **One rack** of modern storage servers handles it. The scaling pressure on a tweet-like system is almost never "we ran out of disk" — it's "our write tail latency at p99 crossed 50 ms". Storage is cheap; **tail latency is expensive**.

Pro move: always distinguish **storage capacity** (TB) from **storage throughput** (IOPS). A 100 TB system that needs 1M IOPS/sec of random writes is a *very* different problem than one that needs 1K IOPS of batched writes, even though the TB number is identical.`,
      },
      {
        id: "bandwidth",
        label: "Bandwidth & CDN offload",
        body: `Bandwidth is where the cloud bill grows or collapses.

\`\`\`
peak_egress_bps = peak_QPS × avg_response_bytes × 8
\`\`\`

Example — a video thumbnail CDN:
- 200K peak QPS × 40 KB per thumbnail × 8 = **64 Gbps** at the edge.

Your origin can't serve that. Your wallet can't pay for it. You push to a CDN and **set a 99% hit-rate target**. Origin egress drops to 640 Mbps — a single ALB handles that.

The trick to hitting 99% is **cache-friendly URLs**. URL with no query string, content-hashed path, long \`Cache-Control: max-age=31536000, immutable\`. Change the content → change the URL. Never invalidate — the old URL just stops being referenced and evicts by LRU.

Related: **egress is where cloud vendors charge you**. In AWS, ingress is free; intra-region traffic is cheap (cents/GB); inter-region is medium (pennies/GB × huge numbers); egress to the internet is the expensive line (hundreds to thousands of dollars/TB at scale). Design to minimize cross-region traffic *before* minimizing compute.`,
      },
      {
        id: "memory",
        label: "Working set & cache sizing",
        body: `For any read-heavy system, the most important derived number is the **working set size** — the bytes that would deliver a target hit rate if kept in memory.

The 80/20 rule is surprisingly literal: **~20% of keys serve ~80% of reads**. With Zipfian popularity (the common case for social/content systems), the split is often 1%/90%.

\`\`\`
cache_bytes_for_hit_rate(H)  ≈  (corpus × f(H))
\`\`\`

Where f(H) is the fraction of keys needed for hit rate H. For Zipfian content:

| Target hit rate | Fraction of corpus to cache |
|---|---|
| 80% | 0.5–2% |
| 90% | 2–5% |
| 95% | 5–10% |
| 99% | 20–30% |

This is why **99% hit rate is often economically wrong.** The last 4% of hit rate costs 5× the cache size. Better to accept 95% and let the origin handle the cold tail.

For a 20 TB content corpus, targeting 95% hit rate needs ~1–2 TB of RAM across your cache fleet. One Redis host with 256 GB memory × 8 shards = ~2 TB. Cost: ~$5–10K/month at cloud list prices.`,
      },
      {
        id: "replication",
        label: "Replication & availability math",
        body: `If one machine has annualized failure rate **p**, then independent **N** machines all being up has probability \`(1-p)^N\`. Availability math is about making failures independent and using redundancy to multiply the nines.

Typical availability numbers:
- Single bare-metal server: **~99.9%** (~9 hours downtime/year)
- 3 replicas behind a load balancer: **~99.9999%** (~30 seconds/year)
- 3 replicas across 3 availability zones: adds another 9 against datacenter-scale events

But **nines don't compose the way you hope**. Three 99.9% components in series give **99.7%**, not 99.9%, because any of them can take down the request. Make this intuitive by always listing your **dependency chain** and multiplying:

\`\`\`
e2e_availability = ∏ component_availability   (for series dependencies)
\`\`\`

If your SLO is three 9s, every synchronous dependency must have **≥ 99.97%**. You will notice DNS, the L7 load balancer, and the auth service all showing up as load-bearing. Run them locally or cache them; do not synchronously depend on a remote service per request unless you own it.`,
      },
      {
        id: "pointers",
        label: "Pointers & units",
        body: `Small but frequently-fumbled facts that save you at the whiteboard:

- **1 KB** = 1000 B on disk, 1024 B in memory. At whiteboard precision, they're the same.
- A **64-bit pointer** is 8 B. A hashmap entry is ~40 B of pure overhead before keys and values. A billion-key hashmap in RAM is **~40 GB** just for the structure.
- **UTF-8** English text: ~1 B/char. Chinese/Japanese: ~3 B/char. Emoji: 4 B each. Multiply for internationalized apps.
- **JPEG** photos: ~100–500 KB each. **Raw bitmap** at 4K: ~24 MB. **H.264 1080p**: ~3–5 Mbps. **H.264 4K**: ~15–25 Mbps.
- **TCP handshake** inside a DC: 500 μs. **TLS handshake** (new, RSA): ~10 ms. **TLS 1.3 0-RTT**: ~RTT. Always keep-alive.
- **Kafka message**: ~1 KB average. A broker saturates its NIC around 200K messages/sec on a 10 Gbps link.
- **Disk random IOPS**: NVMe ~500K, SATA SSD ~100K, HDD ~100. Price ratio NVMe:HDD ~ 10:1 per TB.

When you can quote these without hesitation, your architecture conversations move **three times faster** because the interviewer stops having to verify your claims and starts engaging with your design.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Little's Law and when math beats intuition",
        body: `**Little's Law** is the single most under-taught formula in system design:

\`\`\`
L = λ × W
\`\`\`

Where L is the average number of in-flight items, λ is the arrival rate, and W is the average time an item spends in the system.

Why it matters: it connects the quantity a developer thinks in (**response time**) to the quantity the system feels (**concurrency / queue depth**). Three everyday applications:

**1. Thread pool sizing.** If you serve 1000 RPS at 50 ms p50, you have \`L = 1000 × 0.05 = 50\` concurrent requests on average. You need **~50 active threads** minimum, ~100 to absorb bursts. This is why a 4-thread web server backs up under trivial load — you simply cannot keep up with λ × W.

**2. Database connection pools.** At 500 QPS × 20 ms DB time, **L = 10 connections**. A pool of 20 is comfortable. A pool of 100 is almost certainly wrong — it's a symptom that queries are slow or concurrency is mis-measured.

**3. Capacity planning.** Given a tolerable W (latency SLO) and a forecast λ, you can derive the minimum L and thus how many cores/replicas you need, assuming a known per-core throughput.

**The tail is where Little's Law breaks silently.** Under load with queuing, latency grows not linearly but **hyperbolically**. As utilization ρ → 1, the wait time explodes:

\`\`\`
W_queue ≈ W_service × ρ / (1 − ρ)
\`\`\`

At 90% utilization, queue time **equals** service time — your p99 doubles. At 95%, it triples. This is why every SRE rule book says "target 60–70% utilization". Not because the server can't do 95%, but because the **latency contract** can't survive it.

The companion law: **Amdahl's Law**. If a fraction **s** of your request is serial (e.g., waiting on the slowest downstream service), parallelizing the rest to infinity only gives you \`1/s\` speedup. A request with a 10 ms serial component cannot go below 10 ms no matter how many cores you throw at the parallel part. This is why real latency wins come from **removing network round-trips**, not from parallelism.`,
      },
    ],
  },
  {
    slug: "scale-zero-to-millions",
    title: "Scale from Zero to Millions",
    subtitle: "The canonical evolution of a web system at each traffic tier",
    district: "fundamentals",
    position: [3, -3],
    height: 8.5,
    footprint: [3.2, 3.2],
    shape: "tower",
    teaser: "One box → LB fleet → sharded + cached + async + multi-region",
    floors: [
      {
        id: "stage-0",
        label: "Stage 0 — One box (0–10K users)",
        body: `Everything on a single server: Nginx, your app, Postgres. Backup via cron. Logs on disk. One EC2 instance or one VPS.

What this is good at:
- **Debugging**: a single log file, a single process list, a single strace target
- **Deploys**: rsync, systemd reload, done
- **Consistency**: every read sees every write; there is no lag

What breaks first:
- **Disk** — one corrupt write = lost database
- **Noisy neighbor** — a slow query locks the table and your web server, because they share a CPU
- **Deployment downtime** — you restart the app, requests die for 2 seconds

This stage is derided but underrated. **Stack Overflow ran on a handful of physical servers well past 100M MAU** — most companies give up this stage too early, pay a huge complexity tax, and never recover the simplicity.`,
      },
      {
        id: "stage-1",
        label: "Stage 1 — Separate DB (10K–100K)",
        body: `Split the database off to its own host. Now you can scale the app tier independently and **buy a bigger DB box when your dataset outgrows the app host**.

\`\`\`
   [nginx+app]──────[db]
\`\`\`

The moment you do this, you inherit a **network hop in every request**. TCP keep-alive + connection pooling on the app side is now mandatory — establishing a fresh connection per request costs ~1 ms and exhausts ports at scale.

Add **a read replica** early. Postgres streaming replication gives you an eventually-consistent read copy for analytics, exports, and "I don't care if this is 1 second stale" queries. The moment your product has a dashboard, you need this — otherwise a heavy report query locks the primary and takes the whole site down.

Rule: **every SQL database in production should have at least one replica even if you never read from it.** It's your hot backup. Without it, a primary disk failure is an hours-long outage.`,
      },
      {
        id: "stage-2",
        label: "Stage 2 — Load balancer + stateless app (100K–1M)",
        body: `A single app host tops out somewhere between 1K–10K RPS depending on the language runtime and what your endpoints do. Before that, you need to **run multiple app hosts behind a load balancer**.

\`\`\`
              ┌─[app-1]─┐
[client]──[LB]┼─[app-2]─┼──[db primary]
              └─[app-3]─┘     │
                              [replica]
\`\`\`

The critical rule, violated in every first draft: **the app tier must be stateless.**

- **No in-process sessions.** Move to Redis, signed cookies, or JWTs.
- **No in-process caches.** Or if you must, assume 3× storage and accept staleness.
- **No in-process rate limiter.** A 3-node fleet with a local rate limit is a 3-node fleet with a 3× rate limit — useless.
- **No local file uploads.** Users would land on a different host on retry and 404.

Round-robin vs. **least connections** vs. **consistent hash by client IP**: default to least-connections; it handles slow endpoints better than round-robin. Consistent hash is only useful when you have per-client state in-memory (see Chat System) — otherwise it's anti-pattern because one heavy user pins a single replica.`,
      },
      {
        id: "stage-3",
        label: "Stage 3 — Caching (1M–10M)",
        body: `The DB is now busy, and most queries are the same tiny set of hot reads. Introduce a cache layer.

**Cache-aside pattern** is the default:

\`\`\`
read(k):
    v = cache.get(k)
    if v is not None: return v
    v = db.get(k)
    cache.set(k, v, ttl=300)
    return v

write(k, v):
    db.put(k, v)
    cache.delete(k)       # let next reader repopulate
\`\`\`

Three things to always bring up with a cache:
- **TTL** — how stale is acceptable? If 60s works, use it; it bounds damage.
- **Invalidation** — on write, delete (not update). Double writes across two stores is how data divergence begins.
- **Stampede protection** — when a hot key expires, 1000 concurrent requests all miss. See Caching Strategies chapter for the full recipe; the quick defense is a **singleflight** lock on cache miss.

A good hit rate (95%+) means the database sees **5% of the read traffic** — often a 20× cost reduction. The most impactful 100 lines of code you will write on a growing product.

Pair this with a **CDN in front of static assets**. A CDN hit costs ~$0.01/GB at scale; an origin hit costs ~$0.10/GB in compute + egress. Push 99% of byte traffic to the CDN.`,
      },
      {
        id: "stage-4",
        label: "Stage 4 — Replicas & read/write split (10M+)",
        body: `Cache absorbs hot reads; the DB now handles cold reads, all writes, and invalidation storms. Write QPS is your scaling wall.

**Read replicas** (streaming replication, async or semi-sync):

\`\`\`
writes ──► [primary]
                │ replicate (~1–100 ms lag)
                ▼
reads ◄─────[replica-1, replica-2, ...]
\`\`\`

You route reads to replicas, but **not all reads** — a user who just posted a comment expects to see it immediately. Two common strategies:
- **Read-your-writes** — store a "last write LSN" in the user's session cookie; the replica serves only if it's caught up past that LSN.
- **Sticky reads for a window** — the first N seconds after a write, route reads from that user to the primary.

The replica is also your **online backup** and **point-in-time-recovery source**. Delay-replicate one replica by 1 hour to protect against "\`UPDATE users SET email = NULL WHERE 1=1\`" operator errors — you can recover before the botched write propagates.`,
      },
      {
        id: "stage-5",
        label: "Stage 5 — Sharding (10M–100M)",
        body: `Replicas scale reads. Writes don't scale by replicating — every write hits every replica. When write QPS outgrows a single primary (~5–10K QPS of mixed writes for a well-tuned Postgres, ~50K for a KV store), you **shard**.

Shard choices:
- **By user_id (range or hash)** — almost always right for consumer apps; one user's data stays on one shard, so single-user queries don't fan out.
- **By tenant_id** (for B2B SaaS) — same idea, different granularity.
- **By entity_id** — good for content-heavy systems; bad if users query across many entities.

The killer problem: **cross-shard transactions**. A user-to-user money transfer on a user-sharded database involves two shards. You now need **two-phase commit**, or you need to embrace **sagas** (see Distributed Transactions chapter).

**Rebalancing** is the other hard problem. Naive sharding hashes mod N; adding a shard reshuffles everything. **Consistent hashing** (see Consistent Hashing chapter) reduces reshuffling to ~1/N of keys per added shard.

Pragmatically: **postpone sharding as long as possible.** Vertical scaling (bigger box) gets you to 64 cores / 2 TB RAM / 50 TB NVMe on AWS today — an enormous amount of database. Most products never need shards.`,
      },
      {
        id: "stage-6",
        label: "Stage 6 — Async + queues",
        body: `The synchronous request path should only do the work the user is waiting for. Everything else goes to a queue.

\`\`\`
POST /order ──► validate + reserve stock ──► 200 OK in 50 ms
                           │
                           ▼
                  [kafka topic: orders]
                           │
         ┌─────────────────┼────────────────┐
         ▼                 ▼                ▼
  [email worker]  [inventory sync]  [analytics sink]
\`\`\`

What belongs on the async side: **emails, push notifications, thumbnail generation, feed fan-out, ML inference, analytics, webhooks**, anything that can be retried safely.

Two durability guarantees you must pick:
- **At-least-once** (default) — workers may retry and must be **idempotent**. The queue persists messages and re-delivers if an ack is missed.
- **Exactly-once** — a stronger property achievable with transactional outbox + idempotent consumer, **not** by the queue alone.

The outbox pattern is the single most useful pattern here: inside the same DB transaction as the business write, also insert a row into an \`outbox\` table. A separate publisher process tails the outbox and publishes to Kafka. If the publish fails, the outbox row is still there and will retry. If the DB write rolls back, neither happens. This is how you get **"publish on commit"** semantics without distributed transactions.`,
      },
      {
        id: "stage-7",
        label: "Stage 7 — Multi-region",
        body: `One region gives you ~99.9% availability plus datacenter-correlated failures (AZ outages, regional AWS incidents). The next step is multi-region.

Two topologies:
- **Active–passive** (failover): reads/writes all go to the primary region; the secondary is a warm standby. Simplest. Failover is manual or semi-automatic. Data lag is whatever your replication latency is (~50–500 ms).
- **Active–active**: reads served locally everywhere; writes… here it gets hard.

Writes in active–active have three strategies:
1. **Leader per shard** — each shard is owned by one region. Writes hop to the leader. Local reads, non-local writes. Standard for strongly-consistent systems.
2. **Multi-leader with CRDTs** — each region accepts writes, and conflicts resolve automatically. Works for chat messages, counters, shopping carts. Doesn't work for bank balances.
3. **Consensus across regions** (Spanner-style) — strong consistency with a ~100 ms latency floor from the cross-region quorum. Massive engineering lift.

**Data domicile** adds more spice: GDPR, data sovereignty, and compliance may require that EU users' data physically stays in the EU. This mandates **per-user home region** and cross-region request routing at the edge.`,
      },
      {
        id: "stage-8",
        label: "Stage 8 — Observability & operations",
        body: `At some point, your biggest risk isn't scale; it's **not knowing what your system is doing**. This transition usually happens around 10M users, when the fleet becomes too complex to fit in one engineer's head.

The three pillars:
- **Metrics** (Prometheus / CloudWatch) — aggregates, fast, limited cardinality. QPS, latency histograms, error rates, saturation.
- **Logs** (Elasticsearch / Loki / CloudWatch Logs) — per-event, high cardinality, slow query. Use for forensics.
- **Traces** (OpenTelemetry → Jaeger / Tempo / DataDog) — per-request causal chain across services. Use for latency investigation.

The USE method (Utilization, Saturation, Errors) per resource; the RED method (Rate, Errors, Duration) per service. Alerts only on SLO violations, not raw metrics.

**Paging culture** matters more than any tool: if oncall wakes up for things that don't require human judgement, burnout destroys your team long before the system does. Every alert should come with a runbook; alerts without runbooks are bugs.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — When to skip a stage",
        body: `The stages above are a reference path; real systems skip or reorder them based on workload shape.

**Skip stage 3 (caching) if** your data is so write-heavy that the cache invalidation cost dominates. Example: a feature-flag service where every read is a different query and writes flip values. Better to pay for more DB replicas than to maintain a pathological cache.

**Skip stage 4 (read replicas) if** consistency matters more than throughput. Example: an order system where stale reads let a customer over-commit inventory. Route reads to the primary; scale the primary vertically.

**Skip stage 5 (sharding) if** you can scale vertically and horizontally via **functional partitioning** instead. Split the database by domain (users, orders, inventory each own a DB) rather than by row. This keeps each DB single-primary, retains transactions inside a domain, and trades simplicity for a cross-domain integration surface.

**Skip stage 6 (queues) if** latency matters more than resilience. Synchronous replication, synchronous calls, simpler failure model. Stripe famously did a lot synchronously for longer than their peers — the mental model is simpler and the tooling is more mature.

**Skip stage 7 (multi-region) until you can name the business reason.** Cross-region complexity is enormous. "What if us-east-1 goes down" is a real but rare risk; "our MTTR doubled because every change is 3× more complex" is an everyday risk. Weigh honestly.

The real lesson from watching hundreds of production systems scale: **most outages come from premature complexity, not from under-scaling.** The first rule of scale is to scale only when you must, and to scale the smallest possible thing when you do.`,
      },
    ],
  },
  {
    slug: "cap-pacelc",
    title: "CAP & PACELC",
    subtitle: "The theorem everyone mis-quotes, and the one they should",
    district: "fundamentals",
    position: [6, 2],
    height: 5.8,
    footprint: [2.8, 2.8],
    shape: "slab",
    teaser: "Consistency, Availability, Partition-tolerance — pick during a partition.",
    floors: [
      {
        id: "cap-correctly",
        label: "CAP, stated correctly",
        body: `The common phrasing — **"pick 2 of Consistency, Availability, Partition-tolerance"** — is wrong in a subtle and important way.

The actual theorem, due to Brewer (2000) and formalized by Gilbert & Lynch (2002):

> *In an asynchronous network where messages may be arbitrarily delayed, it is impossible for a distributed system to simultaneously guarantee linearizable consistency and 100% availability in the presence of network partitions.*

Read it twice. The theorem is a statement **about behavior during a partition**. It does not say you cannot have all three properties most of the time. It says: **when a partition occurs**, you must choose to sacrifice either **C** (return stale or wrong data) or **A** (refuse the request).

Partitions are rare but inevitable. Cables get cut. Routers flap. Availability zones split. The question a system designer answers is not "am I CP or AP?" It is: **when my network goes sideways, do I want to serve wrong answers, or no answers?**`,
      },
      {
        id: "cp-vs-ap",
        label: "CP and AP — who picks which",
        body: `**CP systems** (Consistent under Partition): refuse requests on the minority side of a partition. Examples:
- **ZooKeeper, etcd, Consul** — coordination services. Wrong lock > no lock.
- **MongoDB (primary-required reads)** — a split replica set stops accepting writes on the minority side.
- **HBase, Spanner, CockroachDB** — lose availability rather than linearizability.

**AP systems** (Available under Partition): keep serving, possibly with stale or divergent state. Examples:
- **Cassandra, DynamoDB, Riak** — every replica can accept writes; conflicts resolve later.
- **DNS** — the epitome of AP; caches serve arbitrarily stale answers and the system works fine.
- **Shopping carts** (classic Amazon Dynamo example) — accept the write, reconcile conflicts at checkout.

The choice is **per operation**, not per system. A single product usually mixes both:
- The session store might be AP (Redis with async replication).
- The payment ledger is almost always CP.
- The product catalog might be AP (eventually consistent is fine).
- The inventory reservation is CP (must not over-sell).

If a design makes one choice for the whole system, push back.`,
      },
      {
        id: "partition-definition",
        label: "What counts as a partition",
        body: `Intuition: a partition is "the network is broken". Reality is harder.

Real-world things that behave like partitions:
- **A node paused by a full GC for 30 seconds** — healthy from its perspective, dead from peers' perspective.
- **A node with 100% packet loss in one direction** — receives writes, sends nothing. Asymmetric, rare, nightmare to debug.
- **A switch rebooting** — two racks see each other, third rack sees neither.
- **A region losing its cross-region link** — each side still serves local traffic; to each other, they are gone.
- **"Gray failures"** — a node that responds but with 50% of requests timing out.

This is why **every failure detector is a heuristic**. You cannot distinguish a partitioned node from a dead node from a paused node. Consensus protocols (Paxos, Raft) handle this by requiring **a quorum (majority)** — they sidestep the question of "is node X up?" with "does my side of the partition have enough votes?"

A practical implication: **do not build your own failure detector**. Use a proven one (Raft term numbers, ZooKeeper ephemeral nodes). Bespoke heartbeat code is the single most common source of split-brain in production.`,
      },
      {
        id: "consistency-spectrum",
        label: "The consistency spectrum",
        body: `"Consistency" in CAP is **linearizability** — the strongest guarantee. In practice there are many weaker, cheaper guarantees. From strongest to weakest:

| Model | Guarantee | Example |
|---|---|---|
| **Linearizable** | Every read sees the latest completed write, real-time order preserved | etcd, Spanner |
| **Sequential** | All clients see the same total order, not necessarily real-time | Single-leader RDBMS |
| **Causal** | If A happened-before B, everyone sees A before B | COPS, Bayou |
| **Read-your-writes** | A client sees its own writes, not others' | Session-stickied replicas |
| **Monotonic reads** | A client's reads don't go backwards in time | Sticky routing |
| **Eventual** | Replicas converge if writes stop | DNS, Cassandra default |

**Most applications don't need linearizability.** They need causal + read-your-writes. Linearizability costs a synchronous quorum write on every request; causal costs a vector clock, which is much cheaper.

**Session guarantees** (Terry et al., 1994) are the practical sweet spot: from one user's perspective, the system acts consistently; across users, it's eventually consistent. This is what Facebook, Twitter, and most consumer products actually deliver and what users perceive as "correct".`,
      },
      {
        id: "pacelc",
        label: "PACELC — CAP's honest upgrade",
        body: `Daniel Abadi's 2010 extension fixes CAP's biggest omission: **what happens when there isn't a partition**.

> **If** (P)artition, trade (A)vailability for (C)onsistency.
> **Else**, trade (L)atency for (C)onsistency.

The second clause is the load-bearing one. In steady state, **strong consistency costs latency** — a quorum round-trip, a synchronous replication hop. A system that promises linearizability under normal conditions is paying for it **every single request**, partition or not.

Labels:
- **PA/EL** — available during partition, low latency otherwise. *Cassandra, DynamoDB.*
- **PC/EC** — consistent always, high latency always. *Spanner, CockroachDB, Aurora multi-master.*
- **PA/EC** — unusual but common in practice. *MongoDB with majority reads: low latency within a partition, consistent otherwise.*
- **PC/EL** — the holy grail. Difficult: requires clocks or RDMA to hide cross-replica latency. *Spanner TrueTime gets closest.*

When you read a database's marketing page, **find its PACELC category**. It tells you what you are paying for in steady state. A "consistent always" system at 10 ms p99 globally is either lying, using exotic hardware, or relying on atomic clocks and GPS.`,
      },
      {
        id: "practical-picks",
        label: "Practical picks per workload",
        body: `A cheat sheet for aligning storage choices to workload semantics:

| Workload | PACELC pick | Why |
|---|---|---|
| **User session store** | PA/EL | Stale session < failed login. Speed matters. |
| **Shopping cart** | PA/EL | Dynamo's original use case. Conflicts are mergeable. |
| **Product catalog** | PA/EC | Writes are rare (admin only); reads need low latency. |
| **Inventory reservation** | PC/EC | Overselling is a lawsuit; missing a sale is a retry. |
| **Payment ledger** | PC/EC | Strong consistency is non-negotiable. |
| **Analytics / clickstream** | PA/EL | Approximate is fine; throughput > correctness. |
| **Feature flags** | PA/EL (with short TTL) | Tolerate staleness; don't tolerate outage. |
| **Distributed lock** | PC/EC | Wrong lock is worse than no lock. Fencing tokens required. |
| **Email deduplication** | PC (at window) | Best-effort dedup + idempotency downstream. |

A subtle but common mistake: using a **PC/EC database** (Spanner, CockroachDB) for a workload that would happily tolerate eventual consistency. You pay the cross-region latency on every request for consistency you don't need. Measure your actual consistency needs per operation before picking a default.`,
      },
      {
        id: "harvest-yield",
        label: "Harvest & Yield — the other acronym",
        body: `Fox & Brewer's 1999 framing is less famous than CAP but more useful day-to-day.

- **Yield** = fraction of requests answered successfully.
- **Harvest** = fraction of the complete data reflected in each answer.

A search engine, during a partial outage, might return results from 90% of its shards. Yield is high (it answered you); harvest is 90% (one-tenth of the corpus is missing). Users don't notice.

A bank ledger has no such luxury: partial data is wrong data. Yield must equal 1; harvest must equal 1.

Many real systems are **graceful degradation** systems that sacrifice harvest before yield:
- A feed that shows 8 posts instead of 10 because one fan-out source timed out.
- An e-commerce PDP that hides "related products" when the recommender is slow.
- A dashboard that shows "— loading —" for one widget while the others render.

This framing lets you **measure partial failure** in a way CAP does not. Instrument per-component yield and harvest; SLO each separately. You will find that your real availability target is "yield ≥ 99.9% with harvest ≥ 95%" — a more honest promise than "99.9% availability".`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Why consensus is the hard core",
        body: `Every CAP-aware system that wants **CP behavior** eventually needs consensus: a way for a group of nodes to agree on one value despite arbitrary failures.

The canonical algorithms are **Paxos** (Lamport, 1989) and **Raft** (Ongaro, 2014). They solve the same problem (distributed state-machine replication with f+1 failures tolerated out of 2f+1 nodes), but Raft is famously more understandable.

**Raft's core ideas:**

1. **Single leader.** Only one leader at a time. Leaders are elected per **term** (a monotonic integer). A candidate wins by getting votes from a majority.

2. **Log replication.** Every write is a log entry. The leader appends to its own log, then replicates to followers. When a majority has the entry, it's **committed** and applied to the state machine.

3. **Safety via terms.** A candidate only becomes leader if it has all committed entries from prior terms. Guaranteed because a candidate needs a majority of votes, and any committed entry is on a majority of nodes — so at least one voter has it and will refuse to vote for someone who doesn't.

4. **Log matching.** If two logs share an entry at index i with the same term, all prior entries match. Enforced by the AppendEntries RPC including the previous entry's term — a follower rejects appends that don't line up.

\`\`\`
leader:   [T1,x] [T1,y] [T2,z]       ← committed up to index 2
follower: [T1,x] [T1,y] [T1,q]       ← diverges at index 2
           └─ T2,z wins on majority; follower rewinds and accepts
\`\`\`

**Why this matters for CAP:** Raft is the embodiment of **CP**. During a partition, only the majority side can elect a leader and commit writes. The minority side goes read-only or fully unavailable. Every coordination service (etcd, Consul, ZooKeeper) uses Raft or its cousin ZAB.

**The latency cost:** every write needs a **majority round-trip**. In a 3-region setup with 100ms RTT between regions, a write commit is ~100ms minimum. That is the PACELC "E/C" penalty made concrete. This is why Spanner introduced **TrueTime** — a clock API with bounded uncertainty (using GPS and atomic clocks) that lets you commit without waiting for a round-trip in the common case, under a 5–7ms uncertainty window.

**The failure modes:**
- **Split-brain** — two leaders at once. Prevented by term numbers and majority voting. Can still happen with bad code or bad clocks; always include **fencing tokens** so stale leaders can't commit.
- **Committed but unacknowledged** — a leader commits, then crashes before telling the client. The client retries, possibly double-writing. Solution: idempotency keys on writes.
- **Flaky leader churn** — a partly-partitioned leader keeps getting demoted. Fix with **pre-vote** (Raft §9.6): a candidate asks "would you vote for me?" before incrementing the term and triggering an election.

If you remember one sentence about consensus: **it is slow, expensive, and absolutely load-bearing**. Use it for the smallest possible piece of state (locks, configuration, leadership), and keep the hot path of your system away from it.`,
      },
    ],
  },
];
