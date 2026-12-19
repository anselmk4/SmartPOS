"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Play, Pause, Volume2, VolumeX } from "lucide-react";
import { useMotionCapabilities } from "@/hooks/use-reduced-motion";

interface OptimizedWorkflowVideoProps {
  src: string;
  webmSrc?: string;
  poster: string;
  alt: string;
  className?: string;
  /** Optional children for existing overlay badges/cards */
  children?: React.ReactNode;
}

export default function OptimizedWorkflowVideo({
  src,
  webmSrc,
  poster,
  alt,
  className = "",
  children,
}: OptimizedWorkflowVideoProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const { prefersReducedMotion } = useMotionCapabilities();

  const [shouldLoad, setShouldLoad] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [userPaused, setUserPaused] = useState(false);

  // Lazy load video when approaching viewport, and auto-play/pause contextually on scroll
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }

    const loadObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          loadObserver.disconnect();
        }
      },
      { rootMargin: "60px 0px" }
    );

    loadObserver.observe(el);
    return () => loadObserver.disconnect();
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    const video = videoRef.current;
    if (!el || !video || !shouldLoad || hasError) return;

    const playObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !prefersReducedMotion && !userPaused) {
          video
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => {
              // Autoplay blocked by browser policy; keep poster visible
              setIsPlaying(false);
            });
        } else {
          video.pause();
          setIsPlaying(false);
        }
      },
      { threshold: 0.35 }
    );

    playObserver.observe(el);
    return () => playObserver.disconnect();
  }, [shouldLoad, hasError, prefersReducedMotion, userPaused]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || hasError) return;

    if (video.paused) {
      setUserPaused(false);
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      setUserPaused(true);
      video.pause();
      setIsPlaying(false);
    }
  }, [hasError]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  }, []);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    setProgress((video.currentTime / video.duration) * 100);
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative rounded-3xl overflow-hidden shadow-xl border border-slate-200 bg-slate-950 group ${className}`}
    >
      {/* High-resolution poster & visual fallback */}
      <img
        src={poster}
        alt={alt}
        loading="lazy"
        className={`w-full h-full object-cover transition-all duration-700 ${
          isReady && !hasError ? "opacity-0 scale-100" : "opacity-100 group-hover:scale-105"
        }`}
      />

      {/* Optimized HTML5 Video */}
      {shouldLoad && !hasError && (
        <video
          ref={videoRef}
          poster={poster}
          muted={isMuted}
          loop
          playsInline
          preload="metadata"
          aria-label={alt}
          onCanPlay={() => setIsReady(true)}
          onError={() => setHasError(true)}
          onTimeUpdate={handleTimeUpdate}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
            isReady ? "opacity-100" : "opacity-0"
          }`}
        >
          {webmSrc && <source src={webmSrc} type="video/webm" />}
          <source src={src} type="video/mp4" />
        </video>
      )}

      {/* Subtle loading shimmer while video buffers */}
      {shouldLoad && !isReady && !hasError && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-tr from-slate-900/20 via-transparent to-white/10 animate-pulse pointer-events-none"
        />
      )}

      {/* Existing overlay badges/cards passed from parent */}
      {children}

      {/* Discrete floating icon-only controls when video is available */}
      {!hasError && (
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause video" : "Play video"}
            className="w-8 h-8 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white backdrop-blur-md border border-white/15 flex items-center justify-center shadow-md transition-transform active:scale-95"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? "Unmute video" : "Mute video"}
            className="w-8 h-8 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white backdrop-blur-md border border-white/15 flex items-center justify-center shadow-md transition-transform active:scale-95"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {/* Thin scroll/playback progress bar */}
      {isReady && !hasError && (
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-1 bg-white/15 z-20 pointer-events-none"
        >
          <div
            className="h-full bg-blue-500 transition-[width] duration-150 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}
