"use client";

import * as THREE from "three";
import { useMemo } from "react";
import { districts } from "@/content/districts";

/**
 * Streets connecting each district center back to the Fundamentals plaza.
 * Thin emissive ribbons on the ground.
 */
export function Roads() {
  const roads = useMemo(() => {
    const center = districts.find((d) => d.id === "fundamentals")!;
    return districts
      .filter((d) => d.id !== "fundamentals")
      .map((d) => {
        const [x1, z1] = center.center;
        const [x2, z2] = d.center;
        const mid: [number, number] = [(x1 + x2) / 2, (z1 + z2) / 2];
        const length = Math.hypot(x2 - x1, z2 - z1);
        const angle = Math.atan2(z2 - z1, x2 - x1);
        return { id: d.id, mid, length, angle, color: d.color };
      });
  }, []);

  return (
    <group>
      {roads.map((r) => (
        <group
          key={r.id}
          position={[r.mid[0], 0.05, r.mid[1]]}
          rotation={[-Math.PI / 2, 0, -r.angle]}
        >
          {/* Road base */}
          <mesh>
            <planeGeometry args={[r.length, 1.6]} />
            <meshStandardMaterial
              color="#0b1226"
              roughness={0.9}
              metalness={0.05}
            />
          </mesh>
          {/* Glowing median line */}
          <mesh position={[0, 0, 0.01]}>
            <planeGeometry args={[r.length - 2, 0.08]} />
            <meshBasicMaterial
              color={r.color}
              transparent
              opacity={0.45}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
