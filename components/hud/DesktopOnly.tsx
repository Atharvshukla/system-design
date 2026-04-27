"use client";

import { useEffect, useState } from "react";
import { Monitor } from "lucide-react";

export function DesktopOnly() {
  const [tooSmall, setTooSmall] = useState(false);

  useEffect(() => {
    const check = () => setTooSmall(window.innerWidth < 1100);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  if (!tooSmall) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#03050f]">
      <div className="max-w-md px-8 text-center">
        <div
          className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-xl glass-strong"
          style={{ boxShadow: "0 0 40px rgba(0,229,255,0.3)" }}
        >
          <Monitor size={28} className="text-neon-cyan" />
        </div>
        <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.35em] text-neon-cyan">
          Desktop experience
        </div>
        <h2 className="mb-3 font-heading text-2xl font-semibold text-white">
          Open Sysopolis on a laptop
        </h2>
        <p className="text-[14px] leading-relaxed text-white/60">
          The city was designed to be walked with a mouse at 1100px or wider.
          Come back on a laptop to explore every district, building, and floor
          in full.
        </p>
      </div>
    </div>
  );
}
