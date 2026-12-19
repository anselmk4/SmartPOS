"use client";

import React, { Component, useEffect, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import GlobalPos3DStage from "./GlobalPos3DStage";
import type { LandingChapterId } from "@/config/landing-media";
import { useMotionCapabilities } from "@/hooks/use-reduced-motion";

interface Landing3DCanvasProps {
  scrollProgressRef: React.MutableRefObject<number>;
  scrollVelocityRef: React.MutableRefObject<number>;
  activeChapterRef: React.MutableRefObject<LandingChapterId>;
}

class WebGLErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

export default function Landing3DCanvas({
  scrollProgressRef,
  scrollVelocityRef,
  activeChapterRef,
}: Landing3DCanvasProps) {
  const { enableFull3D, isTablet } = useMotionCapabilities();
  const [isMounted, setIsMounted] = useState(false);

  // Defer WebGL initialization until after initial paint so page load stays instant
  useEffect(() => {
    if (!enableFull3D) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === "function") {
      const id = win.requestIdleCallback(() => setIsMounted(true), { timeout: 400 });
      return () => win.cancelIdleCallback?.(id);
    }

    const timer = window.setTimeout(() => setIsMounted(true), 180);
    return () => window.clearTimeout(timer);
  }, [enableFull3D]);

  if (!enableFull3D || !isMounted) {
    return null;
  }

  return (
    <WebGLErrorBoundary>
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
      >
        <Canvas
          dpr={isTablet ? [1, 1.1] : [1, 1.25]}
          camera={{ position: [0, 0, 4.6], fov: 42, near: 0.1, far: 50 }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: "high-performance",
          }}
        >
          <GlobalPos3DStage
            scrollProgressRef={scrollProgressRef}
            scrollVelocityRef={scrollVelocityRef}
            activeChapterRef={activeChapterRef}
            isTablet={isTablet}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
