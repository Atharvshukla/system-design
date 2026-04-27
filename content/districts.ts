import type { District } from "./types";

export const districts: District[] = [
  {
    id: "fundamentals",
    name: "Fundamentals Plaza",
    tagline: "The center of the city. Mental models and first principles.",
    color: "#00E5FF",
    accent: "#7FE9FF",
    center: [0, 0],
  },
  {
    id: "scalability",
    name: "Scalability Heights",
    tagline: "Partitioning, replication, and clever hashing.",
    color: "#10E5A4",
    accent: "#5BF0C4",
    center: [20, -14],
  },
  {
    id: "databases",
    name: "Storage District",
    tagline: "Key-value, quorums, and the shape of data at rest.",
    color: "#FFB01F",
    accent: "#FFD07A",
    center: [22, 6],
  },
  {
    id: "caching",
    name: "Flow Control Quarter",
    tagline: "Rate limits, hot caches, and backpressure.",
    color: "#FF3DAA",
    accent: "#FF8FCD",
    center: [16, 20],
  },
  {
    id: "messaging",
    name: "Signals Ward",
    tagline: "Queues, fan-out, push vs pull.",
    color: "#A78BFA",
    accent: "#CBBBFC",
    center: [-18, 18],
  },
  {
    id: "realworld",
    name: "Skyline Avenue",
    tagline: "Whole products, end to end.",
    color: "#3B82F6",
    accent: "#7EA8FB",
    center: [-22, -6],
  },
];
