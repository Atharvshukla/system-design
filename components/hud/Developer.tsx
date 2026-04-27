"use client";

import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { X, Linkedin, Building2, Sparkles, ArrowUpRight, MapPin } from "lucide-react";
import { useCity } from "@/lib/store";

const TYPING_LINES = [
  "> establishing connection...",
  "> scanning city blueprints...",
  "> architect identified: atharv shukla",
  "> access granted.",
];

export function Developer() {
  const visible = useCity((s) => s.devVisible);
  const setDev = useCity((s) => s.setDev);
  const [lineIndex, setLineIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);

  useEffect(() => {
    if (visible) {
      setLineIndex(0);
      setCharIndex(0);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    if (lineIndex >= TYPING_LINES.length) return;
    const currentLine = TYPING_LINES[lineIndex];
    if (charIndex < currentLine.length) {
      const t = setTimeout(() => setCharIndex((c) => c + 1), 22);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      setLineIndex((i) => i + 1);
      setCharIndex(0);
    }, 320);
    return () => clearTimeout(t);
  }, [visible, lineIndex, charIndex]);

  const done = lineIndex >= TYPING_LINES.length;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[55] flex items-center justify-center bg-black/55 backdrop-blur-sm"
          onClick={() => setDev(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-[640px] overflow-hidden rounded-2xl"
            onClick={(e) => e.stopPropagation()}
            style={{
              background:
                "linear-gradient(155deg, rgba(10,14,31,0.94) 0%, rgba(5,8,20,0.96) 100%)",
              border: "1px solid rgba(0,229,255,0.28)",
              boxShadow:
                "0 40px 120px rgba(0,0,0,0.72), 0 0 60px rgba(0,229,255,0.18), inset 0 0 40px rgba(0,229,255,0.04)",
            }}
          >
            {/* Grid backdrop */}
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  "linear-gradient(rgba(0,229,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(0,229,255,0.5) 1px, transparent 1px)",
                backgroundSize: "32px 32px",
                maskImage:
                  "radial-gradient(ellipse at 50% 30%, black 30%, transparent 80%)",
                WebkitMaskImage:
                  "radial-gradient(ellipse at 50% 30%, black 30%, transparent 80%)",
              }}
            />

            {/* Top ribbon */}
            <div
              className="h-[3px] w-full"
              style={{
                background:
                  "linear-gradient(90deg, transparent, #00E5FF 25%, #A78BFA 55%, #10E5A4 80%, transparent)",
                boxShadow: "0 0 16px rgba(0,229,255,0.45)",
              }}
            />

            <button
              onClick={() => setDev(false)}
              className="absolute right-4 top-4 z-20 rounded-md p-1.5 text-white/40 transition-colors hover:bg-white/5 hover:text-white"
              aria-label="Close"
            >
              <X size={16} />
            </button>

            {/* Header — terminal */}
            <div className="relative px-8 pt-7">
              <div className="mb-4 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.35em] text-neon-cyan">
                <Sparkles size={10} />
                The architect
              </div>

              <div className="mb-7 rounded-md border border-white/10 bg-black/55 px-4 py-3 font-mono text-[11.5px] leading-relaxed text-neon-cyan">
                {TYPING_LINES.map((line, idx) => (
                  <div key={idx} className="whitespace-pre">
                    {idx < lineIndex ? line : null}
                    {idx === lineIndex ? (
                      <>
                        {line.slice(0, charIndex)}
                        <span className="inline-block w-[6px] translate-y-[1px] bg-neon-cyan animate-flicker h-[11px] align-middle ml-0.5" />
                      </>
                    ) : null}
                    {idx > lineIndex ? "\u00A0" : null}
                  </div>
                ))}
              </div>
            </div>

            {/* Body — split: photo hero + info */}
            <motion.div
              className="relative px-8 pb-8"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: done ? 1 : 0, y: done ? 0 : 10 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
            >
              <div className="flex gap-6">
                {/* Photo hero */}
                <div className="relative flex-shrink-0">
                  <PortraitFrame />
                </div>

                {/* Identity block */}
                <div className="flex flex-1 min-w-0 flex-col justify-center">
                  <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/45">
                    Software engineer · builder
                  </div>
                  <h2 className="mt-1 font-heading text-[30px] font-semibold leading-[1.0] tracking-tight text-white">
                    Atharv{" "}
                    <span className="text-neon-cyan text-glow-cyan">Shukla</span>
                  </h2>
                  <div className="mt-2 inline-flex items-center gap-1.5 font-mono text-[11px] text-white/50">
                    <Building2 size={11} className="text-neon-cyan" />
                    Architect of Sysopolis
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1.5 font-mono text-[10px] text-white/35">
                    <MapPin size={10} />
                    @iamatharv
                  </div>

                  {/* Bio */}
                  <p className="mt-4 text-[13px] leading-relaxed text-white/65">
                    Built Sysopolis because distributed systems are easier
                    to reason about as{" "}
                    <span className="text-white">
                      buildings you can walk through
                    </span>{" "}
                    than as bullet points in a book.
                  </p>
                </div>
              </div>

              {/* Stat chips */}
              <div className="mt-6 grid grid-cols-3 gap-2">
                <StatChip label="Districts" value="6" />
                <StatChip label="Buildings" value="24" />
                <StatChip label="Floors" value="190+" />
              </div>

              {/* Actions */}
              <div className="mt-6 flex items-center gap-2">
                <a
                  href="https://www.linkedin.com/in/iamatharv/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex flex-1 items-center justify-center gap-2 rounded-md px-5 py-3 font-heading text-[12px] font-semibold uppercase tracking-[0.25em] text-white transition-all"
                  style={{
                    background:
                      "linear-gradient(135deg, rgba(10,102,194,0.28), rgba(0,229,255,0.12))",
                    border: "1px solid rgba(10,102,194,0.55)",
                    boxShadow: "0 0 22px rgba(10,102,194,0.22)",
                  }}
                >
                  <Linkedin
                    size={14}
                    className="text-[#0A66C2] transition-transform duration-300 group-hover:-translate-y-0.5"
                  />
                  Connect on LinkedIn
                  <ArrowUpRight
                    size={12}
                    className="transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </a>
                <button
                  onClick={() => setDev(false)}
                  className="rounded-md border border-white/10 bg-white/[0.02] px-5 py-3 font-heading text-[12px] font-semibold uppercase tracking-[0.25em] text-white/55 transition-colors hover:bg-white/5 hover:text-white"
                >
                  Back to city
                </button>
              </div>

              {/* Signature footer */}
              <div className="mt-6 flex items-center justify-between border-t border-white/5 pt-4 font-mono text-[9.5px] uppercase tracking-[0.3em] text-white/35">
                <span>Crafted in the open</span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-1 w-1 animate-flicker rounded-full bg-neon-cyan" />
                  online
                </span>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PortraitFrame() {
  return (
    <div className="relative">
      {/* Cyan rim-light backdrop */}
      <div
        className="absolute -inset-1 rounded-[14px]"
        style={{
          background:
            "linear-gradient(135deg, rgba(0,229,255,0.55), rgba(167,139,250,0.35), rgba(0,229,255,0.25))",
          filter: "blur(14px)",
          opacity: 0.5,
        }}
      />

      {/* Outer frame */}
      <div
        className="relative overflow-hidden rounded-[12px]"
        style={{
          width: 172,
          height: 220,
          border: "1px solid rgba(0,229,255,0.55)",
          boxShadow:
            "0 0 28px rgba(0,229,255,0.28), inset 0 0 20px rgba(0,229,255,0.06)",
        }}
      >
        {/* The photo */}
        <Image
          src="/atharv.jpg"
          alt="Atharv Shukla"
          width={344}
          height={440}
          priority
          className="h-full w-full object-cover"
          style={{
            filter:
              "grayscale(100%) contrast(1.08) brightness(0.94) sepia(0.08) hue-rotate(165deg) saturate(1.6)",
          }}
        />

        {/* Scanlines overlay */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "repeating-linear-gradient(0deg, rgba(0,229,255,0.06) 0px, rgba(0,229,255,0.06) 1px, transparent 1px, transparent 3px)",
            mixBlendMode: "screen",
          }}
        />

        {/* Bottom gradient fade */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16"
          style={{
            background:
              "linear-gradient(to top, rgba(5,8,20,0.85), transparent)",
          }}
        />

        {/* Corner brackets */}
        <CornerBracket className="top-1.5 left-1.5" rotate={0} />
        <CornerBracket className="top-1.5 right-1.5" rotate={90} />
        <CornerBracket className="bottom-1.5 right-1.5" rotate={180} />
        <CornerBracket className="bottom-1.5 left-1.5" rotate={270} />

        {/* ID tag overlay */}
        <div className="absolute bottom-2 left-2 right-2 z-10 flex items-center justify-between font-mono text-[8.5px] uppercase tracking-[0.2em] text-neon-cyan opacity-80">
          <span>ID://AS·01</span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-1 w-1 animate-flicker rounded-full bg-neon-emerald" />
            live
          </span>
        </div>
      </div>

      {/* Online pulse */}
      <span className="absolute -right-1 -top-1 z-10 flex h-3.5 w-3.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-neon-emerald opacity-65" />
        <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-neon-emerald shadow-[0_0_10px_#10E5A4]" />
      </span>
    </div>
  );
}

function CornerBracket({
  className = "",
  rotate = 0,
}: {
  className?: string;
  rotate?: number;
}) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 10 10"
      className={`pointer-events-none absolute ${className}`}
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      <path
        d="M0 3 L0 0 L3 0"
        stroke="#00E5FF"
        strokeWidth="1.2"
        fill="none"
        style={{ filter: "drop-shadow(0 0 2px rgba(0,229,255,0.8))" }}
      />
    </svg>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-white/8 bg-white/[0.02] px-3 py-2">
      <div className="font-mono text-[9px] uppercase tracking-[0.26em] text-white/40">
        {label}
      </div>
      <div className="font-heading text-lg font-semibold tabular-nums text-white">
        {value}
      </div>
    </div>
  );
}
