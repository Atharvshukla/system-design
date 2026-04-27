"use client";

import { motion } from "framer-motion";
import { Building2, Sparkles, Map, User } from "lucide-react";
import { chapters } from "@/content/chapters";
import { districts } from "@/content/districts";
import { useCity } from "@/lib/store";

export function Header() {
  const setRoadmap = useCity((s) => s.setRoadmap);
  const setDev = useCity((s) => s.setDev);

  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.2 }}
      className="pointer-events-none absolute left-0 right-0 top-0 z-20 flex items-center justify-between px-6 pt-5"
    >
      <div className="pointer-events-auto flex items-center gap-3">
        <div
          className="relative flex h-10 w-10 items-center justify-center rounded-lg glass-strong"
          style={{ boxShadow: "0 0 22px rgba(0,229,255,0.35)" }}
        >
          <Building2 size={18} className="text-neon-cyan" />
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-flicker rounded-full bg-neon-cyan" />
        </div>
        <div>
          <div className="font-heading text-[13px] font-semibold tracking-[0.22em] text-white uppercase">
            Sys<span className="text-neon-cyan text-glow-cyan">opolis</span>
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/45">
            Walk the streets of distributed systems
          </div>
        </div>

        {/* Primary CTAs — sit next to the brand so they're unmissable */}
        <div className="ml-3 flex items-center gap-2 border-l border-white/10 pl-3">
          <button
            onClick={() => setRoadmap(true)}
            className="group inline-flex items-center gap-2 rounded-md px-3 py-2 font-heading text-[11px] font-semibold uppercase tracking-[0.22em] text-white/85 transition-all"
            style={{
              background:
                "linear-gradient(135deg, rgba(0,229,255,0.18), rgba(0,229,255,0.04))",
              border: "1px solid rgba(0,229,255,0.4)",
              boxShadow: "0 0 18px rgba(0,229,255,0.18)",
            }}
          >
            <Map
              size={13}
              className="text-neon-cyan transition-transform duration-300 group-hover:rotate-[8deg]"
            />
            Roadmap
          </button>
          <button
            onClick={() => setDev(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 font-heading text-[11px] font-semibold uppercase tracking-[0.22em] text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <User size={12} className="text-neon-cyan" />
            Architect
          </button>
        </div>
      </div>

      <div className="pointer-events-auto flex items-center gap-3">
        <Stat label="Districts" value={districts.length.toString()} />
        <Stat label="Buildings" value={chapters.length.toString()} />
        <Stat
          label="Floors"
          value={chapters
            .reduce((acc, c) => acc + c.floors.length, 0)
            .toString()}
          icon={<Sparkles size={10} />}
        />
      </div>
    </motion.header>
  );
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="glass rounded-md px-3 py-1.5">
      <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.25em] text-white/50">
        {icon}
        {label}
      </div>
      <div className="font-heading text-base font-semibold tabular-nums text-white">
        {value}
      </div>
    </div>
  );
}
