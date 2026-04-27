"use client";

import { motion } from "framer-motion";
import { MousePointerClick, Move3d, ZoomIn, Info } from "lucide-react";
import { useCity } from "@/lib/store";

const HINTS = [
  { icon: MousePointerClick, label: "Click", action: "Open a building" },
  { icon: Move3d, label: "Drag", action: "Orbit the city" },
  { icon: ZoomIn, label: "Scroll", action: "Zoom in / out" },
];

export function Hints() {
  const setHelp = useCity((s) => s.setHelp);
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.55 }}
      className="pointer-events-auto absolute bottom-5 right-5 z-20 flex items-center gap-2"
    >
      {HINTS.map((h) => (
        <div
          key={h.label}
          className="glass rounded-md px-3 py-2 font-mono text-[10px] text-white/70"
        >
          <div className="flex items-center gap-2">
            <h.icon size={12} className="text-neon-cyan opacity-80" />
            <div>
              <span className="uppercase tracking-[0.2em] text-white/50">
                {h.label}
              </span>
              <span className="ml-1.5 text-white/75">{h.action}</span>
            </div>
          </div>
        </div>
      ))}
      <button
        onClick={() => setHelp(true)}
        className="glass rounded-md px-3 py-2 font-mono text-[10px] uppercase tracking-[0.25em] text-white/70 transition-colors hover:text-white hover:bg-white/5"
      >
        <div className="flex items-center gap-1.5">
          <Info size={12} className="text-neon-cyan" />
          About
        </div>
      </button>
    </motion.div>
  );
}
