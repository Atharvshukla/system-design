"use client";

import * as THREE from "three";
import { Html } from "@react-three/drei";
import { districts } from "@/content/districts";

/** District name labels floating above their centers. */
export function DistrictMarkers() {
  return (
    <group>
      {districts.map((d) => (
        <group key={d.id} position={[d.center[0], 0, d.center[1]]}>
          {/* Ground beacon ring */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
            <ringGeometry args={[15.8, 16.2, 64]} />
            <meshBasicMaterial
              color={d.color}
              transparent
              opacity={0.35}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          {/* Vertical beacon line */}
          <mesh position={[0, 10, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 20, 8]} />
            <meshBasicMaterial
              color={d.color}
              transparent
              opacity={0.15}
              depthWrite={false}
            />
          </mesh>
          {/* District nameplate */}
          <Html
            center
            distanceFactor={22}
            position={[0, 0.2, 0]}
            zIndexRange={[20, 10]}
            style={{ pointerEvents: "none" }}
          >
            <div
              className="font-heading whitespace-nowrap tracking-[0.35em] uppercase text-[11px] opacity-80"
              style={{ color: d.color, textShadow: `0 0 12px ${d.color}` }}
            >
              {d.name}
            </div>
          </Html>
        </group>
      ))}
    </group>
  );
}
