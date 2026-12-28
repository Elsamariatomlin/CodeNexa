"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTheme } from "@/context/ThemeContext";

interface TableLampToggleProps {
  className?: string;
}

const BASE_CHAIN_LENGTH = 26; // Resting vertical chain length below the shade (px)
const PULL_THRESHOLD_PX = 13; // Downward pull distance required to click switch
const MAX_PULL_PX = 24; // Soft maximum downward stretch (px)
const MAX_SWING_DEG = 26; // Maximum horizontal pendulum swing angle (deg)

/**
 * Interactive miniature 3D bedside table lamp with a physical hanging pull-chain.
 * Connected directly to CodeNexa's existing ThemeContext:
 * - Lamp OFF = Dark Mode
 * - Lamp ON  = Light Mode
 *
 * Users pull the hanging chain/knob downward (mouse or touch drag) or tap/press
 * Enter/Space on the pull-chain handle to toggle between Light and Dark modes.
 */
export function TableLampToggle({ className = "" }: TableLampToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const uid = useId().replace(/:/g, "");

  const [isDragging, setIsDragging] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Refs for 60fps spring-pendulum animation without React re-renders
  const chainPivotRef = useRef<HTMLDivElement | null>(null);
  const chainLinksRef = useRef<HTMLDivElement | null>(null);
  const lampTiltRef = useRef<HTMLDivElement | null>(null);

  const physicsRef = useRef({
    stretch: 0,
    vStretch: 0,
    angle: 0,
    vAngle: 0,
    targetStretch: 0,
    targetAngle: 0,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    maxPullReached: 0,
    hasMoved: false,
    toggledThisPull: false,
    rafId: null as number | null,
    lastTs: 0,
  });

  const isOn = theme === "light";
  const label = isOn ? "Switch to dark mode" : "Switch to light mode";

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const applyVisualTransform = useCallback(
    (stretch: number, angle: number) => {
      const pivot = chainPivotRef.current;
      const links = chainLinksRef.current;
      const lamp = lampTiltRef.current;

      if (pivot) {
        pivot.style.transform = `rotate(${angle.toFixed(2)}deg)`;
      }
      if (links) {
        const nextHeight = Math.max(16, BASE_CHAIN_LENGTH + stretch);
        links.style.height = `${nextHeight.toFixed(2)}px`;
      }
      if (lamp) {
        // Subtle 3D mechanical dip on the lampshade as tension pulls the chain
        const pullRatio = Math.min(Math.max(stretch / MAX_PULL_PX, -0.2), 1);
        const tiltZ = pullRatio * 2.4 + angle * 0.05;
        const tiltX = (isOn ? 4 : 0) - pullRatio * 3.5;
        lamp.style.transform = `rotateX(${tiltX.toFixed(2)}deg) rotateZ(${tiltZ.toFixed(2)}deg) translateY(${(pullRatio * 0.8).toFixed(2)}px)`;
      }
    },
    [isOn]
  );

  // Sync resting 3D lamp posture when theme changes
  useEffect(() => {
    const p = physicsRef.current;
    if (!p.dragging && p.rafId === null) {
      applyVisualTransform(0, 0);
    }
  }, [isOn, applyVisualTransform]);

  const startPhysicsLoop = useCallback(() => {
    const p = physicsRef.current;
    if (p.rafId !== null) return;

    p.lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - p.lastTs) * 0.001, 0.032);
      p.lastTs = now;

      if (p.dragging) {
        // Smooth high-responsiveness follow while cursor/touch holds the knob
        const follow = 1 - Math.exp(-26 * dt);
        const prevStretch = p.stretch;
        const prevAngle = p.angle;
        p.stretch += (p.targetStretch - p.stretch) * follow;
        p.angle += (p.targetAngle - p.angle) * follow;
        if (dt > 0) {
          p.vStretch = (p.stretch - prevStretch) / dt;
          p.vAngle = (p.angle - prevAngle) / dt;
        }
      } else {
        // Vertical elastic rebound with subtle bounce on release
        const kStretch = 290;
        const cStretch = 14.5;
        const aStretch = -kStretch * p.stretch - cStretch * p.vStretch;
        p.vStretch += aStretch * dt;
        p.stretch += p.vStretch * dt;

        // Pendulum swing with natural bedside-chain decay
        const kAngle = 92;
        const cAngle = 5.8;
        const aAngle = -kAngle * p.angle - cAngle * p.vAngle;
        p.vAngle += aAngle * dt;
        p.angle += p.vAngle * dt;
      }

      applyVisualTransform(p.stretch, p.angle);

      const settled =
        !p.dragging &&
        Math.abs(p.stretch) < 0.08 &&
        Math.abs(p.vStretch) < 0.4 &&
        Math.abs(p.angle) < 0.08 &&
        Math.abs(p.vAngle) < 0.4;

      if (settled) {
        p.stretch = 0;
        p.vStretch = 0;
        p.angle = 0;
        p.vAngle = 0;
        applyVisualTransform(0, 0);
        p.rafId = null;
        return;
      }

      p.rafId = window.requestAnimationFrame(step);
    };

    p.rafId = window.requestAnimationFrame(step);
  }, [applyVisualTransform]);

  useEffect(() => {
    const p = physicsRef.current;
    return () => {
      if (p.rafId !== null) {
        window.cancelAnimationFrame(p.rafId);
      }
    };
  }, []);

  /**
   * Triggers a crisp single tug animation (used for keyboard Enter/Space or quick tap on the knob).
   */
  const triggerQuickTug = useCallback(() => {
    toggleTheme();

    if (reducedMotion) return;

    const p = physicsRef.current;
    // Brief downward tug impulse + gentle horizontal sway
    p.stretch = 14;
    p.vStretch = 35;
    p.angle = isOn ? -7 : 7;
    p.vAngle = isOn ? 24 : -24;
    startPhysicsLoop();
  }, [toggleTheme, reducedMotion, isOn, startPhysicsLoop]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    // Only respond to primary mouse button or touch/pen
    if (e.pointerType === "mouse" && e.button !== 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const p = physicsRef.current;
    p.dragging = true;
    p.pointerId = e.pointerId;
    p.startX = e.clientX;
    p.startY = e.clientY;
    p.maxPullReached = 0;
    p.hasMoved = false;
    p.toggledThisPull = false;
    p.targetStretch = 2;
    p.targetAngle = 0;

    setIsDragging(true);

    if (!reducedMotion) {
      startPhysicsLoop();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = physicsRef.current;
    if (!p.dragging || p.pointerId !== e.pointerId) return;

    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    const dist = Math.hypot(dx, dy);

    if (dist > 4) {
      p.hasMoved = true;
    }

    // Soft elastic curve for downward pull (allows slight upward slack too)
    let stretch = 0;
    if (dy > 0) {
      stretch = MAX_PULL_PX * (1 - Math.exp(-dy / 22));
    } else {
      stretch = Math.max(-4, dy * 0.25);
    }

    // Pendulum swing angle follows horizontal pointer offset naturally
    const rawAngle = (-Math.atan2(dx, BASE_CHAIN_LENGTH + Math.max(0, dy)) * 180) / Math.PI;
    const clampedAngle = Math.max(-MAX_SWING_DEG, Math.min(MAX_SWING_DEG, rawAngle));

    p.targetStretch = stretch;
    p.targetAngle = clampedAngle;
    p.maxPullReached = Math.max(p.maxPullReached, dy);

    // Trigger theme toggle ONCE per pull as soon as pull crosses mechanical threshold
    if (!p.toggledThisPull && dy >= PULL_THRESHOLD_PX) {
      p.toggledThisPull = true;
      toggleTheme();

      // Tactile micro-snap impulse at switch actuation
      if (!reducedMotion) {
        p.vStretch -= 45;
      }
    }

    if (!reducedMotion) {
      startPhysicsLoop();
    }
  };

  const finishPull = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const p = physicsRef.current;
    if (!p.dragging || p.pointerId !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const wasQuickTap = !cancelled && !p.hasMoved && !p.toggledThisPull;

    p.dragging = false;
    p.pointerId = -1;
    p.targetStretch = 0;
    p.targetAngle = 0;
    setIsDragging(false);

    if (wasQuickTap) {
      triggerQuickTug();
      return;
    }

    if (!reducedMotion) {
      // Impart subtle realistic release recoil & pendulum momentum
      p.vStretch = Math.min(p.vStretch, -55);
      if (Math.abs(p.angle) < 1.5 && p.toggledThisPull) {
        p.vAngle += isOn ? -32 : 32;
      }
      startPhysicsLoop();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      triggerQuickTug();
    }
  };

  return (
    <div
      className={`relative inline-flex h-10 w-11 shrink-0 items-center justify-center rounded-lg border transition-all duration-500 ease-out select-none ${
        isOn
          ? "border-[#E3DAC5] bg-gradient-to-b from-[#FFFDF7] via-[#FDF7E8] to-[#F4EAD2] shadow-[0_2px_14px_rgba(246,208,128,0.42),inset_0_1px_0_rgba(255,255,255,0.9)]"
          : "border-[#292D2A] bg-gradient-to-b from-[#121614] via-[#0D100E] to-[#080A09] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
      } ${className}`}
      style={{ perspective: "260px" }}
    >
      {/* Ambient warm room glow radiating gently around the lamp when ON */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-2.5 rounded-full transition-all duration-500 ease-out ${
          isOn ? "opacity-100 scale-100" : "opacity-0 scale-75"
        }`}
        style={{
          background:
            "radial-gradient(circle at 50% 38%, rgba(255, 241, 198, 0.48) 0%, rgba(255, 224, 148, 0.20) 42%, rgba(255, 224, 148, 0) 72%)",
        }}
      />

      {/* Seamless soft internal warm light wash inside lamp housing */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[7px] transition-opacity duration-500 ease-out ${
          isOn ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "radial-gradient(ellipse 95% 82% at 50% 44%, rgba(255, 248, 224, 0.92) 0%, rgba(255, 234, 178, 0.42) 55%, rgba(255, 234, 178, 0) 100%)",
        }}
      />

      {/* 3D Miniature Bedside Table Lamp Body (non-interactive; operated via pull-chain) */}
      <div
        ref={lampTiltRef}
        aria-hidden="true"
        className="pointer-events-none relative z-10 flex h-8 w-8 items-center justify-center transition-transform duration-300 ease-out will-change-transform"
        style={{
          transformStyle: "preserve-3d",
          transform: isOn ? "rotateX(4deg)" : "rotateX(0deg)",
        }}
      >
        <svg
          viewBox="0 0 40 40"
          width="32"
          height="32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="overflow-visible"
        >
          <defs>
            {/* Pleated cream lampshade base gradients (ON vs OFF) */}
            <linearGradient
              id={`shade-on-${uid}`}
              x1="8"
              y1="6"
              x2="32"
              y2="21"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#FFFDF7" />
              <stop offset="35%" stopColor="#FFF6DF" />
              <stop offset="72%" stopColor="#F5E4BE" />
              <stop offset="100%" stopColor="#E6CE9E" />
            </linearGradient>

            <linearGradient
              id={`shade-off-${uid}`}
              x1="8"
              y1="6"
              x2="32"
              y2="21"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#948D82" />
              <stop offset="45%" stopColor="#756E64" />
              <stop offset="85%" stopColor="#57514A" />
              <stop offset="100%" stopColor="#433E38" />
            </linearGradient>

            {/* Warm incandescent core glow shining through cream pleats */}
            <radialGradient id={`shade-glow-${uid}`} cx="50%" cy="68%" r="62%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#FFF5D4" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#F3D695" stopOpacity="0" />
            </radialGradient>

            {/* Inner underside cavity glow */}
            <radialGradient id={`bulb-on-${uid}`} cx="50%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#FFF2C2" />
              <stop offset="100%" stopColor="#E8C27A" />
            </radialGradient>

            {/* Natural wood stem gradient */}
            <linearGradient
              id={`wood-stem-on-${uid}`}
              x1="17.5"
              y1="20"
              x2="22.8"
              y2="20"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#B88350" />
              <stop offset="32%" stopColor="#E4B887" />
              <stop offset="68%" stopColor="#C28C57" />
              <stop offset="100%" stopColor="#85552B" />
            </linearGradient>

            <linearGradient
              id={`wood-stem-off-${uid}`}
              x1="17.5"
              y1="20"
              x2="22.8"
              y2="20"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#5C4430" />
              <stop offset="35%" stopColor="#7C5E44" />
              <stop offset="72%" stopColor="#5D442F" />
              <stop offset="100%" stopColor="#3B2A1C" />
            </linearGradient>

            {/* Round wooden base top surface */}
            <radialGradient
              id={`wood-base-top-on-${uid}`}
              cx="46%"
              cy="38%"
              r="62%"
            >
              <stop offset="0%" stopColor="#F1CBA0" />
              <stop offset="55%" stopColor="#C9925C" />
              <stop offset="100%" stopColor="#946235" />
            </radialGradient>

            <radialGradient
              id={`wood-base-top-off-${uid}`}
              cx="46%"
              cy="38%"
              r="62%"
            >
              <stop offset="0%" stopColor="#7B5E44" />
              <stop offset="60%" stopColor="#59422E" />
              <stop offset="100%" stopColor="#3A2A1C" />
            </radialGradient>

            {/* Round wooden base cylindrical front rim */}
            <linearGradient
              id={`wood-base-rim-on-${uid}`}
              x1="10"
              y1="34"
              x2="30"
              y2="34"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#86562C" />
              <stop offset="28%" stopColor="#C68E58" />
              <stop offset="64%" stopColor="#9E6A3A" />
              <stop offset="100%" stopColor="#653E1D" />
            </linearGradient>

            <linearGradient
              id={`wood-base-rim-off-${uid}`}
              x1="10"
              y1="34"
              x2="30"
              y2="34"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#3B2B1E" />
              <stop offset="30%" stopColor="#5D4530" />
              <stop offset="70%" stopColor="#433021" />
              <stop offset="100%" stopColor="#281C13" />
            </linearGradient>

            <filter
              id={`lamp-glow-filter-${uid}`}
              x="-40%"
              y="-40%"
              width="180%"
              height="180%"
            >
              <feGaussianBlur stdDeviation="2.6" result="blur" />
            </filter>
          </defs>

          {/* Soft ambient halo behind shade when ON */}
          <ellipse
            cx="20"
            cy="15"
            rx="14"
            ry="10"
            fill="#FFE9AE"
            filter={`url(#lamp-glow-filter-${uid})`}
            className="transition-opacity duration-500 ease-out"
            style={{ opacity: isOn ? 0.65 : 0 }}
          />

          {/* Ground contact shadow beneath round wooden base */}
          <ellipse
            cx="20"
            cy="35.6"
            rx="10.8"
            ry="2.5"
            fill={isOn ? "rgba(92, 62, 28, 0.24)" : "rgba(0, 0, 0, 0.65)"}
            className="transition-all duration-500"
          />

          {/* Round wooden base — 3D cylindrical rim */}
          <path
            d="M10.5 32.2 C10.5 34.4 14.8 36 20 36 C25.2 36 29.5 34.4 29.5 32.2 L29.5 33.8 C29.5 35.8 25.2 37.3 20 37.3 C14.8 37.3 10.5 35.8 10.5 33.8 Z"
            fill={
              isOn
                ? `url(#wood-base-rim-on-${uid})`
                : `url(#wood-base-rim-off-${uid})`
            }
          />

          {/* Round wooden base — beveled elliptical top */}
          <ellipse
            cx="20"
            cy="32.4"
            rx="9.5"
            ry="3.1"
            fill={
              isOn
                ? `url(#wood-base-top-on-${uid})`
                : `url(#wood-base-top-off-${uid})`
            }
            stroke={
              isOn ? "rgba(255,244,218,0.45)" : "rgba(255,255,255,0.06)"
            }
            strokeWidth="0.45"
          />

          {/* Turned wooden collar ring where stem meets base */}
          <ellipse
            cx="20"
            cy="31.5"
            rx="3.4"
            ry="1.15"
            fill={isOn ? "#A97442" : "#4A3625"}
          />

          {/* Natural wooden lamp stand / tapered turned column */}
          <path
            d="M18.3 20.6 C18.1 24.4 17.6 28.4 17.2 31.3 C18.1 32 21.9 32 22.8 31.3 C22.4 28.4 21.9 24.4 21.7 20.6 Z"
            fill={
              isOn
                ? `url(#wood-stem-on-${uid})`
                : `url(#wood-stem-off-${uid})`
            }
          />
          <path
            d="M19.1 21.2 L18.6 31.0"
            stroke={
              isOn ? "rgba(255,246,225,0.42)" : "rgba(255,255,255,0.08)"
            }
            strokeWidth="0.65"
            strokeLinecap="round"
          />

          {/* Underside recessed shade ellipse (warm bulb glow when ON) */}
          <ellipse
            cx="20"
            cy="20.6"
            rx="12.4"
            ry="2.55"
            fill={isOn ? `url(#bulb-on-${uid})` : "#22201D"}
            stroke={isOn ? "rgba(227,196,136,0.75)" : "rgba(92,86,78,0.5)"}
            strokeWidth="0.5"
          />

          {/* Brass/wood top finial cap */}
          <ellipse
            cx="20"
            cy="5.1"
            rx="2.3"
            ry="0.9"
            fill={isOn ? "#CFA06B" : "#5A4B3B"}
          />
          <circle
            cx="20"
            cy="4.4"
            r="1.05"
            fill={isOn ? "#DFB482" : "#695948"}
          />

          {/* Pleated cream lampshade main body */}
          <path
            d="M13.4 5.9 C15.2 5.2 24.8 5.2 26.6 5.9 L32.6 19.9 C30.4 21.8 25.5 22.4 20 22.4 C14.5 22.4 9.6 21.8 7.4 19.9 Z"
            fill={isOn ? `url(#shade-on-${uid})` : `url(#shade-off-${uid})`}
            stroke={
              isOn ? "rgba(217,191,142,0.85)" : "rgba(130,123,113,0.45)"
            }
            strokeWidth="0.55"
            strokeLinejoin="round"
          />

          {/* Sculpted 3D fabric pleats */}
          <g strokeLinecap="round" className="transition-opacity duration-500">
            <path
              d="M14.7 5.7 L10.2 20.8 M16.6 5.5 L13.8 21.7 M18.6 5.4 L17.6 22.2 M21.4 5.4 L22.4 22.2 M23.4 5.5 L26.2 21.7 M25.3 5.7 L29.8 20.8"
              stroke={
                isOn ? "rgba(182, 146, 94, 0.42)" : "rgba(22, 20, 18, 0.55)"
              }
              strokeWidth="0.75"
            />
            <path
              d="M15.6 5.6 L12.0 21.3 M17.6 5.45 L15.7 22.0 M20.0 5.4 L20.0 22.3 M22.4 5.45 L24.3 22.0 M24.4 5.6 L28.0 21.3"
              stroke={
                isOn ? "rgba(255, 254, 248, 0.85)" : "rgba(186, 178, 166, 0.25)"
              }
              strokeWidth="0.7"
            />
          </g>

          {/* Translucent warm inner glow overlay across shade when ON */}
          <path
            d="M13.4 5.9 C15.2 5.2 24.8 5.2 26.6 5.9 L32.6 19.9 C30.4 21.8 25.5 22.4 20 22.4 C14.5 22.4 9.6 21.8 7.4 19.9 Z"
            fill={`url(#shade-glow-${uid})`}
            className="transition-opacity duration-500 ease-out"
            style={{ opacity: isOn ? 0.92 : 0 }}
          />

          {/* Top & bottom subtle shade rim bindings */}
          <path
            d="M13.5 6.0 C15.4 5.3 24.6 5.3 26.5 6.0"
            stroke={
              isOn ? "rgba(255,252,240,0.9)" : "rgba(170,164,154,0.35)"
            }
            strokeWidth="0.7"
            strokeLinecap="round"
          />
          <path
            d="M7.6 19.9 C10.2 21.7 14.8 22.3 20 22.3 C25.2 22.3 29.8 21.7 32.4 19.9"
            stroke={isOn ? "rgba(230,203,152,0.9)" : "rgba(42,39,35,0.7)"}
            strokeWidth="0.75"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Hanging Pull-Chain Assembly — anchored underneath the right side of the lampshade */}
      <div
        ref={chainPivotRef}
        className="pointer-events-none absolute left-[64%] top-[20px] z-30 origin-top will-change-transform"
        style={{ transform: "rotate(0deg)" }}
      >
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          aria-label={label}
          title={`${label} (pull chain down)`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishPull(e, false)}
          onPointerCancel={(e) => finishPull(e, true)}
          onKeyDown={handleKeyDown}
          className={`pointer-events-auto group relative flex w-6 -translate-x-1/2 touch-none flex-col items-center pb-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] focus-visible:ring-offset-1 rounded-b-full ${
            isDragging ? "cursor-grabbing" : "cursor-grab"
          } ${
            isOn
              ? "focus-visible:ring-offset-[#FFFDF7]"
              : "focus-visible:ring-offset-[#080A09]"
          }`}
        >
          {/* Thin beaded metallic hanging chain that stretches smoothly when pulled */}
          <div
            ref={chainLinksRef}
            aria-hidden="true"
            className="w-[2px] transition-colors duration-500 will-change-[height]"
            style={{
              height: `${BASE_CHAIN_LENGTH}px`,
              backgroundImage: isOn
                ? "repeating-linear-gradient(to bottom, #E8C984 0px, #B8863B 2px, transparent 2px, transparent 3.4px)"
                : "repeating-linear-gradient(to bottom, #A8A194 0px, #686258 2px, transparent 2px, transparent 3.4px)",
              boxShadow: isOn
                ? "0 0 4px rgba(255, 224, 150, 0.55)"
                : "0 1px 2px rgba(0, 0, 0, 0.55)",
            }}
          />

          {/* Decorative brass collar + turned wooden teardrop pull knob */}
          <span
            aria-hidden="true"
            className="-mt-0.5 flex flex-col items-center transition-transform duration-150 group-hover:scale-110"
          >
            {/* Tiny metallic eyelet collar */}
            <span
              className={`h-[3px] w-[3px] rounded-full transition-colors duration-500 ${
                isOn ? "bg-[#E9C67A]" : "bg-[#8C8579]"
              }`}
            />
            {/* Sculpted 3D wooden acorn/teardrop pull knob */}
            <span
              className="block h-[11px] w-[8px] rounded-[40%_40%_50%_50%/35%_35%_65%_65%] transition-all duration-500"
              style={{
                background: isOn
                  ? "radial-gradient(circle at 35% 30%, #F5D5A7 0%, #C98E52 58%, #7F4E22 100%)"
                  : "radial-gradient(circle at 35% 30%, #9E7C5C 0%, #6B4F37 60%, #38271A 100%)",
                boxShadow: isOn
                  ? "0 2px 6px rgba(120, 74, 24, 0.38), 0 0 8px rgba(255, 224, 148, 0.55), inset 0 1px 1px rgba(255, 248, 225, 0.7)"
                  : "0 2px 5px rgba(0, 0, 0, 0.75), inset 0 1px 1px rgba(255, 255, 255, 0.16)",
              }}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
