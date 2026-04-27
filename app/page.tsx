"use client";

import dynamic from "next/dynamic";
import { Header } from "@/components/hud/Header";
import { Legend } from "@/components/hud/Legend";
import { Minimap } from "@/components/hud/Minimap";
import { Hints } from "@/components/hud/Hints";
import { Intro } from "@/components/hud/Intro";
import { HelpModal } from "@/components/hud/HelpModal";
import { Roadmap } from "@/components/hud/Roadmap";
import { Developer } from "@/components/hud/Developer";
import { DesktopOnly } from "@/components/hud/DesktopOnly";
import { ChapterPanel } from "@/components/reading/ChapterPanel";

// Avoid SSR for the 3D canvas — Three.js depends on window/WebGL.
const CityScene = dynamic(
  () => import("@/components/city/CityScene").then((m) => m.CityScene),
  { ssr: false, loading: () => <CanvasFallback /> }
);

export default function Home() {
  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#03050f]">
      {/* 3D city fills the viewport */}
      <div className="absolute inset-0">
        <CityScene />
      </div>

      {/* Vignette over the canvas for depth */}
      <div className="vignette pointer-events-none absolute inset-0" />
      <div className="scanlines pointer-events-none absolute inset-0 opacity-40" />

      {/* HUD */}
      <Header />
      <Legend />
      <Minimap />
      <Hints />

      {/* Reader */}
      <ChapterPanel />

      {/* Overlays */}
      <Roadmap />
      <Developer />
      <HelpModal />
      <Intro />
      <DesktopOnly />
    </main>
  );
}

function CanvasFallback() {
  return (
    <div className="grid-radial absolute inset-0 flex items-center justify-center">
      <div className="text-center">
        <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.35em] text-neon-cyan">
          <span className="inline-block h-1.5 w-1.5 animate-flicker rounded-full bg-neon-cyan shadow-[0_0_8px_#00E5FF]" />
          booting the city
        </div>
      </div>
    </div>
  );
}
