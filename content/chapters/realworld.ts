import type { Chapter } from "../types";

export const realworld: Chapter[] = [
  {
    slug: "url-shortener",
    title: "URL Shortener",
    subtitle: "bit.ly / t.co / goo.gl — seven characters, three trillion URLs",
    district: "realworld",
    position: [-28, -10],
    height: 5.5,
    footprint: [2.6, 2.6],
    shape: "slab",
    teaser: "The classic whiteboard problem, at actual scale.",
    floors: [
      {
        id: "requirements",
        label: "Requirements",
        body: `**Functional:**
- \`POST /shorten\` — return a short URL for a long one.
- \`GET /{short}\` — redirect to the original.
- Optional: custom alias (vanity), expiration, analytics (click count, referrer, geo).

**Non-functional:**
- Read:write ratio ~ **100:1** (many clicks per creation).
- Latency: **< 50 ms** end-to-end for redirect.
- Availability: **99.99%** — if the redirect fails, existing links are broken.
- Short URLs are **unguessable** (security) and **never reused** after expiry.

**Napkin math** at 100M new URLs/day:
- Creates: 100M / 86400 = **1.15K QPS avg**, **~5K peak**.
- Reads: 100× = **115K QPS avg**, **500K-1M peak**.
- 7 base62 chars = 62⁷ ≈ **3.5 trillion URLs** — runway for decades.
- Storage: 500B per row × 365 × 100M ≈ **18 TB/year** raw.
- Hot working set: top 1% ≈ **180 GB/year** → fits in Redis.

**The shape of the problem:** read-optimized, moderate write volume, low data size, high availability. Vanilla infra: DB + cache + CDN wins.`,
      },
      {
        id: "key-generation",
        label: "Generating the short key",
        body: `Three strategies:

**1. Hash the URL.** Take MD5 / SHA-256, base62-encode the first 7 characters. Same URL always gives the same key (automatic dedup). Collisions possible but rare.

\`\`\`python
def key_for(url):
    h = hashlib.md5(url.encode()).digest()
    n = int.from_bytes(h[:6], 'big')
    return base62(n)[:7]
\`\`\`

**Problem**: collisions. Two different URLs might hash to the same 7-char prefix. Retry with a suffix: \`abc1234\` → \`abc1235\`. Uncommon but must be handled.

**2. Counter-based.** Monotonic 64-bit counter; base62-encode. Simple, enumerable (security concern — attackers can enumerate all links).

\`\`\`python
n = counter_service.increment()
short = base62(n).zfill(7)
\`\`\`

At 5K creates/sec, counter reaches 10B in ~23 days. 62⁷ runway is decades.

Enumerability can be mitigated by interleaving with a random nonce or using a permutation (multiply by a prime mod the keyspace) — but then it's not really counter-based any more.

**3. Pre-generated key pool (the production choice).** A background service generates random unused 7-char keys in batches and stores them in a pool table. The create API pops a key from the pool.

\`\`\`
pool_keys table:
  - key         varchar(7) PK
  - claimed     boolean
  - claimed_at  timestamp

-- Create API:
UPDATE pool_keys SET claimed = true, claimed_at = now()
WHERE key = (SELECT key FROM pool_keys WHERE claimed = false LIMIT 1)
RETURNING key;
\`\`\`

Benefits: keys are random (not enumerable), collisions are pre-checked at generation time, the create hot path is O(1).

Bitly uses a variant of this.`,
      },
      {
        id: "storage",
        label: "Storage and indexing",
        body: `**Schema:**

\`\`\`sql
CREATE TABLE urls (
    short_key    VARCHAR(10) PRIMARY KEY,
    long_url     TEXT NOT NULL,
    user_id      BIGINT,
    created_at   TIMESTAMPTZ DEFAULT now(),
    expires_at   TIMESTAMPTZ,
    is_banned    BOOLEAN DEFAULT false
);

CREATE INDEX idx_user ON urls(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_expires ON urls(expires_at) WHERE expires_at IS NOT NULL;
\`\`\`

**Storage size:**
- Row: short_key (10B) + long_url (avg 80B) + user_id (8B) + timestamps (16B) + overhead = **~150B**.
- 100M URLs/day × 150B × 365 days = **5.5 TB / year** raw, **~20 TB with indexes + 3× replication**.

**Database choice:**
- **MySQL / Postgres sharded** by \`short_key\` (first 2 characters, for example) — gives you 62² = 3844 shards; each shard has ~5 GB per year. Simple.
- **DynamoDB** — partition key = short_key. Eventually-consistent reads are fine for a redirect. Pay-per-request pricing handles traffic spikes.
- **Cassandra** — similar partitioning, wider tunability. Overkill for the volume but fine.

**Read path — the hot query is a primary-key lookup:**

\`\`\`sql
SELECT long_url FROM urls WHERE short_key = ? AND is_banned = false;
\`\`\`

Latency on a hot row in buffer pool: **~0.5 ms**. On cache hit in Redis: **~100 μs**.

**Cache (Redis):** populate on read. TTL = hours. Hit rate will be **95%+** because URL access follows a Zipfian distribution — recent and viral URLs dominate.`,
      },
      {
        id: "redirect",
        label: "The redirect hot path",
        body: `A user clicks \`https://short.ly/abc1234\`. You need to serve **< 50 ms** from anywhere in the world.

**Layered defense:**

\`\`\`
[Client]
  │
[CDN / Cloudflare Workers] ── first line; cached redirect
  │ miss
[Regional LB]
  │
[Redirect Service] ── in-memory LRU cache
  │ miss
[Redis cluster] ── hot keys
  │ miss
[Sharded RDBMS]
\`\`\`

**CDN tier.** Edge workers (Cloudflare Workers, Lambda@Edge) cache popular redirects. A viral link sees 99%+ hit rate here. Workers return an HTTP 302 with \`Location: <long_url>\` directly from the edge.

To populate the edge: on miss, the worker fetches from origin, caches with a TTL of a few hours. If the URL is updated or expires, the edge TTL bounds staleness.

**In-process cache.** Each redirect server holds an LRU of recent keys. Typical 256 MB in memory → hundreds of thousands of keys. Absorbs the most frequent flow.

**Redis cluster.** Shared hot cache across servers. Sharded by key. Holds ~10M hottest keys.

**Database.** Final fallback. Sharded by short_key prefix; a lookup is a single-shard primary-key read.

**HTTP 301 vs 302:**
- **301 (permanent)** — browsers cache indefinitely. Good for bandwidth (repeat visitors skip your server). Bad for analytics (you only see the first click per browser).
- **302 (found)** — not cached. Every click hits your server. Good for analytics. Bad for bandwidth.
- **307 / 308** — clarify method semantics; use 307 if you care.

**Choose 302 if analytics matter. Choose 301 if you're optimizing for cost and the URL is truly permanent.**`,
      },
      {
        id: "analytics",
        label: "Analytics — click tracking",
        body: `Counting clicks per URL sounds easy: \`UPDATE urls SET clicks = clicks + 1 ... \`. It scales to zero well.

**At 1M redirects/sec, that's 1M UPDATE/sec on your main table.** Your DB dies.

**Patterns for high-QPS counting:**

**1. Asynchronous batched counter.** Each redirect writes a "click event" to a queue. A consumer batches events every N seconds, aggregates by key, and \`UPDATE clicks = clicks + delta\`.

- **Latency win**: redirect doesn't wait for a write.
- **Cost win**: writes drop from 1M/sec to maybe 1K/sec (batches of 1000).
- **Accuracy tradeoff**: a consumer crash loses in-flight batches. Use Kafka or durable queue; bound loss.

**2. HyperLogLog or probabilistic counter.** For "how many unique viewers clicked this link", use HLL. Memory cost: 12 KB per counter for ~0.8% error. Billion-user accuracy in a rounding error.

**3. Time-series rollup.** Store raw clicks in a time-series store (ClickHouse, TimescaleDB, InfluxDB); query with time range. Great for "clicks per hour" dashboards.

**4. Sampling.** At massive scale (YouTube-level), sample 1 in 100 clicks for detailed analytics, multiply by 100. Saves 99% of ingest cost; analytics remain accurate for aggregate queries.

**What to record per click:**
- timestamp, short_key, referer, user_agent, IP-derived country, anonymized device_id.
- Privacy: hash or truncate IP; comply with GDPR by anonymizing.`,
      },
      {
        id: "abuse",
        label: "Abuse, moderation, and compliance",
        body: `URL shorteners are a phisher's favorite tool. The problems:
- Short URL hides the destination.
- Click-through rate is high for "legitimate-looking" shortened links.
- Victim trusts the shortener domain (\`bit.ly\`), not the destination.

**Protections at create time:**

- **Blocklist the destination.** Integrate **Google Safe Browsing**, **PhishTank**, **URLhaus**. Reject known-bad destinations outright.
- **Reputation scoring.** New domains, typosquat patterns (\`paypa1.com\`), recently-registered TLDs → suspicious. Flag for manual review.
- **Rate limiting creators.** Per-IP / per-account. A fresh account shortening 10K URLs/minute is an attacker.

**Protections at click time:**

- **Preview page** for flagged URLs. "Warning: this link goes to X. Proceed?" Saves real humans.
- **Delayed blocklist.** A URL that was safe at create time can turn bad later (compromised site, parked domain). Recheck periodically; disable the short link if destination is flagged.

**Takedown workflow.** When a short URL is reported:
1. Mark \`is_banned = true\` in DB.
2. Invalidate cache (Redis DEL, CDN purge).
3. Redirect to a "this link was disabled" page.
4. Notify the creator if they're registered.

**Compliance:**
- **GDPR**: right to erasure. Expired or user-deleted URLs must purge analytics data.
- **Retention**: set \`expires_at\` for self-service links; sweep expired rows daily.
- **Audit trail**: who created which URL, who clicked. Log immutably.

Abuse prevention is expensive — teams at bit.ly and tinyurl have full-time integrity engineers. Skipping it means your shortener becomes a phishing tool within weeks.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — bit.ly's architecture and scaling journey",
        body: `Bit.ly's engineering team has published about their architecture evolution. Timeline:

**Early bit.ly (2008).** Monolithic Python / Django on MySQL. Hand-tuned indexes. Single-datacenter. Scaled to ~100M redirects/day before it hurt.

**Scale-out era (2012).**
- Sharded MySQL (by short_key prefix, 32 shards).
- Memcached in front for hot reads.
- Separate write path: key generation service hands out pre-approved keys.
- A custom **redirect path** in Go — pure key-lookup, no ORM.
- Kafka for click events (pipeline to analytics).

**CDN era (2015+).**
- Cloudflare in front of the redirect domain. Workers cache redirects at edge.
- Origin hit rate dropped from ~80% to **< 1%** of clicks.
- Bandwidth cost plummeted; latency for international users went from ~150 ms to ~30 ms.

**Current scale (public statements):**
- **7 billion clicks/month** (~2.7K QPS sustained, ~20K peak).
- **1.5 billion URLs stored**, growing by ~50M/month.
- **10 PB** of historical click data in their analytics pipeline.

**Three design decisions worth studying:**

**1. Key generation is a separate service.** Doesn't live in the API. Produces batches of verified-unique, filtered (no profanity, no trademarks, no existing takedowns) keys into a pool.

On a create, the API does:
\`\`\`
POST /shorten
  → SELECT + UPDATE pop a key from pool
  → INSERT url row
  → return short URL
\`\`\`

Latency: ~5 ms for the whole create. The pool decouples slow validation from the hot create path.

**2. Link data is structured for read optimization.** The \`urls\` table is flat and indexed heavily on short_key; they denormalize user metadata, campaign metadata, and redirect options (custom 301/302 choice per URL) into the row rather than joining. Reads are always single-table.

Analytics tables are separate — **event log stream** (Kafka → S3 → ClickHouse). Reading analytics never hits the redirect path.

**3. Operational tooling is central.**
- Every key has a **takedown history** — takedowns are logged, auditable, and reversible (for false positives).
- A **customer success team** has a tool to investigate and remove bad links.
- Health dashboards show **redirect latency per region**, **cache hit rate per tier**, **DB shard lag**, **Kafka lag** — all continuously monitored.

**What broke and how they fixed it:**

- **Hot key problem**: a viral celebrity link gets 100K QPS to one shard. Fixed by **aggressive edge caching + read replicas** at the shard layer.
- **Database bloat**: soft-deleted rows accumulated. Fixed with **periodic hard-delete + recompaction** for long-expired or banned URLs.
- **Counter drift**: async batch counters diverged slightly from real counts over years. Fixed with **periodic reconciliation** from raw click logs.

**Generalizable lessons:**

- **A URL shortener is really two systems**: the **redirect service** (hyper-optimized for reads, shielded by CDN) and the **creation + analytics service** (moderately complex, normal webapp scaling).
- **Pre-generated key pool** is the right answer. Hashing has collision handling; counters are enumerable; pools sidestep both.
- **CDN is load-bearing**. At 7B clicks/month, hitting the origin is economically impossible. Design for CDN from day one.
- **Abuse is a product problem**, not just an infrastructure problem. Budget for an integrity team.

A URL shortener is often dismissed as "trivial" — it is, at small scale. At bit.ly / t.co / TinyURL scale, it's a CDN-first read-heavy distributed system with a moderately sophisticated write path and real operational concerns.`,
      },
    ],
  },
  {
    slug: "web-crawler",
    title: "Web Crawler",
    subtitle: "BFS the web, respect robots.txt, avoid traps, store a petabyte",
    district: "realworld",
    position: [-20, -14],
    height: 6.5,
    footprint: [2.8, 2.8],
    shape: "slab",
    teaser: "Polite, deduplicated, resumable, bounded.",
    floors: [
      {
        id: "requirements",
        label: "Requirements",
        body: `**Functional:**
- Given seed URLs, crawl the reachable web graph.
- Respect **robots.txt**, **meta noindex**, **Retry-After**.
- Support **scheduled re-crawls** (news sites every hour; archives once a month).
- Extract **structured data**: links, titles, content, metadata.
- **Avoid duplicates** — both exact URL dupes and near-duplicate content.

**Non-functional:**
- **Scale**: 1B+ pages (Googlebot-lite).
- **Politeness**: ≤ 1-2 concurrent requests per host.
- **Respect the open web**: robots.txt, User-Agent, Retry-After.
- **Resumable**: crashes don't lose progress.

**Napkin math:**
- 1B pages × 500 KB avg = **500 TB raw content**.
- At 1000 fetches/sec sustained → 1B pages takes **~12 days** of wall time.
- Network: 1000 × 500 KB = **500 MB/sec = 4 Gbps sustained** ingress.

**Non-goals:**
- Real-time search (the index is another system; we're the crawler).
- JS rendering for every page (expensive; only for fraction that need it).
- Crawling behind login (specialized tooling; out of scope).

The core challenge is not throughput; it's **not being an asshole to the web** while maintaining throughput and correctness.`,
      },
      {
        id: "architecture",
        label: "Architecture — BFS over the web graph",
        body: `\`\`\`
[Seed URLs]
     │
     ▼
[URL Frontier] ─── priority queue of URLs to fetch
     │
     ▼
[DNS Resolver] ─── local DNS cache, 10K+ host lookups/sec
     │
     ▼
[Fetcher Pool] ─── polite concurrent HTTP clients
     │
     ▼
[Content Storage] ─── raw HTML to S3 / HDFS / blob store
     │
     ▼
[Parser / Extractor] ─── extract links, metadata, cleaned text
     │
     ▼
[URL Deduplicator] ─── seen(url)?
     │
     ▼
[URL Scheduler] ─── priority, politeness, reschedule
     │
     └──→ back to [URL Frontier]
\`\`\`

**Scale-out pattern:** every component is independently scaled.
- Fetcher pool: 100-1000 machines for 1K QPS sustained fetches, more for bursts.
- Frontier, storage, dedup: sharded and replicated.
- Parsers: CPU-bound; scale with content rate.

**Resumability.** Every URL's state (to-fetch / fetching / done / failed) is in a durable store. A machine crash doesn't lose the frontier.

**Checkpointing.** Raw content lands in append-only storage (S3 Object Lock, HDFS). Parsers are idempotent — re-running extracts the same links.`,
      },
      {
        id: "frontier",
        label: "The URL frontier",
        body: `The frontier is the heart of the crawler — it maintains the "to-fetch" list and dictates **order** and **politeness**.

**Two conflicting requirements:**
- **Prioritization**: high-importance URLs first (popular domains, fresh pages, news sites).
- **Politeness**: never hit one host more than once per N seconds.

**The standard design — front + back queues:**

\`\`\`
[front queue: priority] ── one queue per priority level (1-5)
         │
         ▼ (round-robin pull, biased by priority)
[back queue: per host] ── one queue per host
         │
         ▼ (workers dequeue from non-busy hosts)
[fetchers]
\`\`\`

- **Front queues** hold URLs sorted by priority. Workers pick from higher-priority queues more often.
- **Back queues** are per-host. Each has a **next-fetch-allowed-at** timestamp — enforces politeness.
- Fetchers look for hosts whose next-fetch time has passed; dequeue the URL; update the timestamp.

**Priority factors:**
- **PageRank / authority** (high-authority pages get re-crawled more often).
- **Freshness** — change frequency estimated from past crawls.
- **User signal** — searches for pages you haven't indexed → boost priority.
- **Domain budget** — budget per domain; exhausted domains are demoted.

**Frontier storage**: redis-backed priority queues with periodic persistence, or a purpose-built store. Size: for 1B URLs with ~100B per record (URL + metadata) = **100 GB**. Fits in RAM on beefy machines; sharded by URL hash.`,
      },
      {
        id: "politeness",
        label: "Politeness — the social contract",
        body: `A crawler that ignores politeness gets **blocked within hours**. Cloudflare, Fastly, and WordPress have automatic defenses against aggressive crawlers.

**1. Parse and honor robots.txt.** Every host's \`/robots.txt\`:

\`\`\`
User-Agent: YourBot
Disallow: /private/
Crawl-delay: 10

Sitemap: https://example.com/sitemap.xml
\`\`\`

- \`Disallow\` paths: respect absolutely.
- \`Crawl-delay\`: minimum seconds between requests (if specified).
- \`Allow\`: overrides \`Disallow\`.
- \`Sitemap\`: a hint list of URLs to crawl.

Cache robots.txt per host for 24 hours; refetch on 404 or error.

**2. Concurrency cap per host.** Default: 1 concurrent request per host. Respect \`Crawl-delay\` if present (most real sites don't set one; default to 2-5 seconds between requests).

**3. Respect HTTP status codes:**
- **429 Too Many Requests**: honor \`Retry-After\`; back off exponentially.
- **503 Service Unavailable**: treat as transient; retry later.
- **403 Forbidden**: you've been blocked; don't retry aggressively.

**4. Identifying User-Agent.**

\`\`\`
User-Agent: YourBot/1.0 (+https://yourbot.com/info)
\`\`\`

Include a URL where site owners can learn more, block your bot, or contact you. Googlebot, Bingbot all do this.

**5. Respect IP-level rate limits.** Even across hosts on the same IP (shared hosting), hitting 1000 different sites on the same IP in a second is effectively hitting one server.

**6. Check X-Robots-Tag.** Header-level equivalent to \`<meta name="robots" content="noindex">\`. Respect both.

**7. Reverse DNS verification (optional).** For identifying yourself to security-sensitive sites: publish your IP block; run from that block; site owners can verify \`User-Agent: YourBot\` + IP match.`,
      },
      {
        id: "dedup",
        label: "Deduplication — URLs and content",
        body: `**URL dedup** — have we already crawled this URL?

Naive approach: a hashmap of all seen URLs. At 10B URLs × 80 bytes = **800 GB**. Doesn't fit on one box.

**Bloom filter approach.** Hash every URL; probabilistic "is this in the set?" answer.
- At 10B URLs with 0.1% false-positive rate: ~**25 GB bloom filter**.
- Fits in RAM on moderate hardware.
- Cost: ~0.1% of URLs marked as "seen" when they weren't — a tiny recall loss. Acceptable.

**Distributed** by shard: hash URL → shard → each shard has its own bloom filter. 100 shards × 250 MB each = workable.

**Canonical URL normalization before hashing:**
- Remove fragment (\`#foo\`).
- Normalize case (\`HTTP\` → \`http\`, host to lowercase).
- Remove default ports (\`:80\` on http, \`:443\` on https).
- Sort query parameters? (Careful — some sites care about order.)
- Remove \`utm_*\` tracking params.
- Resolve relative URLs against base.

**Content dedup.** Different URLs can serve the same (or near-same) content.

- **Exact duplicate**: hash the content (SHA-256). Store hash → URL mapping. Future URLs with same hash → skip parsing.
- **Near-duplicate**: **MinHash** or **SimHash**. Compute a fixed-size fingerprint (e.g., 128 bits). Two pages with similar fingerprints are near-duplicates. Useful for catching mirror sites, templated sites with minor differences.

Google uses both at scale; near-duplicates affect ranking (don't show 10 near-identical results).`,
      },
      {
        id: "traps",
        label: "Spider traps and dark patterns",
        body: `The web is full of **infinite-URL traps** — intentional or accidental.

**1. Calendar pages.** \`/calendar/2025/01/\`, \`/calendar/2025/02/\`, ..., \`/calendar/9999/12/\`. Endless.

*Mitigation:* limit URL depth (e.g., max 8 levels). Limit per-host URL count (max 100K URLs per host, or by domain budget).

**2. Faceted search.** \`/products?color=red&size=L&material=cotton&brand=nike\` — combinatorial explosion.

*Mitigation:* hash the query-string + path; cap URLs with same path-prefix. Honor \`rel="canonical"\` which points many variants to one.

**3. Session IDs in URLs.** \`/page?sessid=abc123\` — each new visitor generates a new URL.

*Mitigation:* strip known session parameters (\`sessid\`, \`PHPSESSID\`, \`jsessionid\`). Honor \`rel="canonical"\`.

**4. Redirect loops.** A → B → A. Or A → B → C → A.

*Mitigation:* redirect chain length cap (e.g., 5). Track URL sequence.

**5. Aggressive anti-bot defenses.** Cloudflare CAPTCHAs, JS challenges, rate-limiters.

*Mitigation:* detect 5xx and challenge responses; back off; don't fight the defense. Some sites are intentionally uncrawlable.

**6. JS-heavy sites (SPAs).** The HTML is a shell; content is rendered by JS.

*Mitigation:* headless browser pool (Puppeteer, Playwright). Expensive — ~5-10× cost of plain HTTP fetch. Crawl SPAs **selectively** — high-value URLs only.

**7. Duplicate content, same URL, minor churn.** Ad code, timestamps, view counters.

*Mitigation:* ignore time-sensitive content in near-dup hashes.`,
      },
      {
        id: "storage-and-index",
        label: "Storage and downstream integration",
        body: `**Raw content storage.**
- **Blob store** (S3, HDFS, Azure Blob) for the raw HTML bytes.
- Key: \`{crawl_date}/{url_hash[0:2]}/{url_hash}\`.
- Compressed (gzip, Zstd): 500 KB average → 100-200 KB compressed.
- 1B pages × 150 KB = **150 TB/year of compressed raw**, manageable.

**Parsed content storage.**
- Extracted links, title, meta, cleaned text, detected language.
- Stored in a search-indexable store or a structured data lake.
- 5-20 KB per page parsed → **20-60 TB/year**.

**Index pipeline** (if you're also building search):
- Content → NLP pipeline (tokenize, stem, language-detect).
- Term-document index (inverted index, see Search Autocomplete chapter) for search.
- Updates streamed to a Lucene-based engine (Elasticsearch, OpenSearch) or custom index.

**Change detection** for re-crawl scheduling:
- Store **ETag** / **Last-Modified** from previous crawl.
- Conditional GET: \`If-None-Match\` or \`If-Modified-Since\` — server replies 304 if unchanged.
- 304 is much cheaper than re-fetching content.
- Tracks **change frequency** — feeds future priority decisions.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Googlebot's scale and sophistication",
        body: `Googlebot crawls **hundreds of billions of URLs**, re-crawls billions daily, and feeds a search index that answers tens of billions of queries. Public information on how:

**Crawl scheduling.**

Each URL has a **crawl priority** computed from:
- **Importance** — PageRank and derived signals.
- **Freshness need** — observed change frequency, user-search demand.
- **Discovered budget** — assigned per host and per type of content.

**URL queue** is implemented as a series of priority queues, maintained across Google's infrastructure. The system is heavily distributed; a URL enters the queue, gets scheduled, fetched, parsed, and links feed back within minutes for high-priority pages, hours to days for long tail.

**Politeness and scale.**

Google publishes its **crawl rate** per site in Search Console. Default: 1 fetch/sec per host as a starting point, adaptive based on observed latency and error rate. Sites can request higher or lower rates.

Googlebot clusters are distributed globally. A given host is typically crawled from **one datacenter** at a time to make politeness enforcement local.

**Rendering.**

Originally, Googlebot fetched HTML only. Around 2014, they added a **rendering service** using headless Chromium. Every page:
1. Fetched HTML.
2. Parsed for immediate indexable content.
3. Optionally passed to the renderer for JavaScript execution.
4. Resulting DOM re-parsed for indexing.

Rendering is **much more expensive** — they prioritize which URLs get it. Most pages are initially indexed from raw HTML; rendering comes later (the "two-wave indexing" phenomenon).

**Freshness and re-crawl.**

Sites with RSS or sitemap updates are polled frequently. News sites: every few minutes. Blogs: hourly to daily. Archives: weekly to monthly. Sites with no observed changes over months: rarely.

**Deduplication.**

Beyond URL dedup, Google computes **content fingerprints** and picks a **canonical URL** among a set of near-duplicates. The canonical is what ranks; duplicates are demoted or dropped from the index.

**Infrastructure hints from public papers:**

- **MapReduce/Bigtable-based** originally. Now on Spanner and custom streaming infra.
- **URL frontier is sharded by URL hash**. Each shard owns a slice of the URL space. Rebalancing uses consistent hashing.
- **Bloom filters** for URL dedup; stacked multi-layer to reach extremely low FP rates at billion-URL scale.

**What even Google can't do perfectly:**

- **Fast enough updates** for breaking news — they have a separate **real-time-index** pipeline for that, fed by curated sources.
- **Dynamic content at scale** — they skip deep JS-rendering for long-tail sites.
- **Bypass anti-bot** — many high-value sites block crawlers aggressively; Google respects this even when it means losing content.

**Generalizable lessons for your own crawler:**

1. **Crawling is a scheduling problem, not a fetching problem.** The interesting design is in the frontier and priority assignment; fetching is mostly grinding through HTTP.

2. **Dedup relentlessly**. Without it, you fetch many versions of the same content, waste bandwidth, bloat storage.

3. **Be polite by default.** The blocked-by-Cloudflare is your biggest failure mode.

4. **Separate crawl from index.** The crawler ships raw bytes; downstream systems handle extraction, ranking, search. This lets you re-index without re-crawling when your ranking changes.

5. **Budget everything.** Per-host budget, per-TLD budget, depth budget, time budget. Without budgets, a single tarpit consumes your crawler's capacity.

Crawling the web is a problem of **scheduling with social constraints**, not a distributed systems problem per se. The engineering sophistication is in the scheduler.`,
      },
    ],
  },
  {
    slug: "news-feed",
    title: "News Feed System",
    subtitle: "Fan-out, ranking, and why celebrities break everything",
    district: "realworld",
    position: [-30, -2],
    height: 9.5,
    footprint: [3.4, 3.4],
    shape: "tower",
    teaser: "Twitter's hardest problem, reduced to first principles.",
    floors: [
      {
        id: "requirements",
        label: "Requirements",
        body: `A feed system shows a user a **ranked timeline** of activity from people / pages / topics they follow.

**Functional:**
- **Publish**: user posts → appears in followers' feeds.
- **Read feed**: user opens app → shows top N ranked posts.
- **Refresh**: pull to refresh → update with new content.
- **Engagement**: likes, comments, shares affect ranking and distribution.

**Non-functional:**
- **Latency**: feed load ≤ **200 ms** p99 (so the app feels instant).
- **Freshness**: new post from followed account visible within seconds.
- **Scale**: 1B+ users, 100M+ posts/day.
- **Ranking**: personalized, real-time (new posts re-rank).

**Napkin math** (Twitter-ish scale):
- 200M DAU × 10 feed loads/day = **2B feed loads/day** = **23K QPS avg**, ~100K peak.
- Posts: 500M/day = **5.8K writes/sec avg**, ~30K peak.
- Read:write ≈ **400:1** — the feed is overwhelmingly a read system.

**Two orthogonal design questions** that dominate everything:
1. **When is the timeline computed?** On write (push) or on read (pull)?
2. **How is it ranked?** Chronological or algorithmic?

Pick wrong and you either (a) can't ingest celebrities or (b) can't load feeds in < 2 seconds.`,
      },
      {
        id: "fanout-write",
        label: "Fan-out on write (push model)",
        body: `When user A posts, the system immediately iterates A's followers and **appends to each follower's precomputed timeline** (in Redis sorted sets).

\`\`\`
post(A, text):
    post_id = insert_post(A, text)
    for follower_id in followers_of(A):
        redis.zadd("timeline:{follower_id}", post_id, score=timestamp)
        trim to last 500 posts per timeline
\`\`\`

**Cost:**
- **Write**: O(#followers_of(A)) — **expensive for celebrities**.
- **Read**: O(1) — feed is sitting in the cache.

**Good for:**
- Normal users with a few hundred followers.
- Fast feed loads with no join / merge cost.
- Read-optimized workloads.

**Bad for:**
- Celebrities. Katy Perry has 100M followers. One post = 100M writes. Storage-heavy, write-hot-spot, unusably slow ingest.
- Occasional followers who open the app once a month — you pay to write to their timeline that they never read.

**Redis sorted set as the timeline store.**
- Key: \`timeline:{user_id}\`.
- Score: timestamp (or ranking score).
- Member: post_id.
- Bounded size (keep only 500 most recent). LRU-like eviction.
- Reads: \`ZREVRANGE\` returns top N in O(log M + N).

**Persistence.** Redis timelines are **soft state**. Rebuildable from the post store if lost.`,
      },
      {
        id: "fanout-read",
        label: "Fan-out on read (pull model)",
        body: `On timeline load, fetch recent posts from everyone the user follows and **merge-sort by timestamp**.

\`\`\`
get_timeline(user):
    followings = follows_of(user)                # can be thousands
    recent_posts = []
    for f in followings:
        recent_posts.extend(posts_of(f, last_24h))
    recent_posts.sort(by=timestamp, desc=True)
    return recent_posts[:50]
\`\`\`

**Cost:**
- **Write**: O(1) — just insert the post.
- **Read**: O(#following × posts_per_user) — **slow for power users**.

**Good for:**
- Celebrities — one write per post regardless of followers.
- Feeds that tolerate higher latency.
- Lower storage (no precomputed timelines).

**Bad for:**
- Users following thousands of accounts. Merge cost balloons.
- Feed-load latency budget (200 ms).

**Optimization: limit the lookback window + per-user caching.**
- Only consider posts from the last N hours.
- Cache the computed feed for a few minutes per user.
- Incrementally update the cache on new posts.

But this still caps poorly — a user with 5000 follows and active friends getting 1000 posts/hour needs to merge a lot.`,
      },
      {
        id: "hybrid",
        label: "The hybrid — what actually ships",
        body: `**Neither pure push nor pure pull scales.** Twitter, Facebook, Instagram all use **hybrids**.

**Push for normal users, pull for celebrities:**

\`\`\`
post(A, text):
    if #followers_of(A) > CELEB_THRESHOLD:   # e.g., 10K or 1M
        just_write_to_post_store(A, text)     # no fan-out
    else:
        fan_out_on_write(A, text)
\`\`\`

\`\`\`
get_timeline(user):
    pushed_posts = redis.zrevrange("timeline:{user}", 0, 200)
    # fetch posts from celebs the user follows
    celebs = celebrity_follows_of(user)
    pulled_posts = []
    for c in celebs:
        pulled_posts.extend(recent_posts_of(c, last_24h))
    # merge
    return merge_sort(pushed_posts + pulled_posts)[:50]
\`\`\`

**This caps both the write amplification and the read cost.**
- Celebrities: O(1) write, but users following them pay a small pull cost.
- Normal users: write cost bounded by follower count threshold.
- Users who follow many celebs: they pull from M celebs where M is typically a small fraction of their follow count.

**Threshold tuning.**
- Too low: everyone's celeb; most users pull large amounts.
- Too high: few are celeb; most posts paid fan-out cost.
- Production: ~100K-10M follower threshold depending on system. Tuned based on write amplification cost vs read latency.

**Edge cases:**
- **User cross threshold** (grows from 9K to 11K followers): migrate their past posts. Rare; usually amortized.
- **Following list changes**: if I follow a celeb, do I backfill celeb's old posts into my feed? Usually not — "your feed updates with new posts from them".
- **Temporal boundaries**: "see posts from the last 7 days" — celeb pull uses a time-bounded query; normal pushes are also bounded (timeline is trimmed).`,
      },
      {
        id: "ranking",
        label: "Ranking — from chronological to algorithmic",
        body: `Chronological feeds fell out of favor around 2015. Every major social platform moved to **ranked feeds** based on ML.

**Why:**
- User engagement is 3-10× higher on ranked feeds (platform KPI).
- Spam and low-quality content is easier to demote than to remove.
- Personalization finds value in the long tail (a user may not realize they want to see post X, but they will engage with it).

**The ranking pipeline — two stages:**

**Candidate generation.** From the full universe of possible posts, pick ~1000 candidates. Sources:
- Posts from people user follows (recent, say last 48h).
- Posts from pages / groups user is in.
- Recommended content (cold start, exploration).
- Ads (inserted in slots).

At this stage, we **filter** (already-seen, blocked authors, NSFW settings) and do **cheap retrieval** (two-tower models producing candidate sets).

**Ranker.** Score each candidate with a full ranking model.

Features per candidate:
- Author features (author's past engagement rate, recency of posts).
- Content features (text length, media type, embedding).
- User features (user's past engagement on similar content, time of day).
- Interaction features (user × author history — how much they engage with this author).
- Contextual (current session behavior, device, location).

Typical model: **deep neural network** with tens of dense features + embeddings. Serving latency: ~5-20 ms for 1000 candidates.

**Post-ranking rules.**
- Diversity — don't show 5 photos from the same author in a row.
- Freshness boost.
- Content policy (downrank borderline content).
- Business rules (amplify premium accounts, etc.).

**Latency budget end-to-end: 200-400 ms** for the full feed load. Candidate generation ~50 ms, ranking ~20 ms, rules ~10 ms, serialization/network ~50 ms.

**Cold start** (new users with no history). Fallback to popularity + exploration — show broadly engaging posts.`,
      },
      {
        id: "feedback-loops",
        label: "Feedback loops and engagement tracking",
        body: `The ranking model is only as good as the engagement data it trains on.

**Event pipeline:**

\`\`\`
user session
    impressions, clicks, likes, comments, shares, dwell time, video watch
    → client event SDK
    → events pipeline (Kafka)
    → real-time stream processor (Flink / Storm)
        → online features store (Redis, Dynamo)
    → offline batch pipeline (Spark, S3)
        → training pipeline
        → new model version
\`\`\`

**Online vs offline features.**

- **Online**: "did user like an author's post in the last 10 minutes?" Served by Redis; sub-ms lookup.
- **Offline**: "user's engagement rate over last 30 days". Computed nightly in a batch job; loaded into a feature store.

Both feed the ranker at serving time.

**Training.** Daily (or more frequent) retraining on the last N days' engagement data. **Click-through rate** and **dwell time** are the classic labels; more sophisticated systems use **positive-negative pairs** of engaged vs skipped content.

**Counterfactual logging.** The ranker serves 50 candidates per feed view but shows 20. The other 30 are unseen; you can't learn from them. Logging each candidate's **position and score** lets you debias the training data ("I scored X at rank 5, user didn't engage — what if I'd scored it at rank 1?").

**A/B testing infrastructure.**
- Every model change ships to 1% of users for several days.
- Measure: clicks, sessions, sessions/day, retention (the long-term metric that matters).
- Only promote to 100% after retention holds steady.

**Beware local optima.** Optimizing for immediate clicks can promote clickbait, degrading long-term engagement. Instagram has famously shifted toward **quality dwell-time + re-visits** as north-star metrics, not raw clicks.`,
      },
      {
        id: "write-path",
        label: "Write path — the post storage",
        body: `**Post schema:**

\`\`\`
posts:
    post_id     bigint PK (Snowflake ID, encodes timestamp)
    author_id   bigint
    content     text
    media_urls  text[]
    created_at  timestamp
    reply_to    bigint FK (for threads)
    ...
\`\`\`

**Storage choice.** Write-heavy, append-mostly, time-ordered access:
- **Cassandra / DynamoDB / Scylla** — partition by author_id, clustering by created_at DESC. "Show me this author's recent posts" is a single-partition scan.
- **Bigtable** — similar access pattern, used by Facebook's newsfeed internals.

**Size:**
- Avg post: 300 bytes (text + metadata) + references to media in CDN.
- 500M posts/day × 300B × 365 = **55 TB/year** raw, ~200 TB with indexes + replication.

**Follower graph.**

\`\`\`
follows:
    follower_id  bigint
    followee_id  bigint
    created_at   timestamp
\`\`\`

- At 1B users × 200 avg follows = **200B rows**. That's a huge graph.
- Bi-directional indexing: can query both "who does A follow?" and "who follows B?".
- Storage: specialized graph DB (Dgraph, TigerGraph) or simply sharded relational DB.

**Counters.** Like counts, reply counts, etc. High QPS, eventually consistent.
- Redis counters for hot posts.
- Async batched writes to persistent store.
- Reconciliation sweeps to catch drift.

**Media.** Photos and videos uploaded to blob storage, served from CDN. Post stores only the URL and thumbnail metadata.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — How Twitter's Home Timeline actually works",
        body: `Twitter's engineering blog and various talks document their timeline system. A condensed walkthrough of the modern "For You" feed:

**Architecture overview:**

\`\`\`
[Tweet write]
    ↓
[Social graph services] ──── followers, following, communities
    ↓
[Fan-out service] ──── push to timelines for normal users
    ↓
[Timeline store (Redis)] ──── precomputed per-user timelines
    ↓
[Home Mixer] ──── at read time, blend with real-time candidates + ads
    ↓
[Ranker] ──── scores candidates
    ↓
[Filters] ──── safety, diversity
    ↓
[Response to client]
\`\`\`

**Key services (Twitter's historical naming):**

- **Tweetypie**: write and storage for tweets.
- **Flock**: social graph service.
- **Timeline service**: precomputed user timelines.
- **Haplo**: the later ranking pipeline.
- **Heron**: stream processing (similar to Storm).
- **Manhattan**: key-value store for timelines and counts.

**Celebrity fan-out strategy.** A threshold around ~100K-1M followers. Above this, posts bypass fan-out; timeline is pulled at read time.

**Ranker features at Twitter (from published model summaries):**
- User-author engagement history.
- Tweet content embeddings.
- Graph distance and trust signals.
- Real-time engagement velocity.
- Time decay.

**A feature store for real-time features** — rolling windows of user behavior (last 10 likes, last hour of sessions) precomputed and served via Redis for the ranker.

**Scaling the ranker.** Candidates are ~1000-2000 per timeline load. Ranker does 1000 forward passes in < 50 ms on a GPU-backed service. Optimizations:
- Batched inference.
- Feature caching per user.
- Separate candidate-retrieval and ranking stages so cheap filtering discards many early.

**Challenges Twitter has publicly shared:**

- **Write-amplification for high-fan-out users.** Their fan-out workers emit a single write to Redis but the log-based replication multiplied that. Moved to separate stream processing for heavy fan-out.

- **Model staleness.** A ranker trained on last month's data doesn't reflect today's trends. Fresh retraining is load-bearing; degraded in several incidents when training pipelines broke.

- **Latency budget discipline.** Every component has an SLO; the whole timeline has a hard p99. Slow candidate retrieval blows the budget; Twitter heavily invested in latency monitoring per subcomponent.

- **The "chronological vs algorithmic" toggle.** They let users opt back to chronological. Fewer users take the option than engineers expected — algorithmic wins engagement for most users despite user complaints.

**Generalizable lessons:**

1. **Ranking is the product.** The system's value comes from surfacing relevant content. Storage and fan-out are preconditions; ranking is the value.

2. **Hybrid fan-out is load-bearing.** Nothing else scales past celebrity users.

3. **Real-time signals matter.** The last 10 minutes of engagement changes the feed shape. Build a real-time feature store.

4. **Don't build the feed as one monolith.** Candidate generation, ranking, filtering, mixing — separate services, separate teams. Otherwise any engineer's change risks the whole feed quality.

5. **Budget for exploration.** A purely-exploiting recommender ossifies. 5-10% of slots for exploration (content the ranker isn't sure about) is healthy.

6. **Invest in metrics and A/B.** Feed quality is so subtle that intuition lies. Data decides.

Building a small feed is easy. Building one that feels high-quality to users, resists gaming, and stays fresh is **one of the hardest product-engineering problems** in consumer software.`,
      },
    ],
  },
  {
    slug: "search-autocomplete",
    title: "Search Autocomplete",
    subtitle: "Tries, top-K, trie sharding, and real-time updates",
    district: "realworld",
    position: [-20, -4],
    height: 5.5,
    footprint: [2.6, 2.6],
    shape: "slab",
    teaser: "The suggestions behind the search box.",
    floors: [
      {
        id: "requirements",
        label: "Requirements",
        body: `**Functional:**
- Given a prefix (e.g., "pi"), return top-K completions (e.g., "pizza", "pirate", "piano") ranked by popularity.
- Latency: **< 100 ms** end-to-end, often **< 20 ms** for the suggestion itself.
- **Dynamic**: new queries appear; popularity shifts over time.

**Non-functional:**
- **Scale**: 10B+ queries/day at major search engines.
- **Internationalization**: different alphabets, word boundaries, tokenization.
- **Personalization** (optional but common): user history affects ranking.
- **Abuse filter**: don't suggest hateful, NSFW, or illegal queries.

**Napkin math** for a mid-tier search engine:
- 1B queries/day, 5 characters typed per query on average = **5B keystroke events/day**.
- Autocomplete serves on almost every keystroke → **~60K QPS** for suggestions.
- Each request: prefix → top-K list of 10 items. Small payload (~500 bytes).

**The shape of the system:** extremely read-heavy, low write volume (new queries aggregated), small per-request data, huge fan-in (every user's keystrokes).`,
      },
      {
        id: "trie",
        label: "The trie — foundational data structure",
        body: `A **trie** (prefix tree) stores strings by their prefixes. Each node represents one character; following the path from root to a node spells a prefix.

\`\`\`
           (root)
            |
      p ─ i ─ zza      (leaf: "pizza", freq=1000)
      │       rate     (leaf: "pirate", freq=500)
      │       ano      (leaf: "piano", freq=300)
      │
      c ─ a ─ t        ("cat", freq=800)
              rpet     ("carpet", freq=200)
\`\`\`

**Basic operations:**
- **Insert**: walk down the trie, creating nodes as needed.
- **Lookup**: walk down with the query prefix; return all leaves below.

**Raw trie has a problem:** "return all leaves below prefix 'p'" might visit millions of nodes. We want to return the **top K** fast.

**The fix: cache top-K at each node.** Each internal node stores the top K completions of its subtree, pre-sorted by frequency.

\`\`\`
node("pi").top_k = [("pizza", 1000), ("pirate", 500), ("piano", 300)]
\`\`\`

Lookup for prefix "pi" is now: walk to node "pi", return \`top_k\`. O(length of prefix) time. **Microseconds in practice.**

**Memory cost:**
- Each node: ~100 bytes + K × (term + frequency) = ~500 bytes for K=10.
- English Web terms: ~50M unique queries, average depth 12 characters.
- Total nodes: ~500M. Memory: **~250 GB**.
- Doesn't fit on one box → shard across many machines.`,
      },
      {
        id: "sharding",
        label: "Sharding the trie",
        body: `**Shard by prefix.** Each server holds the subtree for a set of first characters.

\`\`\`
server-1: prefixes starting with a-d
server-2: prefixes starting with e-h
server-3: prefixes starting with i-l
...
\`\`\`

Queries: the client (or frontend) routes based on the first character.

**Problem: heavy skew.** English has many more queries starting with "s" than "z". Power-law distribution across letters means some shards are 10× busier than others.

**Fix: hash-based sharding on query prefix.** Hash the first 2-3 characters → shard. Better distribution but queries with the same 3-char prefix all go to one shard. At least it's hot in cache for that shard.

**Multi-shard for high-QPS prefixes.** Very popular prefixes (\`fa\`, \`yo\`) get their own dedicated shard, served from more replicas.

**Replicas for read scaling.** 5-10 replicas per shard; read from any. Writes serialize through primary; replicas async-update.

**Sharded prefix lookup pseudocode:**

\`\`\`python
def lookup(prefix):
    shard_id = hash(prefix[:3]) % num_shards
    return shards[shard_id].lookup(prefix)
\`\`\`

**Cache in front.** Identical queries in a short window → frontend cache with 10-60 sec TTL. Hit rate: **90%+** in practice because popular prefixes dominate.`,
      },
      {
        id: "updates",
        label: "Keeping the trie fresh",
        body: `Users generate **new queries** every second. The trie must evolve — new queries added, frequencies updated, decayed terms removed.

**Naive approach**: update the trie on every query. Bad — writes every millisecond kills serving latency.

**Right approach: offline batch rebuild + online incremental updates.**

**Offline rebuild** (every hour or daily):
1. **Query logs** from the last N days → aggregate by query string.
2. **Compute frequency** (with decay — recent weighted higher).
3. **Build a fresh trie** from scratch.
4. **Swap** into serving layer — atomic pointer flip; clients immediately see new trie.

Fresh trie is an immutable in-memory snapshot. Fast to build (~minutes for 10B queries). Zero downtime during swap.

**Online incremental for trending queries.**
- A real-time counter (HyperLogLog or count-min sketch in Redis) tracks query surges.
- When a query spikes (**"Olympics opening ceremony"**), inject it into the top-K cache of relevant prefixes within seconds.
- Overrides or supplements the daily snapshot for short-term trending.

**Query expiration.** Terms not seen for N weeks get demoted. Prevents the trie from infinitely growing on one-off queries.

**Decayed scoring.**

\`\`\`
score(term) = sum over history of: frequency × exp(-age_in_days / half_life)
\`\`\`

A query with half-life of 30 days decays to 50% relevance after a month. Keeps rankings adaptive.`,
      },
      {
        id: "personalization",
        label: "Personalization",
        body: `Two users with the same prefix often want different completions. **Personalized autocomplete** blends global popularity with individual history.

**Features:**
- **User query history.** Has the user searched for this term before?
- **User's location.** "weather" → "weather in San Francisco" vs "weather in London".
- **Time of day / day of week.** Queries are cyclical.
- **Device type.** Mobile vs desktop queries differ.
- **Recent session context.** User just searched "italian restaurants" → autocomplete for "p" leans toward "pasta" over "python".

**Serving architecture:**

\`\`\`
[Query prefix + user context]
        │
        ▼
[Global trie shard] ── top 50 candidates
        │
        ▼
[Per-user store (Redis)] ── user's history
        │
        ▼
[Reranker] ── combines global + personal + session signals
        │
        ▼
[Return top-K]
\`\`\`

**Per-user store.** Key-value, one entry per user with:
- History of queries (bounded window).
- Location / device / preferences.
- Short-term session context.

Size: ~1 KB per active user. 100M active users = 100 GB.

**Rerank latency budget.** Global trie returns in 5 ms; per-user fetch 2 ms; rerank 3 ms. Total < 20 ms — within the latency SLO.

**Privacy.** Personalization works on per-user data; apply clear opt-in and delete on account termination. GDPR-compliant storage.`,
      },
      {
        id: "international",
        label: "Internationalization and tokenization",
        body: `Languages break the naive trie.

**English.** Words separated by spaces; ~26-letter alphabet; prefix = character prefix.

**Japanese.** **No spaces**. Autocomplete must predict word boundaries.
- Users often type in **Romaji** (Latin characters) expecting Japanese output. Mapping required.
- Kanji-based autocomplete needs a different representation.

**Chinese.** Similar to Japanese — no spaces. Pinyin input methods complicate the trie structure.

**Right-to-left languages.** Arabic, Hebrew. Tokenization and display require careful UI handling.

**Diacritics.** "café" and "cafe" should match the same completions. Normalize: NFD decomposition + strip combining marks.

**Mixed-language queries.** "apple pi" (English) should still work. Multi-lingual trie or per-language trie with language detection.

**Implementation:**

\`\`\`python
def normalize(query):
    q = query.lower()
    q = unicodedata.normalize("NFD", q)
    q = "".join(ch for ch in q if not unicodedata.combining(ch))
    return q

trie.insert(normalize("café"))   # stored as "cafe"
\`\`\`

Keep the original form for display; use normalized for matching.

**Locale-aware ranking.** A user in Japan gets Japanese completions prioritized; English fallback. Locale from HTTP \`Accept-Language\` and GeoIP.

**Character encoding.** All trie internal storage in UTF-8; client protocols UTF-8 everywhere.`,
      },
      {
        id: "quality",
        label: "Quality — abuse, typos, and relevance",
        body: `**Abuse filters.**
- **Blocklist** of explicit, hateful, illegal query completions. Manual + ML.
- Even if a query trends, it may be filtered out of autocomplete (e.g., suicide-related queries are redirected to help resources, not autocompleted).
- Per-jurisdiction rules (EU hate speech laws differ from US).

**Typo tolerance.**
- **Fuzzy matching** at the trie root. For prefix "teh" (typo for "the"), try corrected "the" as an alternative.
- **Edit-distance 1** lookup: precompute trie nodes reachable within one edit. Faster than Levenshtein at request time.
- **Phonetic** matching (Soundex, Metaphone) for name queries.

**Query normalization.**
- Strip trailing/leading whitespace, collapse duplicate spaces.
- Lowercase (except for acronym preservation).
- Remove punctuation.

**Context filters.**
- "restaurants" in NYC → "restaurants in NYC" suggestion.
- Signed-in vs signed-out: signed-out may get more global completions.

**Ranking signals beyond popularity:**
- **Click-through rate** of completions — an often-suggested but rarely-clicked completion is demoted.
- **Dwell time** after clicking a completion.
- **Subsequent query refinement** — if users refine the completion, it's too broad.

These signals come from the **search result click logs**, feeding back to autocomplete ranking.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Google's autocomplete at internet scale",
        body: `Google handles **hundreds of thousands of autocomplete QPS** across hundreds of languages. Architecture details from their published papers and blog posts:

**Infrastructure:**
- **Sharded distributed trie** running on thousands of servers.
- **Heavy caching** at every tier — edge POP, regional, data center.
- **Per-user personalization** via rapid per-user feature store.

**Ranking** is a combination of:
1. **Global popularity** (decayed with recency).
2. **Personalization** (user's previous queries and contexts).
3. **Real-time trending** (sudden popularity surges).
4. **Quality filters** (spam, hate, legal).
5. **Business rules** (promoted queries, seasonal boosts).

The ranker is an ML model, not a hand-tuned formula. Features numbered in the hundreds.

**Freshness: 60-second target.** Google's autocomplete can surface a trending query within a minute of its traffic surge. Infrastructure: real-time stream processing (Google's internal equivalent of Flink) monitors query volumes; a rapid-update pipeline injects trending terms into the serving layer.

**Multilingual handling:** per-language tries + cross-language ranking blends. Detection via query characters + user locale + keyboard layout.

**Safety:** a **suggestion moderation pipeline** reviews high-volume suggestions. ML-scored + human-reviewed. Queries with potential for harm (suicide, self-harm, violence) are routed to curated responses, not raw autocomplete.

**Blocked queries.** Google doesn't autocomplete:
- Known child exploitation searches.
- Personally identifying information of private individuals.
- Queries that would reveal security vulnerabilities.
- Queries unlikely but dangerous (e.g., "how to build X weapon").

The blocklist is maintained by a trust & safety team and updated continuously.

**Real-time signals that adjust rankings:**
- **Geographic query bursts**: earthquake in Japan → "earthquake" completions boost in Japan.
- **Time-of-day shifts**: "traffic" peaks in the morning, "dinner recipes" in the evening.
- **Event-driven**: major sporting events pre-loaded with likely completions.

**Feedback loop.**
- User types "p", sees "pizza" as suggestion, clicks.
- Click event flows to the ranking pipeline.
- "pizza" as completion of "p" gets reinforced.
- Over time, ranking adapts to user preferences.

**Interesting engineering details:**

- **Compression**: tries are compressed via **double-array** or **DAWG** (Directed Acyclic Word Graph) representation — 10× space saving over naive trees.
- **Rebuilds**: incremental merges rather than full rebuilds; old data overwritten as new query logs arrive.
- **Eventual consistency**: a new query might take seconds to appear in every server; acceptable for the UX.
- **Canary deploys**: changes to the autocomplete algorithm go through 0.1% traffic A/B tests.

**What your design can learn:**

1. **A small amount of ML goes a long way.** Pure popularity is a 2010 solution; personalization and real-time signals are 2020-standard.
2. **Caching is load-bearing.** 90%+ hit rates at the frontend cache; the trie is hit only for the long tail.
3. **Freshness matters.** News-worthy queries need minute-level updates, not hour-level.
4. **Safety is operational.** The blocklist is a continuous engineering concern, not a one-time config.

Autocomplete looks like a contained problem — a trie, a cache, and return top-K. The challenge is **staying relevant** in the face of an ever-shifting query distribution, personalization, and abuse. That's where Google invests.`,
      },
    ],
  },
  {
    slug: "youtube",
    title: "YouTube",
    subtitle: "Upload, transcode, and stream video at exabyte scale",
    district: "realworld",
    position: [-28, 4],
    height: 12.0,
    footprint: [4.0, 4.0],
    shape: "tower",
    teaser: "500 hours of video uploaded per minute.",
    floors: [
      {
        id: "requirements",
        label: "Requirements and scale",
        body: `**Functional:**
- **Upload**: user uploads video files up to many GB.
- **Transcode**: convert to multiple resolutions (240p–8K) and codecs.
- **Stream**: adaptive bitrate (ABR), global distribution, low latency.
- **Metadata**: title, description, comments, likes, subscriptions.
- **Search and recommendations**.
- **Copyright**: automated matching (Content ID).

**Non-functional:**
- **Ingest**: 500 hours uploaded/minute at YouTube scale.
- **Egress**: billions of views/day.
- **Storage**: exabytes accumulated.
- **Latency**: start playback < 500 ms; avoid rebuffering.
- **Quality**: video bitrate adapts to network conditions.

**Napkin math** at YouTube's scale:
- **Upload rate**: 500 hr/min × 3GB/hr average = **1.5 TB/min** = **~25 Gbps sustained** ingest.
- **Egress**: **~70 Tbps globally** (public stats — larger than most countries' internet backbones).
- **Storage growth**: 1.5 TB/min × 60 × 24 = **~2 PB/day** of new uploads.
- **Views**: 5B/day → **~60K QPS** for video starts alone.

**Non-goals:**
- Live broadcast is adjacent (slightly different pipeline — covered briefly).
- Full DRM and geo-licensing is its own subsystem.`,
      },
      {
        id: "upload",
        label: "Upload — resumable, chunked, distributed",
        body: `Uploads are **flaky** — mobile networks drop, browsers close, users pause. The system needs to tolerate everything except "file is actually lost".

**Protocol: tus.io (or proprietary equivalent).** Resumable upload over HTTPS.

\`\`\`
POST /upload → server returns upload_id
PUT /upload/{id}  with Content-Range: bytes 0-999999/1000000000
PUT /upload/{id}  with Content-Range: bytes 1000000-1999999/1000000000
...
\`\`\`

- Each chunk (typically 5-25 MB) is sent independently.
- **Resume**: client asks server which bytes are received; sends only the missing.
- **Dedup**: content-hash of the whole file — if already uploaded by another user, can be skipped (YouTube doesn't do this publicly, but S3-class upload does).

**Edge upload.** Clients upload to the **nearest ingest POP**. YouTube has global ingest endpoints. Avoids a TCP session across continents.

**Intermediate storage.** Raw upload lands in ingest-tier blob storage (like **Colossus** at Google). Durable, not fast.

**Queue the transcoding job.** Once the upload manifest is complete (all chunks received):
\`\`\`
publish_event("transcode_requested", video_id, upload_location)
\`\`\`

A transcoding orchestrator picks it up.

**Upload validation.**
- Content type sniff (real file type vs claimed).
- Virus scan (yes, really).
- Size quotas per user.
- NSFW / violence detection at upload (deep-learning filters).

**Latency to "uploaded and visible":**
- Small video (1 min, 720p): ~2-5 minutes end-to-end.
- Large video (1 hour, 4K): 15-60 minutes.
- Variable — depends on queue depth and transcoding load.`,
      },
      {
        id: "transcoding",
        label: "Transcoding pipeline",
        body: `Raw uploads are one file; **delivered videos are many**:
- Multiple **resolutions**: 144p, 240p, 360p, 480p, 720p, 1080p, 1440p, 4K, 8K.
- Multiple **codecs**: H.264 (universal compatibility), VP9 (Google's), AV1 (bandwidth-efficient), HEVC (Apple).
- Multiple **container formats** and **segmentations** for HLS and DASH.
- **Thumbnails** at various sizes.

One upload → **50-100 derived files**.

**The pipeline (simplified):**

\`\`\`
raw upload
    │
    ▼
[Scene detection / split] ── break video into scenes (or fixed ~10s chunks)
    │
    ▼
[Parallel transcode farm] ── GPUs process chunks in parallel
    │   ├── 144p/H.264
    │   ├── 360p/H.264
    │   ├── 720p/VP9
    │   ├── 1080p/AV1
    │   ...
    │
    ▼
[Stitch] ── reassemble chunks per output format
    │
    ▼
[Generate manifests] ── HLS (.m3u8), DASH (.mpd)
    │
    ▼
[Publish to CDN] ── push to edge caches
    │
    ▼
[Notify user: your video is ready]
\`\`\`

**Parallelism.** A 2-hour video split into 720 x 10-second chunks: transcoded in parallel on 100s of GPUs. End-to-end transcode ≈ **1-2× real-time** for the slowest codec (AV1). H.264 is ~0.5× real-time.

**Quality vs cost tradeoff.**
- **AV1**: 30-50% less bandwidth than VP9 at same quality, but 3-5× slower to encode.
- **VP9**: 20-30% less than H.264, 2× slower.
- **H.264**: the baseline; universal device support; cheapest encode.

YouTube transcodes to all three but prefers AV1 on supported clients — **bandwidth saved on egress beats compute spent on encode** at their scale.

**Encoding ladder.** For each resolution, pick a target bitrate based on content type (anime, live-action, screencast). Modern pipelines use **per-title encoding**: ML predicts optimal bitrate per unique video, saving 10-30% on bandwidth.`,
      },
      {
        id: "storage-tiers",
        label: "Storage — tiered by access frequency",
        body: `At exabyte scale, not all video gets served equally often. Most videos have < 100 views ever; a handful have billions. **Storage tiers** match cost to access pattern.

**Tier 1 — Hot (SSD + CDN).**
- Recent uploads, trending content, popular back catalog.
- **All segments cached at CDN edges globally.**
- Served at single-digit-ms TTFB.
- Cost: **~$0.10+/GB/month**.
- ~1-5% of total content.

**Tier 2 — Warm (HDD arrays).**
- Moderately-viewed back catalog.
- Accessible within seconds.
- Single-DC storage; CDN caches when demand appears.
- Cost: **~$0.02/GB/month**.
- ~20-40% of total content.

**Tier 3 — Cold (archive).**
- Old, rarely-viewed content.
- Accessed in minutes (restore from tape or object archive).
- Cost: **~$0.004/GB/month** or less.
- 50%+ of total content by volume (long tail of videos with < 10 views ever).

**Tiering policies.**
- Access predictor: **ML model forecasts views** for the next N days based on recent trend.
- Promote videos about to trend; demote cold videos automatically.
- Manual overrides for known events (movie trailer launches, sports seasons).

**Redundancy.**
- **Erasure coding** (Reed-Solomon): 12 + 4 shards means the video survives 4 simultaneous drive failures at ~30% storage overhead (vs 200% for triple replication).
- Multi-region replication for disaster recovery — for hot tier only.`,
      },
      {
        id: "delivery",
        label: "Delivery — adaptive bitrate streaming",
        body: `The video reaches the user via **adaptive bitrate streaming** — the player dynamically selects quality.

**HLS (Apple) and DASH (open standard).** Both split video into short **segments** (2-10 seconds). A **manifest** lists all available renditions.

Example HLS manifest:
\`\`\`
#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=1000000,RESOLUTION=640x360
360p.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720
720p.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080
1080p.m3u8
\`\`\`

Each rendition's manifest:
\`\`\`
#EXTINF:2.0
segment001.ts
#EXTINF:2.0
segment002.ts
...
\`\`\`

**Player logic:**
1. Fetch master manifest.
2. Start with a medium-quality rendition (or one based on initial bandwidth estimate).
3. For each segment, measure download time.
4. Adjust quality up/down for the next segment based on bandwidth.
5. Maintain a buffer (5-30 seconds) to absorb network jitter.

**Server's job:** serve the segments. That's it. Stateless HTTP GET requests.

**CDN caching.** Each segment is a distinct URL — perfect for HTTP caching. Viral videos hit near-100% cache hit rate at CDN.

**Latency breakdown for "start video":**
- DNS + TLS + first byte: 50-150 ms.
- Master manifest fetch: ~50 ms.
- First rendition manifest fetch: ~50 ms.
- First segment (2-4 sec of video) fetch: 100-300 ms.
- Decode start: ~100 ms.
- **Total to first frame: 300-600 ms**, typical goal.

**Preroll ads** add 5-15 seconds; a whole separate optimization problem.

**CMAF / chunked transfer.** Modern variant: segments are transmitted as chunks, so the player can start decoding before a full segment arrives. Reduces latency by 1-3 seconds for live streaming.`,
      },
      {
        id: "cdn",
        label: "CDN and Open Connect",
        body: `YouTube runs the **Google Global Cache** — edge servers deployed inside ISPs around the world. Not a public CDN, but a private one for Google services.

**ISP deployment.** ISPs install Google cache appliances in their networks for free; Google serves YouTube, ads, Maps, etc. locally. ISP saves on transit bandwidth; Google saves on egress.

Netflix has its own equivalent: **Open Connect**. Pattern is identical.

**Cache strategy.**
- **Push model**: Google pre-loads popular content to ISP caches during off-peak hours.
- **Pull model**: on user request, cache fetches from upstream; subsequent users at that ISP hit the cache.
- **Hybrid**: push for predicted popular, pull for the rest.

**Tiering within the CDN.**
\`\`\`
[user]
   │
[ISP cache] ── local to user, 10-50 TB per appliance
   │ miss
[Regional POP] ── tens of POPs per continent, hundreds of TB each
   │ miss
[Mega POP / datacenter] ── petabytes
\`\`\`

Hit rate at ISP cache for popular videos: **99%+**.

**Scaling hotness.** A video goes viral → predicted view velocity spikes → push to more ISPs proactively. Avoid the pattern where 10M users all miss the same cache and hit origin simultaneously.

**Geographic licensing.** Some content is region-locked. CDN enforces via request geo-IP; edge returns 451 Unavailable for Legal Reasons outside licensed regions.`,
      },
      {
        id: "recommendations",
        label: "Recommendations — the second-half of the product",
        body: `Half of YouTube watch time comes from recommended videos, not search. The recommender is a product in itself.

**Two-stage architecture:**

**1. Candidate generation.** From billions of videos, retrieve ~hundreds of candidates per user.

- **Two-tower neural network**: user tower (embedding of user's history + features) and video tower (embedding of video content + metadata). Dot product of embeddings gives a relevance score. Train on (user, video, watched?) pairs.
- Candidate index: approximate nearest neighbor (HNSW, FAISS) — fetch top-1000 videos per user in **milliseconds**.

**2. Ranking.** Full-scale DNN scores each candidate with hundreds of features.

- Watch probability, watch duration, like probability, "watch-time lift over baseline".
- Served by dedicated inference fleets (CPUs or TPUs) per user request.

**Latency budget end-to-end: 200-500 ms.**

**Feedback.**
- Watch events → training pipeline.
- Retraining: nightly (or more frequent for candidate generation).
- A/B test new ranker versions: 1% traffic, measure long-term engagement.

**Diversity constraints.**
- Don't show 10 videos from same channel in a row.
- Mix categories, freshness, authors.
- Post-ranking reordering handles this.

**Cold start.**
- New user: fallback to popularity + region + demo.
- New video: initial boost from creator's past performance + metadata matching.

**Noteworthy challenges:**
- **Filter bubbles**: the recommender converges on a narrow slice of content per user. Diversity and exploration needs explicit budget.
- **Clickbait loops**: optimizing short-term CTR pushes exaggerated thumbnails. Counter-metric: **re-visit rate** at 30 days.
- **Borderline content**: algorithmic amplification of borderline content is a social concern. YouTube has invested in "authoritative source" boosts for news-like content.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — YouTube's architecture and Content ID",
        body: `YouTube's public statements and papers reveal architecture details. Highlights:

**Scale (as of recent disclosures):**
- **~2B+ logged-in monthly users**.
- **Billions of hours watched daily**.
- **Hundreds of exabytes of total storage** (growing daily).
- Peak **global bandwidth > 100 Tbps**.

**Core infrastructure:**
- Built on **Google's infrastructure** — Spanner, Bigtable, Colossus (storage), Borg (orchestration).
- Video storage uses **erasure-coded layouts** in Colossus.
- Bigtable holds metadata: watch history, subscriptions, comment threads, analytics.
- Spanner for strongly-consistent data like subscriptions and monetization.

**Transcoding:**
- **Argos**: an internal Google video processing pipeline. VP9 and AV1 encoding at massive scale.
- Per-title encoding uses ML to choose bitrate ladder based on content type.
- Transcoding is **batched** and prioritized: popular creators' videos get faster transcode.

**Content ID.**

YouTube's **copyright matching system** is the most sophisticated in the world.

How it works:
1. Rightsholders upload **reference content** (the official file or recording).
2. YouTube computes **fingerprints**: acoustic hash of audio (Shazam-style), visual hash of video frames.
3. Reference fingerprints indexed in a searchable database.
4. **Every user upload** is fingerprinted.
5. Similarity search against reference index; matches surface **claims**.

Performance: Content ID fingerprints and matches against a library of hundreds of millions of reference files. Per-upload matching: seconds to minutes.

Actions per match (configurable by rightsholder):
- **Block** (removed from view or from specific regions).
- **Monetize** (ads on the user's video, revenue to rightsholder).
- **Track** (just log the usage).

Legal impact: Content ID has paid out **billions** to rightsholders and enabled user creativity that would otherwise be outright blocked.

**Key engineering challenges:**
- **Fingerprint collisions**: similar-but-unrelated content shouldn't match. Careful fingerprint design.
- **Manipulation resistance**: users pitch-shift, mirror, stretch, or add noise to evade. Fingerprints are robust to common manipulations.
- **Latency for creators**: creators want their video live within minutes; Content ID must finish quickly.
- **Dispute resolution**: legitimate fair use, parody, reaction content. UI and process for contesting claims.

**Ads integration.**

Pre-roll, mid-roll, overlay ads. Decoupled from video delivery:
- Player fetches video manifest from one service; ad manifest from another.
- Ad manifest lists available ad creatives + timing.
- Player stitches ads at client side.
- Ad impressions/clicks logged separately; monetization pipeline reconciles.

**Generalizable lessons:**

1. **Separate ingest, transcode, storage, delivery, and metadata**. Each scales differently; each is a team.

2. **Cold tier is crucial**. If 90% of your content is rarely viewed, serving it from hot storage is a 10× cost bloat. Tier aggressively.

3. **CDN strategy is existential**. At YouTube scale, off-the-shelf CDNs can't keep up. Building your own (Open Connect-style) is cheaper long term.

4. **Recommendations are the product**. The upload and streaming pipeline is table stakes; what keeps users is the recommender.

5. **Content ID-class integrity systems** are a multi-year engineering investment that pays for itself in licensing stability.

6. **Per-title encoding** and similar content-aware optimizations save bandwidth that dwarfs compute spend at scale.

Building a YouTube in 2025 is possible as an MVP: S3 + CloudFront + Lambda-based transcoding gets you to a few thousand users. Getting to 1B users requires reinventing most of this stack.`,
      },
    ],
  },
  {
    slug: "google-drive",
    title: "Google Drive",
    subtitle: "Cloud filesystem with sync, sharing, and collaboration",
    district: "realworld",
    position: [-24, 10],
    height: 8.0,
    footprint: [3.2, 3.2],
    shape: "tower",
    teaser: "Sync 10 GB across devices without losing a byte.",
    floors: [
      {
        id: "requirements",
        label: "Requirements",
        body: `**Functional:**
- **Upload / download**: files up to multiple GB.
- **Sync**: files automatically mirrored across user's devices.
- **Share**: per-file and per-folder ACLs, with links.
- **Version history**: undo, restore previous versions.
- **Collaboration**: real-time co-editing of Docs/Sheets/Slides.
- **Search**: find files by name, content, metadata.

**Non-functional:**
- **Durability**: **99.999999999%** (11 nines) — losing a file is unacceptable.
- **Latency**: sync within seconds of a change; UI responsive in <200 ms.
- **Scale**: billions of users, trillions of files, exabytes of content.
- **Multi-device**: phone, tablet, desktop, browser.

**Napkin math:**
- 1B users × 10 GB avg = **10 EB of storage**.
- Active write rate (across all users): ~100K file ops/sec sustained, peak 1M.
- Bandwidth: **~1 Tbps** egress for downloads globally.

**Non-goals for this chapter:**
- Deep dive into collaborative-editing CRDTs (that's a chapter on its own).
- Office suite features (Docs, Sheets rendering).`,
      },
      {
        id: "data-model",
        label: "Two-tier data model",
        body: `Drive separates **metadata** (names, folders, permissions) from **blob contents** (the actual bytes).

**Metadata:**
- Per-user filesystem tree: files, folders, ACLs, timestamps, version pointers.
- Stored in a **relational / Spanner-class DB**, sharded by user_id.
- Accessed on every list / navigate / open.

**Blob storage:**
- Raw file contents.
- Stored in an **object store** (like Colossus at Google, S3 in a public equivalent).
- Content-addressable: keyed by hash(contents), so identical files share bytes.

\`\`\`
metadata:
  file_id: 42
  owner: alice
  name: "report.docx"
  parent_folder: 17
  permissions: [alice:owner, bob:editor]
  current_version: v7
  version_history: [v1, v2, v3, ..., v7]
  content_hashes: {v7: "sha256:abc..."}

blobs (object store):
  sha256:abc...: <binary content>
\`\`\`

**Why content-addressable:**
- Identical files across users dedupe automatically.
- Version history is cheap — only new content costs space.
- Chunk-level dedup (see next floor) is a natural extension.

**ACL propagation.** When Alice shares a folder with Bob:
- Update folder metadata with Bob's permission.
- Don't walk every child file; evaluate permissions at access time by walking up the tree.
- Cache computed permissions per (user, path) pair.`,
      },
      {
        id: "chunking",
        label: "Chunking and delta sync",
        body: `A 10 GB video file: uploading it fully every time it changes is absurd. Drive uses **block-level deduplication + delta sync**.

**Chunking.** Files are split into **fixed-size chunks** (typically 4 MB).

\`\`\`
file.mp4 (1 GB) → [chunk_0, chunk_1, ..., chunk_255]
Each chunk hashed (SHA-256).
Server already has chunk_{hash} → skip upload.
\`\`\`

**Benefits:**
- **Resume**: upload only missing chunks.
- **Dedup**: duplicate files across users = shared chunks.
- **Bandwidth**: only new chunks on update.

**Content-defined chunking (rolling hash).** Fixed-size chunks are naive: insert 1 byte at the start of a file → every chunk shifts → no dedup. Content-defined chunking uses a **rolling hash** (rabin fingerprint) to find variable-size chunk boundaries based on content.

\`\`\`
as we slide a rolling hash window across the file:
    if hash(window) % 2^N == 0:   # e.g., N=22 for ~4 MB average
        cut here
\`\`\`

Now inserting bytes at the start shifts only the first chunk; subsequent chunks remain unchanged. Rsync algorithm uses this idea; so does Dropbox.

**Delta sync.** On file update:
1. Client computes new chunks.
2. Client sends the list of chunk hashes to the server.
3. Server says "I have A, B, C; send D".
4. Client uploads only D.
5. Server builds new version from (A, B, C, D).

**Efficiency.** A 1 KB edit in a 1 GB file typically results in 1 chunk upload (~4 MB). The edit cost is bounded by the chunk size, not the file size.`,
      },
      {
        id: "sync",
        label: "Sync engine",
        body: `The desktop client watches the local filesystem and syncs changes to the cloud and to other devices.

**Architecture:**

\`\`\`
[local FS]
  │ filesystem events (FSEvents, inotify)
  ▼
[local metadata DB] ── snapshot of local state
  │
  ▼
[sync engine] ─── diffs local vs cloud state
  │
  ▼
[network uploader] ─── streams chunks to server
  │
  ▼
[cloud metadata] ─── updates version pointers
  │
  ▼
[push to other devices] ─── notification channel
\`\`\`

**Push model for updates.** Each user has a long-lived **notification channel** (WebSocket or HTTP long poll) to the server. On any change, the server pushes a notification to all connected devices; they fetch the delta.

**Versioning and monotonic revisions.**
- Each file has a monotonically increasing **revision number**.
- Clients track their **last-known revision** per file.
- On notification, client fetches new revisions since its last-known.

\`\`\`
client: last_seen_rev = 42
notification: file_17 now at rev 43
client: fetch file_17 rev 43 metadata + any new chunks
client: last_seen_rev = 43
\`\`\`

**Offline edits.** Client stores changes locally; queues them. On reconnect:
- Send queued changes to server.
- Server applies; may detect conflicts.
- Server returns authoritative state; client reconciles.

**Sync loop debouncing.** Don't upload on every keystroke:
- Debounce: wait 1-2 seconds of inactivity before uploading.
- Aggregate: upload multiple file changes together.

**Network handling.**
- Exponential backoff on upload failures.
- Resume interrupted uploads (chunk-level).
- Detect network type (WiFi / cellular); pause uploads on metered connections per user setting.`,
      },
      {
        id: "conflicts",
        label: "Conflicts and resolution",
        body: `Two people edit the same file offline; both come online. How is the conflict resolved?

**Three strategies:**

**1. Last-write-wins (LWW).**
- Simpler: whichever reaches the server last, wins.
- **Quietly dangerous** — Alice's 30-minute edit gets overwritten by Bob's 3-character edit that was committed 5 seconds later.
- Only safe for files where losing one version is acceptable.

**2. Keep both (divergent copies).**
- Traditional approach: create \`file (Alice's conflicted copy).docx\`.
- Ugly but safe. Users see both versions and manually merge.
- Dropbox's default.

**3. Operational Transform (OT) or CRDT.**
- For rich-text docs (Google Docs), reconcile at the **operation level**, not the file level.
- Every user's edit is an operation (insert "hello" at position 42).
- Server (or peers) transforms operations so they compose correctly regardless of arrival order.
- Result: both users' edits survive; the document converges.

**Operational Transform** (the classic):
- Each user's client sends operations.
- Server serializes operations and re-applies transforms to conflicting ones.
- Google Docs used OT historically.

**CRDTs (Conflict-free Replicated Data Types):**
- Operations are commutative / associative / idempotent by construction.
- No transform needed — any order converges to the same state.
- Text CRDTs: Yjs, Automerge, Y-CRDT.
- Modern Figma, Notion use CRDTs.

**Trade-offs.**
- **OT**: more compact per op, centralized server, decades of production experience.
- **CRDT**: decentralized, peer-to-peer capable, larger op metadata, newer but growing adoption.

**For Drive's binary files** (images, videos): "keep both" is the practical strategy. No meaningful merge semantics for binary files.

**For collaborative Docs**: CRDT/OT. Separate chapter, really.`,
      },
      {
        id: "sharing",
        label: "Sharing, permissions, and ACLs",
        body: `Permissions are hierarchical: folder grants propagate to children unless overridden.

**Permission model:**
- **Owner**: created the file; can delete, change permissions, transfer ownership.
- **Editor**: can modify content and metadata (but not ownership).
- **Commenter**: can add comments; not modify content.
- **Viewer**: read-only.

**Link sharing:** "anyone with this link can view / edit". Generates a **signed token** embedded in the URL; server verifies the token on access.

**ACL storage.**
- Per-file ACL is small (tens of users).
- **For folders**, ACLs apply to all contained files — don't duplicate, inherit.
- At access time, walk from file → parent folder → parent's parent → … → root, collecting the effective permissions.

**Effective permission cache.** Walking the tree per request is expensive. Cache \`(user, file)\` → permission in Redis. Invalidate when any ancestor's ACL changes.

**Invalidation cascade.** User changes ACL on folder F:
1. Update folder F's ACL record.
2. Publish invalidation message for "all files under F".
3. Cache for every file under F drops.
4. Next access re-walks and re-caches.

**"Anyone in the domain"** and **"anyone with the link"** are common share settings. Implementation: synthetic user IDs representing these groups.

**Audit log.**
- Every access and every ACL change is logged.
- Immutable append-only log (e.g., BigTable with TTL = years).
- Answers "who accessed this file?" and "who had access when?" — compliance requirements for enterprise customers.

**Expiring shares.** Link with \`expires_at=T\` → signed token includes T; server rejects after.`,
      },
      {
        id: "search",
        label: "Search",
        body: `Drive search: "find files containing 'quarterly report'" across billions of files.

**Index what:**
- **Metadata**: filename, folder, owner, created/modified date.
- **Content**: extracted text from docs, OCR from images, transcripts from audio/video.
- **Activity**: files user has opened or shared.

**Indexing pipeline.**

\`\`\`
file uploaded
  │
  ▼
[Content extractor] ── OCR, transcription, doc parsing
  │
  ▼
[Indexer] ── per-user inverted index (word → file_id list)
  │
  ▼
[Search-serving] ── returns relevant files on query
\`\`\`

**Per-user indexing.** User A's index is separate from user B's. Prevents cross-user leaks. Sharded per-user.

**Index storage:**
- Per-user inverted index kept in an indexing service.
- Full-text + ACL-aware: search only returns files the searching user can access.
- At a billion users × thousands of files per user = trillion-level index. Distributed index, sharded by user.

**Query latency budget: < 300 ms.** Smaller than web search because index is per-user (bounded size).

**Ranking:**
- Text relevance (TF-IDF / BM25).
- Recency (recent files ranked higher).
- Activity (files user engaged with recently).
- Collaboration (files shared with the searcher by important collaborators).

**Privacy.** Indexing extracts and stores content — same security requirements as the files themselves. Deletion: when a user deletes a file, the index entry must also be removed (eventually).`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Dropbox's Magic Pocket migration",
        body: `Dropbox had a famous infrastructure decision: **move from AWS S3 to their own storage system, called Magic Pocket**. Public engineering posts detail why and how.

**Why leave S3:**
- **Cost**: S3's egress prices were a huge line item. Beyond a certain scale, on-prem storage is cheaper per GB/month.
- **Performance**: custom storage tuned for Dropbox's access patterns (block dedup, version sweeps).
- **Control**: specific durability and efficiency guarantees not available from S3.

**What Magic Pocket is:**
- Custom object store running in Dropbox datacenters.
- **Exabyte scale** (as of the migration completion).
- Uses **erasure coding** (Reed-Solomon) for durability — they chose 12+2 RS (14 shards; tolerate any 2 failures).
- Rack-aware placement — no two shards on same rack.
- Moveable across regions for disaster recovery.

**The migration:**
- Took 2+ years.
- Built a new system in parallel; data flowed into both S3 and MP.
- Gradually shifted read traffic; then writes.
- S3 kept as read-only backup during the transition.
- Validated billions of files byte-for-byte.

**Technical challenges:**
- **Correctness at scale.** A 1-in-10^9 bug affects millions of files. Dropbox ran **continuous shadow comparisons** between S3 and MP.
- **Hash verification.** Every write computes hash; every read checks hash.
- **Drive failures.** At multi-EB scale, drives fail daily. Automation detects, rebuilds, swaps drives.
- **Reed-Solomon math.** Recovering a file with 2 missing shards requires decoding across the remaining 12. CPU cost bounded; engineering carefully.

**Trade-offs they accepted:**
- **Engineering overhead**: hundreds of engineers working on storage vs 0 when using S3.
- **Geographic footprint**: running their own colos in many regions vs S3's global footprint.
- **Durability math**: 11-nines target requires careful redundancy; same target as S3 but self-achieved.

**Lessons generalizable:**

1. **Cloud pricing at scale changes the build/buy decision.** "Use S3" is a great early choice and a bad long-term one if you're bigger than a few PB.

2. **Abstractions buy you optionality.** Dropbox's storage engine was already a layer above S3; swapping S3 for MP was an implementation detail, not a product change.

3. **Migrations are multi-year.** Plan for redundant systems during transition; run byte-for-byte validation.

4. **Dedup + versioning + hash-verified content** is the architecture of any serious file storage.

5. **Erasure coding beats replication at cold storage scale.** 30% overhead vs 200% for triple replication. At EB scale, that's billions of dollars of hardware.

**For your own design:**

- **For < 1 PB**: use S3 / GCS / Azure Blob. Don't build a storage system.
- **For 1 PB – 100 PB**: stay on cloud storage; consider cross-region replication carefully.
- **For > 100 PB**: evaluate building. Cost model, team, years of runway.

Storage systems are a rabbit hole; Dropbox built their own because the economics demanded it. Most of us should gratefully use S3 and move on.`,
      },
    ],
  },
  {
    slug: "payment-systems",
    title: "Payment Systems",
    subtitle: "Idempotency, consistency, reconciliation, and not losing money",
    district: "realworld",
    position: [-32, -6],
    height: 10.5,
    footprint: [3.6, 3.6],
    shape: "tower",
    teaser: "Idempotency is not optional here.",
    floors: [
      {
        id: "requirements",
        label: "Requirements — the stakes",
        body: `Payment systems are the single context where "eventually consistent" is not acceptable for the core flow.

**Functional:**
- **Authorization**: reserve funds on a customer's card / account.
- **Capture**: transfer reserved funds to the merchant.
- **Refund**: reverse a capture.
- **Chargeback / dispute**: handle claims from the customer.
- **Reconciliation**: every dollar the bank reports matches every dollar you recorded.

**Non-functional:**
- **Zero loss.** Not even a rounding error. Ever.
- **Idempotency.** Same request twice = same effect as once.
- **Availability**: 99.99%+. Payment failures cost real money.
- **Auditability**: every state change logged, immutable, queryable by regulators.
- **Compliance**: PCI-DSS, local regs (PSD2 in EU, open banking).

**Scale** at a mid-tier payment processor:
- 100M transactions/day.
- Peak QPS ~5K, sustained ~1.2K.
- Each transaction touches 3-10 external systems (card networks, bank APIs, fraud models).
- End-to-end p99 latency: **< 2 seconds** (user-facing checkout).

**Non-goals (for this chapter):**
- Cryptocurrency payments (similar principles, different tech).
- Full banking (money movement between non-card accounts; regulated differently).`,
      },
      {
        id: "idempotency",
        label: "Idempotency — the foundational property",
        body: `Every payment API call must be **idempotent**. A retry must never double-charge.

**Implementation: client-generated idempotency keys.**

\`\`\`
POST /charges
Idempotency-Key: 1f8a2c3d-...  (client-generated UUID per intent)
{
  "amount": 1000,
  "currency": "usd",
  "source": "card_token_xyz"
}
\`\`\`

**Server logic:**

\`\`\`python
def charge(key, request):
    with db.transaction():
        existing = db.find_idempotency(key)
        if existing:
            return existing.response   # replay recorded result
        # Acquire lock on key
        db.insert_idempotency(key, status="in_progress")

    result = actually_process_charge(request)

    with db.transaction():
        db.update_idempotency(key, status="completed", response=result)
    return result
\`\`\`

**Critical properties:**
- **Idempotency records are persistent** — table in DB, not cache. Cache loss can't cause double-charges.
- **TTL** on the record: 24-72 hours typical. After that, the key is considered expired.
- **Distinct from the transaction ID**: the idempotency key is the client's dedupe; the transaction ID is the payment record.

**Client responsibility.** The client **must generate a stable key** and reuse it on retry. If the client generates a new key per retry, it bypasses idempotency and double-charges.

**Cross-service propagation.** When your payment service calls a downstream (e.g., card network), you **propagate your key** (or generate a deterministic downstream key). Otherwise the downstream sees retries as distinct charges.

**Edge case: in-progress on retry.**
- Client retries because it got a timeout on the first attempt.
- Server sees idempotency key with status "in_progress".
- Options: (a) block and wait; (b) return 409 with Retry-After.
- Usually (b): the client retries after the processing completes.

The Stripe API docs on idempotency are the canonical reference; worth reading directly.`,
      },
      {
        id: "double-entry",
        label: "Double-entry ledger",
        body: `Payments money flow is recorded as a **double-entry ledger**. Every transaction is a pair of credit and debit entries that balance.

\`\`\`
Transaction: User pays merchant $100

Ledger entries:
  +$100 to merchant's balance account
  -$100 from user's credit card (via processor)

Double-check: sum of all entries = 0 always.
\`\`\`

**Schema:**

\`\`\`sql
CREATE TABLE ledger_entries (
    id              bigint PRIMARY KEY,
    transaction_id  bigint NOT NULL,
    account_id      bigint NOT NULL,
    amount          bigint NOT NULL,    -- signed; cents, not dollars
    currency        char(3) NOT NULL,
    created_at      timestamptz NOT NULL,
    -- ...
    CHECK (amount != 0)
);

CREATE INDEX ON ledger_entries (transaction_id);
CREATE INDEX ON ledger_entries (account_id, created_at);
\`\`\`

**Invariants:**
- Per transaction: sum of entries = 0. Enforced at insert time.
- Per account: balance = sum of all entries for that account over time.
- **Append-only**: entries are never updated or deleted. Mistakes are corrected by reversing entries ("contra" entries).

**Why double-entry:**
- Accounting-grade correctness — a ledger that doesn't balance is broken.
- Reversibility: reverse a transaction by inserting contra entries; the original audit trail is preserved.
- Reconciliation: daily checks that the ledger matches external systems (bank statements, card networks).

**Balance computation.**
- **Materialized balance**: \`SELECT SUM(amount) FROM ledger_entries WHERE account_id = X\` — slow for high-volume accounts.
- **Snapshot + delta**: store \`balance_at(T)\` for each account; sum recent entries since T.
- **Running balance**: update a \`balances\` table atomically with each insert. Common in production; requires transactional coupling.

**Money math.** Never use floats. Use **integer cents** (or millis for currencies requiring more precision). Rounding errors in financial systems are unacceptable.`,
      },
      {
        id: "consistency",
        label: "Consistency and the outbox",
        body: `A charge involves multiple systems: your DB, your event bus, the card network. Keeping them consistent is subtle.

**The naive flow (wrong):**

\`\`\`
1. INSERT into ledger (debit user, credit merchant)
2. POST to card network
3. Publish event "charge_succeeded" to Kafka
\`\`\`

Failure modes:
- Step 2 fails after step 1 → ledger says charged, card network doesn't know → you lose money.
- Step 3 fails after steps 1+2 → downstream never learns → delivery not fulfilled.
- Crash between any two → inconsistent.

**The correct flow uses an outbox + orchestration:**

\`\`\`
1. Begin DB transaction
2. INSERT into ledger (pending state)
3. INSERT into outbox ("send_to_network" task)
4. Commit

5. Separate worker tails outbox:
   - Read task
   - Call card network (with idempotency key)
   - On success: update ledger state to "authorized"; insert outbox entry "event_charge_succeeded"
   - On failure: retry; dead-letter after N

6. Publisher tails outbox; delivers events to Kafka; marks delivered
\`\`\`

**Properties:**
- Ledger + outbox + task state all in one DB transaction — atomic.
- Retries are safe (idempotency key propagation).
- Recovery after crash: outbox tasks resume from persistent state.
- External systems are eventually synced.

**State machine for a payment:**

\`\`\`
created → authorized → captured → succeeded
              ↓              ↓
           canceled       refunded
\`\`\`

Every transition is:
1. Validate current state.
2. Update DB (new state + event in outbox).
3. Eventually, publish event.

**Deadlock avoidance.** Concurrent operations on the same account can deadlock. Serialize with **account-level locks** (Postgres advisory locks, e.g., \`SELECT pg_advisory_xact_lock(account_id)\`). Prevents double-authorization.`,
      },
      {
        id: "external-systems",
        label: "Integrating with card networks and banks",
        body: `Payments depend on **external systems** with wildly varying reliability, latency, and semantics.

**Card networks** (Visa, Mastercard):
- Protocol: ISO 8583 over TCP, or modern REST wrappers.
- Latency: 500 ms - 3 seconds typical.
- Availability: high but not infinite. Downtime 1-2 times per year.
- **Timeouts are NOT failures** — the network may have processed the transaction but not sent back a response. Use **reversal requests** to clear uncertain state.

**Acquiring banks**: your bank that moves money to merchants.
- Daily settlement file (CSV or XML) — you reconcile every transaction.
- Disputes and chargebacks flow here; each requires operational handling.

**Issuing banks**: the cardholder's bank.
- Authorize / capture / reverse messages via card networks.
- Invisible to you in most flows.

**Key practices:**

**1. Always include idempotency keys in downstream requests.** The card network has its own idempotency support; use it.

**2. Timeouts → uncertainty, not failure.**

\`\`\`python
try:
    result = card_network.authorize(request, timeout=30)
except Timeout:
    # DON'T fail the transaction. Mark as "uncertain".
    mark_transaction_uncertain(transaction_id)
    enqueue_reversal_check(transaction_id)
\`\`\`

A reversal check inspects the network's records for the idempotency key; if authorized, reverse; if not, clear.

**3. Rate limiting.** Card networks have per-merchant rate limits. Shape your traffic.

**4. Retries.** Only retry on **explicit transient errors**. Don't retry on declines (cardholder insufficient funds, stolen card).

**5. Store raw request/response.** For audit and debugging. PCI-compliant redaction: never store PAN (card number) in full; store last 4 + expiry + tokenized reference.

**Latency budget:**

\`\`\`
Total user-visible checkout: 2000 ms
  DNS + TLS + edge routing:        200 ms
  Auth + fraud model:              500 ms
  Ledger + outbox write:           100 ms
  Card network authorize:         1000 ms  ← dominant
  Response back:                   200 ms
\`\`\`

The card network is the slow dependency; everything else is tight.`,
      },
      {
        id: "fraud",
        label: "Fraud and chargebacks",
        body: `**Fraud** is an intrinsic cost of payments. Modern systems have ML-based fraud models running in real time.

**Real-time fraud model:**
- Features: transaction amount, merchant, location, device fingerprint, velocity (transactions in last N minutes), historical patterns, card BIN, issuer country.
- Served per transaction in < 200 ms.
- Outputs: risk score (0-100); action (allow, challenge, decline).

**3-D Secure / Verified by Visa.** For high-risk transactions, redirect to the issuing bank for additional authentication. Adds latency; reduces fraud; required in EU (PSD2).

**Chargebacks.** Customer disputes a charge with their bank. Bank reverses the charge and asks the merchant for proof.

Flow:
1. Customer files dispute.
2. Card network sends chargeback notification.
3. Merchant has ~20-45 days to respond with evidence.
4. Network arbitrates; if merchant loses, funds and a fee (~$15-30) are deducted.
5. Merchant can appeal ("pre-arbitration", "arbitration") at increasing cost.

**Chargeback types:**
- **Fraud**: "someone stole my card" (cardholder's bank sides with cardholder almost always).
- **Disputes**: "didn't receive the item", "not as described" (merchant has a chance).
- **Authorization**: "didn't authorize" (common scam — customer authorized, then disputes).

**Chargeback-handling infrastructure:**
- **Evidence submission**: proof of delivery, signed agreements, IP logs, device fingerprints.
- **Automated evidence upload** to the card network's portal or API.
- **Analytics**: chargeback rate per merchant / per BIN / per country. Alerts when rate exceeds threshold (card networks fine you at > 1% chargeback rate).
- **Prevention**: proactively refund borderline transactions to avoid chargeback fees.

**Friction vs conversion.** Every extra check reduces fraud AND loses legitimate customers. The optimization is a **curve** — best implementations apply friction only to high-risk transactions.`,
      },
      {
        id: "reconciliation",
        label: "Reconciliation",
        body: `Every day, you must prove to yourself that **your ledger matches the outside world**.

**Daily reconciliation:**
1. Card networks and banks send **settlement files** with transactions they processed.
2. Compare against your ledger.
3. Any mismatch → investigate.

**Types of mismatch:**
- Your ledger has X, bank doesn't → maybe your transaction failed at the network and you missed the timeout handling.
- Bank has Y, your ledger doesn't → the bank processed something you don't know about (rare, but happens).
- Amounts differ → usually rounding or currency conversion discrepancies.

**Tolerances.** Some mismatches are acceptable (e.g., currency conversion precision ≤ 1 cent). Hard mismatches (missing transaction) are incident-level.

**Automated reconciliation pipeline:**

\`\`\`
daily at 4 AM:
  download settlement files from each bank / network
  parse and normalize
  compare against ledger (JOIN)
  emit report: matched, missing_in_ledger, missing_in_bank, amount_mismatch

  auto-resolve simple cases (retry timeouts → now succeeded, fix state)
  flag human review for hard cases
\`\`\`

**Month-end and regulatory:**
- Monthly P&L reconciliation.
- Tax remittance (sales tax, VAT) calculations.
- Regulatory reports (FinCEN, OFAC screening, sanctioned-person list).

**Reconciliation infrastructure should be:**
- Isolated from the hot path (separate reporting cluster).
- Able to query years of historical ledger.
- ACL-restricted (reconciliation data reveals customer financials).

**Without reconciliation, you don't know if your system is correct.** A silent ledger bug that loses 0.01% of transactions → 1 in 10K — costs $100K per $1B processed. Reconciliation is the only way to catch this.`,
      },
      {
        id: "compliance",
        label: "Compliance — PCI, KYC, sanctions",
        body: `Payment systems are heavily regulated. Key compliance frameworks:

**PCI-DSS (Payment Card Industry Data Security Standard).**
- Governs storage and transmission of card data.
- **Never store full card number in plaintext.** Use **tokenization**: replace card number with a token; token → card mapping stored in a separate vaulted system (often a third-party provider).
- Network segmentation: card data environment (CDE) is isolated from general systems.
- Annual auditing required.

**KYC (Know Your Customer).**
- Required for most financial services.
- Collect identifying info (name, address, SSN/TIN/passport) at onboarding.
- Verify against government and third-party databases.
- Screen against sanctions lists (OFAC, UN, EU).
- Retain for years.

**AML (Anti-Money Laundering).**
- Monitor transaction patterns for suspicious activity.
- File Suspicious Activity Reports (SARs) for flagged patterns.
- Currency Transaction Reports (CTRs) for large cash-like movements.
- Minimum 7-year record retention.

**Regional regulations:**
- **PSD2 (EU)**: strong customer authentication (SCA), open banking APIs.
- **GDPR (EU)**: right to access, correct, delete. Intersects with AML (conflicts; need legal team).
- **CCPA (California)**: similar to GDPR for California residents.
- **Open Banking (UK)**: bank must expose API for account data with customer consent.

**The compliance cost is enormous** for payment systems. It's often 30-50% of engineering effort. A payment startup spends months building the actual processor and years on compliance.

**Practical architecture for compliance:**
- **Immutable audit log** — every state change, append-only, stored for 7+ years.
- **Data classification** — each field tagged (PII, PCI, public); access-controlled accordingly.
- **Encryption at rest and in transit** — mandatory; rotating keys.
- **Access logs** — every query that touches customer data is logged.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Stripe's architecture (and lessons)",
        body: `Stripe's engineering blog has unusually detailed public content. Distilling key architectural ideas:

**Code-first culture.**
- Every API change is backward-compatible by default. Versioning via header (\`Stripe-Version: 2023-10-16\`).
- Old API versions supported indefinitely with request-time translation. This is expensive but product-defining — customers can integrate and never worry about API breaks.

**The ledger.**
- Every money-movement goes through a ledger service.
- Append-only events, strictly ordered per account.
- Events replayable for reconciliation and derived systems.

**Idempotency end-to-end.**
- Every write API accepts idempotency keys.
- Keys propagate to downstream services (card networks, banks).
- Retry safety at every layer.

**Rate limiting (discussed in Caching District).**
- Multi-dimensional: QPS, concurrency, cost, criticality.
- Fleet-wide load shedding: under load, low-priority endpoints fail first; charge-creation and authorization are protected.

**The "internal API"-first approach.**
- Every feature exposed as an API, internally first, before turning it on for external customers.
- Same machinery for internal dashboards and external integrations.
- Easier security posture: internal tools use the same auth / audit / rate-limit as external.

**Operational excellence:**
- **Blameless post-mortems** for every SEV1.
- Detailed runbooks for oncall; alerts always include a runbook link.
- Dashboards show per-endpoint latency, error rate, saturation.
- Continuous **dependency graph** of services; automated impact analysis when a service degrades.

**Reconciliation as a platform feature.**
- Automated matching of transactions against card-network settlement files.
- Daily dashboard of mismatches; engineering SLOs for resolution time.
- Reconciliation backed by the same ledger the live system writes to.

**Fraud and radar.**
- **Radar**: Stripe's ML-based fraud detection. Trains on the entire aggregate of Stripe's transaction data.
- Per-merchant fine-tuning — a niche merchant's "normal" differs from a mass-market one's.
- Clear **override** interface for merchants to whitelist/blacklist transactions.

**Scale numbers** (public estimates):
- **$1+ trillion** in annual processed volume.
- Hundreds of millions of transactions / day.
- Operations across 40+ countries.
- API availability consistently 99.99%+.

**Generalizable lessons for any payment system design:**

1. **Idempotency is foundational.** Every write endpoint must be idempotent, and the keys must propagate through the stack.

2. **Double-entry ledger is non-negotiable.** Balance is derived; invariants are checked continuously.

3. **Outbox pattern** is how you cross service boundaries without losing consistency.

4. **Reconciliation is how you find bugs.** Daily automated reconciliation against external sources catches issues that unit tests won't.

5. **Backward compatibility is a product decision.** Breaking APIs drives customer churn; maintaining old versions costs engineering effort but builds trust.

6. **Compliance is architecture.** PCI, KYC, AML shape your data model and service boundaries. Don't retrofit.

7. **Invest in observability and on-call discipline.** A payment system that goes down costs real money per second. Alert hygiene and runbooks are production-critical.

**Anti-patterns to avoid:**

- **Floats for money.** Always integer.
- **Skipping the outbox.** Direct cross-service calls will eventually desynchronize.
- **Caching the ledger.** Balance is a derived query; cache aggressively if you must, but never let the cache be source-of-truth.
- **Silent retries.** Every retry should be idempotent and auditable.
- **Underestimating chargebacks.** They're not an edge case; they're 0.3-1% of transactions in most businesses.

Payment systems are deceptively close to other data systems: the same primitives (ledger = append-only log, outbox = CDC, reconciliation = comparison). The difference is **zero tolerance for correctness bugs**. Every principle in the other 23 chapters of this city applies here — but under the constraint that a single missed update costs real money and real customers.`,
      },
    ],
  },
];
