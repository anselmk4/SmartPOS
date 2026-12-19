"use client";

import React, { useRef, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox, useTexture } from "@react-three/drei";
import type { DynamicImageAsset, LandingChapterId } from "@/config/landing-media";

interface DynamicImageCard3DProps {
  asset: DynamicImageAsset;
  activeChapterRef: React.MutableRefObject<LandingChapterId>;
  scrollVelocityRef: React.MutableRefObject<number>;
  index: number;
}

export default function DynamicImageCard3D({
  asset,
  activeChapterRef,
  scrollVelocityRef,
  index,
}: DynamicImageCard3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const screenMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rimMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const hoveredRef = useRef(false);

  const texture = useTexture(asset.src);

  useMemo(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
  }, [texture]);

  const width = 2.6;
  const height = width / asset.aspect;
  const accentColor = useMemo(() => new THREE.Color(asset.accentColor), [asset.accentColor]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const isActive = activeChapterRef.current === asset.chapter;
    const t = state.clock.elapsedTime;
    const clampedDelta = Math.min(delta, 0.05);

    // Target transform: active card glides closer to foreground; inactive cards drift gently in background
    const targetScale = isActive ? (hoveredRef.current ? 1.06 : 1.0) : 0.42;
    const targetZ = isActive ? asset.position[2] : asset.position[2] - 4.5;
    const targetY =
      asset.position[1] +
      Math.sin(t * 0.8 + index * 1.4) * (isActive ? 0.09 : 0.14);
    const targetX = asset.position[0] * (isActive ? 1 : 1.35);

    group.position.x = THREE.MathUtils.lerp(group.position.x, targetX, clampedDelta * 3.5);
    group.position.y = THREE.MathUtils.lerp(group.position.y, targetY, clampedDelta * 3.5);
    group.position.z = THREE.MathUtils.lerp(group.position.z, targetZ, clampedDelta * 3.5);

    const s = THREE.MathUtils.lerp(group.scale.x, targetScale, clampedDelta * 4.0);
    group.scale.setScalar(s);

    // Subtle scroll-velocity + pointer tilt
    const velTilt = THREE.MathUtils.clamp(scrollVelocityRef.current * 0.008, -0.15, 0.15);
    const pointerX = state.pointer.x * 0.12;
    const pointerY = state.pointer.y * 0.08;

    group.rotation.x = THREE.MathUtils.lerp(
      group.rotation.x,
      asset.rotation[0] + velTilt - pointerY,
      clampedDelta * 4
    );
    group.rotation.y = THREE.MathUtils.lerp(
      group.rotation.y,
      asset.rotation[1] + pointerX,
      clampedDelta * 4
    );
    group.rotation.z = THREE.MathUtils.lerp(group.rotation.z, asset.rotation[2], clampedDelta * 4);

    if (screenMatRef.current) {
      const targetOpacity = isActive ? 0.96 : 0.08;
      screenMatRef.current.opacity = THREE.MathUtils.lerp(
        screenMatRef.current.opacity,
        targetOpacity,
        clampedDelta * 4.5
      );
    }

    if (rimMatRef.current) {
      const targetEmissive = isActive ? 0.55 : 0.05;
      rimMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        rimMatRef.current.emissiveIntensity,
        targetEmissive,
        clampedDelta * 4
      );
    }
  });

  return (
    <group
      ref={groupRef}
      position={[asset.position[0], asset.position[1], asset.position[2] - 4]}
      rotation={asset.rotation}
      scale={0.5}
      onPointerOver={() => {
        hoveredRef.current = true;
      }}
      onPointerOut={() => {
        hoveredRef.current = false;
      }}
    >
      {/* Sleek metallic/glass bezel */}
      <RoundedBox args={[width + 0.14, height + 0.14, 0.08]} radius={0.08} smoothness={1}>
        <meshStandardMaterial
          ref={rimMatRef}
          color="#0f172a"
          metalness={0.65}
          roughness={0.25}
          emissive={accentColor}
          emissiveIntensity={0.35}
          transparent
          opacity={0.9}
        />
      </RoundedBox>

      {/* Dynamic GlobalPOS Image Texture Plane */}
      <mesh position={[0, 0, 0.045]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          ref={screenMatRef}
          map={texture}
          transparent
          opacity={0.0}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
