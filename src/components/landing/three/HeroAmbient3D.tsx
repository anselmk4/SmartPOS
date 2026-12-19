"use client";

import React, { Component, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMotionCapabilities } from "@/hooks/use-reduced-motion";

class WebGLErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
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

function SubtleSpatialField({ count = 28 }: { count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const nodes = useMemo(() => {
    return Array.from({ length: count }, (_, i) => ({
      x: ((i * 73) % 100 - 50) * 0.22,
      y: ((i * 41) % 100 - 50) * 0.11,
      z: -2 - (i % 5) * 1.1,
      speed: 0.2 + (i % 4) * 0.08,
      scale: 0.022 + (i % 3) * 0.012,
      phase: i * 0.7,
    }));
  }, [count]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = state.clock.elapsedTime;
    const px = state.pointer.x * 0.35;
    const py = state.pointer.y * 0.2;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      dummy.position.set(
        n.x + px + Math.sin(t * n.speed + n.phase) * 0.18,
        n.y + py + Math.cos(t * n.speed * 0.9 + n.phase) * 0.18,
        n.z
      );
      dummy.rotation.set(t * 0.15 + n.phase, t * 0.2, 0);
      dummy.scale.setScalar(n.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#2563eb" transparent opacity={0.18} />
    </instancedMesh>
  );
}

export default function HeroAmbient3D() {
  const { enableFull3D, isTablet } = useMotionCapabilities();

  if (!enableFull3D) return null;

  return (
    <WebGLErrorBoundary>
      <div aria-hidden="true" className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <Canvas
          dpr={isTablet ? [1, 1.1] : [1, 1.25]}
          camera={{ position: [0, 0, 5], fov: 45 }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        >
          <SubtleSpatialField count={isTablet ? 16 : 28} />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
