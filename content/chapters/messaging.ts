import type { Chapter } from "../types";

export const messaging: Chapter[] = [
  {
    slug: "message-queues",
    title: "Message Queues",
    subtitle: "Kafka, RabbitMQ, SQS, and the physics of decoupled systems",
    district: "messaging",
    position: [-16, 24],
    height: 8.0,
    footprint: [3.2, 3.2],
    shape: "tower",
    teaser: "Queues are the connective tissue of every system > 1 service.",
    floors: [
      {
        id: "why-queues",
        label: "Why queues exist",
        body: `A queue sits between a **producer** (writes) and a **consumer** (reads), decoupling them in **time, rate, and failure**.

- **Time**: producer and consumer don't have to be up at the same moment.
- **Rate**: producer can spike without overwhelming a slower consumer.
- **Failure**: a consumer crash doesn't drop messages; they sit in the queue until retried.

**Four canonical use cases:**

1. **Async work offload.** User posts a photo → enqueue "resize thumbnails"; return 200 OK immediately. Work happens in background.
2. **Fan-out.** One event, many consumers. User places an order → consumers: inventory, email, analytics, fraud.
3. **Cross-service integration.** Service A emits events; service B reacts. No direct HTTP coupling.
4. **Load smoothing / backpressure.** Bursty producers, steady consumers. Queue absorbs the spike.

**The three semantic axes** every queue lives on:
- **Delivery**: at-most-once / at-least-once / exactly-once.
- **Ordering**: none / per-partition / global.
- **Model**: queue (competing consumers) / pub-sub (broadcast) / log (persistent stream).

No single queue does all three perfectly. Choice is workload-driven.`,
      },
      {
        id: "families",
        label: "The three broker families",
        body: `**Family 1 — Classic queue brokers.** RabbitMQ, ActiveMQ, AWS SQS, Azure Service Bus.

- Model: point-to-point. Once a consumer ack's, the message is gone.
- Ordering: usually none (or weak per-queue).
- Throughput: ~10K–100K msg/sec per broker.
- Features: priority queues, dead-letter queues, TTL, flexible routing (AMQP exchanges).
- Use for: work queues, task dispatch, moderate-throughput pub/sub.

**Family 2 — Log-based (commit-log) brokers.** Kafka, Pulsar, Kinesis, Redpanda.

- Model: **durable log**; consumers track their own offset.
- Ordering: **per-partition** global.
- Throughput: ~500K–10M msg/sec per broker.
- Features: replay, multiple consumers of the same topic, infinite retention.
- Use for: event streams, analytics pipelines, CDC, log aggregation.

**Family 3 — Lightweight in-memory brokers.** Redis Streams, NATS, NATS JetStream.

- Model: hybrid — pub/sub with optional durability.
- Ordering: per-stream.
- Throughput: ~100K–1M msg/sec, very low latency (sub-ms).
- Features: simple, low ops burden.
- Use for: microservice messaging, inter-process events, notifications.

**Decision sketch:**

| Need | Pick |
|---|---|
| Task queue, workers, retries | RabbitMQ / SQS |
| Event stream, replay, many consumers | Kafka |
| Low-latency pub/sub, lightweight | NATS / Redis Streams |
| Managed, don't want to operate | SQS (AWS) / Pub/Sub (GCP) |
| Infinite retention, analytics replay | Kafka |
| Priority, delayed delivery | RabbitMQ |

"We use Kafka for everything" is a common mistake. Kafka's strengths (replay, partitioned ordering, throughput) are expensive when you don't need them.`,
      },
      {
        id: "kafka-internals",
        label: "Kafka internals",
        body: `Kafka is the reference log broker; understanding it informs every commit-log design.

**Topics, partitions, replicas.**
- A **topic** is a named stream.
- A topic is split into **partitions** (user-configured, e.g., 32). Each partition is an **ordered append-only log**.
- Each partition is **replicated** to N brokers (\`replication.factor\`, typically 3). One replica is the **leader**; the rest are **followers**.

**Writes.** Producer sends to the partition leader. Leader appends to its log; followers pull from the leader. Producer waits for \`acks=0\` (fire and forget), \`acks=1\` (leader ack), or \`acks=all\` (all in-sync replicas ack).

**Reads.** Consumer pulls from any replica (\`read from follower\` is newer; historically leader-only). Uses **long-polling** — block up to \`fetch.wait.ms\` for new messages.

**Consumer groups.** Consumers join a group. Partitions are distributed across group members — one consumer per partition at a time. Scaling reads = add consumers (up to partition count). Inside a partition, **strict ordering**; across partitions, no ordering.

**Offsets.** Each consumer tracks its own **offset** per partition. Kafka stores these in a special internal topic (\`__consumer_offsets\`). Checkpoint on commit. Replay = rewind the offset.

\`\`\`
topic "orders" partition 7:
  offset 1234: {user: A, amount: 50}
  offset 1235: {user: B, amount: 100}
  offset 1236: {user: A, amount: 25}   ← consumer at offset 1236
\`\`\`

**Storage layout.** Each partition is a sequence of **segment files** (~1 GB each). Old segments can be deleted (\`retention.ms\`) or compacted (\`cleanup.policy=compact\` — keep latest value per key). Reading is pure sequential IO; **zero-copy sendfile** from file → socket.

**Why it's fast:**
- All writes are sequential (no B-tree updates).
- All reads are sequential (contiguous disk blocks).
- Zero-copy eliminates user/kernel memory copies.
- Batching: producers batch up to \`batch.size\` before sending.
- A single broker sustains 500K-1M msg/sec on commodity hardware.`,
      },
      {
        id: "delivery",
        label: "Delivery semantics",
        body: `**At-most-once.** Send. If it fails, don't retry. Messages may be lost. Rare; useful for metric streams where loss is tolerable.

**At-least-once.** Send. Retry on failure. Duplicates are possible if a retry succeeds but the original ack was lost. **The default for almost every broker.** Consumers must handle duplicates (be idempotent).

**Exactly-once.** Every message is processed exactly once. Hard. Requires either:
- The broker has **idempotent producers** (producer ID + sequence number; broker deduplicates).
- The consumer uses **transactional writes** (read from topic, process, write output + commit offset atomically).

**Kafka EoS** (exactly-once semantics): idempotent producer + transactional API. Covers **within-Kafka flows** (consume → transform → produce). Does not cover side effects outside Kafka unless you also transact at the sink (e.g., transactional DB).

**Practical pattern: at-least-once + idempotent consumer.** Simpler and more robust than chasing EoS.

Pseudo-code for idempotent consumer:

\`\`\`python
def on_message(m):
    key = m.idempotency_key
    with db.transaction():
        if db.has_processed(key):
            return   # duplicate, ignore
        apply_business_logic(m)
        db.record_processed(key)
    ack(m)
\`\`\`

The \`processed\` table deduplicates by message ID. Even if the broker redelivers 1000 times, the business effect happens exactly once because only the first transaction commits successfully.`,
      },
      {
        id: "ordering",
        label: "Ordering guarantees",
        body: `**No ordering.** Messages may be consumed in any order. Simple brokers (classic SQS) give this. Easy to scale — any consumer can pick any message.

**FIFO per queue / partition.** Messages within one queue / partition are consumed in order. Required when ordering matters: state machine events, outbox row versions, account transactions.

**Global ordering.** All messages consumed in the order they were produced. Achievable by using a single partition — at the cost of single-consumer throughput.

**Keyed ordering (the practical sweet spot).** Producer selects the partition via \`hash(key) mod num_partitions\`. All messages with the same key land in the same partition, ordered. Different keys are parallelized.

Example — per-user event ordering:
\`\`\`
produce({key: user_id, value: "login"})
produce({key: user_id, value: "click"})
produce({key: user_id, value: "logout"})
\`\`\`
All three land in the same partition, consumed in order. Other users consume independently.

**Scaling the parallelism:** the **number of partitions** is your concurrency budget. More partitions = more parallel consumers = faster throughput, but:
- Each partition has metadata overhead.
- Rebalancing cost grows with partition count.
- Kafka recommends < 4000 partitions per broker.

**Repartitioning.** Changing partition count is **disruptive** — it changes the hash mapping, so ordering guarantees break during the transition. Plan for enough partitions at creation; it's easier to over-provision than re-partition.`,
      },
      {
        id: "reliability",
        label: "Reliability patterns",
        body: `**Dead-letter queue (DLQ).** After N failed delivery attempts, move a message to a separate queue for manual inspection. Prevents a **poison pill** message from blocking the main queue forever.

Typical config:
- Max retries: 3-10.
- DLQ is a normal queue you monitor and alert on.
- Engineers triage DLQ messages manually or via fix-and-replay tooling.

**Retry with backoff.** On transient failure (timeout, downstream 5xx), requeue with increasing delay: 1s, 5s, 30s, 5min. Prevents a slow dependency from amplifying into a retry storm.

Implementations:
- RabbitMQ: **dead-letter exchange** with TTL-based requeue.
- Kafka: **retry topics** — a message goes to \`orders.retry.1s\`, then \`orders.retry.5s\`, etc.
- SQS: **visibility timeout** extension per attempt.

**Idempotency keys.** Every message carries a unique ID. Consumers dedupe in a persistent store. Without this, **every retry is potentially a double-execution.**

**Transactional outbox** (see Distributed Transactions chapter). Write to DB and enqueue in one transaction via a separate \`outbox\` table tailed by a publisher. Prevents "DB committed, message not sent" — the classic split-brain.

**Backpressure.** If consumers can't keep up, producers must slow. Kafka gives backpressure naturally — producer is blocked when partition queue fills. Ensure your producers handle this (non-blocking paths, load shedding) rather than throwing away messages.`,
      },
      {
        id: "observability",
        label: "Observability — what to watch",
        body: `Six metrics per queue topic that tell you whether it's healthy:

**1. Consumer lag.** Messages produced − messages consumed. Rising → consumers falling behind. Critical alert: lag > N seconds of production rate.

**2. Producer error rate.** Rejected publishes, retriable errors. Rising → broker saturation or auth problems.

**3. Consumer error rate.** Messages that went to DLQ or failed permanently. Rising → downstream dependency failing.

**4. End-to-end latency.** Time from produce to consume. Percentiles, not mean. p99 latency → tail behavior under load.

**5. Throughput.** Messages/sec in and out. Compared to capacity.

**6. Queue depth.** Number of unprocessed messages. Related to lag but expressed in messages rather than time.

**Common alerts:**

\`\`\`
alert: consumer_lag_ms > 60000 for 5m
alert: dlq_message_count > 0 for 10m
alert: producer_error_rate > 0.01 for 5m
alert: partition_leader_count_delta > 0 for 15m   (replica moving = trouble)
\`\`\`

**Debugging queues:**
- First question: **is production matching consumption rate?** If not, your bottleneck is consumers; scale them or profile for slowdowns.
- Second question: **are retries happening?** High retry rate means downstream is unhealthy — fix that, don't scale consumers.
- Third question: **DLQ contents?** Read a few messages; they tell you what's broken.

Queues are the single most common place where "things go wrong silently" hide. Every queue needs a dashboard and an on-call rotation that understands it.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Kafka vs Pulsar vs Redpanda",
        body: `Three commit-log brokers, three design philosophies.

**Apache Kafka (LinkedIn, 2011, Apache).**
- Architecture: brokers store partitions directly on local disk.
- Replication: leader/follower via ISR (in-sync replica) protocol.
- Coordination: **historically ZooKeeper**; now **KRaft** (Kafka's own Raft) in Kafka 3.3+.
- Strengths: ecosystem (Connect, Streams, KSQL), maturity, throughput.
- Weaknesses: tightly coupled broker + storage (scaling each requires moving data). Partition rebalance is expensive.

**Apache Pulsar (Yahoo, 2016, Apache).**
- Architecture: **brokers are stateless**; storage is a separate **BookKeeper** cluster. Data and compute scale independently.
- Replication: BookKeeper's quorum-based replication (Qw writes, Qa acks — finer-grained than Kafka's ISR).
- Coordination: ZooKeeper (or ETCD in newer versions).
- Strengths: geo-replication, multi-tenancy, tiered storage (hot in BookKeeper, warm in S3). Unified queuing + streaming API (one broker, both models).
- Weaknesses: More moving parts; smaller ecosystem; operational complexity higher than Kafka.

**Redpanda (Vectorized, 2020, BSL).**
- Architecture: **Kafka-wire-compatible**, written in C++ using **Seastar** (shared-nothing per-core threading).
- Storage: local disk, no ZooKeeper, built-in Raft.
- Coordination: internal Raft.
- Strengths: 10× lower p99 latency than Kafka in published benchmarks; single binary; drop-in Kafka replacement; lower operational overhead.
- Weaknesses: Smaller community; commercial license; less feature-equivalence for Kafka Streams / Connect ecosystem.

**Performance comparison** (from vendor-published benchmarks, take with salt):

| Broker | Throughput / broker | p99 latency | Brokers needed for 1 M msg/s |
|---|---|---|---|
| Kafka 3.x | ~600K msg/sec | 50 ms | 2-3 |
| Pulsar 2.x | ~500K msg/sec | 100 ms | 3-4 (incl. BookKeeper) |
| Redpanda | ~1 M msg/sec | 5 ms | 1-2 |

**Decision guide:**

- **Pick Kafka** if you want the biggest ecosystem, battle-tested scale, and are comfortable operating a multi-component system.
- **Pick Pulsar** if you need geo-replication, tiered storage, or both queue + stream semantics in one broker.
- **Pick Redpanda** if you're greenfield, want operational simplicity, and value p99 latency.
- **Pick managed** (Confluent Cloud, AWS MSK, Aiven) if your team isn't ready to operate brokers at scale. Pay the premium; it's worth it.

**What Kafka's dominance taught the industry:**

- **Partitioned logs** beat classic queues for throughput by 100×.
- **Consumers tracking their own offsets** beats broker-managed state for scale.
- **Sequential disk IO** beats "put everything in memory" for durability and cost.
- **At-least-once with idempotent consumers** beats "exactly-once is impossible" for pragmatism.

Every modern streaming platform — Flink, Materialize, RisingWave, ksqlDB — assumes a Kafka-shaped substrate. Even when you use Pulsar or Redpanda, you're using Kafka's abstractions with a different implementation. **The abstractions are the invention; the broker is just the box.**`,
      },
    ],
  },
  {
    slug: "stream-processing",
    title: "Stream Processing",
    subtitle: "Flink, Kafka Streams, and the shape of real-time analytics",
    district: "messaging",
    position: [-24, 16],
    height: 7.5,
    footprint: [3.0, 3.0],
    shape: "tower",
    teaser: "Batch is a special case of stream; not the other way around.",
    floors: [
      {
        id: "batch-vs-stream",
        label: "Batch vs stream — the unification",
        body: `Traditional analytics: nightly batch jobs. Hive, Spark, Airflow DAGs. Data in warehouses from yesterday, queries at 9 AM.

**Stream processing:** compute **continuously** as events arrive. A click lands; the hourly dashboard already reflects it. No "batch window".

The core insight (Tyler Akidau's "The Dataflow Model"): **batch is a bounded subset of streaming**. A batch job is "process events where event_time < X"; a streaming job is "process events as event_time grows". Same computation, different windowing.

**What streaming enables:**
- **Real-time dashboards.** "Users active now" ≠ "users active yesterday".
- **Fraud detection.** Flag a card transaction in 100 ms, not 6 hours.
- **Personalization.** Update recommendations within seconds of user actions.
- **Operational alerts.** Detect a deploy regression within seconds via log stream.
- **Continuous ETL.** Transformed data is always current, not nightly.

**What streaming costs:**
- Constant-running jobs — no natural "sleep until 2 AM".
- State management is hard (see later floors).
- Late data, out-of-order events, exactly-once processing — all new worries.
- Debugging non-deterministic, time-sensitive logic.

Not every workload benefits. A payroll report computed once a week is still a batch job. Stream when latency matters.`,
      },
      {
        id: "dataflow-primitives",
        label: "The dataflow primitives",
        body: `Every stream processor is a DAG of four primitive operations:

**1. Stateless transforms.**
- \`map(f)\` — one event in, one event out.
- \`filter(p)\` — drop events not matching predicate.
- \`flatMap(f)\` — one event in, zero-or-many out.

Trivially parallel; horizontal scaling works by adding workers.

**2. Keyed partitioning.**
- \`keyBy(fn)\` — partition the stream by a key function. All events with the same key go to the same worker.

Sets the scope for every stateful operation. Equivalent to \`GROUP BY\` in SQL.

**3. Windowing.**
- Group events by **time windows**: tumbling (fixed, non-overlapping), sliding (fixed, overlapping), session (gap-based).
- Required for any aggregation on unbounded streams: "count clicks per hour", "sum revenue per day".

**4. Stateful aggregation.**
- \`reduce\`, \`sum\`, \`count\`, \`join\`, custom \`ProcessFunction\`.
- Operates over a keyed, windowed stream.
- Maintains **state** that persists across events.

**A typical pipeline:**

\`\`\`
events
  .filter(is_purchase)               # stateless
  .map(enrich_with_user_profile)     # stateful: user_profile lookup
  .keyBy(user_id)                    # partition
  .window(Tumbling(1 hour))          # window
  .reduce(sum_revenue)               # aggregate
  .sink(dashboard)
\`\`\`

This is indistinguishable from SQL:

\`\`\`sql
SELECT user_id, SUM(revenue) OVER (
    PARTITION BY user_id
    RANGE BETWEEN INTERVAL '1 hour' PRECEDING AND CURRENT ROW
) FROM events WHERE type='purchase';
\`\`\`

And indeed, Flink, ksqlDB, Materialize all expose SQL on streams.`,
      },
      {
        id: "event-time-vs-processing-time",
        label: "Event time vs processing time",
        body: `The foundational distinction:

- **Event time**: when the event actually happened (timestamp in the event).
- **Processing time**: when the event is processed by the stream engine (wall clock).

These differ. A phone offline for 4 hours comes back online and uploads events with event_time = 4 hours ago. Processing time is now.

**Why it matters:**
- Analytics must use **event time** for correctness ("how many orders on Dec 15?"). Using processing time would count a late upload on Dec 16 as a Dec 16 order.
- Alerts and dashboards often use **processing time** for freshness ("alert me if no events in 10 seconds of wall clock").
- **Mixed is fine, but be explicit.**

**Late data.** An event arrives with event_time T, but the window for T closed 5 minutes ago. Options:
- **Drop** it (usually wrong — silent data loss).
- **Re-open** the window and emit an updated result (idempotent sinks required).
- **Emit a separate "late" stream** for inspection.

**Watermarks.** A heuristic: "I have seen all events up to event_time W." The watermark lets the system close windows for times < W and emit results. Implementations:
- **Bounded-out-of-orderness**: W = max_seen_event_time - N sec. Simple, covers most cases.
- **Per-key watermarks**: fine-grained, handles stragglers from one device without delaying all windows.
- **Punctuations**: producer periodically emits a "watermark T" message.

**The "correctness-vs-latency"** lever: low watermark lag → fast results, more late data; high watermark lag → delayed results, less late data. Tune per workload.`,
      },
      {
        id: "windowing",
        label: "Windowing strategies",
        body: `**Tumbling windows.** Fixed, non-overlapping. A 5-minute tumbling window produces results at :00, :05, :10, ...

\`\`\`
[ 0-5 ][ 5-10 ][ 10-15 ][ 15-20 ]...
\`\`\`

Use for "every 5 minutes, how many X". Straightforward; each event belongs to exactly one window.

**Sliding windows.** Fixed size, advancing by a smaller step. A 5-minute window advancing every 1 minute means each event belongs to 5 overlapping windows.

\`\`\`
[ 0-5 ]
  [ 1-6 ]
     [ 2-7 ]
        [ 3-8 ]
\`\`\`

Use for smoothed moving averages. Memory cost scales with overlap factor.

**Session windows.** Dynamic boundaries — a window starts with an event and ends when no event arrives for a "gap" (e.g., 30 minutes).

\`\`\`
events:  x x x    (gap > 30 min)    x x    (gap > 30 min)    x
sessions:[session 1]                [sess 2]                 [sess 3]
\`\`\`

Natural for user session analysis. Requires state per key; windows don't close on a schedule but on gaps.

**Hopping / custom.** Stream engines often let you define arbitrary windowing.

**Triggers.** When does the engine emit the window's result?
- **At watermark** (default): emit when the window closes.
- **Early firing**: emit preliminary results at regular intervals; update on close.
- **Late firing**: emit late data as a separate stream.

Triggers matter more than most tutorials convey — they're the difference between "the dashboard updates every 10 seconds" vs "every 5 minutes".`,
      },
      {
        id: "state",
        label: "State management",
        body: `A stream processor maintains **state** — counters, windows, join buffers. State can be megabytes to terabytes.

**State backends.**
- **In-memory**: fastest, bounded by RAM. Lost on restart unless checkpointed.
- **Embedded RocksDB**: state on local SSD, periodically snapshotted to durable storage. Larger than RAM. Most production streaming uses this.
- **External store**: state in Redis/DynamoDB. Higher latency per access; shared across workers. Rare in production — too slow.

**Checkpointing.** Periodically (every few seconds to a minute), the engine snapshots all state to durable storage (S3, HDFS). On failure, state is restored from the latest checkpoint; the stream resumes from the corresponding event offset.

**Flink's chandy-lamport checkpoints:**
1. Coordinator injects a **barrier** marker into each input stream.
2. Operators receive barriers from all inputs, snapshot their state, forward the barrier downstream.
3. Barriers flow through the DAG; when all sinks have acknowledged, the checkpoint is complete.
4. State is durable; source offsets are committed; on failure, the system rewinds to this point.

This gives **exactly-once processing within the engine** — no event is processed more than once for state updates.

**State size and rebalance.** A job processing events with 100 M unique keys has 100 M state entries. Rebalance (adding or removing workers) re-keys state, which is expensive. Pre-plan partitioning count.

**TTL for state.** State for expired windows or old keys should be evicted. Every stream engine has TTL config; use it religiously. Unbounded state is the single most common cause of stream job OOMs.`,
      },
      {
        id: "joins",
        label: "Stream joins — the subtle ones",
        body: `Streams don't have natural "all rows" to join over. Joins require windowing or stream-table bridging.

**Stream-stream join (windowed).** Buffer events from both streams for a window duration; pair them by key.

\`\`\`
clicks  ──join(1 min window on user_id)── purchases → (click_ts, purchase_ts, user)
\`\`\`

Use case: attribution (which ad click led to which purchase within 10 minutes). Requires state (buffer up to window size × throughput per key).

**Stream-table join.** The "table" is a keyed reference dataset (e.g., user profiles) kept in state; the stream looks up per event.

\`\`\`
clicks  ──join(user_profile table by user_id)── enriched_clicks
\`\`\`

Implementations:
- **Local state** (Kafka Streams' GlobalKTable): copy of the whole table at each worker. Fast but memory-heavy.
- **Partitioned state**: shard the table by join key. Requires co-partitioning (stream and table sharded identically).
- **External lookup**: query Redis/DB per event. Slow; only for low QPS or heavy caching.

**Temporal joins.** Join against the state of a table **as of the event's time**. Given a stream of orders with event_time T, look up the user's *profile as of T*, not the current profile. Requires **versioned state** — the table is a change-log, not a snapshot.

\`\`\`
orders.join(user_profile_changelog)
  on orders.user_id = user_profile.user_id
  as_of orders.event_time
\`\`\`

Used in fraud detection ("what did the user's risk score look like when they transacted?") and feature engineering for ML.`,
      },
      {
        id: "engines",
        label: "The landscape — engines and choices",
        body: `**Apache Flink.** The reference streaming engine. Mature event-time semantics, exactly-once, SQL via Flink SQL. Operationally heavier (YARN/K8s, RocksDB tuning). Scale: Alibaba runs single jobs processing trillions of events/day.

**Kafka Streams.** A library (not an engine) that runs inside your app JVM. Simpler ops; tightly coupled to Kafka. State in RocksDB. Great for small teams, same-team producer + consumer. Limits: single-language (JVM), single-source (Kafka).

**Apache Spark Structured Streaming.** Micro-batch (not true event-by-event). Latency 100 ms - 1 sec. Strong if you already use Spark for batch — one API. Weaker on low-latency and event-time subtleties.

**ksqlDB / Materialize / RisingWave.** SQL-over-streams databases. Materialized views that update incrementally as events arrive. Huge productivity win for analysts. Specialized; may not cover every custom processing need.

**Kinesis Data Analytics (managed Flink).** AWS. Pay per KPU-hour. Eliminates ops; expensive at scale.

**Beam.** A *unified* API above multiple runtimes (Flink, Spark, Dataflow). Write once, run anywhere; in practice, portability is leaky.

**Decision matrix:**

| Need | Pick |
|---|---|
| Low latency, exactly-once | Flink |
| SQL on streams, ad-hoc analyst queries | Materialize / ksqlDB |
| Same-team JVM, Kafka-native | Kafka Streams |
| Already on Spark, batch + streaming same API | Structured Streaming |
| Managed, small ops team | Kinesis Data Analytics |
| Cloud-agnostic portability | Beam |

**Anti-pattern:** reinventing a stream engine with cron + batch jobs. "We'll run the job every 5 minutes" is a low-budget streaming system with worse latency and no exactly-once. If your latency target is < 15 minutes, use a real engine.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — Flink's exactly-once end-to-end",
        body: `Flink claims **exactly-once processing end-to-end**, including side effects on external systems. Unpacking this claim shows the machinery.

**The sources and sinks matter.** Flink's internal state can be rolled back via checkpoints, but external writes (to Kafka, DB, S3) can't be un-done unless the external system cooperates.

**Source requirements.** The source must support **replayable reads** from an arbitrary offset. Kafka does this natively; file sources with checkpoints work; unbounded sources that don't (e.g., HTTP firehoses) can't participate in exactly-once.

**Sink requirements.** The sink must support one of:
- **Idempotent writes.** Writing the same output twice is the same as writing once. Example: upserting to a DB with a primary key.
- **Transactional writes.** The sink participates in Flink's two-phase commit. Example: Kafka producer with transactional ID.

**The two-phase commit sink protocol:**

*Normal run:*
1. Sink opens a transaction on first write.
2. Writes are staged inside the transaction.
3. When Flink triggers a checkpoint, the sink's \`preCommit\`:
   - Flushes buffered writes but leaves the transaction open (uncommitted in external system).
   - Flink persists the transaction ID into the checkpoint.
4. Once all operators ack the checkpoint, the coordinator triggers \`commit\`:
   - Sink commits the external transaction.
   - External writes become visible.
   - Sink opens a new transaction for the next period.

*Recovery after failure:*
1. Flink reverts to the last completed checkpoint.
2. Source rewinds to the checkpointed offsets.
3. Sink resumes — in-flight transactions from after the checkpoint are **aborted** or **committed** based on whether the checkpoint completed.
4. No duplicate writes: any writes from the partial transaction are discarded; any committed writes from the last checkpoint are already in the sink.

**Kafka sink as the exemplar.** Kafka producers support transactional semantics: \`transaction.id\` + \`beginTransaction\`, \`commitTransaction\`, \`abortTransaction\`. A Flink Kafka sink maps its 2PC protocol onto Kafka's, giving exactly-once within Kafka → Kafka pipelines.

**Database sinks.** Implementation varies:
- **Postgres** via JDBC with transactional sink: supports 2PC (prepare, commit).
- **DynamoDB** via conditional writes: idempotent, not transactional.
- **S3** via multipart upload: the sink delays the final \`CompleteMultipartUpload\` until commit; if aborted, the multipart is deleted.

**What exactly-once does NOT give you:**
- "Every side effect happens exactly once in the world." A webhook sink calling an external API can't be rolled back; the API was called. Exactly-once here means "we won't call it more than once on retry", not "we can undo it".
- Protection from bugs in your code. If your transform has a bug, it executes once — incorrectly.
- Protection from non-determinism in your code. Using \`random()\` or \`time.now()\` will give different results on replay after a failure.

**Cost of exactly-once.**
- Checkpoint interval vs. recovery time: shorter = faster recovery but more overhead.
- RocksDB state backend with async checkpointing: ~5-15% overhead vs. in-memory.
- Two-phase commit sinks add latency from "write" to "visible": up to checkpoint interval (10 sec - 1 min typical).

**When to turn exactly-once off:**
- Metrics aggregation where a 0.1% double-count is tolerable.
- Use case where external system is naturally idempotent (UPSERT-only DB).
- Latency matters more than correctness (watermarks for dashboards).

**Real Flink deployment tips from LinkedIn/Alibaba SRE blogs:**
- Checkpoint to S3 with incremental checkpoints (RocksDB SST file diffs).
- Monitor **checkpoint duration** and **alignment time** — long alignment = barriers stuck behind slow operators = back-pressure.
- Use **unaligned checkpoints** (Flink 1.11+) for jobs with significant back-pressure.
- Size job memory for **state size + 20% headroom**; OOM is the most common failure mode.

Flink is operationally demanding. If you pick it, plan for an engineer to be the "Flink person" for a while.`,
      },
    ],
  },
  {
    slug: "notification-system",
    title: "Notification System",
    subtitle: "Email, SMS, push — decoupled, prioritized, observable",
    district: "messaging",
    position: [-16, 16],
    height: 6.5,
    footprint: [2.8, 2.8],
    shape: "slab",
    teaser: "One event, a thousand channels, zero lost notifications.",
    floors: [
      {
        id: "requirements",
        label: "Requirements and channels",
        body: `A notification system is a **fan-out engine** with channel-specific delivery. Requirements that shape the design:

- **Channels**: push (APNs/FCM), email, SMS, in-app, webhook, voice.
- **Trigger sources**: backend events (purchase, friend request), scheduled (reminders), marketing (campaigns), operational (alerts).
- **Volume**: transactional (tens to hundreds per user per week), marketing (millions per blast), operational (burst spikes on incidents).
- **Latency**: transactional → seconds; marketing → minutes; operational → sub-second.
- **Delivery guarantees**: at-least-once is table stakes; dedup is essential.
- **User preferences**: opt-in/out per channel, per category; quiet hours; frequency capping.

**Non-goals to declare:**
- Not a full CRM (no segmentation engine, no A/B testing).
- Not a real-time chat (see Chat System chapter).
- Not a payment provider (though the same patterns apply).

Napkin math for a 100M DAU product:
- Transactional: **~10 notifications/user/day** = 1B/day = **~12K QPS average**, ~50K peak.
- Marketing: a single campaign of 100M recipients delivered over 2 hours = **~14K QPS**.
- Combined peak: **~100K QPS**. Substantial but handleable with a standard fan-out architecture.`,
      },
      {
        id: "architecture",
        label: "The canonical architecture",
        body: `\`\`\`
[Event sources]
     │
     ▼
[Ingestion API] ─── validation, dedup, enrichment
     │
     ▼
[Event Queue: Kafka]
     │
     ▼
[Fan-out Worker] ─── applies user prefs, expands to per-user-per-channel
     │
     ▼
[Per-channel Queue] (push, email, sms...)
     │
     ▼
[Channel Workers] ─── call APNs/FCM/SES/Twilio
     │
     ▼
[Delivery Status] ─── webhook callbacks from providers
     │
     ▼
[Analytics / Dead Letter]
\`\`\`

**Why every layer exists:**
- **Ingestion API**: deduplicate (same event triggered twice), enrich (attach user data), rate-limit bad callers.
- **Event queue**: decouple producers from workers. Absorb spikes.
- **Fan-out**: converts "event X happened" into "send X to user A via push + email, to user B via email only, …". Applies preferences and quiet hours.
- **Per-channel queue**: isolate channels — APNs down doesn't block email delivery.
- **Channel workers**: channel-specific retry, rate-limit, auth handling.
- **Delivery status**: feedback loop for bounce suppression, open-rate analytics.

Without the per-channel queue, a transient APNs outage backs up the whole fan-out pipeline. With it, failures are isolated.`,
      },
      {
        id: "providers",
        label: "The providers and their quirks",
        body: `**Push — Apple Push Notification service (APNs).**
- Protocol: HTTP/2 long-lived connection.
- Rate limits: implicit — APNs throttles but doesn't document precisely.
- Payload: 4 KB max.
- Token: device-specific, 64 bytes hex. Tokens rotate; handle \`Unregistered\` errors and remove the token.

**Push — Firebase Cloud Messaging (FCM).**
- Protocol: HTTP/1.1, HTTP/2, or XMPP.
- Batch size: up to 500 tokens per multicast call.
- Rate limits: 240 QPS per project soft limit; higher on request.
- **Topics** for broadcast: subscribe users to topics, publish to topic — FCM fans out at Google's expense.
- Handle \`NotRegistered\` and \`InvalidRegistration\` by removing tokens.

**Email — AWS SES / SendGrid / Mailgun.**
- Protocol: SMTP or HTTP API.
- Rate limits: depend on reputation. New senders: 1 msg/sec; established: thousands/sec.
- **Bounce handling**: hard bounces → suppress permanently. Soft bounces → retry later. Feedback loops (ARF format) must be processed.
- **DKIM + SPF + DMARC**: non-negotiable or your emails land in spam.

**SMS — Twilio / Plivo / Vonage.**
- Expensive — $0.005-0.05 per message depending on country.
- Rate limits: per-phone-number, per-account. Aggressive rate limiting is mandatory for cost control.
- **Country routing**: carrier routes vary; some providers auto-route, some require explicit carrier selection.
- **Short codes vs long codes vs alphanumeric sender**: regulatory differences per country. US needs short codes for bulk; EU allows alphanumeric.
- **2FA codes**: a special SLA class — must deliver within seconds; separate rate limits often enforced.

**Voice — Twilio / Bandwidth.**
- Used for critical alerts (banking, outages). Extremely expensive.
- IVR scripts, transfer to live agent, recording.
- Usually a last-resort channel in a notification system.`,
      },
      {
        id: "fanout",
        label: "Fan-out and preferences",
        body: `Per-event fan-out flow:

\`\`\`
receive event(type, subject_user_id, payload)

apply_template(type) → subject, body, metadata

get_recipients(event):
    # depends on event type
    # direct: subject_user_id
    # broadcast: topic subscribers
    # friend-related: friend list lookup
    # marketing: segment query

for each recipient:
    for each channel in user.channels:
        if user.is_opted_out(type, channel): skip
        if is_quiet_hours(user): defer
        if over_frequency_cap(user): skip
        enqueue(channel_queue, recipient, rendered_message)
\`\`\`

**User preferences data model:**

\`\`\`
preferences:
  user_id: int
  channel: enum(push|email|sms)
  category: enum(transactional|marketing|social)
  enabled: bool
  quiet_hours_start / end: time
  frequency_cap_per_day: int
\`\`\`

Every notification passes through these gates.

**Preference storage**: Redis cache (hot path) backed by a DB. Invalidate on user update. Size: a user with ~10 categories × 4 channels has 40 rows — trivial.

**Critical design decision: per-category vs per-sender preferences.** Users want "let me opt out of marketing without breaking password resets". Without per-category, everyone eventually opts out of everything.

**Bundling.** "3 friends liked your photo" is better than three notifications. After preferences, coalesce related events within a short window (5-30 minutes) before dispatching.`,
      },
      {
        id: "reliability",
        label: "Reliability and idempotency",
        body: `Users hate two things: **missed** notifications and **duplicate** notifications. An at-least-once pipeline risks duplicates; a naive at-most-once risks misses.

**Idempotency key per (event_id, user_id, channel).**

\`\`\`
attempt_send:
    if processed[idempotency_key] exists: return
    result = provider.send(payload)
    processed[idempotency_key] = result
\`\`\`

The \`processed\` table keys on the deterministic idempotency key, so retries are no-ops. TTL: 7 days is common (longer than any retry window).

**Retry with exponential backoff.** Transient failures (provider 5xx, timeouts) go back to the queue with increasing delay: 10s, 1min, 5min, 1hr.

**Dead-letter queue** after N retries. A human inspects the DLQ; permanent failures go to suppression lists.

**Delivery receipts.** Most providers expose **webhooks** for delivery status:
- APNs: feedback service (retired; now per-request).
- FCM: no per-message receipts; bounce via \`NotRegistered\`.
- SES: \`Delivery\`, \`Bounce\`, \`Complaint\` SNS topics.
- SendGrid/Mailgun: webhook URLs.
- Twilio: \`StatusCallback\` URL per message.

Receipts feed back into:
- **Analytics** (open rate, delivery rate, bounce rate).
- **Suppression lists** (hard-bounced emails never tried again).
- **User support** ("why didn't I get the notification?" → check delivery state).`,
      },
      {
        id: "scale",
        label: "Scale and prioritization",
        body: `At 100K+ QPS, you need **priority queues** so marketing blasts don't block 2FA codes.

**Queue topology:**
- \`notifications.transactional\` — SLA seconds. Highest priority. Includes 2FA, password reset.
- \`notifications.standard\` — SLA minutes. Most product notifications.
- \`notifications.bulk\` — SLA hours. Marketing campaigns.
- \`notifications.retry\` — exponential backoff, bounded.

Channel workers pull from high priority before low priority. Implementation: multi-queue consumer with weighted pulling, or separate worker pools per priority.

**Throttling at channel level.** A worker can't send faster than the provider allows. Use a **token bucket per provider account** + **backoff on 429**.

**Campaign (broadcast) flow.** 100M-user campaign:
1. **Segmentation query** (Spark / Presto) → candidate list (1B rows).
2. **Plan** the campaign: chunk into batches of 10K, schedule over 2 hours.
3. **Enqueue** chunks onto bulk queue at rate limit = 14K QPS.
4. **Track progress** — a campaign state (N sent, M delivered, K failed).
5. **Abort button** — if a bug is detected in the template, an operator can halt enqueue and let in-flight messages drain.

Campaigns need **human-in-the-loop safety rails**. A template with a mistake that goes out to 100M users is a PR disaster. **Canary first**: send to a 1% canary, wait 5 minutes, check metrics, then full send.`,
      },
      {
        id: "cost-and-abuse",
        label: "Cost and abuse",
        body: `**SMS cost.** An SMS to a US phone: ~$0.008. 100M notifications/day via SMS = $800K/day. SMS is the **most expensive** channel; use it only when necessary.

Cost-optimization:
- **Channel preference cascade**: try push first; if device is offline for > N days, fall back to email; fall back to SMS only for critical (2FA, security alerts).
- **Batching**: FCM, APNs allow many users per call. SES multi-recipient (but BCC, so no personalization per recipient).
- **Carrier-direct peering**: at scale, go around SMS aggregators. Saves ~30% but requires telecom contracts.

**Abuse vectors:**
- **SMS pumping**: attacker registers with fake phone numbers (owned by them), triggers 2FA, collects the SMS (you pay the carrier, which shares with the attacker's owned SIM provider). Protection: rate-limit per IP + device fingerprint; block suspicious number prefixes.
- **Email bombing**: attacker signs up the victim's email to 100 services, flooding their inbox. Protection: CAPTCHA on signup; verify email before repeat sends.
- **Phishing templating**: compromised internal tool sends "your password expired, click here" to all users. Protection: **template review workflow** — no ad-hoc message sends in production.

**Compliance:**
- **GDPR**: users can withdraw consent; notification system must honor deletion and opt-out.
- **CAN-SPAM**: every marketing email must have working unsubscribe; suppression list enforcement.
- **TCPA (US)**: written consent required for SMS marketing; violations cost $500-$1500 per message.
- **Transactional exemption**: many regulations exempt **necessary transactional** messages. Keep the definition narrow — "we think you'd like this product" is marketing, not transactional.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — LinkedIn's notification system",
        body: `LinkedIn's engineering blog (2016, updated 2020) details their notification system at **~10B notifications/day**. A detailed walkthrough:

**The dataflow:**
1. **Event** from an upstream service (e.g., "User A posted an article").
2. **Notification candidate generation**: for each follower of A, create a candidate notification.
3. **Filtering**: apply preferences, quiet hours, rate limits.
4. **Ranking**: score candidates; throttle / reorder based on user's aggregate notifications for the day.
5. **Dispatch**: per-channel workers deliver.
6. **Feedback**: delivery + engagement flow back to ranker.

**Why ranking exists.** A user who follows 500 people and is in 20 groups could receive 100+ notifications/day. Most would be ignored. LinkedIn ranks candidates and only dispatches the **top-K per user per day**, with ML-based scoring trained on engagement.

**Ranker features:**
- Recency, author affinity, relationship (1st-degree connection?), content type, user's past click-through on similar content.
- Diurnal patterns — user A typically engages with career content in the morning.
- Frequency capping — drop low-scored candidates if a high-scored one was recently sent.

**Infrastructure:**
- **Samza** (LinkedIn's stream processor) for the real-time pipeline.
- **Kafka** as the event substrate. Topics per notification type.
- **Voldemort / Espresso** for per-user state (last sent, open counts, preferences).
- **Workflow orchestrator** for campaigns and scheduled sends.

**Key decisions with generalizable lessons:**

1. **Ranking BEFORE dispatch**, not at render time. By the time a user opens the app, the per-user list is already ranked and capped. This makes the system robust to spikes — backpressure accumulates in Kafka, not in the user's feed.

2. **Unified notification service** across LinkedIn's apps (feed, jobs, messaging). Each team publishes candidates; the central service owns rank + dispatch. Prevents "team A's notification crashes team B's".

3. **Experimentation platform integration**. Every send goes through A/B framework — one cohort gets the notification, a control cohort doesn't. Measure downstream engagement lift. A notification type with no lift gets killed.

4. **Dogfooding suppression** — internal users are on the bleeding-edge ranker, so bugs surface before hitting external users.

5. **"Channel budget" per user per day**. No more than N pushes, M emails, no SMS unless critical. Enforced globally across all notification types.

**What broke at LinkedIn scale:**
- Early on, a bug caused duplicate notifications to a subset of users. Idempotency key + persistent dedup table fixed it, but only after trust was damaged.
- Template changes bypassed review and sent mislabeled notifications. Fixed with mandatory code review + staged rollout.
- Preference changes had replication lag — a user who opted out still got a few more notifications. Fixed with cache TTL shortening + write-through preference updates.

**Lessons for your design:**

- Start with the simplest fan-out, but plan for **ranking + capping** from day one. Without it, notification fatigue is inevitable as you grow.
- Treat **user preferences as P0 infrastructure**. A broken opt-out is a legal + reputational problem.
- **Instrument everything**: per-channel delivery rates, per-category open rates, per-country costs. You need these to debug quality issues.
- **Per-user channel budgets** are how you prevent self-inflicted notification spam, not user complaints.

Notifications look simple and turn out to be one of the most nuanced parts of a product. The "correct" notification system isn't the one that delivers the most — it's the one that delivers the **right** ones at the **right** times. LinkedIn explicitly optimized for long-term engagement lift, not short-term click-through — that's the right objective.`,
      },
    ],
  },
  {
    slug: "chat-system",
    title: "Chat System",
    subtitle: "WebSockets, presence, fan-out, and the inbox problem",
    district: "messaging",
    position: [-20, 20],
    height: 9.5,
    footprint: [3.4, 3.4],
    shape: "tower",
    teaser: "100M concurrent connections and zero lost messages.",
    floors: [
      {
        id: "requirements",
        label: "Requirements and scale",
        body: `Chat is a **bidirectional real-time** messaging system with strict ordering, delivery receipts, and presence. At scale, every piece is a distributed systems problem.

**Requirements** (typical product):
- **1:1 messages** and **group chats** (small and large).
- **Delivery receipts** (sent / delivered / read).
- **Presence** (online / typing).
- **Offline support** — messages queued until recipient connects.
- **Media** — photos, videos, files.
- **Ordering** — messages in a chat appear in consistent order to all participants.
- **Multi-device** — a user on phone + laptop gets messages on both, read receipts sync.
- **End-to-end encryption** (modern table stakes).

**Scale numbers** (WhatsApp-ish):
- **2B users**, 100B messages/day.
- Peak concurrent connections: **~1B**.
- QPS: sustained ~1M messages/sec, peak ~10M.
- Average message size: 100 bytes (text). Media handled separately via CDN.

**Non-goals:**
- Not social media feed (different access pattern — see News Feed).
- Not video call signaling (WebRTC is a different infrastructure; sometimes adjacent).
- Not email (different delivery model, different latency expectations).`,
      },
      {
        id: "transport",
        label: "Connection transport",
        body: `Chat requires **server push** — the server must send a message to a client who hasn't asked for it.

**Options:**

**1. Long polling.** Client opens HTTP request; server holds it until a message arrives (or a timeout). Works everywhere, but wastes TCP setup per message.

**2. Server-Sent Events (SSE).** One-way server-to-client. Lightweight but only supports server pushing; client sends via separate HTTP requests.

**3. WebSockets.** Bidirectional persistent TCP connection, upgraded from HTTP. The default for chat. Latency ~0.1 ms per message in-flight; connection overhead amortized over its lifetime.

**4. MQTT.** Pub-sub protocol designed for IoT but used in chat (Facebook Messenger uses MQTT for mobile). Lighter protocol overhead than WebSockets; better for battery life on mobile.

**5. HTTP/2 server push.** Limited by browser support; rarely used for chat.

**At scale, connection management is itself the hard problem.** 100M concurrent connections on TCP means:
- **Ephemeral ports exhaustion** on the server: one TCP connection per client × 65K port limit. Solved by **multiplexing** (many clients per server, each server gets a range of IP:ports).
- **Memory per connection**: 4-16 KB of kernel TCP state + userspace buffers. 100M connections × 16 KB = 1.6 TB. Distribute across thousands of servers.
- **Load balancer challenge**: WebSockets are long-lived; a classic round-robin LB can't rebalance mid-flight. Use **L4 LB** (TCP-level) with consistent-hash affinity.
- **Reconnection storms**: if a chat server dies, all its clients reconnect at once. Mitigate with **jittered reconnect** backoff.`,
      },
      {
        id: "architecture",
        label: "Architecture overview",
        body: `\`\`\`
[Clients]
   │
[L4 LB] ─── assigns clients to chat servers by consistent hash(user_id)
   │
[Chat Server fleet] ─── WebSocket termination, session state
   │    │
   │    │ (routing lookup: recipient is on which server?)
   │    │
   │    ▼
[Service Registry (Redis)] ── user_id → chat_server:port
   │
   │ (persist)
   ▼
[Message Store (Cassandra)] ── partition by chat_id, sorted by ts
   │
   │ (push to offline users)
   ▼
[Notification System]
\`\`\`

**Key components:**

- **Chat server**: terminates WebSockets, parses messages, routes to recipients. Stateful — holds active connection list for its users. Must be scaled horizontally with sticky session routing.

- **Service registry**: maps \`user_id → chat_server:port\` so other chat servers can forward messages to the right place. Redis or a purpose-built registry with sub-ms reads.

- **Message store**: persistent log of messages per chat. Cassandra or DynamoDB is typical — optimized for append-heavy write patterns, partition by \`chat_id\`.

- **Notification system**: for users who aren't online. Covered in the previous chapter.

**Single-server flow.** User A sends message M to user B:
1. A's chat server receives M over WebSocket.
2. Writes M to the message store (partition = chat_id between A and B).
3. Looks up B in service registry → finds B's chat server.
4. Forwards M over inter-server RPC.
5. B's chat server pushes M over B's WebSocket.
6. Sends delivery receipt back to A.

Latency budget: 10-100 ms end-to-end.`,
      },
      {
        id: "storage",
        label: "Storage and ordering",
        body: `Storage model choice is the hardest in chat system design.

**Per-chat log (the source of truth).** Table: \`(chat_id, message_id, sender, body, created_at)\`. Partition by \`chat_id\`, clustering key \`created_at DESC\`. Cassandra / DynamoDB natural fit.

\`\`\`
chat_id=42:
  [ts=1000, msg="hi"]
  [ts=1005, msg="how are you"]
  [ts=1012, msg="good"]
\`\`\`

Good for: loading a conversation (one partition read). Ranges and pagination are natural.

Bad for: "show me all conversations with unread messages". Requires scanning all user's chats or a secondary index.

**Per-user inbox (a materialized index).** For each message, also insert a row in **each participant's inbox**:

\`\`\`
inbox_user_A:
  [chat_id=42, ts=1005, last_msg="how are you", unread=1]
  [chat_id=7,  ts=990,  last_msg="...", unread=0]
\`\`\`

Good for: "show my conversations sorted by recency" — single partition read.

Bad for: group chats with 1000 members — writing 1000 inbox rows per message. Fan-out-on-write becomes expensive.

**The hybrid.** Use inbox for small chats (< 100 members); use chat log for large chats with a per-user "last-read-message-id" cursor.

**Message ordering.** Within a single chat, order is **consistent across participants**:
- Use a **logical clock** per chat (server-assigned \`seq\`, monotonically increasing).
- Clients display messages ordered by \`seq\`, not by local timestamp.
- If two clients send simultaneously, the server assigns them sequential seq — some brief "why is your message first?" confusion, acceptable.

**Ordering under multi-device.** User has 3 devices. A message arrives; all 3 must show it in the same order as every other participant. The server's per-chat seq is the universal ordering; each device's SDK merges with local pending sends by timestamp + tiebreaker.`,
      },
      {
        id: "presence",
        label: "Presence — simpler looking than it is",
        body: `Presence: who's online, who's typing, who was last seen when.

**Naive approach.** Each user broadcasts "online" to everyone who can see them (friends, contacts). N users × M contacts = N×M state updates.

For 1B users with 500 average contacts, one login triggers **500 writes**. Every reconnect, every network flap, same cost. Untenable.

**Real implementations use pull + debouncing:**

**Pull-based presence.** Clients subscribe to presence for a small, visible subset (the people in the user's current view — chat list, active chat, etc.). The server returns presence on demand; no broadcast.

**Server-side state.** Each user's chat server writes their presence (last-heartbeat-at) to Redis. Other servers query Redis when rendering contact lists.

**Heartbeats.** Client pings server every 30 seconds. If no heartbeat for 60 seconds → offline. Account for mobile network disconnections (short-term flaps).

**Typing indicators.** More ephemeral than presence. A user typing in chat X emits "typing=true for 5 sec"; server forwards to other participants; indicator auto-clears. No persistent state.

**Last seen.** Stored per user. Updated on heartbeat. Privacy-sensitive — some users hide last-seen from everyone, some only from contacts not in their list. Filter server-side based on privacy settings.

**Why pull wins at scale:** reads are cheap in a cache; writes to a shared cache are the bottleneck. A user who's briefly online and never looks at a contact list costs almost nothing with pull-based presence. Broadcast would amplify their blip into 500 writes.`,
      },
      {
        id: "groups",
        label: "Group chats — fan-out strategies",
        body: `A 1:1 chat is a 2-member group chat; a family chat is 5; Slack's \#general is 10,000; Discord community servers can have 250,000.

**Fan-out on write (small groups).**
- On send, write to each participant's inbox + the chat log.
- Cost: 1 log write + N inbox writes.
- Good for N < 100.

**Fan-out on read (large groups).**
- On send, only write to the chat log.
- When a user opens their chat list, fetch the \`last_message\` for each chat they're in.
- Cost: 1 log write + N_chats_opened log reads.
- Good for N > 1000.

**Dynamic strategy.** Threshold per chat:
- If chat member count < 100 → fan-out on write.
- Else → fan-out on read.
- Convert between strategies when the chat crosses the threshold (rare; usually set at creation).

**Pagination.** Chat log is sorted by time DESC. Client requests last 50; scrolls up → requests another 50 before the oldest timestamp. Partitioned by chat_id so it's a single-shard query with a clustering range.

**Unread counts.** Per chat per user. Incremented on message receive, decremented (or zeroed) on read. Stored in user inbox or a separate counter service. At 10K members in a group, per-user counters are cheap; per-member-per-message write amplification is the killer.

**Mentions.** A message with \`@someone\` in a large group. Naively: check every word of every message against every member's handle — expensive. Optimizations:
- Client parses \`@\` mentions; includes a \`mention_user_ids\` list in the message payload.
- Server fans out high-priority push only to mentioned users, not the whole group.`,
      },
      {
        id: "e2ee",
        label: "End-to-end encryption",
        body: `E2EE changes the architecture fundamentally — the server sees only ciphertext. Features that were free become hard (server-side search, push notification body, spam filtering).

**Signal Protocol** (Moxie Marlinspike, 2013). Used by Signal, WhatsApp, Facebook Messenger's secret chats, Google Messages.

**Key primitives:**
- **Double Ratchet**: combines a Diffie-Hellman ratchet (per-message forward secrecy via ephemeral DH) with a symmetric-key ratchet (fast, within an in-flight conversation). Result: **forward secrecy** (leaking current key doesn't decrypt past messages) + **post-compromise security** (future messages after a compromise are secure once you receive a fresh DH).
- **X3DH (Extended Triple Diffie-Hellman)**: initial key agreement even when one party is offline. Uses a **pre-key bundle** stored on the server — the sender fetches the recipient's pre-keys, derives a shared secret, sends the first message.
- **Asynchronous**: both parties don't need to be online simultaneously.

**Multi-device.** Each device has its own key pair. 1:1 chat with a multi-device peer becomes **group-encrypt-to-all-your-devices**. A message sent by device A to user B with 3 devices → encrypted to 3 recipient keys + A's own other devices.

**Group chats** use **sender keys**: each sender has a key per group; messages encrypted once with that key. On membership change, keys rotate. Handles groups up to hundreds efficiently.

**What the server can still see:**
- Metadata: who talks to whom, how often, when, message size.
- Connection pattern.
- Signal's **Sealed Sender** hides the sender from the server too (at some authentication cost).

**What you lose with E2EE:**
- **Server-side search**. Clients must search locally.
- **Push notification body**. Push says "new message"; the app retrieves and decrypts.
- **Content moderation** at the server. Complaint flows require the reporter to forward the decrypted message.
- **Backup**. Encrypted backups require user-held keys; losing the key loses the history. Optional encrypted-cloud-backup exists but trades E2EE for recoverability.

E2EE is a product decision. If your threat model doesn't include your own server (and most don't), the engineering cost is high for the marketing benefit.`,
      },
      {
        id: "deep-dive",
        label: "Deep dive — WhatsApp's architecture and Erlang's role",
        body: `WhatsApp served 2B+ users with ~50 engineers, a remarkable engineering density. Their design is worth studying.

**The key technology choice: Erlang/OTP on FreeBSD.**

Erlang's properties match chat server requirements:
- **Lightweight processes** — a process per connection, scheduled by the Erlang VM. 10M+ processes per machine is feasible. No kernel thread explosion.
- **Shared-nothing** — processes don't share memory, only messages. A buggy process doesn't corrupt others. Crash-only software.
- **Hot code reload** — deploy without dropping WebSocket connections. Critical for a 24/7 system.
- **Mature supervision trees** — OTP lets you build fault-tolerant servers declaratively.

**Hardware and scale:**
- **FreeBSD boxes** with **2M concurrent connections each** (documented in 2014 talks). Today likely higher.
- **Memory**: 100 GB+ per server, mostly TCP buffers and Erlang process state.
- **Clustering**: thousands of servers, sharded by user phone number. Each user is owned by one server at a time.

**Architecture components:**

**1. Connection nodes.** Terminate WebSockets. Lightweight routing logic; heavy lifting is offloaded.

**2. MessageRouter.** Given (from, to), routes to the connection node hosting the recipient (or stores offline).

**3. StorageNodes.** Cassandra-backed message history. Partition by chat_id.

**4. Push notification service.** For offline recipients — push via APNs/FCM.

**5. Media pipeline.** Separate from chat: when a client sends a photo, it uploads to a CDN; the chat message contains a URL + thumbnail. Decouples message delivery from media transfer.

**Message flow:**

1. **Client A** sends message to connection node \`C_A\`.
2. \`C_A\` writes to \`StorageNode\` for the chat.
3. \`C_A\` asks \`MessageRouter\`: where is \`B\`?
4. \`MessageRouter\` returns \`C_B\` (if B online) or "offline" (if not).
5. If online: \`C_A\` → \`C_B\` → \`B\`. If offline: trigger push via \`PushService\`.
6. B's client ack's delivery; acks flow back to \`C_A\`; delivery receipt to A.

End-to-end latency: **20-100 ms** in the same region, **150-400 ms** cross-region.

**Why E2EE was bolted on.** WhatsApp added Signal Protocol in 2016. Existing architecture continued serving the transport; the server just became a ciphertext relay. The per-connection + per-shard model was compatible because E2EE is "use new crypto on message payload" — server-side routing logic didn't change.

**What WhatsApp does *not* do.**
- **No complex queries.** No "show me all messages mentioning foo" server-side (E2EE prevents it anyway). No server-side search at all.
- **No server-side message history over E2EE.** History on your phone + optional encrypted backup; losing both is losing history.
- **No general typing indicators in large groups.** Bandwidth cost. Only small groups.
- **No rich bots/integrations** (traditional WhatsApp). Business API layer added later, but differs from the consumer app.

**Takeaway for your design:**

1. **Pick a runtime that matches your access pattern.** Erlang was right for WhatsApp's "millions of cheap sleeping connections". Go/Rust work too. Node.js is fine up to ~10K connections per box but gets hairy beyond. JVM is fine but per-connection memory is higher.

2. **Small team + simple architecture > large team + complex.** WhatsApp's ~50-engineer team managed the whole stack precisely because they resisted feature creep.

3. **Separate transport, storage, delivery.** Each one scales differently. Coupling them was Slack's early mistake (they rewrote the backend at 100× their original scale).

4. **E2EE is compatible with almost any architecture** as long as you treat message payloads as opaque blobs. The server's job is routing + durability, not understanding.

5. **Push notifications are your fallback.** Any chat system without a tight integration with APNs/FCM has battery or reliability problems.

Chat looks deceptively simple because one-to-one chat *is*. Scale, presence, groups, and multi-device turn it into a portfolio of distributed-systems problems — which is why chat is the most popular "design a..." interview question.`,
      },
    ],
  },
];
