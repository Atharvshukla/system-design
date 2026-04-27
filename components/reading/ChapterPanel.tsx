"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { X, MapPin, Layers, ArrowUp, ArrowDown } from "lucide-react";
import { useCity } from "@/lib/store";
import { chapterBySlug } from "@/content/chapters";
import { districts } from "@/content/districts";
import { MarkdownLite } from "./MarkdownLite";
import { cn } from "@/lib/utils";

export function ChapterPanel() {
  const slug = useCity((s) => s.selectedSlug);
  const close = useCity((s) => s.select);
  const chapter = slug ? chapterBySlug.get(slug) : null;
  const district = useMemo(
    () => (chapter ? districts.find((d) => d.id === chapter.district)! : null),
    [chapter]
  );

  const [activeFloor, setActiveFloor] = useState(0);

  useEffect(() => {
    setActiveFloor(0);
  }, [slug]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const floors = chapter?.floors ?? [];
  const floor = floors[activeFloor];
  const totalFloors = floors.length;

  return (
    <AnimatePresence>
      {chapter && district && (
        <motion.aside
          key={chapter.slug}
          initial={{ x: 60, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 60, opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-auto absolute right-5 top-[72px] bottom-5 z-30 flex w-[540px] flex-col overflow-hidden rounded-xl glass-strong"
          style={{
            boxShadow: `0 20px 80px rgba(0,0,0,0.55), 0 0 40px ${district.color}22`,
            borderColor: district.color + "55",
          }}
        >
          {/* Top ribbon w/ district accent */}
          <div
            className="h-[3px] w-full"
            style={{
              background: `linear-gradient(90deg, ${district.color}, transparent 80%)`,
              boxShadow: `0 0 14px ${district.color}`,
            }}
          />

          {/* Header */}
          <header className="relative px-7 pt-6 pb-5">
            <button
              onClick={() => close(null)}
              className="absolute right-4 top-4 rounded-md p-1.5 text-white/50 transition-colors hover:bg-white/5 hover:text-white"
              aria-label="Close chapter"
            >
              <X size={16} />
            </button>
            <div className="mb-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.3em]">
              <span
                className="inline-flex items-center gap-1.5"
                style={{ color: district.color }}
              >
                <MapPin size={10} />
                {district.name}
              </span>
              <span className="text-white/25">/</span>
              <span className="text-white/55">Building #{chapter.slug}</span>
            </div>
            <h2 className="font-heading text-[30px] font-semibold leading-[1.05] tracking-tight text-white">
              {chapter.title}
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/60">
              {chapter.subtitle}
            </p>

            <div className="mt-4 flex items-center gap-3 border-t border-white/5 pt-4 font-mono text-[10px] uppercase tracking-[0.22em] text-white/40">
              <span className="inline-flex items-center gap-1.5">
                <Layers size={10} style={{ color: district.color }} />
                {totalFloors} floors
              </span>
              <span className="text-white/20">·</span>
              <span>~{estimateRead(chapter.floors.map((f) => f.body).join(" "))} min read</span>
            </div>
          </header>

          {/* Floor tabs (vertical list aka "floor directory") */}
          <div className="flex flex-1 min-h-0">
            <nav className="w-[140px] flex-shrink-0 border-r border-white/5 bg-black/30 py-3">
              <div className="px-3 pb-2 font-mono text-[9px] uppercase tracking-[0.28em] text-white/35">
                Floors
              </div>
              <ul className="space-y-0.5 px-2">
                {floors.map((f, idx) => {
                  const active = idx === activeFloor;
                  return (
                    <li key={f.id}>
                      <button
                        onClick={() => setActiveFloor(idx)}
                        className={cn(
                          "group flex w-full items-start gap-2 rounded-md px-2 py-2 text-left transition-colors",
                          active
                            ? "bg-white/[0.06]"
                            : "hover:bg-white/[0.03] opacity-70 hover:opacity-100"
                        )}
                      >
                        <span
                          className="mt-0.5 font-mono text-[10px] tabular-nums"
                          style={{
                            color: active ? district.color : "rgba(255,255,255,0.35)",
                          }}
                        >
                          {String(totalFloors - idx).padStart(2, "0")}
                        </span>
                        <span
                          className={cn(
                            "text-[11px] leading-tight",
                            active ? "text-white" : "text-white/70"
                          )}
                        >
                          {f.label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {/* Floor body */}
            <section className="reader relative flex-1 min-h-0 overflow-y-auto px-7 py-6">
              <AnimatePresence mode="wait">
                {floor && (
                  <motion.div
                    key={`${chapter.slug}-${activeFloor}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.28, ease: "easeOut" }}
                  >
                    <div
                      className="mb-1 font-mono text-[10px] uppercase tracking-[0.32em]"
                      style={{ color: district.color }}
                    >
                      Floor {totalFloors - activeFloor} — {floor.label}
                    </div>
                    <h3 className="mb-4 font-heading text-[22px] font-semibold leading-tight text-white tracking-tight">
                      {floor.label}
                    </h3>
                    <MarkdownLite text={floor.body} />
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </div>

          {/* Footer floor nav */}
          <footer className="flex items-center justify-between border-t border-white/5 bg-black/30 px-5 py-3">
            <button
              disabled={activeFloor === 0}
              onClick={() => setActiveFloor((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-white/60 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-25"
            >
              <ArrowUp size={12} />
              Higher floor
            </button>
            <div className="font-mono text-[10px] tabular-nums text-white/35">
              {activeFloor + 1} / {totalFloors}
            </div>
            <button
              disabled={activeFloor === totalFloors - 1}
              onClick={() =>
                setActiveFloor((i) => Math.min(totalFloors - 1, i + 1))
              }
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-white/60 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-25"
            >
              Lower floor
              <ArrowDown size={12} />
            </button>
          </footer>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function estimateRead(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}
