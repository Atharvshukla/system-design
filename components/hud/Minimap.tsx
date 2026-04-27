"use client";

import { motion } from "framer-motion";
import { chapters } from "@/content/chapters";
import { districts } from "@/content/districts";
import { useCity } from "@/lib/store";

const MAP_SIZE = 180;
const WORLD_SPAN = 70; // world units mapped to MAP_SIZE

function worldToMap(x: number, z: number) {
  const mx = MAP_SIZE / 2 + (x / WORLD_SPAN) * MAP_SIZE;
  const my = MAP_SIZE / 2 + (z / WORLD_SPAN) * MAP_SIZE;
  return { mx, my };
}

export function Minimap() {
  const hovered = useCity((s) => s.hoveredSlug);
  const selected = useCity((s) => s.selectedSlug);
  const enabled = useCity((s) => s.enabledDistricts);
  const select = useCity((s) => s.select);
  const hover = useCity((s) => s.hover);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.45 }}
      className="glass pointer-events-auto absolute bottom-5 left-5 z-20 rounded-lg p-3"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[9px] uppercase tracking-[0.3em] text-white/50">
          City Map
        </span>
        <span className="font-mono text-[9px] text-white/30">01-16</span>
      </div>
      <svg
        width={MAP_SIZE}
        height={MAP_SIZE}
        viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
        className="rounded-md"
        style={{ background: "rgba(3, 5, 15, 0.5)" }}
      >
        {/* Grid lines */}
        <defs>
          <pattern
            id="minigrid"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 20 0 L 0 0 0 20"
              fill="none"
              stroke="rgba(255,255,255,0.05)"
              strokeWidth="0.5"
            />
          </pattern>
        </defs>
        <rect width={MAP_SIZE} height={MAP_SIZE} fill="url(#minigrid)" />

        {/* District halos */}
        {districts.map((d) => {
          const { mx, my } = worldToMap(d.center[0], d.center[1]);
          return (
            <circle
              key={d.id}
              cx={mx}
              cy={my}
              r={36}
              fill={d.color}
              opacity={0.08}
            />
          );
        })}

        {/* Roads from center */}
        {districts
          .filter((d) => d.id !== "fundamentals")
          .map((d) => {
            const center = worldToMap(0, 0);
            const target = worldToMap(d.center[0], d.center[1]);
            return (
              <line
                key={d.id}
                x1={center.mx}
                y1={center.my}
                x2={target.mx}
                y2={target.my}
                stroke={d.color}
                strokeWidth={0.8}
                opacity={0.3}
              />
            );
          })}

        {/* Buildings */}
        {chapters.map((c) => {
          const district = districts.find((d) => d.id === c.district)!;
          const { mx, my } = worldToMap(c.position[0], c.position[1]);
          const active = enabled.has(c.district);
          const isActive = hovered === c.slug || selected === c.slug;
          return (
            <g
              key={c.slug}
              onClick={() => select(c.slug)}
              onMouseEnter={() => hover(c.slug)}
              onMouseLeave={() => hover(null)}
              style={{ cursor: "pointer" }}
            >
              <circle
                cx={mx}
                cy={my}
                r={isActive ? 6 : 3.5}
                fill={district.color}
                opacity={active ? (isActive ? 1 : 0.8) : 0.25}
                style={{
                  filter: isActive
                    ? `drop-shadow(0 0 6px ${district.color})`
                    : undefined,
                  transition: "all 180ms ease",
                }}
              />
              {isActive && (
                <circle
                  cx={mx}
                  cy={my}
                  r={10}
                  fill="none"
                  stroke={district.color}
                  strokeWidth={1}
                  opacity={0.6}
                />
              )}
            </g>
          );
        })}
      </svg>
      {/* Coordinates indicator */}
      <div className="mt-2 flex items-center justify-between font-mono text-[9px] text-white/40">
        <span>N ↑</span>
        <span className="tabular-nums">
          {hovered ? hovered : selected ? selected : "— idle —"}
        </span>
      </div>
    </motion.div>
  );
}
