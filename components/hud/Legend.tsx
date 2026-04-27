"use client";

import { motion } from "framer-motion";
import { districts } from "@/content/districts";
import { chapters } from "@/content/chapters";
import { useCity } from "@/lib/store";
import { cn } from "@/lib/utils";

export function Legend() {
  const enabled = useCity((s) => s.enabledDistricts);
  const toggle = useCity((s) => s.toggleDistrict);

  return (
    <motion.aside
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, delay: 0.35 }}
      className="glass pointer-events-auto absolute right-5 top-[72px] z-20 w-[260px] rounded-lg p-3"
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="font-mono text-[9px] uppercase tracking-[0.3em] text-white/50">
          Districts
        </div>
        <div className="font-mono text-[9px] text-white/30">toggle to filter</div>
      </div>
      <ul className="space-y-1">
        {districts.map((d) => {
          const active = enabled.has(d.id);
          const count = chapters.filter((c) => c.district === d.id).length;
          return (
            <li key={d.id}>
              <button
                onClick={() => toggle(d.id)}
                className={cn(
                  "group w-full rounded-md px-2.5 py-2 text-left transition-colors",
                  active
                    ? "bg-white/5 hover:bg-white/[0.08]"
                    : "bg-transparent opacity-40 hover:opacity-70"
                )}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
                    style={{
                      background: d.color,
                      boxShadow: active ? `0 0 10px ${d.color}` : "none",
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-heading text-[13px] font-semibold text-white/90 leading-tight">
                      {d.name}
                    </div>
                    <div className="font-mono text-[10px] leading-tight text-white/40 truncate">
                      {d.tagline}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-white/40 tabular-nums">
                    {count}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </motion.aside>
  );
}
