"use client";

import React, { Suspense, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { LANDING_3D_IMAGES, type LandingChapterId } from "@/config/landing-media";
import DynamicImageCard3D from "./DynamicImageCard3D";

interface GlobalPos3DStageProps {
  scrollProgressRef: React.MutableRefObject<number>;
  scrollVelocityRef: React.MutableRefObject<number>;
  activeChapterRef: React.MutableRefObject<LandingChapterId>;
  isTablet: boolean;
}

function AmbientDataParticles({ count = 32 }: { count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const particles = useMemo(() => {
    const items: { x: number; y: number; z: number; speed: number; scale: number; phase: number }[] = [];
    for (let i = 0; i < count; i++) {
      items.push({
        x: (Math.sin(i * 12.9898) * 0.5 + (Math.random() - 0.5) * 0.5) * 14,
        y: (Math.random() - 0.5) * 9,
        z: -2 - Math.random() * 8,
        speed: 0.25 + Math.random() * 0.45,
        scale: 0.025 + Math.random() * 0.045,
        phase: Math.random() * Math.PI * 2,
      });
    }
    return items;
  }, [count]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = state.clock.elapsedTime;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      dummy.position.set(
        p.x + Math.sin(t * p.speed + p.phase) * 0.25,
        p.y + Math.cos(t * p.speed * 0.8 + p.phase) * 0.3,
        p.z
      );
      dummy.rotation.set(t * 0.2 + p.phase, t * 0.3, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#3b82f6" transparent opacity={0.22} roughness={0.3} metalness={0.5} />
    </instancedMesh>
  );
}

export default function GlobalPos3DStage({
  scrollProgressRef,
  scrollVelocityRef,
  activeChapterRef,
  isTablet,
}: GlobalPos3DStageProps) {
  const { camera } = useThree();
  const lookAtTarget = useMemo(() => new THREE.Vector3(0, 0, -1.5), []);
  const lastChapterRef = useRef<LandingChapterId>("hero");
  // Lazy-mount 3D image textures only as the user reaches each chapter
  const [unlockedChapters, setUnlockedChapters] = useState<Set<LandingChapterId>>(
    () => new Set<LandingChapterId>(["hero"])
  );

  useFrame((state, delta) => {
    const progress = scrollProgressRef.current;
    const clampedDelta = Math.min(delta, 0.05);

    const currentChapter = activeChapterRef.current;
    if (currentChapter !== lastChapterRef.current) {
      lastChapterRef.current = currentChapter;
      setUnlockedChapters((prev) => {
        if (prev.has(currentChapter)) return prev;
        const next = new Set(prev);
        next.add(currentChapter);
        return next;
      });
    }

    // Smoothly glide camera through 3D space as user scrolls
    const targetCamX = Math.sin(progress * Math.PI * 3) * 0.55 + state.pointer.x * 0.25;
    const targetCamY = Math.cos(progress * Math.PI * 2) * 0.25 + state.pointer.y * 0.18;
    const targetCamZ = 4.6 - Math.sin(progress * Math.PI) * 0.6;

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, clampedDelta * 3);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, clampedDelta * 3);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, clampedDelta * 3);

    lookAtTarget.set(state.pointer.x * 0.15, state.pointer.y * 0.1, -1.6);
    camera.lookAt(lookAtTarget);
  });

  return (
    <>
      <ambientLight intensity={0.85} />
      <directionalLight position={[5, 6, 5]} intensity={1.15} color="#ffffff" />
      <pointLight position={[-5, -3, 2]} intensity={0.7} color="#3b82f6" />

      <AmbientDataParticles count={isTablet ? 18 : 32} />

      <Suspense fallback={null}>
        {LANDING_3D_IMAGES.filter((asset) => unlockedChapters.has(asset.chapter)).map((asset, index) => (
          <DynamicImageCard3D
            key={asset.id}
            asset={asset}
            activeChapterRef={activeChapterRef}
            scrollVelocityRef={scrollVelocityRef}
            index={index}
          />
        ))}
      </Suspense>
    </>
  );
}
