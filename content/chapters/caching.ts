import type { Chapter } from "../types";

export const caching: Chapter[] = [
  {
    slug: "rate-limiter",
    title: "Rate Limiter",
    subtitle: "Token buckets, sliding windows, and the algebra of backpressure",
    district: "caching",
    position: [14, 20],
    height: 7.0,
    footprint: [3.0, 3.0],
    shape: "slab",
    teaser: "Stop the flood before it reaches the dam.",
    floors: [
      {
        id: "why",
        label: "Why rate-limit — four distinct motivations",
        body: `Rate limiting shows up everywhere, but the **reason** dictates the design.

**1. Protect a resource from overload.** The downstream DB can do 10K QPS; if upstream allows 20K, the DB falls over. Limit at the boundary. This is the most common case.

**2. Enforce fairness across tenants.** Multi-tenant SaaS — one customer's bug shouldn't hurt another's experience. **Per-tenant** limits matter more than global limits.

**3. Cost control.** Every call to a paid third-party API (Twilio, OpenAI) costs money. Limit *your own code* to prevent cost blowouts.

**4. Abuse mitigation.** Password brute-force, credential stuffing, scraping. Not just "too many requests" but "suspicious pattern".

Each of these wants different:
- **Granularity**: global, per-tenant, per-user, per-IP, per-endpoint.
- **Action**: reject (429), queue, shed, CAPTCHA.
- **Response**: silent, retriable with backoff, user-visible error.
- **Accuracy vs speed**: is an approximate limit OK?

"Do you want a rate limiter?" is the wrong question. "What are you protecting, and how should callers react?" is the right one.`,
      },
      {
        id: "algorithms",
        label: "The five algorithms",
        body: `**1. Fixed window counter.** Count requests in buckets of duration W (e.g., 1 minute). Reset each window.

\`\`\`
if counter[user][floor(now / 60)] < limit:
    counter[user][floor(now / 60)] += 1
    allow
else:
    reject
\`\`\`

Simple, O(1), single integer per window. **Fatal flaw**: the window boundary. A user sending \`limit\` requests at 12:59:59 and \`limit\` more at 13:00:00 effectively gets 2× the limit in one second.

**2. Sliding window log.** Store a timestamp per request in a sorted set. On each request, drop entries older than the window and count.

\`\`\`
log[user].append(now)
log[user] = [t for t in log[user] if t > now - window]
if len(log[user]) < limit: allow else reject
\`\`\`

Exact. O(limit) memory per key. Fine for small limits (say ≤ 1000).

**3. Sliding window counter.** Hybrid approximation. Keep two counters (previous window, current window). Weight the previous window by how much of it overlaps the current moving window.

\`\`\`
weight = (window - (now mod window)) / window
estimated = counter_prev × weight + counter_curr
if estimated < limit: allow
\`\`\`

O(1) memory. Error bounded by distribution assumption (uniform within window). **The production default for most systems.**

**4. Token bucket.** A bucket of capacity \`C\` refills at rate \`R\` tokens/sec. Each request takes 1 token. Allows bursts up to C.

\`\`\`
tokens = min(C, tokens + (now - last) * R)
last = now
if tokens >= 1:
    tokens -= 1
    allow
else:
    reject
\`\`\`

**The user-friendliest algorithm.** Short bursts don't get rejected; sustained rate is still capped. Used by AWS, Stripe, most public APIs.

**5. Leaky bucket.** Requests drip out at fixed rate. Incoming requests add to a queue of bounded size; overflow drops. Smooths traffic completely — no bursts pass through.

Use when the **downstream cannot absorb bursts** (e.g., calling a third-party API with strict per-second limits). You're shaping traffic, not just gating it.

**Comparison table:**

| Algo | Memory/key | Bursts? | Accuracy | Use case |
|---|---|---|---|---|
| Fixed window | O(1) | ✗ edges fail | poor | toy / throwaway |
| Sliding log | O(limit) | ✓ | exact | small limits |
| Sliding counter | O(1) | ✓ | ~5% error | **default** |
| Token bucket | O(1) | ✓ configurable | exact | user-facing APIs |
| Leaky bucket | O(queue) | ✗ smooths | exact | downstream shaping |`,
      },
      {
        id: "where-to-enforce",
        label: "Where to enforce",
        body: `Rate limits can live at many layers. Pick by where the failure is cheapest.

\`\`\`
[client] ──(client-side throttle)── [edge CDN]
  ──(edge rate limit, per IP)── [API gateway]
    ──(per-user / per-API-key limit)── [service A]
      ──(per-RPC limit)── [service B]
        ──(DB connection limit)── [database]
\`\`\`

**Client-side** (polite request pacing): reduces load you cause. Can't be trusted for adversarial clients.

**Edge / CDN** (Cloudflare, Fastly): first line against DDoS and scraping. Rejects at the network edge before consuming your bandwidth. Typical limit: per-IP QPS + burst.

**API gateway** (Kong, Envoy, AWS API Gateway): per-API-key or per-user limits. Sees HTTP semantics; can branch on endpoint, method, user tier.

**Per-service** (sidecar or in-process): defends a service from its direct callers. Catches cases where the gateway didn't know the fanout (e.g., one upstream call produces 10 internal calls).

**Database tier** (connection pools, query timeouts): last line; prevents pathological queries from destroying the DB.

**Defense in depth.** A single limit layer is brittle. Five layers is over-engineering. Two or three is the sweet spot for most systems.

**Rule:** reject **as early as possible**. A request that will fail at the DB should be killed at the gateway to save network, compute, and context-switching cost.`,
      },
      {
        id: "distributed",
        label: "Distributing the limit across a fleet",
        body: `A single gateway enforcing a 100-RPS limit is easy. **N gateways enforcing an aggregate 100 RPS** across them is hard.

**Option 1 — Divide and assume uniform.** Each gateway allows 100/N RPS. Fast, no shared state. Fails if traffic is skewed: one gateway gets 10× its share, over-rejects; others are under-utilized.

**Option 2 — Sticky routing.** Hash user_id → gateway. Each gateway owns its users and enforces the full per-user limit locally. **Works beautifully** until one gateway dies and users redistribute — brief over-limit window. Combine with consistent hashing to minimize redistribution.

**Option 3 — Centralized counter in Redis.** Every gateway \`INCR\` a Redis key per user per window. Redis becomes a dependency. Latency ~1 ms per request (within-DC). Throughput: one Redis shard handles ~100K ops/sec; shard by user_id for more.

Redis Lua snippet for atomic sliding-window-counter:

\`\`\`lua
local count = redis.call('GET', KEYS[1]) or 0
if tonumber(count) >= tonumber(ARGV[1]) then
  return 0
end
redis.call('INCR', KEYS[1])
redis.call('EXPIRE', KEYS[1], ARGV[2])
return 1
\`\`\`

**Option 4 — Reconciled local counters.** Each gateway keeps a local approximation; periodically (every 1 sec) syncs with a coordinator. Lower latency than Redis-per-request, less accurate. Used by Google's internal rate-limiting infrastructure.

**The CAP-like tradeoff:** **accuracy, latency, and fault tolerance** — pick two. Redis per-request is accurate + fault-tolerant but high latency. Local + reconcile is fast + fault-tolerant but only approximate. Sticky routing is fast + accurate but brittle to failures.`,
      },
      {
        id: "429",
        label: "The 429 response contract",
        body: `When you reject, do it in a way the caller can act on.

**HTTP 429 "Too Many Requests"** (RFC 6585). Headers:
- \`Retry-After: 30\` — seconds to wait (or HTTP date).
- \`X-RateLimit-Limit: 1000\` — the limit per window.
- \`X-RateLimit-Remaining: 0\` — tokens left.
- \`X-RateLimit-Reset: 1718976000\` — Unix timestamp when the window resets.

This contract lets a well-behaved client **compute its next safe request time**. Without it, clients retry immediately, compound the problem, and get rate-limited harder.

**gRPC equivalent:** \`ResourceExhausted\` status + metadata with same fields.

**Client behavior you should document:**
- On 429, **do not retry immediately**. Honor Retry-After.
- On 429 without Retry-After, use exponential backoff: \`sleep = base * 2^attempts + jitter\`.
- Jitter is essential — without it, thousands of clients all retry at exactly the same future moment and recreate the flood.

**Two 4xx nuances:**
- \`503 Service Unavailable\` + \`Retry-After\` is used for **service overload** (different from rate limit for a specific client).
- \`418 I'm a teapot\` is not a rate limit response. Please.`,
      },
      {
        id: "abuse",
        label: "Rate limiting and abuse — a different problem",
        body: `Rate limiting against **legitimate clients** and rate limiting against **attackers** are not the same system.

Legitimate traffic:
- Distinct API keys per client.
- Retries with backoff.
- Published rate limits in documentation.
- Goal: fairness.

Attack traffic:
- IPs rotate, API keys are stolen, User-Agents spoofed.
- Retries immediate; often millions of clients (botnet).
- Goal: defeat the limit or exhaust resources.

Abuse-specific techniques:
- **Adaptive limits**: reduce quota on signals (consecutive failed logins, unusual user-agent).
- **Challenge responses**: CAPTCHA, proof-of-work.
- **Anomaly detection**: ML models scoring requests.
- **Behavioral identity** over IP: device fingerprint, TLS fingerprint (JA3/JA4), login fingerprint.
- **Circuit breakers**: at 10K 401s/min, lock down the whole auth endpoint briefly.

**Related: credential stuffing.** Attacker has 10M stolen (email, password) pairs. Tries each against your login. Even at 1 req/sec per IP (passing any simple rate limit), 10K IPs × 1 req/sec = 10K QPS. You need **per-email limits**, not per-IP.

A rate limiter designed for politeness will not survive an adversary. Decide which one you're building.`,
      },
      {
        id: "pitfalls",
        label: "Pitfalls",
        body: `**1. Limiting by IP in a world with NAT.** All users behind a corporate NAT share one IP. Limit of 100 req/min means the whole office office gets locked out. Use IP + user_id combinations; weight by authenticated status.

**2. Counting cost in "requests" instead of "cost".** A simple GET is free; a complex POST triggers 50 downstream calls. Count **cost-weighted** requests — Stripe assigns a cost per endpoint.

**3. Rate limiting errors.** If your service is 500'ing, limiting the retries actually **prolongs the outage** — healthy clients back off but the underlying problem isn't them.

**4. Forgetting warm-up.** A freshly-deployed cache is cold. Traffic you'd normally handle kills you for the first 30 seconds. Ramp rate limits upward during warm-up.

**5. Synchronous rate-limiter that can itself fail.** The rate limiter is now on the hot path. If Redis flaps, your app errors out. **Fail-open** (allow) for rate-limit-check failures, not fail-closed (reject). Availability > strict quotas.

**6. Forgetting the happy path.** A request that's within the limit should pass with < 100 µs overhead. If your rate limiter adds 5 ms, it's now the bottleneck.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — How Stripe's rate limiting actually works",
        body: `From Stripe's engineering blog and public talks, their rate limiting has **four cooperating systems**:

**1. Request rate limiter.** Classic per-API-key QPS limits. Token bucket in Redis. Default 25 live-mode reads/sec, 100 test-mode. Per-endpoint limits for heavy endpoints.

**2. Concurrent request limiter.** Limits **in-flight** requests per key. A customer running 50 parallel requests that each take 10 seconds is blocking up to 50 workers. This is orthogonal to QPS — QPS may be low but concurrency is a resource.

**3. Fleet usage load shedder.** At the service level, watches **overall capacity**. When at 80% of saturation, starts rejecting **non-critical endpoints** (search, reports) with 503 to protect critical ones (charges, refunds).

**4. Worker utilization load shedder.** At the worker level, rejects requests when the worker's event loop lag exceeds a threshold. Protects against pathological slow callers.

Together they embody a principle: **different limits for different levels of criticality**. A charge request should be allowed even if a search request is being shed. The total system isn't "one rate limit"; it's a layered defense.

**Implementation details:**
- Redis Cluster holds counters, sharded by API key.
- A **library** in every service checks limits before doing work (fail-open on Redis outage).
- Limits are **dynamic**: Stripe's ops team can raise a specific customer's limit with a DB update; config propagates in seconds via pub/sub.
- **Soft and hard limits.** At the soft limit, start emitting warnings in responses; at the hard limit, reject. Gives honest operators a chance to react before their integration breaks.
- **Observability first-class**: every rejection emits a metric with \`api_key, endpoint, reason\`. On-call can see which customer is being limited and why in real time.

**A worked example of the kind of subtlety this catches:**

A customer integrated Stripe via a webhook handler that synchronously created a refund on Stripe for each inbound event. Their service got a traffic spike → 10K events/sec → 10K refund creates/sec to Stripe. Under pure QPS limits this gets rejected; under concurrent limits it also gets rejected; under fleet shedding, non-critical endpoints are 503'd to keep refund creation flowing for good customers. The *combination* prevented a small customer from degrading the whole platform.

**Lessons for your own design:**
- **Multiple limit dimensions.** QPS, concurrency, cost, criticality.
- **Operational knobs.** Ops must be able to adjust limits for a specific customer in real time.
- **Fail-open on dependencies.** A down Redis shouldn't down your API.
- **Observability is non-negotiable.** Every rejection needs a reason code.

Stripe publishes the shape because they want integrators to succeed. Copy it.`,
      },
    ],
  },
  {
    slug: "caching-strategies",
    title: "Caching Strategies",
    subtitle: "Cache-aside, write-through, eviction, and the thundering herd",
    district: "caching",
    position: [18, 23],
    height: 7.8,
    footprint: [3.0, 3.0],
    shape: "tower",
    teaser: "Speed is easy. Correctness under concurrent writes isn't.",
    floors: [
      {
        id: "read-patterns",
        label: "Read patterns",
        body: `**Cache-aside (lazy loading).** The app is responsible for populating the cache.

\`\`\`
read(k):
    v = cache.get(k)
    if v is not None: return v
    v = db.get(k)
    cache.set(k, v, ttl)
    return v
\`\`\`

Default for most systems. Works for heterogeneous access patterns — uncalled keys don't waste cache space. Con: every miss is a round trip to both cache and DB.

**Read-through.** The cache itself fetches from DB on miss.

\`\`\`
read(k) = cache.get_or_load(k, loader=db.get)
\`\`\`

Cleaner API from the app's perspective. The cache becomes the abstraction boundary. Con: the cache needs DB credentials and query knowledge; couples layers.

**Refresh-ahead.** The cache asynchronously refreshes entries **before they expire**, keeping hot data perpetually warm.

\`\`\`
on read(k):
    v = cache.get(k)
    if v.age > ttl * 0.8:
        async_refresh(k)    # don't block, repopulate in background
    return v
\`\`\`

Great for small hot sets with predictable access. Wasteful if you refresh keys nobody reads. Tune carefully.

**Rule of thumb:** cache-aside is the first thing to reach for. Graduate to refresh-ahead for specific hot paths you've profiled.`,
      },
      {
        id: "write-patterns",
        label: "Write patterns",
        body: `**Write-through.** Write to cache and DB synchronously.

\`\`\`
write(k, v):
    db.put(k, v)
    cache.set(k, v)
\`\`\`

Consistent: cache is always up-to-date. Cost: every write pays double latency (DB + cache). A cached write is always a cache hit, which is nice for immediate reads.

**Write-around.** Write to DB; skip cache (it'll populate next read).

\`\`\`
write(k, v):
    db.put(k, v)
    cache.delete(k)
\`\`\`

Good for write-once-read-many patterns (photos, immutable records). Con: hot keys take a miss after every write. Bad for hot-write workloads.

**Write-back (write-behind).** Write to cache; flush to DB asynchronously.

\`\`\`
write(k, v):
    cache.set(k, v)
    dirty_queue.append((k, v))    # flushes in background
\`\`\`

Fastest writes. **Very risky**: a cache crash loses un-flushed writes. Only safe with durable cache (write-ahead log on the cache, replicated cache, or a cache that **is** the source of truth). NVMe-backed Redis with AOF comes close; use cautiously.

**Write-invalidate (most common with cache-aside).** Write DB, delete cache key. Next reader re-populates from DB.

\`\`\`
write(k, v):
    db.put(k, v)
    cache.delete(k)
\`\`\`

**Why delete, not update?** Concurrent writers can race:

\`\`\`
T1 writes to DB (value=5)
T2 writes to DB (value=7)
T2 sets cache to 7
T1 sets cache to 5    ← stale value now persists
\`\`\`

Delete doesn't have this race — whichever writer deletes, the first reader repopulates from the committed DB value.`,
      },
      {
        id: "invalidation",
        label: "Cache invalidation — the hard part",
        body: `Phil Karlton: "There are only two hard things in computer science: cache invalidation and naming things."

**Time-based (TTL).** Every entry expires after a fixed time. Bounded staleness; zero coordination. Use short TTLs for volatile data (60s), long for immutable (hours).

**Event-based.** On a write, emit an **invalidation event** to a pub/sub channel. All cache nodes subscribing drop their copy.

\`\`\`
write(k, v) ─ db.put ─ invalidations.publish(k)
                                    │
                    ┌───────────────┼──────────────┐
                    ▼               ▼              ▼
             cache-1 delete  cache-2 delete  cache-3 delete
\`\`\`

**Race condition to be aware of:** if invalidation fires *before* the DB commit is visible on read replicas, a reader might repopulate the cache with the old value. Fix: serialize invalidation **after** the write is visible everywhere (CDC-based invalidation helps — see Kafka/Debezium patterns).

**Versioning.** Store a version in the cache key: \`user:42:v17\`. When \`users\` row v17 → v18, the app reads v18 and the cache entry for v17 becomes orphaned and evicts naturally. No explicit invalidation needed.

**Multi-version + soft delete.** Keep N recent versions; readers prefer newer, old versions self-evict. Used heavily in CDNs.

**Rule:** pick the **weakest guarantee** your product can tolerate. "Eventually consistent within 60 seconds" is often the right answer and dramatically cheaper than exact invalidation.`,
      },
      {
        id: "eviction",
        label: "Eviction policies",
        body: `A cache has finite memory. When full, which entry goes?

**LRU (Least Recently Used).** Evict the one untouched for the longest. Default everywhere. Implemented as a hashmap + doubly-linked list for O(1) ops. Memcached, Redis \`allkeys-lru\`.

**LFU (Least Frequently Used).** Evict the one accessed least often. Protects against a scan that briefly promotes many cold keys. Redis \`allkeys-lfu\` (approximate, using a log-counter and decay).

**FIFO.** Evict oldest inserted. Simple, worse hit rate than LRU except for "no reuse" workloads.

**ARC (Adaptive Replacement Cache).** Two LRU lists: recent and frequent. Adapts the ratio. Used in ZFS, Postgres buffer pool.

**W-TinyLFU.** Admission + frequency. On a new key, check if a Bloom-filter-based sketch says it's likely to be referenced again; if not, don't admit. Outperforms LRU in most benchmarks. Used in Caffeine (Java).

**Random.** Evict a random entry. Surprisingly competitive with LRU in Zipfian workloads. Used when exact bookkeeping is too expensive (hardware caches).

**Eviction vs TTL:** they are **separate mechanisms**. TTL is a contract; eviction is a resource constraint. An entry can be evicted before its TTL if memory pressure demands it; an expired entry will be purged regardless of LRU position.

**Eviction cliffs to watch:**
- If your working set barely fits ("just enough cache"), any burst pushes out useful keys. Hit rate collapses non-linearly. **Measure working set size** via key distribution + TTL density; size memory with 30-50% headroom.
- **Thrashing:** two patterns competing for the same cache space, each evicting the other's keys. Segment the cache.`,
      },
      {
        id: "stampede",
        label: "Stampede / thundering herd",
        body: `A hot key expires (or is invalidated). 10,000 concurrent readers all miss the cache, all hit the DB, all try to rebuild the cache. DB falls over.

**Mitigations, weakest to strongest:**

**1. Single-flight / request coalescing.** The first miss acquires a per-key mutex; subsequent missers wait for the first to finish and share the result.

\`\`\`
def get(k):
    v = cache.get(k); if v: return v
    with key_lock(k):
        v = cache.get(k); if v: return v   # double-check after lock
        v = db.get(k)
        cache.set(k, v)
    return v
\`\`\`

Scope the lock **per-key** (Redis SETNX or a local keyed mutex). A global lock is a worse problem than the stampede.

**2. Stale-while-revalidate.** Return the stale value immediately; trigger an async refresh in background. Only *one* refresh runs per key.

\`\`\`
if v.expired and not v.evicted:
    async_refresh(k)
    return v     # stale but fast
else:
    return db.get(k)
\`\`\`

Users see stale data briefly; the DB sees one refresh, not thousands. **Default for most read-heavy systems.**

**3. Probabilistic early expiration.** Each reader independently decides whether to refresh, with probability rising as TTL approaches.

\`\`\`
if random() < (age_of_entry / ttl) ** beta:
    refresh()    # some fraction refresh early
\`\`\`

Spreads refresh load evenly instead of all at expiry. Tune \`beta\` to trade refresh frequency for expiry load.

**4. Pre-computation / materialized view.** For truly hot keys (a celebrity's profile), a background worker rebuilds the entry on every source change; readers never trigger a miss. Equivalent to making the cache the source of truth, with DB as the build input.

**Rule:** **every cache on a hot path needs stampede protection.** It's the #1 cause of "cache helped until it didn't".`,
      },
      {
        id: "layers",
        label: "Cache layers — from browser to DB",
        body: `A single request often passes through many caches:

\`\`\`
[browser cache]  (L1: client-side, per-user)
    │ Cache-Control / ETag
[CDN edge]       (L2: per-region, millions of users)
    │
[LB / API gateway cache]  (L3: per-service, uncommon but useful)
    │
[in-process app cache]    (L4: per-worker, sub-ms)
    │
[distributed cache (Redis)] (L5: shared across fleet)
    │
[database buffer pool]    (L6: in-RAM DB pages)
    │
[OS page cache]           (L7: filesystem bytes)
    │
[storage device cache]    (L8: SSD controller)
\`\`\`

Each has distinct sizing, TTL, and correctness semantics. **Don't confuse them.**

- **Browser cache** is user-visible; clear via Cache-Control headers. Honors \`immutable\`.
- **CDN** amplifies your edge capacity 100-1000×. Treat it as part of your response contract.
- **In-process cache** is per-worker; not shared. Perfect for tiny config, bad for user data.
- **Redis** is your cross-process sharing layer.
- **DB buffer pool** (Postgres shared_buffers, InnoDB buffer pool) is managed by the DB. Tune at the OS level.

**Rule of thumb:** **cache at the highest layer possible.** A hit at the CDN costs ~1 ms of user latency and ~$0 of origin load. A hit at the DB buffer pool still costs a full request roundtrip.`,
      },
      {
        id: "consistency-modes",
        label: "Caching consistency modes",
        body: `**Strong consistency.** Every read sees the latest write. Requires synchronous invalidation or read-through-on-write. Achievable in a single DC, expensive cross-region.

**Bounded staleness.** Reads can be up to **N seconds** behind. Implemented with TTL or periodic refresh. Covers 99% of real UX needs.

**Read-your-writes.** A user who just wrote sees their write. Implemented via **sticky routing** (their requests go to a primary/canonical source for a short window) or **session cookie with last-write timestamp** (cache returns only if newer than the user's last write).

**Monotonic reads.** A user's reads don't move backward in time. Usually comes free with sticky routing.

**Eventual consistency.** Caches eventually agree. What you get with plain TTL.

**Design question:** for each cached key type, **what's the maximum acceptable staleness**? Put this number in the design doc. It prevents future arguments about "is the cache broken or is this user's complaint legit?"

**Pitfall: multi-region cache fan-out.** A write invalidation in us-east must reach a Redis in eu-west. Either (a) accept per-region staleness, (b) fire pub/sub cross-region (costly, flaky), or (c) cross-region invalidation at the DB layer (CDC tails WAL, fires events globally).`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Facebook's memcache architecture",
        body: `Facebook's 2013 paper "Scaling Memcache at Facebook" is the reference document for distributed caching at extreme scale. Lessons, distilled:

**Scale in 2013:** billions of reads/sec, thousands of memcache servers, petabytes of data, multi-region.

**Building blocks:**

**1. McRouter / mcproxy.** Every app server talks to a local mcrouter process, which handles connection pooling to the thousand-server memcache pool. Without this, each app server tries to keep connections to every cache server and the OS melts under connection state.

**2. Consistent hashing.** Keys are distributed across the pool via consistent hashing. Adding/removing cache nodes moves 1/N of keys.

**3. Lease.** The breakthrough: a per-key lease to prevent stampedes **and** stale sets.

\`\`\`
read(k):
    v, lease = cache.get(k)
    if v is not stale: return v
    if lease = None:   # someone else is refilling
        wait_briefly_and_reread(k)
    else:   # we got the lease
        v = db.get(k)
        cache.set(k, v, with_lease=lease)
\`\`\`

The lease is a short-lived token. Only the holder may \`set\`. This prevents two concurrent readers from both refilling and one overwriting the other's (possibly newer) value.

**4. Gutter pool.** A small "backup" memcache pool. When a key's owning shard is unreachable, clients fall back to the gutter pool for a short TTL. Prevents a single failed cache node from hitting the DB with its full share of traffic.

**5. Invalidations via MCProxy + log tailing.** DB writes generate invalidation messages; a replication-style pipeline pushes them to all regions. Invalidations are **eventually delivered**, and the app tolerates brief staleness.

**6. Cold cluster warmup.** When bringing up a new region, the new cluster serves misses by **reading from the old cluster's warm cache**, not from the DB. The DB is the slowest thing; shielding it from warmup spike is a 10× capacity savings.

**7. Regional vs global pools.** Regional pool handles bulk of traffic. Small global pools for cross-region consistent data (config, feature flags).

**Insights that generalize:**

- **Stampede prevention is the #1 engineering concern at scale.** Leases, single-flight, stale-while-revalidate — pick one, implement it correctly.
- **Fail-over pools** (gutter) are cheap insurance against correlated failures.
- **Client-side library** is a huge deal. The naive "open a connection per server" approach breaks at ~1000 servers. Mcrouter/Twemproxy-class libraries are load-bearing.
- **Cache warmup matters.** At trillion-key scale, DB throughput to rebuild a cache from cold is months. Always have a warm-cache source available.
- **Invalidation as an eventually-consistent stream.** Accept that invalidations take a few seconds; design your UX accordingly (or use versioned keys for the cases that can't tolerate it).

**Modern descendants:**
- **DynamoDB DAX** — a similar architecture as a managed service.
- **Redis Cluster + Envoy** — mcrouter's spiritual successor for Redis.
- **Netflix's EVCache** — Memcached clusters with Netflix-specific additions (cross-zone replication, smarter clients).

If you're building anything that could grow to > 1 TB cache working set or > 100 GB/s of cache throughput, read the paper directly. It is still the state of the art.`,
      },
    ],
  },
  {
    slug: "cdn",
    title: "CDN",
    subtitle: "Edge caching, anycast routing, and the physics of global delivery",
    district: "caching",
    position: [22, 18],
    height: 6.0,
    footprint: [2.8, 2.8],
    shape: "dome",
    teaser: "Move the bytes closer to the user. There is no faster path.",
    floors: [
      {
        id: "what-and-why",
        label: "What a CDN actually is",
        body: `A Content Delivery Network is a **geographically distributed fleet of reverse-proxy servers** that cache and serve content close to users. Every major one follows the same pattern:

- **Thousands of POPs** (Points of Presence) distributed globally.
- Each POP has **edge servers** running HTTP reverse proxies (nginx, Varnish, custom code).
- A **global routing layer** (anycast + DNS) directs each user to the nearest POP.
- **Origin** servers (yours) are contacted only when the edge misses.

**What it buys:**
- **Latency.** SF user → LA edge: 10 ms. SF → Virginia origin: 80 ms. Shrinking the user-facing RTT is the #1 CDN benefit.
- **Bandwidth offload.** A 99% edge hit rate means your origin serves 1% of the traffic. Economics at scale: CDN bandwidth is $0.02-0.08/GB; cloud origin bandwidth is $0.05-0.15/GB — but more importantly, CDN bandwidth **absorbs bursts** that your origin can't.
- **DDoS absorption.** 5 Tbps of malicious traffic hits the edge, not your $50/mo VPS.
- **TLS termination at the edge.** Short handshake RTT; modern ciphers; zero cost to you.

**Who runs them:** Cloudflare, Akamai, Fastly, AWS CloudFront, Google Cloud CDN, Bunny CDN, KeyCDN, etc. Plus every major cloud has its own.`,
      },
      {
        id: "routing",
        label: "Routing users to the nearest edge",
        body: `Two primary mechanisms:

**Anycast routing.** A single IP is advertised from multiple POPs via BGP. Your ISP's BGP router picks the topologically-nearest one based on AS-path. User's packet "automatically" goes to the nearest POP.

- Pros: transparent, works for UDP/TCP, no DNS trick.
- Cons: BGP is eventually consistent; a POP failure may take seconds to drain. TCP connections drop if routing changes mid-flow.
- Used by: Cloudflare, Fastly, Google (for many services).

**DNS-based (GeoDNS / latency-aware DNS).** The CDN's authoritative DNS returns different IPs to different resolvers based on the resolver's location.

- Pros: finer-grained routing (per-query, not per-BGP-path). Can respond to real-time load.
- Cons: DNS TTLs limit responsiveness; some clients use far-away resolvers (8.8.8.8, 1.1.1.1) giving wrong geolocation (mitigated by EDNS Client Subnet).
- Used by: Akamai, AWS CloudFront (mix).

**Hybrid.** Anycast to reach a POP; within-POP, DNS directs to the right server. Most modern CDNs do this.

**Routing decisions typically optimize for:**
- Network proximity (fewest BGP AS hops).
- Measured latency (probing databases maintained by the CDN).
- Load balancing (steer away from overloaded POPs).
- Commercial agreements (avoid expensive peering links).`,
      },
      {
        id: "caching-model",
        label: "The edge caching model",
        body: `Each POP's edge servers cache HTTP responses keyed by URL (plus Vary headers). On a cache miss, the edge fetches from the **origin** (your server) or from a **regional cache** (a higher-tier edge within the CDN that aggregates many POPs — saves origin load).

\`\`\`
[browser] → [nearest edge POP]
               │ cache hit → return
               │ cache miss
               ▼
       [regional cache]
               │ cache hit → populate edge, return
               │ cache miss
               ▼
           [origin]
\`\`\`

**Cache control headers you must set:**

\`\`\`
Cache-Control: public, max-age=31536000, immutable
\`\`\`

- \`public\`: edge and browser may cache.
- \`max-age=31536000\`: 1 year.
- \`immutable\`: the byte content will never change for this URL; don't revalidate.

**Surrogate-Control** or \`CDN-Cache-Control\` lets you set edge-only TTLs without affecting browser caches.

**Cache keys.** Default: URL + host + query string + Vary headers. Be careful:
- Trailing slashes, lowercase vs uppercase: **different keys**, wasted cache space.
- Query strings: enabled by default at most CDNs; consider whether \`?utm_source=x\` should share a cache key.
- \`Cookie\` header: **do not Vary on Cookie** or your hit rate goes to zero.

**Cache-busting:** changing a URL invalidates the old one naturally. Use content-hashed URLs (\`app.ab12cd34.js\`) for static assets. Server-side rewrite the HTML to reference the latest hash.`,
      },
      {
        id: "purging",
        label: "Purging, invalidation, and staleness",
        body: `**Purging** is telling the CDN to forget a cached entry. Slower and more expensive than you'd guess.

Types:
- **URL purge.** "Remove https://example.com/foo." Takes seconds to propagate globally. Cheapest.
- **Tag / surrogate-key purge.** Responses carry \`Surrogate-Key: article-42 user-7\`. A purge for \`article-42\` removes all cache entries tagged with it. Useful for fan-out invalidation (one article used on many pages).
- **Wildcard purge.** "Remove everything under /blog/*." Slower and more expensive; some CDNs rate-limit.
- **Purge all.** Rarely needed; takes minutes; disables your cache during propagation.

**Propagation time:**
- Fastly, Cloudflare Tiered Cache: ~150 ms to 1 sec globally (tag-based).
- Most others: 5-60 seconds.
- A POP that goes offline and comes back: its cache may be stale for hours.

**The principle:** **design so you don't need to purge**. Content-hash URLs never need purging. Short-TTL cache entries self-expire. Purging is an emergency tool.

**Stale-while-revalidate (RFC 5861).** The edge returns a stale response while fetching a fresh one in background. Users get instant responses; the origin sees one refresh, not a stampede.

\`\`\`
Cache-Control: max-age=60, stale-while-revalidate=300
\`\`\`

After 60 sec, the response is "stale but acceptable" for another 300 sec. Use this for almost everything that's dynamic but cacheable.`,
      },
      {
        id: "origins",
        label: "Origin protection — shielding your backend",
        body: `The CDN is not just a cache — it's your **origin shield**. Without thoughtful config, the origin sees traffic bursts the CDN didn't absorb.

**Origin shielding patterns:**

**1. Tiered caching.** The edge misses to a regional cache (not origin). The regional cache aggregates many POPs' misses and hits origin once. Enabled by default at most CDNs; huge win for low-hit-rate content.

**2. Request coalescing.** Concurrent cache misses for the same key → the CDN sends **one request to origin**, shares the response with all waiters. Cloudflare, Fastly do this by default. Without it, a hot-but-expired item stampedes the origin.

**3. Origin error shield.** If the origin returns 5xx, the edge can **serve stale cached content** rather than propagating the error.

\`\`\`
Cache-Control: max-age=60, stale-if-error=86400
\`\`\`

Edge serves up to 24h stale content if origin errors. An outage becomes a "slightly stale content" event instead of a total failure.

**4. Signed URLs.** For private content, generate a time-bounded signed URL that the CDN verifies without calling your auth service. Saves round-trips; enables caching of authorized content.

**5. Circuit-breaking.** If the origin is timing out, the edge backs off globally (exponential backoff). Prevents POPs from piling on.

**A surprisingly common failure mode:** a developer adds \`Cache-Control: no-cache\` to a hot endpoint (e.g., to fix a caching bug). Traffic goes from 99% edge-hit to 100% origin. Origin dies in seconds. Always review cache headers before deploy.`,
      },
      {
        id: "dynamic-content",
        label: "Dynamic and personalized content",
        body: `CDNs historically cached static assets (images, JS, CSS) and let HTML pass through. Modern CDNs cache far more via a few techniques.

**Edge-side includes (ESI).** The page is a template; the edge fills in personalized parts on response.

\`\`\`html
<esi:include src="/user/greeting" />
<article>...</article>  <!-- cached at edge -->
\`\`\`

Edge caches the article forever; only \`/user/greeting\` hits origin per request. Reduces origin load 10-100× for pages that are mostly static with a thin personalized shell.

**Signed tokens for auth-gated content.** Generate a signed cookie or URL after login. Edge verifies signature (HMAC) and serves the content without calling your auth service. JWTs or private CDN tokens work for this.

**Edge workers (Cloudflare Workers, Fastly Compute, Lambda@Edge).** Run code at the edge: rewrite URLs, do A/B split testing, personalize responses, synthesize images, call APIs, cache dynamic content with custom keys.

Run-time characteristics:
- **V8 isolates** (Cloudflare Workers): cold start ~5 ms, per-invocation ~10 μs.
- **WASM** (Fastly Compute@Edge): cold start ~100 μs, sandboxed.
- **Node.js Lambda@Edge** (AWS): cold start ~300 ms, pay-per-request.

**What's not cacheable:** anything keyed by the *current user's state* that changes on every view (e.g., a logged-in user's inbox count). For those, the page is a static shell + client-side JS that fetches \`user/inbox-count\` from an uncached endpoint.

A well-designed site has **95%+ cacheability**; only truly per-request computations break out to origin.`,
      },
      {
        id: "large-files",
        label: "Large files, streaming, and video",
        body: `Images (<1 MB) are one cache entry per URL. Videos (GB+) need byte-range + streaming awareness.

**HTTP Range requests.** The player requests bytes 0-999999, then 1000000-1999999, etc.

\`\`\`
GET /video.mp4
Range: bytes=0-1048575
\`\`\`

The CDN caches **per-range chunk** internally. A 2 GB video is 2000 × 1 MB chunks; each chunk is a cache entry.

**HLS / DASH streaming.** Videos split into **2-10 sec segments** (e.g., \`.ts\` or \`.m4s\` files) and a manifest (\`.m3u8\` or \`.mpd\`) that lists them. Each segment is a normal HTTP request → CDN caches each one.

This is the **reason** every large video platform uses HLS/DASH: segments cache perfectly in standard HTTP CDNs. No special video server needed; any nginx can serve HLS if the files exist.

**Adaptive bitrate (ABR).** The manifest lists the same video at 240p, 480p, 720p, 1080p, 4K. The player chooses per-segment based on measured throughput. The CDN caches all bitrates; users naturally hit the ones they request.

**Live streaming.** Low-latency HLS (LL-HLS) and LL-DASH use 1-second segments with byte-level partial responses. End-to-end latency: 2-8 sec (vs 15-30 for classic HLS, vs 0.5 for WebRTC).

**Download vs stream tradeoff:**
- Download once: fast bulk transfer, large storage.
- Stream: bandwidth-efficient, works across devices, enables DRM.

Big video platforms (YouTube, Netflix) invest in custom CDNs (**Google Edge, Netflix Open Connect**) because CDN economics at their scale are different — they give ISPs free storage in exchange for serving their content locally.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Cloudflare's architecture and edge compute",
        body: `Cloudflare's public-facing architecture is well-documented and a good study in modern CDN engineering.

**Every data center runs every service.** No "region" distinction from the user's perspective. All 300+ POPs run the full stack: DNS, CDN, WAF, DDoS mitigation, Workers compute, Workers KV store, load balancing.

Key consequences:
- Any POP can serve any request; routing errors don't cause 404s.
- Adding a POP scales all services simultaneously.
- Operational simplicity: one codebase, one deploy.

**Anycast + BGP is load-bearing.** Every POP advertises the same IP via BGP. Users' packets arrive at whichever POP is BGP-nearest. When a POP is drained, it withdraws the route; traffic moves within seconds.

**The caching layer.**
- **Tier 1 (edge):** Per-POP in-memory + SSD cache. Millions of objects per POP.
- **Tier 2 (regional cache):** Aggregates ~20 POPs' misses. Hit rates here are close to 100%.
- **Origin shielding** further aggregates regional misses to a single designated POP closest to origin.

Cache is **consistent-hashed across NVMe drives** within a POP. A drive failure loses ~1/N of the cache, not everything; rebuilds happen live.

**Workers: V8 isolates.**
- Each Worker runs in a V8 isolate: much cheaper than a container. **Cold start: ~5 ms.** A single process hosts thousands of Workers.
- Memory limit per Worker: 128 MB.
- CPU limit per request: 10 ms (bundled plan) to 30 s (enterprise).
- **Workers KV**: eventually-consistent key-value store. Reads from nearest POP; writes propagate globally in ~60 sec.
- **Durable Objects**: strongly-consistent, single-threaded stateful objects. Each object lives at one POP; requests routed to it. Building block for multiplayer, collab editing, leaderboards.

**Argo Smart Routing.** Cloudflare tracks measured latency between POPs and internet destinations in real time. If the BGP path SF → Virginia is slow today, Argo may route SF → Atlanta → Virginia over Cloudflare's backbone, which is often faster than public internet. 20-40% p99 latency wins on non-anycast traffic.

**DDoS mitigation.**
- Layer 3/4: generic absorb-and-drop at edge. 100+ Tbps of capacity.
- Layer 7: request inspection by WAF rules + ML-based anomaly detection.
- **Magic Transit**: BGP-announced reverse proxy for arbitrary TCP/UDP — you advertise an IP range, Cloudflare scrubs it at edge, tunnels clean traffic to your origin.

**Interesting design decisions worth copying:**

- **Identical stack everywhere** — operationally simpler at the cost of some spatial waste.
- **Lean runtime (V8 isolates) for untrusted code** — cheap, fast, secure without containers.
- **Consistent hashing all the way down** — from DNS to cache placement.
- **Anycast + BGP for routing**, accepting its flakiness, instead of complex DNS routing.

**What it can't do:**
- Storage — Cloudflare's R2 and Workers KV exist but have much weaker consistency guarantees than origin DBs.
- Heavy compute — V8 isolates are meant for 1-10 ms tasks, not ML inference.
- Exact global counters — Durable Objects come close but have per-object throughput limits.

For most product needs, **"put it on the CDN first"** is now a reasonable default. The CDN's edge compute layer is good enough that the question isn't "CDN or origin" but "how much of the product can live at the edge". Probably more than you think.`,
      },
    ],
  },
];
