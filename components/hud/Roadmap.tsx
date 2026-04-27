"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import {
  X,
  MapPin,
  Clock,
  ArrowRight,
  ChevronDown,
  Building2,
  Compass,
} from "lucide-react";
import { useCity } from "@/lib/store";
import { roadmap, totalMinutes } from "@/content/roadmap";
import { districts } from "@/content/districts";
import { chapterBySlug } from "@/content/chapters";
import { cn } from "@/lib/utils";

export function Roadmap() {
  const visible = useCity((s) => s.roadmapVisible);
  const setRoadmap = useCity((s) => s.setRoadmap);
  const select = useCity((s) => s.select);
  const [expanded, setExpanded] = useState<number | null>(1);

  const jumpTo = (slug: string) => {
    select(slug);
    setRoadmap(false);
  };

  const totalHours = Math.round(totalMinutes / 60);

  return (
    <AnimatePresence>
      {visible && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setRoadmap(false)}
          />

          {/* Drawer */}
          <motion.aside
            initial={{ x: -60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -60, opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="glass-strong fixed left-5 top-5 bottom-5 z-40 flex w-[540px] flex-col overflow-hidden rounded-xl"
            style={{
              boxShadow: "0 20px 80px rgba(0,0,0,0.55), 0 0 60px rgba(0,229,255,0.15)",
              borderColor: "rgba(0,229,255,0.22)",
            }}
          >
            {/* Top ribbon */}
            <div
              className="h-[3px] w-full"
              style={{
                background:
                  "linear-gradient(90deg, #00E5FF, #10E5A4, #FFB01F, #FF3DAA, #A78BFA, #3B82F6)",
              }}
            />

            {/* Header */}
            <header className="relative px-7 pt-6 pb-5">
              <button
                onClick={() => setRoadmap(false)}
                className="absolute right-4 top-4 rounded-md p-1.5 text-white/50 transition-colors hover:bg-white/5 hover:text-white"
                aria-label="Close roadmap"
              >
                <X size={16} />
              </button>
              <div className="mb-3 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.35em] text-neon-cyan">
                <Compass size={10} />
                Your route through the city
              </div>
              <h2 className="font-heading text-[30px] font-semibold leading-[1.05] tracking-tight text-white">
                The learning roadmap
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-white/60">
                Never designed a system before? Follow this path. Every stage
                builds on the last; every chapter earns its place in the skyline.
              </p>

              <div className="mt-4 flex items-center gap-3 border-t border-white/5 pt-4 font-mono text-[10px] uppercase tracking-[0.22em] text-white/45">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 size={10} className="text-neon-cyan" />
                  {roadmap.length} stages
                </span>
                <span className="text-white/20">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={10} className="text-neon-cyan" />
                  ~{totalHours}h total
                </span>
                <span className="text-white/20">·</span>
                <span>
                  {roadmap.reduce((a, s) => a + s.chapters.length, 0)} buildings
                </span>
              </div>
            </header>

            {/* Stages */}
            <div className="reader relative flex-1 min-h-0 overflow-y-auto px-5 pb-6">
              <div className="relative">
                {/* Vertical spine */}
                <div
                  className="absolute left-[34px] top-3 bottom-3 w-px"
                  style={{
                    background:
                      "linear-gradient(to bottom, rgba(0,229,255,0.35), rgba(0,229,255,0.08) 30%, rgba(255,255,255,0.05))",
                  }}
                />

                {roadmap.map((stage) => {
                  const district = districts.find(
                    (d) => d.id === stage.districtId
                  )!;
                  const isExpanded = expanded === stage.index;
                  return (
                    <div key={stage.index} className="relative pl-[60px] py-2">
                      {/* Stage number badge */}
                      <div
                        className="absolute left-[14px] top-5 flex h-10 w-10 items-center justify-center rounded-full font-heading text-sm font-semibold tabular-nums z-10"
                        style={{
                          background: `linear-gradient(135deg, ${district.color}30, ${district.color}10)`,
                          border: `1px solid ${district.color}55`,
                          color: district.color,
                          boxShadow: `0 0 16px ${district.color}33`,
                        }}
                      >
                        {String(stage.index).padStart(2, "0")}
                      </div>

                      {/* Stage card */}
                      <button
                        onClick={() =>
                          setExpanded(isExpanded ? null : stage.index)
                        }
                        className={cn(
                          "group w-full rounded-lg border p-4 text-left transition-all",
                          isExpanded
                            ? "bg-white/[0.035] border-white/10"
                            : "bg-white/[0.015] border-white/5 hover:bg-white/[0.03] hover:border-white/10"
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div
                              className="mb-1 font-mono text-[9px] uppercase tracking-[0.32em]"
                              style={{ color: district.color }}
                            >
                              {stage.subtitle}
                            </div>
                            <h3 className="font-heading text-[17px] font-semibold leading-snug text-white tracking-tight">
                              {stage.title}
                            </h3>
                          </div>
                          <ChevronDown
                            size={16}
                            className={cn(
                              "flex-shrink-0 text-white/40 transition-transform duration-300",
                              isExpanded && "rotate-180 text-white/80"
                            )}
                          />
                        </div>

                        {/* Summary meta */}
                        <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-white/40">
                          <Clock size={10} />
                          <span>~{stage.minutes} min</span>
                          <span className="text-white/20">·</span>
                          <span>{stage.chapters.length} buildings</span>
                        </div>
                      </button>

                      {/* Expanded content */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <div className="mt-2 rounded-lg border border-white/5 bg-black/25 px-5 py-4">
                              {/* Why */}
                              <div className="mb-4">
                                <div
                                  className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.3em]"
                                  style={{ color: district.color }}
                                >
                                  Why this stage
                                </div>
                                <p className="text-[13.5px] leading-relaxed text-white/70">
                                  {stage.why}
                                </p>
                              </div>

                              {/* How */}
                              <div className="mb-5">
                                <div className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.3em] text-white/45">
                                  How to walk it
                                </div>
                                <p className="text-[13.5px] leading-relaxed text-white/65 italic">
                                  {stage.howTo}
                                </p>
                              </div>

                              {/* Chapters */}
                              <div>
                                <div className="mb-2 font-mono text-[9px] uppercase tracking-[0.3em] text-white/45">
                                  Buildings in order
                                </div>
                                <ul className="space-y-1">
                                  {stage.chapters.map((c, i) => {
                                    const chapter = chapterBySlug.get(c.slug);
                                    if (!chapter) return null;
                                    return (
                                      <li key={c.slug}>
                                        <button
                                          onClick={() => jumpTo(c.slug)}
                                          className="group/chapter flex w-full items-start gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04]"
                                        >
                                          <span
                                            className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full font-mono text-[10px] tabular-nums"
                                            style={{
                                              background: `${district.color}15`,
                                              color: district.color,
                                            }}
                                          >
                                            {i + 1}
                                          </span>
                                          <div className="flex-1 min-w-0">
                                            <div className="flex items-baseline justify-between gap-2">
                                              <span className="font-heading text-[13.5px] font-semibold text-white/90 group-hover/chapter:text-white">
                                                {chapter.title}
                                              </span>
                                              <ArrowRight
                                                size={12}
                                                className="flex-shrink-0 text-white/30 transition-all duration-200 group-hover/chapter:translate-x-0.5 group-hover/chapter:text-white/80"
                                              />
                                            </div>
                                            <div className="mt-0.5 text-[11.5px] leading-snug text-white/50">
                                              {c.note}
                                            </div>
                                          </div>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>

                              {/* CTA */}
                              <button
                                onClick={() => jumpTo(stage.chapters[0].slug)}
                                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 font-heading text-[12px] font-semibold uppercase tracking-[0.25em] text-white transition-all"
                                style={{
                                  background: `linear-gradient(135deg, ${district.color}22, ${district.color}0a)`,
                                  border: `1px solid ${district.color}55`,
                                }}
                              >
                                <MapPin size={12} style={{ color: district.color }} />
                                Start this stage
                                <ArrowRight size={12} style={{ color: district.color }} />
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}

                {/* Terminal marker */}
                <div className="relative pl-[60px] pt-3">
                  <div
                    className="absolute left-[24px] top-4 flex h-6 w-6 items-center justify-center rounded-full"
                    style={{
                      background:
                        "radial-gradient(circle, rgba(0,229,255,0.35), transparent)",
                    }}
                  >
                    <div className="h-2 w-2 animate-flicker rounded-full bg-neon-cyan shadow-[0_0_10px_#00E5FF]" />
                  </div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-neon-cyan opacity-80">
                    End of the journey — you're a systems designer.
                  </div>
                </div>
              </div>
            </div>

            {/* Footer hint */}
            <footer className="flex items-center justify-between border-t border-white/5 bg-black/30 px-5 py-3 font-mono text-[10px] uppercase tracking-[0.22em] text-white/45">
              <span>Click any building to jump in</span>
              <button
                onClick={() => {
                  setRoadmap(false);
                  select(roadmap[0].chapters[0].slug);
                }}
                className="inline-flex items-center gap-1.5 text-white/70 hover:text-white transition-colors"
              >
                Begin at stage 01
                <ArrowRight size={12} />
              </button>
            </footer>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
