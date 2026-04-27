import type { Chapter } from "../types";
import { fundamentals } from "./fundamentals";
import { scalability } from "./scalability";
import { databases } from "./databases";
import { caching } from "./caching";
import { messaging } from "./messaging";
import { realworld } from "./realworld";

export const chapters: Chapter[] = [
  ...fundamentals,
  ...scalability,
  ...databases,
  ...caching,
  ...messaging,
  ...realworld,
];

export const chapterBySlug = new Map(chapters.map((c) => [c.slug, c]));
