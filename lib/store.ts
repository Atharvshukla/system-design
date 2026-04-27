"use client";

import { create } from "zustand";
import type { DistrictId } from "@/content/types";

interface CityState {
  /** Slug of the chapter currently opened in the reader, or null */
  selectedSlug: string | null;
  /** Slug the camera is flying to — set during transitions */
  focusSlug: string | null;
  /** Slug the user is hovering over (for labels) */
  hoveredSlug: string | null;
  /** District filter — if non-empty, only these light up */
  enabledDistricts: Set<DistrictId>;
  /** Intro cover visible until the user "enters" */
  introVisible: boolean;
  /** Hint overlay visible */
  helpVisible: boolean;
  /** Roadmap drawer visible */
  roadmapVisible: boolean;
  /** Developer / architect modal visible */
  devVisible: boolean;

  select(slug: string | null): void;
  hover(slug: string | null): void;
  focus(slug: string | null): void;
  toggleDistrict(id: DistrictId): void;
  enterCity(): void;
  setHelp(v: boolean): void;
  setRoadmap(v: boolean): void;
  setDev(v: boolean): void;
}

const allDistricts: DistrictId[] = [
  "fundamentals",
  "scalability",
  "databases",
  "caching",
  "messaging",
  "realworld",
];

export const useCity = create<CityState>((set) => ({
  selectedSlug: null,
  focusSlug: null,
  hoveredSlug: null,
  enabledDistricts: new Set(allDistricts),
  introVisible: true,
  helpVisible: false,
  roadmapVisible: false,
  devVisible: false,

  select(slug) {
    set({ selectedSlug: slug, focusSlug: slug });
  },
  hover(slug) {
    set({ hoveredSlug: slug });
  },
  focus(slug) {
    set({ focusSlug: slug });
  },
  toggleDistrict(id) {
    set((s) => {
      const next = new Set(s.enabledDistricts);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { enabledDistricts: next };
    });
  },
  enterCity() {
    set({ introVisible: false });
  },
  setHelp(v) {
    set({ helpVisible: v });
  },
  setRoadmap(v) {
    set({ roadmapVisible: v });
  },
  setDev(v) {
    set({ devVisible: v });
  },
}));
