"use client";

import React, { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { RoundedBox, useTexture } from "@react-three/drei";
import { LANDING_3D_IMAGES, type DynamicImageAsset } from "@/config/landing-media";
import { useMotionCapabilities } from "@/hooks/use-reduced-motion";

interface Dynamic3DGalleryProps {
  scrollProgressRef: React.MutableRefObject<number>;
}

class GalleryErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

function StudioScreenModule({
  asset,
  index,
  total,
  scrollProgressRef,
}: {
  asset: DynamicImageAsset;
  index: number;
  total: number;
  scrollProgressRef: React.MutableRefObject<number>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const texture = useTexture(asset.src);

  useMemo(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
  }, [texture]);

  const width = 2.55;
  const height = width / asset.aspect;
  const spacing = 3.1;
  const accentColor = useMemo(() => new THREE.Color(asset.accentColor), [asset.accentColor]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const clampedDelta = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    // Map scroll progress cleanly across the horizontal 3D arc
    const scrollOffset = (scrollProgressRef.current - 0.15) * (total - 1) * spacing;
    const baseX = index * spacing - scrollOffset;

    // Subtle arc depth & rotation as each screen passes center
    const distFromCenter = Math.abs(baseX);
    const targetZ = -Math.min(distFromCenter * 0.45, 2.4);
    const targetY = Math.sin(t * 0.7 + index * 0.9) * 0.06 - Math.min(distFromCenter * 0.04, 0.25);
    const targetRotY = THREE.MathUtils.clamp(-baseX * 0.14, -0.55, 0.55) + state.pointer.x * 0.08;
    const targetRotX = state.pointer.y * 0.05;

    group.position.x = THREE.MathUtils.lerp(group.position.x, baseX, clampedDelta * 5);
    group.position.y = THREE.MathUtils.lerp(group.position.y, targetY, clampedDelta * 5);
    group.position.z = THREE.MathUtils.lerp(group.position.z, targetZ, clampedDelta * 5);
    group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetRotY, clampedDelta * 5);
    group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, targetRotX, clampedDelta * 5);
  });

  return (
    <group ref={groupRef} position={[index * spacing, 0, 0]}>
      <RoundedBox args={[width + 0.16, height + 0.16, 0.09]} radius={0.07} smoothness={2}>
        <meshStandardMaterial
          color="#0f172a"
          metalness={0.75}
          roughness={0.22}
          emissive={accentColor}
          emissiveIntensity={0.22}
        />
      </RoundedBox>
      <mesh position={[0, 0, 0.048]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

export default function Dynamic3DGallery({ scrollProgressRef }: Dynamic3DGalleryProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { enableFull3D, isTablet } = useMotionCapabilities();
  const [isNearViewport, setIsNearViewport] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setIsNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Fallback clean horizontal strip on mobile or reduced-motion
  if (!enableFull3D) {
    return (
      <div
        ref={containerRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6"
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {LANDING_3D_IMAGES.slice(0, 4).map((img) => (
            <div key={img.id} className="rounded-2xl overflow-hidden border border-slate-200 shadow-sm aspect-[16/10] bg-slate-900">
              <img src={img.src} alt={img.alt} loading="lazy" className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
      <GalleryErrorBoundary>
        <div className="relative h-[280px] sm:h-[360px] rounded-3xl overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 border border-slate-800 shadow-2xl">
          {/* Subtle studio radial glow inside the contained frame */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(37,99,235,0.22),transparent_65%)] pointer-events-none"
          />

          {isNearViewport && (
            <Canvas
              dpr={isTablet ? [1, 1.1] : [1, 1.35]}
              camera={{ position: [0, 0.15, 4.6], fov: 38, near: 0.1, far: 40 }}
              gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            >
              <ambientLight intensity={0.9} />
              <directionalLight position={[4, 6, 5]} intensity={1.3} color="#ffffff" />
              <pointLight position={[-4, -2, 3]} intensity={0.8} color="#3b82f6" />

              <Suspense fallback={null}>
                {LANDING_3D_IMAGES.map((asset, idx) => (
                  <StudioScreenModule
                    key={asset.id}
                    asset={asset}
                    index={idx}
                    total={LANDING_3D_IMAGES.length}
                    scrollProgressRef={scrollProgressRef}
                  />
                ))}
              </Suspense>
            </Canvas>
          )}
        </div>
      </GalleryErrorBoundary>
    </div>
  );
}
