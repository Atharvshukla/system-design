import type { DistrictId } from "./types";

export interface RoadmapStage {
  index: number;
  districtId: DistrictId;
  title: string;
  subtitle: string;
  /** Why this stage matters — written for a junior developer. */
  why: string;
  /** A one-liner telling the user *how* to approach this stage. */
  howTo: string;
  /** Ordered chapter slugs for this stage. */
  chapters: { slug: string; note: string }[];
  /** Rough reading time in minutes. */
  minutes: number;
}

export const roadmap: RoadmapStage[] = [
  {
    index: 1,
    districtId: "fundamentals",
    title: "Learn to think like a systems designer",
    subtitle: "Fundamentals Plaza — the center of the city",
    why: "Before you can design anything, you need the mental models every other chapter assumes: how to scope a problem, estimate traffic with napkin math, evolve a single server into a fleet, and reason about consistency during failures. Skip this and every later chapter feels like memorization.",
    howTo: "Walk every floor, in order. The first three chapters teach the craft; CAP/PACELC teaches the vocabulary used across the rest of the city.",
    chapters: [
      { slug: "interview-framework", note: "The 5-step ritual every senior engineer uses." },
      { slug: "back-of-envelope", note: "Numbers you'll reach for on every design." },
      { slug: "scale-zero-to-millions", note: "How an app grows from one box to a global fleet." },
      { slug: "cap-pacelc", note: "The theorem everyone mis-quotes." },
    ],
    minutes: 45,
  },
  {
    index: 2,
    districtId: "scalability",
    title: "Unlock the scaling primitives",
    subtitle: "Scalability Heights",
    why: "Once you know the shape of a web system, these are the three tricks that take it from thousands of users to billions: distributing work across machines without shuffling state, generating unique identifiers without coordination, and routing requests under load.",
    howTo: "Consistent Hashing first — it's the idea that unlocks the next two. Unique IDs and Load Balancers both ride on top of it.",
    chapters: [
      { slug: "consistent-hashing", note: "The ring, virtual nodes, Maglev." },
      { slug: "unique-id-generator", note: "Snowflake and the tyranny of the clock." },
      { slug: "load-balancers", note: "L4 vs L7 and the algorithms that matter." },
    ],
    minutes: 35,
  },
  {
    index: 3,
    districtId: "databases",
    title: "Master the data layer",
    subtitle: "Storage District",
    why: "Every system is, at its heart, a database choice. Key-Value stores teach you how distributed storage actually works; indexing teaches you why your queries are slow; transactions teach you the hardest correctness problem in distributed systems.",
    howTo: "Read Key-Value Store first — it introduces partitioning, replication, and quorums you'll reuse everywhere. Then indexing for performance intuition, then distributed transactions for the edge cases.",
    chapters: [
      { slug: "key-value-store", note: "Dynamo, quorums, LSM-trees. The reference chapter." },
      { slug: "database-indexing", note: "Why EXPLAIN lies, and how to read it anyway." },
      { slug: "distributed-transactions", note: "2PC, Sagas, and why atomicity isn't free." },
    ],
    minutes: 40,
  },
  {
    index: 4,
    districtId: "caching",
    title: "Protect the system from itself",
    subtitle: "Flow Control Quarter",
    why: "Raw capacity isn't enough — you need layers that absorb bursts, limit damage from bad actors, and push bytes closer to users. This is the operational layer: rate limiting, caching, and CDNs.",
    howTo: "Rate Limiter shows you how to say no. Caching Strategies shows you how to say yes fast. CDN shows you how to say yes fast everywhere on the planet.",
    chapters: [
      { slug: "rate-limiter", note: "Token buckets, sliding windows, distributed limits." },
      { slug: "caching-strategies", note: "Write-through, invalidation, thundering herd." },
      { slug: "cdn", note: "Edge delivery and the physics of global latency." },
    ],
    minutes: 35,
  },
  {
    index: 5,
    districtId: "messaging",
    title: "Connect services without coupling them",
    subtitle: "Signals Ward",
    why: "Above a handful of services, direct HTTP calls become a tangle of failures. Queues and streams are how large systems stay loosely coupled: producers emit events, consumers react, nothing blocks. Notifications and chat are the two canonical real-time products built on this substrate.",
    howTo: "Learn Message Queues before anything else here — it's the substrate. Then Stream Processing for analytics. Notification and Chat are the product applications; read them last.",
    chapters: [
      { slug: "message-queues", note: "Kafka, RabbitMQ, and delivery semantics." },
      { slug: "stream-processing", note: "Flink, windowing, event time vs processing time." },
      { slug: "notification-system", note: "Fan-out, preferences, delivery receipts." },
      { slug: "chat-system", note: "WebSockets, presence, group chat at scale." },
    ],
    minutes: 50,
  },
  {
    index: 6,
    districtId: "realworld",
    title: "Design whole products, end to end",
    subtitle: "Skyline Avenue — the graduation",
    why: "Every chapter here combines everything from the previous stages. URL Shortener is a warmup. News Feed and YouTube are the iconic distributed systems. Payment Systems is the capstone — the place where every other principle you've learned stops being optional.",
    howTo: "Start with URL Shortener to warm up. Climb through Web Crawler, Search Autocomplete, News Feed for increasing complexity. YouTube and Google Drive teach you how hyperscalers actually work. Payment Systems is the final exam.",
    chapters: [
      { slug: "url-shortener", note: "The classic — 7 chars, 3.5 trillion URLs." },
      { slug: "web-crawler", note: "BFS the web without being blocked." },
      { slug: "search-autocomplete", note: "The suggestions behind the search box." },
      { slug: "news-feed", note: "Fan-out, ranking, and the celebrity problem." },
      { slug: "youtube", note: "Upload, transcode, stream at exabyte scale." },
      { slug: "google-drive", note: "Sync, dedup, and multi-device correctness." },
      { slug: "payment-systems", note: "The capstone. Where correctness is law." },
    ],
    minutes: 90,
  },
];

export const totalMinutes = roadmap.reduce((a, s) => a + s.minutes, 0);
