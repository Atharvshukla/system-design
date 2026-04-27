"use client";

import * as THREE from "three";
import { useMemo } from "react";
import { districts } from "@/content/districts";

export function Ground() {
  const districtGlows = useMemo(
    () =>
      districts.map((d) => ({
        id: d.id,
        color: d.color,
        x: d.center[0],
        z: d.center[1],
      })),
    []
  );

  return (
    <group>
      {/* Dark ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[240, 240]} />
        <meshStandardMaterial
          color="#060915"
          roughness={0.95}
          metalness={0.1}
        />
      </mesh>

      {/* Subtle grid overlay using lines */}
      <gridHelper
        args={[240, 60, "#0f1a33", "#0a1226"]}
        position={[0, 0.02, 0]}
      />

      {/* District glow pads — soft colored discs under each district */}
      {districtGlows.map((d) => (
        <mesh
          key={d.id}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[d.x, 0.04, d.z]}
        >
          <circleGeometry args={[16, 48]} />
          <meshBasicMaterial
            color={d.color}
            transparent
            opacity={0.04}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
