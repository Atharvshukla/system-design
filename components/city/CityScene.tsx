"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import { Ground } from "./Ground";
import { Roads } from "./Roads";
import { Building } from "./Building";
import { Particles } from "./Particles";
import { CameraController } from "./CameraController";
import { DistrictMarkers } from "./DistrictMarker";
import { chapters } from "@/content/chapters";

export function CityScene() {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={{ position: [38, 34, 38], fov: 42, near: 0.1, far: 400 }}
    >
      {/* Sky / atmosphere */}
      <color attach="background" args={["#03050f"]} />
      <fog attach="fog" args={["#03050f", 45, 160]} />

      {/* Lighting — moonlight + subtle fills */}
      <ambientLight intensity={0.22} color="#5c7dbf" />
      <directionalLight
        position={[40, 60, 20]}
        intensity={0.45}
        color="#b7d6ff"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={1}
        shadow-camera-far={200}
      />
      <hemisphereLight args={["#1a2747", "#05070f", 0.5]} />

      <Suspense fallback={null}>
        <Ground />
        <Roads />
        <DistrictMarkers />
        {chapters.map((c) => (
          <Building key={c.slug} chapter={c} />
        ))}
        <Particles />
      </Suspense>

      <CameraController />
    </Canvas>
  );
}
