"use client";

import React, { useRef, useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useMotionCapabilities } from "@/hooks/use-reduced-motion";

gsap.registerPlugin(ScrollTrigger);

interface ScrollMediaFrame3DProps {
  children: React.ReactNode;
  className?: string;
  tiltDirection?: "left" | "right" | "center";
}

/**
 * Adds hardware-accelerated 3D perspective & scroll-driven depth to DOM mockups and video frames,
 * unifying them visually with the background Three.js 3D stage.
 */
export default function ScrollMediaFrame3D({
  children,
  className = "",
  tiltDirection = "center",
}: ScrollMediaFrame3DProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const { prefersReducedMotion, isMobile } = useMotionCapabilities();

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const inner = innerRef.current;
    if (!wrapper || !inner || prefersReducedMotion || isMobile) return;

    const startRotateY = tiltDirection === "left" ? 6 : tiltDirection === "right" ? -6 : 0;
    const endRotateY = tiltDirection === "left" ? -3 : tiltDirection === "right" ? 3 : 0;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        inner,
        {
          rotateX: 7,
          rotateY: startRotateY,
          y: 28,
          scale: 0.96,
          transformPerspective: 1200,
        },
        {
          rotateX: -2,
          rotateY: endRotateY,
          y: -14,
          scale: 1,
          ease: "none",
          scrollTrigger: {
            trigger: wrapper,
            start: "top 92%",
            end: "bottom 15%",
            scrub: 0.8,
          },
        }
      );
    }, wrapperRef);

    return () => ctx.revert();
  }, [prefersReducedMotion, isMobile, tiltDirection]);

  // Subtle interactive pointer tilt on desktop
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || isMobile || !innerRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;

    gsap.to(innerRef.current, {
      rotateY: nx * 5,
      rotateX: -ny * 4,
      duration: 0.45,
      ease: "power2.out",
      overwrite: "auto",
    });
  };

  const handleMouseLeave = () => {
    if (prefersReducedMotion || isMobile || !innerRef.current) return;
    gsap.to(innerRef.current, {
      rotateY: 0,
      rotateX: 0,
      duration: 0.6,
      ease: "power3.out",
      overwrite: "auto",
    });
  };

  return (
    <div
      ref={wrapperRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`[perspective:1200px] ${className}`}
    >
      <div
        ref={innerRef}
        className="transform-gpu will-change-transform transition-shadow duration-300"
      >
        {children}
      </div>
    </div>
  );
}
