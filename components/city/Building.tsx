"use client";

import * as THREE from "three";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import type { Chapter } from "@/content/types";
import { districts } from "@/content/districts";
import { useCity } from "@/lib/store";

interface Props {
  chapter: Chapter;
}

const HOVER_LIFT = 0.25;

export function Building({ chapter }: Props) {
  const groupRef = useRef<THREE.Group>(null);
  const mainMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const district = useMemo(
    () => districts.find((d) => d.id === chapter.district)!,
    [chapter.district]
  );

  const hoveredSlug = useCity((s) => s.hoveredSlug);
  const selectedSlug = useCity((s) => s.selectedSlug);
  const enabledDistricts = useCity((s) => s.enabledDistricts);
  const hover = useCity((s) => s.hover);
  const select = useCity((s) => s.select);

  const isHovered = hoveredSlug === chapter.slug;
  const isSelected = selectedSlug === chapter.slug;
  const isEnabled = enabledDistricts.has(chapter.district);

  // Pre-compute window pattern positions — deterministic per building
  const windowPattern = useMemo(() => {
    const pts: { x: number; y: number; z: number; side: number }[] = [];
    const [w, d] = chapter.footprint;
    const h = chapter.height;
    // 4 sides, repeat window rows
    const seed = hashSlug(chapter.slug);
    const rnd = mulberry32(seed);
    const rows = Math.max(2, Math.floor(h / 0.6));
    const colsW = Math.max(1, Math.floor(w / 0.5));
    const colsD = Math.max(1, Math.floor(d / 0.5));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < colsW; c++) {
        // front
        if (rnd() > 0.25)
          pts.push({
            x: -w / 2 + 0.25 + c * (w / colsW),
            y: 0.4 + r * 0.6,
            z: d / 2 + 0.01,
            side: 0,
          });
        // back
        if (rnd() > 0.25)
          pts.push({
            x: -w / 2 + 0.25 + c * (w / colsW),
            y: 0.4 + r * 0.6,
            z: -d / 2 - 0.01,
            side: 2,
          });
      }
      for (let c = 0; c < colsD; c++) {
        // left
        if (rnd() > 0.25)
          pts.push({
            x: -w / 2 - 0.01,
            y: 0.4 + r * 0.6,
            z: -d / 2 + 0.25 + c * (d / colsD),
            side: 1,
          });
        // right
        if (rnd() > 0.25)
          pts.push({
            x: w / 2 + 0.01,
            y: 0.4 + r * 0.6,
            z: -d / 2 + 0.25 + c * (d / colsD),
            side: 3,
          });
      }
    }
    return pts;
  }, [chapter]);

  // Subtle flicker on the emissive
  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime;

    const targetY = isHovered || isSelected ? HOVER_LIFT : 0;
    groupRef.current.position.y +=
      (targetY - groupRef.current.position.y) * 0.15;

    if (mainMatRef.current) {
      const base = isEnabled ? 0.18 : 0.05;
      const boost = isHovered || isSelected ? 0.35 : 0;
      const flicker = 0.04 * Math.sin(t * 2 + hashSlug(chapter.slug));
      mainMatRef.current.emissiveIntensity = base + boost + flicker;
    }
  });

  const showLabel = isHovered || isSelected;

  return (
    <group
      ref={groupRef}
      position={[chapter.position[0], 0, chapter.position[1]]}
      onPointerOver={(e) => {
        e.stopPropagation();
        hover(chapter.slug);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        hover(null);
        document.body.style.cursor = "auto";
      }}
      onClick={(e) => {
        e.stopPropagation();
        select(chapter.slug);
      }}
    >
      {/* Glow pad under the building */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry
          args={[Math.max(chapter.footprint[0], chapter.footprint[1]) * 0.9, 32]}
        />
        <meshBasicMaterial
          color={district.color}
          transparent
          opacity={isHovered || isSelected ? 0.22 : 0.08}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* The building body */}
      <BuildingShape chapter={chapter} matRef={mainMatRef} color={district.color} />

      {/* Emissive windows overlay */}
      <group>
        {windowPattern.map((p, i) => (
          <mesh
            key={i}
            position={[p.x, p.y, p.z]}
            rotation={[0, p.side === 1 || p.side === 3 ? Math.PI / 2 : 0, 0]}
          >
            <planeGeometry args={[0.18, 0.32]} />
            <meshBasicMaterial
              color={district.accent}
              transparent
              opacity={isEnabled ? 0.85 : 0.25}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>

      {/* Antenna / beacon for tall buildings */}
      {chapter.height > 6 && (
        <group position={[0, chapter.height + 0.4, 0]}>
          <mesh>
            <cylinderGeometry args={[0.02, 0.02, 0.8, 8]} />
            <meshBasicMaterial color={district.color} />
          </mesh>
          <mesh position={[0, 0.6, 0]}>
            <sphereGeometry args={[0.12, 16, 16]} />
            <meshBasicMaterial color={district.color} />
          </mesh>
        </group>
      )}

      {/* Hover/selected HTML label */}
      {showLabel && (
        <Html
          center
          distanceFactor={12}
          position={[0, chapter.height + 1.4, 0]}
          zIndexRange={[40, 30]}
          occlude={false}
          style={{ pointerEvents: "none" }}
        >
          <div
            className="glass-strong rounded-md px-3 py-1.5 text-xs font-heading whitespace-nowrap"
            style={{
              borderColor: district.color + "66",
              boxShadow: `0 0 18px ${district.color}44`,
              color: "#f5f9ff",
            }}
          >
            <div className="text-[10px] uppercase tracking-[0.18em] opacity-70">
              {district.name}
            </div>
            <div className="text-sm font-semibold">{chapter.title}</div>
          </div>
        </Html>
      )}
    </group>
  );
}

function BuildingShape({
  chapter,
  matRef,
  color,
}: {
  chapter: Chapter;
  matRef: React.MutableRefObject<THREE.MeshStandardMaterial | null>;
  color: string;
}) {
  const [w, d] = chapter.footprint;
  const h = chapter.height;

  const assignMatRef = (mat: THREE.MeshStandardMaterial | null) => {
    matRef.current = mat;
  };
  const material = (
    <meshStandardMaterial
      ref={assignMatRef}
      color="#0d1428"
      emissive={new THREE.Color(color)}
      emissiveIntensity={0.18}
      roughness={0.55}
      metalness={0.25}
    />
  );

  switch (chapter.shape) {
    case "tower":
      return (
        <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          {material}
        </mesh>
      );
    case "slab":
      return (
        <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[w * 1.2, h, d * 0.8]} />
          {material}
        </mesh>
      );
    case "pyramid":
      return (
        <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.1, w * 0.7, h, 4]} />
          {material}
        </mesh>
      );
    case "dome":
      return (
        <group>
          <mesh position={[0, h / 2 - 0.4, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[w * 0.5, w * 0.55, h - 0.8, 24]} />
            {material}
          </mesh>
          <mesh position={[0, h - 0.4, 0]} castShadow receiveShadow>
            <sphereGeometry
              args={[w * 0.5, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]}
            />
            {material}
          </mesh>
        </group>
      );
    case "cluster":
      return (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            {material}
          </mesh>
          <mesh position={[w * 0.45, h * 0.35, 0]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.5, h * 0.7, d * 0.6]} />
            {material}
          </mesh>
        </group>
      );
    default:
      return null;
  }
}

// Small util — deterministic PRNG so window pattern is stable per reload.
function hashSlug(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h = (h ^ s.charCodeAt(i)) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}
function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
