"use client";

import * as THREE from "three";
import { useEffect, useRef } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useCity } from "@/lib/store";
import { chapterBySlug } from "@/content/chapters";

export function CameraController() {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const focusSlug = useCity((s) => s.focusSlug);

  const targetPos = useRef(new THREE.Vector3(0, 0, 0));
  const targetCam = useRef(new THREE.Vector3(38, 34, 38));
  const animating = useRef(false);

  // Set initial position
  useEffect(() => {
    camera.position.set(38, 34, 38);
    camera.lookAt(0, 0, 0);
  }, [camera]);

  useEffect(() => {
    if (!focusSlug) {
      // Reset to overview
      targetPos.current.set(0, 0, 0);
      targetCam.current.set(38, 34, 38);
      animating.current = true;
      return;
    }
    const ch = chapterBySlug.get(focusSlug);
    if (!ch) return;
    const [x, z] = ch.position;
    targetPos.current.set(x, ch.height * 0.35, z);
    // Approach from an isometric NE angle, offset reading-panel-aware to the left
    const approach = new THREE.Vector3(x + 14, ch.height * 0.9 + 8, z + 14);
    targetCam.current.copy(approach);
    animating.current = true;
  }, [focusSlug]);

  useFrame(() => {
    if (!controls.current || !animating.current) return;
    // Lerp camera position and target
    camera.position.lerp(targetCam.current, 0.06);
    controls.current.target.lerp(targetPos.current, 0.06);
    controls.current.update();
    if (
      camera.position.distanceTo(targetCam.current) < 0.1 &&
      controls.current.target.distanceTo(targetPos.current) < 0.1
    ) {
      animating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controls}
      enablePan={true}
      enableRotate={true}
      enableZoom={true}
      minDistance={10}
      maxDistance={90}
      minPolarAngle={Math.PI * 0.12}
      maxPolarAngle={Math.PI * 0.48}
      rotateSpeed={0.6}
      zoomSpeed={0.8}
      panSpeed={0.8}
      enableDamping
      dampingFactor={0.08}
    />
  );
}
