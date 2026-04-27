"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { useCity } from "@/lib/store";

export function HelpModal() {
  const visible = useCity((s) => s.helpVisible);
  const setHelp = useCity((s) => s.setHelp);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-sm"
          onClick={() => setHelp(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="glass-strong relative z-10 w-[520px] rounded-xl p-8"
            onClick={(e) => e.stopPropagation()}
            style={{ boxShadow: "0 30px 80px rgba(0,0,0,0.6)" }}
          >
            <button
              onClick={() => setHelp(false)}
              className="absolute right-4 top-4 rounded-md p-1.5 text-white/50 transition-colors hover:bg-white/5 hover:text-white"
              aria-label="Close help"
            >
              <X size={16} />
            </button>
            <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.35em] text-neon-cyan">
              About
            </div>
            <h2 className="font-heading text-2xl font-semibold text-white tracking-tight">
              How to explore Sysopolis
            </h2>
            <div className="mt-5 space-y-3 text-[14px] leading-relaxed text-white/70">
              <p>
                Every <strong className="text-white">building</strong> is a
                system design chapter. Click any building to land on it — the
                camera flies in and the reading panel slides out from the right.
              </p>
              <p>
                Each chapter is organized as{" "}
                <strong className="text-white">floors</strong>. Walk them top to
                bottom, or jump directly via the floor navigator inside the
                panel.
              </p>
              <p>
                Use the <strong className="text-white">district legend</strong>{" "}
                on the right to dim whole regions. Use the{" "}
                <strong className="text-white">minimap</strong> on the bottom
                left as a fast navigator.
              </p>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-white/55">
              <Kbd label="Click" action="Open building" />
              <Kbd label="Esc" action="Close reader" />
              <Kbd label="Drag" action="Orbit" />
              <Kbd label="Scroll" action="Zoom" />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Kbd({ label, action }: { label: string; action: string }) {
  return (
    <div className="flex items-center gap-2 rounded-md bg-white/[0.03] px-3 py-2">
      <span className="rounded border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-neon-cyan">
        {label}
      </span>
      <span className="text-white/60">{action}</span>
    </div>
  );
}
