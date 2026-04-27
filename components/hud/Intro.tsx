"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useCity } from "@/lib/store";
import { ArrowRight, Building2, Map } from "lucide-react";

export function Intro() {
  const visible = useCity((s) => s.introVisible);
  const enterCity = useCity((s) => s.enterCity);
  const setRoadmap = useCity((s) => s.setRoadmap);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.7, ease: "easeInOut" } }}
          className="fixed inset-0 z-50 flex items-center justify-center"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse at 50% 40%, #0b1a38 0%, #050814 55%, #03050f 100%)",
            }}
          />
          <div className="scanlines noise absolute inset-0" />

          {/* Content */}
          <motion.div
            className="relative z-10 flex max-w-2xl flex-col items-center px-10 text-center"
            initial="hidden"
            animate="visible"
            exit={{ opacity: 0, y: -20, transition: { duration: 0.5 } }}
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.12 } },
            }}
          >
            <motion.div
              variants={{
                hidden: { opacity: 0, y: 12 },
                visible: { opacity: 1, y: 0 },
              }}
              className="mb-6 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.4em] text-neon-cyan"
            >
              <span className="inline-block h-1.5 w-1.5 animate-flicker rounded-full bg-neon-cyan shadow-[0_0_8px_#00E5FF]" />
              now entering
            </motion.div>
            <motion.h1
              variants={{
                hidden: { opacity: 0, y: 20 },
                visible: { opacity: 1, y: 0 },
              }}
              className="font-heading text-[72px] font-semibold leading-[0.95] tracking-[-0.04em] text-white text-glow-soft"
            >
              Sys<span className="text-neon-cyan text-glow-cyan">opolis</span>
            </motion.h1>
            <motion.p
              variants={{
                hidden: { opacity: 0, y: 20 },
                visible: { opacity: 1, y: 0 },
              }}
              className="mt-5 max-w-lg text-[15px] leading-relaxed text-white/65"
            >
              A 3D city of system design knowledge. Every <em className="text-neon-cyan not-italic">district</em> is a
              domain, every <em className="text-neon-cyan not-italic">building</em> a chapter, every{" "}
              <em className="text-neon-cyan not-italic">floor</em> a concept you can step through at your own pace.
            </motion.p>

            <motion.div
              variants={{
                hidden: { opacity: 0, y: 20 },
                visible: { opacity: 1, y: 0 },
              }}
              className="mt-10 grid grid-cols-3 gap-2 text-left"
            >
              {[
                { k: "Districts", v: "6" },
                { k: "Buildings", v: "16" },
                { k: "Floors", v: "70+" },
              ].map((s) => (
                <div
                  key={s.k}
                  className="glass-strong rounded-md px-4 py-3 min-w-[120px]"
                >
                  <div className="font-mono text-[9px] uppercase tracking-[0.25em] text-white/40">
                    {s.k}
                  </div>
                  <div className="font-heading text-2xl font-semibold tabular-nums text-white">
                    {s.v}
                  </div>
                </div>
              ))}
            </motion.div>

            <motion.div
              variants={{
                hidden: { opacity: 0, y: 20 },
                visible: { opacity: 1, y: 0 },
              }}
              className="mt-10 flex items-center gap-3"
            >
              <motion.button
                onClick={enterCity}
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.985 }}
                className="group inline-flex items-center gap-3 rounded-lg px-7 py-3.5 font-heading text-[13px] font-semibold uppercase tracking-[0.3em] text-white transition-all"
                style={{
                  background:
                    "linear-gradient(135deg, rgba(0,229,255,0.15), rgba(59,130,246,0.12))",
                  border: "1px solid rgba(0,229,255,0.45)",
                  boxShadow:
                    "0 0 32px rgba(0, 229, 255, 0.25), inset 0 0 20px rgba(0, 229, 255, 0.08)",
                }}
              >
                <Building2 size={14} className="text-neon-cyan" />
                Enter the City
                <ArrowRight
                  size={14}
                  className="text-neon-cyan transition-transform duration-300 group-hover:translate-x-1"
                />
              </motion.button>
              <motion.button
                onClick={() => {
                  enterCity();
                  setRoadmap(true);
                }}
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.985 }}
                className="group inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.03] px-5 py-3.5 font-heading text-[12px] font-semibold uppercase tracking-[0.3em] text-white/75 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                <Map size={13} className="text-neon-cyan" />
                New here? Start with the roadmap
              </motion.button>
            </motion.div>

            <motion.div
              variants={{
                hidden: { opacity: 0 },
                visible: { opacity: 1 },
              }}
              className="mt-8 font-mono text-[10px] uppercase tracking-[0.3em] text-white/30"
            >
              inspired by git-city · crafted by atharv shukla
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
