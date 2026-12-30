"use client";

import React, { useEffect, useRef, useState } from "react";
import { paintHeroTextures } from "@/components/landing/heroSurfaceTexture";

const MAX_RIPPLES = 20;
const RIPPLE_LIFETIME_SEC = 1.7;
// Pixel radius of the custom magnifying-glass circular lens (aligned 1:1 with GLSL uniform)
const LENS_RADIUS_PX = 68;
const LENS_DIAMETER_PX = LENS_RADIUS_PX * 2;
const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, label, [role="button"], [role="link"], [role="tab"], pre, code';

const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;
varying vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SOURCE = `
precision highp float;

#define MAX_RIPPLES 20

varying vec2 v_uv;

uniform sampler2D u_texture;
uniform sampler2D u_secretTexture;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_cursor;
uniform vec2 u_velocity;
uniform float u_cursorStrength;
uniform float u_lensStrength;
uniform float u_lensRadius;
uniform vec4 u_ripples[MAX_RIPPLES];

// Convert UV into isotropic pixel-balanced coordinates so ripples & lens stay circular
// even across tall hero + ProductShowcase containers
vec2 toIsotropic(vec2 uv, vec2 res) {
  float refDim = max(min(res.x, res.y), 1.0);
  return (uv * res - 0.5 * res) / refDim;
}

float sampleHeight(vec2 p, vec2 res) {
  float h = 0.0;

  // 1. Lagged 3D liquid droplet meniscus following the cursor
  if (u_cursorStrength > 0.0005) {
    vec2 cp = toIsotropic(u_cursor, res);
    vec2 d = p - cp;

    float speed = length(u_velocity);
    vec2 dir = speed > 0.0001 ? u_velocity / speed : vec2(1.0, 0.0);
    float along = dot(d, dir);
    vec2 perp = d - dir * along;
    float stretch = 1.0 + min(speed * 4.0, 0.14);
    vec2 warped = dir * (along / stretch) + perp;

    float r2 = dot(warped, warped);
    float sigma = 0.078;
    float s2 = sigma * sigma;
    float gauss = exp(-r2 / (2.0 * s2));
    float meniscus = (1.0 - 0.50 * (r2 / s2)) * gauss;
    h += meniscus * 0.006 * u_cursorStrength;
  }

  // 2. Smooth, restrained circular capillary ripples
  for (int i = 0; i < MAX_RIPPLES; i++) {
    vec4 rip = u_ripples[i];
    float strength = rip.w;
    if (strength <= 0.0005) {
      continue;
    }

    float age = u_time - rip.z;
    if (age <= 0.0 || age >= 1.7) {
      continue;
    }

    vec2 rp = toIsotropic(rip.xy, res);
    float dist = length(p - rp);

    float waveSpeed = 0.22;
    float radius = age * waveSpeed;
    float band = dist - radius;

    float width = 0.018 + age * 0.012;
    float envelope = exp(-(band * band) / (2.0 * width * width));

    float fadeIn = smoothstep(0.0, 0.08, age);
    float fadeOut = exp(-age * 2.1) * (1.0 - smoothstep(1.25, 1.7, age));
    float radialAtten = 1.0 / (1.0 + dist * 6.0);

    float wave = cos(band * 40.0 - age * 3.8);
    h += wave * envelope * fadeIn * fadeOut * radialAtten * strength * 0.0045;
  }

  return h;
}

void main() {
  float refDim = max(min(u_resolution.x, u_resolution.y), 1.0);
  vec2 p = toIsotropic(v_uv, u_resolution);

  float eps = 0.0024;
  float h0 = sampleHeight(p, u_resolution);
  float hx = sampleHeight(p + vec2(eps, 0.0), u_resolution);
  float hy = sampleHeight(p + vec2(0.0, eps), u_resolution);

  vec2 grad = vec2(hx - h0, hy - h0) / eps;

  // Seamless perimeter feathering
  float edgeX = smoothstep(0.0, 0.05, v_uv.x) * smoothstep(1.0, 0.95, v_uv.x);
  float edgeBottom = smoothstep(0.0, 0.08, v_uv.y);
  float edgeTop = smoothstep(1.0, 0.96, v_uv.y);
  float edgeMask = edgeX * edgeBottom * edgeTop;

  vec2 rawGrad = grad * edgeMask;
  float gradMag = length(rawGrad);
  vec2 maskedGrad = rawGrad / (1.0 + gradMag * 0.88);

  vec3 normal = normalize(vec3(-maskedGrad.x * 0.95, -maskedGrad.y * 0.95, 1.0));
  float slope = length(normal.xy);

  // Delicate optical magnification inside the circular magnifying-glass lens
  vec2 cp = toIsotropic(u_cursor, u_resolution);
  vec2 fromCursor = p - cp;
  float cursorDist = length(fromCursor);
  float safeRadius = max(u_lensRadius, 0.001);
  float lensMask = (1.0 - smoothstep(safeRadius * 0.72, safeRadius * 1.04, cursorDist)) * u_lensStrength;
  float normDist = clamp(cursorDist / safeRadius, 0.0, 1.0);
  float magProfile = (1.0 - normDist * normDist) * lensMask;
  vec2 lensUvOffset = -(fromCursor * refDim / max(u_resolution, vec2(1.0))) * 0.026 * magProfile;

  // Convert isotropic liquid displacement cleanly back into UV space (~70% softer)
  vec2 refractUv = (normal.xy * refDim / max(u_resolution, vec2(1.0))) * 0.014;
  vec2 totalUvOffset = refractUv + lensUvOffset;

  // Whisper-subtle chromatic dispersion strictly tied to gentle liquid slope
  vec2 uvR = clamp(v_uv + totalUvOffset + refractUv * 0.04, 0.001, 0.999);
  vec2 uvG = clamp(v_uv + totalUvOffset, 0.001, 0.999);
  vec2 uvB = clamp(v_uv + totalUvOffset - refractUv * 0.04, 0.001, 0.999);

  vec3 refracted;
  refracted.r = texture2D(u_texture, uvR).r;
  refracted.g = texture2D(u_texture, uvG).g;
  refracted.b = texture2D(u_texture, uvB).b;

  // Sample hidden alphabet reveal mask aligned pixel-for-pixel with refraction UVs
  vec3 secretSample = texture2D(u_secretTexture, uvG).rgb;
  // Soft refined glow around larger 22-36px revealed glyphs inside the lens
  vec2 glowStep = vec2(2.6) / max(u_resolution, vec2(1.0));
  vec3 secretBlur = (
    texture2D(u_secretTexture, clamp(uvG + vec2(glowStep.x, 0.0), 0.001, 0.999)).rgb +
    texture2D(u_secretTexture, clamp(uvG - vec2(glowStep.x, 0.0), 0.001, 0.999)).rgb +
    texture2D(u_secretTexture, clamp(uvG + vec2(0.0, glowStep.y), 0.001, 0.999)).rgb +
    texture2D(u_secretTexture, clamp(uvG - vec2(0.0, glowStep.y), 0.001, 0.999)).rgb
  ) * 0.25;

  // Keep letters outside the lens very dark; reveal crisply inside the circular lens
  float waveReveal = smoothstep(0.03, 0.18, slope) * 0.22;
  float letterReveal = clamp(lensMask * 1.2 + waveReveal, 0.0, 1.0) * edgeMask;

  // 3D liquid-glass specular & Fresnel lighting (strictly 0 when calm)
  float activity = smoothstep(0.002, 0.14, slope);

  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 keyLight = normalize(vec3(-0.42, 0.62, 0.66));
  vec3 rimLight = normalize(vec3(0.58, 0.32, 0.75));

  vec3 halfKey = normalize(keyLight + viewDir);
  vec3 halfRim = normalize(rimLight + viewDir);

  float specKey = pow(max(dot(normal, halfKey), 0.0), 56.0);
  float specRim = pow(max(dot(normal, halfRim), 0.0), 34.0);
  float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.4);

  vec3 whiteSpec = vec3(0.96, 0.96, 0.96);
  vec3 limeTint = vec3(0.776, 0.961, 0.165); // #C6F52A

  float depthShade = clamp(h0 * 0.85, -0.006, 0.008) * edgeMask;
  vec3 color = refracted + depthShade;

  // Subtle ambient glass wash inside the circular lens
  color += limeTint * lensMask * 0.032 * edgeMask;

  // Illuminate hidden letters inside the lens with clear CodeNexa lime glow
  color += (secretSample * 1.05 + secretBlur * 0.48) * letterReveal;

  // Subtle optical bevel highlight on the very edge of the circular glass lens
  float lensRing = exp(-pow((cursorDist - safeRadius) / (safeRadius * 0.045), 2.0)) * u_lensStrength * edgeMask;
  color += mix(whiteSpec, limeTint, 0.65) * lensRing * 0.08;

  color += whiteSpec * specKey * 0.07 * activity;
  color += limeTint * specRim * 0.06 * activity;
  color += mix(whiteSpec, limeTint, 0.55) * fresnel * 0.06 * activity;

  vec3 bgBase = vec3(8.0 / 255.0, 10.0 / 255.0, 9.0 / 255.0);
  color = mix(bgBase, color, smoothstep(0.0, 0.05, v_uv.y));

  gl_FragColor = vec4(color, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function initTexture(gl: WebGLRenderingContext): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

interface RippleSlot {
  x: number;
  y: number;
  startTime: number;
  strength: number;
}

interface HeroLiquidStageProps {
  children: React.ReactNode;
  className?: string;
}

export function HeroLiquidStage({
  children,
  className = "",
}: HeroLiquidStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(motionQuery.matches);

    const onMotionChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
    };

    motionQuery.addEventListener("change", onMotionChange);
    return () => {
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion || webglFailed) return;

    const container = containerRef.current;
    const canvas = canvasRef.current;
    const lensEl = lensRef.current;
    if (!container || !canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const vertexShader = compileShader(
      gl,
      gl.VERTEX_SHADER,
      VERTEX_SHADER_SOURCE
    );
    const fragmentShader = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      FRAGMENT_SHADER_SOURCE
    );

    if (!vertexShader || !fragmentShader) {
      if (vertexShader) gl.deleteShader(vertexShader);
      if (fragmentShader) gl.deleteShader(fragmentShader);
      setWebglFailed(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      setWebglFailed(true);
      return;
    }

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      setWebglFailed(true);
      return;
    }

    gl.useProgram(program);

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const positionLocation = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    const baseTextureCanvas = document.createElement("canvas");
    const secretTextureCanvas = document.createElement("canvas");

    gl.activeTexture(gl.TEXTURE0);
    const baseTexture = initTexture(gl);
    gl.activeTexture(gl.TEXTURE1);
    const secretTexture = initTexture(gl);

    const uTexture = gl.getUniformLocation(program, "u_texture");
    const uSecretTexture = gl.getUniformLocation(program, "u_secretTexture");
    const uResolution = gl.getUniformLocation(program, "u_resolution");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uCursor = gl.getUniformLocation(program, "u_cursor");
    const uVelocity = gl.getUniformLocation(program, "u_velocity");
    const uCursorStrength = gl.getUniformLocation(program, "u_cursorStrength");
    const uLensStrength = gl.getUniformLocation(program, "u_lensStrength");
    const uLensRadius = gl.getUniformLocation(program, "u_lensRadius");
    const uRipples = gl.getUniformLocation(program, "u_ripples");

    gl.uniform1i(uTexture, 0);
    gl.uniform1i(uSecretTexture, 1);

    const finePointerQuery = window.matchMedia(
      "(hover: hover) and (pointer: fine)"
    );

    let rafId: number | null = null;
    let isDisposed = false;
    let isVisible = true;
    let isPageVisible = !document.hidden;
    const startEpoch = performance.now();

    let stageWidth = 1;
    let stageHeight = 1;
    let pointerInside = false;
    let isTouchActive = false;
    let overInteractive = false;
    let cursorHiddenApplied = false;

    let targetX = 0.5;
    let targetY = 0.5;
    let currentX = 0.5;
    let currentY = 0.5;
    let velX = 0;
    let velY = 0;
    let cursorStrength = 0;
    let lensStrength = 0;
    let lastMoveTime = -10;
    let lastRippleX = -10;
    let lastRippleY = -10;
    let lastRippleTime = -10;

    const ripples: RippleSlot[] = Array.from({ length: MAX_RIPPLES }, () => ({
      x: 0.5,
      y: 0.5,
      startTime: -10,
      strength: 0,
    }));
    const rippleUniformData = new Float32Array(MAX_RIPPLES * 4);
    let rippleIndex = 0;

    const getElapsedSec = () => (performance.now() - startEpoch) * 0.001;

    const syncCursorVisibility = (shouldHideNative: boolean) => {
      const next = shouldHideNative && finePointerQuery.matches;
      if (next !== cursorHiddenApplied) {
        cursorHiddenApplied = next;
        container.style.cursor = next ? "none" : "";
      }
    };

    // Update magnifying-glass DOM lens directly without triggering React re-renders
    const updateLensElement = () => {
      if (!lensEl) return;
      const cssX = currentX * stageWidth;
      const cssY = (1 - currentY) * stageHeight;
      const visualOpacity =
        isTouchActive || !finePointerQuery.matches
          ? 0
          : Math.min(1, lensStrength * 1.05);
      const scale = 0.9 + visualOpacity * 0.1;

      lensEl.style.transform = `translate3d(${cssX.toFixed(1)}px, ${cssY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      lensEl.style.opacity = visualOpacity.toFixed(3);
    };

    const spawnRipple = (
      x: number,
      y: number,
      strength: number,
      nowSec: number
    ) => {
      ripples[rippleIndex] = {
        x,
        y,
        startTime: nowSec,
        strength: Math.min(Math.max(strength, 0.25), 1.3),
      };
      rippleIndex = (rippleIndex + 1) % MAX_RIPPLES;
      lastRippleX = x;
      lastRippleY = y;
      lastRippleTime = nowSec;
    };

    const renderFrame = (nowSec: number) => {
      if (isDisposed || gl.isContextLost()) return;

      gl.uniform1f(uTime, nowSec);
      gl.uniform2f(uCursor, currentX, currentY);
      gl.uniform2f(uVelocity, velX, velY);
      gl.uniform1f(uCursorStrength, cursorStrength);
      gl.uniform1f(uLensStrength, lensStrength);

      for (let i = 0; i < MAX_RIPPLES; i++) {
        const slot = ripples[i];
        const base = i * 4;
        rippleUniformData[base] = slot.x;
        rippleUniformData[base + 1] = slot.y;
        rippleUniformData[base + 2] = slot.startTime;
        rippleUniformData[base + 3] =
          nowSec - slot.startTime < RIPPLE_LIFETIME_SEC ? slot.strength : 0;
      }

      gl.uniform4fv(uRipples, rippleUniformData);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      updateLensElement();
    };

    const resizeCanvas = () => {
      if (isDisposed || gl.isContextLost()) return;
      const rect = container.getBoundingClientRect();
      stageWidth = Math.max(1, Math.round(rect.width));
      stageHeight = Math.max(1, Math.round(rect.height));
      const maxDpr = window.innerWidth < 768 ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

      canvas.width = Math.round(stageWidth * dpr);
      canvas.height = Math.round(stageHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uResolution, canvas.width, canvas.height);

      // Keep shader circular reveal radius aligned 1:1 with the DOM magnifying glass bezel
      const refDim = Math.max(Math.min(canvas.width, canvas.height), 1);
      gl.uniform1f(uLensRadius, (LENS_RADIUS_PX * dpr) / refDim);

      paintHeroTextures({
        baseCanvas: baseTextureCanvas,
        secretCanvas: secretTextureCanvas,
        cssWidth: stageWidth,
        cssHeight: stageHeight,
        dpr,
      });

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, baseTexture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        baseTextureCanvas
      );

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, secretTexture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        secretTextureCanvas
      );

      renderFrame(getElapsedSec());
    };

    let lastTickMs = performance.now();

    const tick = (nowMs: number) => {
      rafId = null;
      if (isDisposed || !isVisible || gl.isContextLost()) return;

      const dt = Math.min((nowMs - lastTickMs) * 0.001, 0.05);
      lastTickMs = nowMs;
      const nowSec = (nowMs - startEpoch) * 0.001;

      const followRate = 1 - Math.exp(-12.5 * dt);
      const prevX = currentX;
      const prevY = currentY;
      currentX += (targetX - currentX) * followRate;
      currentY += (targetY - currentY) * followRate;

      const instVelX = dt > 0 ? (currentX - prevX) / dt : 0;
      const instVelY = dt > 0 ? (currentY - prevY) / dt : 0;
      const velBlend = 1 - Math.exp(-9.0 * dt);
      velX += (instVelX * 0.14 - velX) * velBlend;
      velY += (instVelY * 0.14 - velY) * velBlend;

      // Liquid water droplet gently settles when cursor stops moving
      const timeSinceMove = nowSec - lastMoveTime;
      const targetLiquid =
        pointerInside && timeSinceMove < 0.5
          ? 1.0
          : pointerInside
          ? Math.max(0.0, 1.0 - (timeSinceMove - 0.5) * 1.4)
          : 0.0;
      const liquidRate = 1 - Math.exp(-(pointerInside ? 6.0 : 5.0) * dt);
      cursorStrength += (targetLiquid - cursorStrength) * liquidRate;
      if (cursorStrength < 0.0004) cursorStrength = 0;

      // Magnifying glass reveal stays lit while hovering hero background so hidden letters
      // can be calmly read, then smoothly fades back into darkness on leave / interactive hover
      const targetLens =
        pointerInside && !overInteractive ? 1.0 : pointerInside && isTouchActive ? 0.85 : 0.0;
      const lensRate = 1 - Math.exp(-(targetLens > lensStrength ? 9.5 : 4.6) * dt);
      lensStrength += (targetLens - lensStrength) * lensRate;
      if (lensStrength < 0.001 && targetLens === 0) lensStrength = 0;

      renderFrame(nowSec);

      const hasActiveRipple = ripples.some(
        (r) => r.strength > 0 && nowSec - r.startTime < RIPPLE_LIFETIME_SEC
      );
      const isSettling =
        Math.hypot(targetX - currentX, targetY - currentY) > 0.0006 ||
        Math.hypot(velX, velY) > 0.0008 ||
        cursorStrength > 0.0005 ||
        Math.abs(targetLens - lensStrength) > 0.002;

      if (hasActiveRipple || isSettling) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const ensureAnimating = () => {
      if (rafId === null && !isDisposed && isVisible && isPageVisible) {
        lastTickMs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const checkInteractiveTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(target.closest(INTERACTIVE_SELECTOR));
    };

    const updatePointer = (
      clientX: number,
      clientY: number,
      target: EventTarget | null,
      forceRipple = false,
      rippleBoost = 1.0,
      fromTouch = false
    ) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      stageWidth = Math.max(1, rect.width);
      stageHeight = Math.max(1, rect.height);

      const nx = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
      const ny = Math.min(
        Math.max(1 - (clientY - rect.top) / rect.height, 0),
        1
      );

      const nowSec = getElapsedSec();
      isTouchActive = fromTouch;
      overInteractive = !fromTouch && checkInteractiveTarget(target);
      syncCursorVisibility(!fromTouch && !overInteractive);

      if (!pointerInside) {
        currentX = nx;
        currentY = ny;
        pointerInside = true;
      }

      targetX = nx;
      targetY = ny;
      lastMoveTime = nowSec;

      const movedDist = Math.hypot(nx - lastRippleX, ny - lastRippleY);
      const sinceLastRipple = nowSec - lastRippleTime;

      if (forceRipple || (movedDist > 0.05 && sinceLastRipple > 0.14)) {
        const speedFactor = Math.min(movedDist * 6.5, 1.0);
        const strength = forceRipple
          ? 0.55 * rippleBoost
          : (0.22 + speedFactor * 0.28) * rippleBoost;
        spawnRipple(nx, ny, strength, nowSec);
      }

      ensureAnimating();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      updatePointer(e.clientX, e.clientY, e.target, false, 1.0, false);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      updatePointer(e.clientX, e.clientY, e.target, true, 1.1, false);
    };

    const onPointerLeave = () => {
      pointerInside = false;
      overInteractive = false;
      isTouchActive = false;
      syncCursorVisibility(false);
      ensureAnimating();
    };

    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      updatePointer(touch.clientX, touch.clientY, e.target, true, 1.0, true);
    };

    const onTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      updatePointer(touch.clientX, touch.clientY, e.target, false, 0.85, true);
    };

    const onTouchEnd = () => {
      pointerInside = false;
      isTouchActive = false;
      ensureAnimating();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      syncCursorVisibility(false);
      setWebglFailed(true);
    };

    resizeCanvas();

    const resizeObserver = new ResizeObserver(() => {
      resizeCanvas();
    });
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (!isVisible && rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(container);

    const onVisibilityChange = () => {
      isPageVisible = !document.hidden;
      if (!isPageVisible && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      } else if (isPageVisible && isVisible) {
        ensureAnimating();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    container.addEventListener("pointermove", onPointerMove, { passive: true });
    container.addEventListener("pointerdown", onPointerDown, { passive: true });
    container.addEventListener("pointerleave", onPointerLeave, {
      passive: true,
    });
    container.addEventListener("touchstart", onTouchStart, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: true });
    container.addEventListener("touchend", onTouchEnd, { passive: true });
    canvas.addEventListener("webglcontextlost", onContextLost);

    return () => {
      isDisposed = true;
      syncCursorVisibility(false);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("pointerleave", onPointerLeave);
      container.removeEventListener("touchstart", onTouchStart);
      container.removeEventListener("touchmove", onTouchMove);
      container.removeEventListener("touchend", onTouchEnd);
      canvas.removeEventListener("webglcontextlost", onContextLost);

      if (!gl.isContextLost()) {
        if (baseTexture) gl.deleteTexture(baseTexture);
        if (secretTexture) gl.deleteTexture(secretTexture);
        gl.deleteBuffer(positionBuffer);
        gl.deleteProgram(program);
        gl.deleteShader(vertexShader);
        gl.deleteShader(fragmentShader);
      }
    };
  }, [reducedMotion, webglFailed]);

  const showFallback = reducedMotion || webglFailed;

  return (
    <div ref={containerRef} className={`relative overflow-hidden ${className}`}>
      {!showFallback ? (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundColor: "#080A09",
            backgroundImage:
              "radial-gradient(circle at 78% 22%, rgba(198, 245, 42, 0.055), transparent 40%), linear-gradient(to right, rgba(41, 45, 42, 0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(41, 45, 42, 0.22) 1px, transparent 1px)",
            backgroundSize: "100% 100%, 96px 96px, 96px 96px",
          }}
        />
      )}

      {/* Hero foreground typography, buttons, and ProductShowcase remain sharp & interactive */}
      <div className="relative z-10">{children}</div>

      {/* Custom editorial magnifying-glass cursor (DOM-ref driven, zero React re-renders) */}
      {!showFallback && (
        <div
          ref={lensRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-20 hidden will-change-transform md:block"
          style={{
            width: `${LENS_DIAMETER_PX}px`,
            height: `${LENS_DIAMETER_PX}px`,
            marginLeft: `-${LENS_RADIUS_PX}px`,
            marginTop: `-${LENS_RADIUS_PX}px`,
            opacity: 0,
            transform: "translate3d(-999px, -999px, 0)",
          }}
        >
          <svg
            width={LENS_DIAMETER_PX + 42}
            height={LENS_DIAMETER_PX + 42}
            viewBox="0 0 178 178"
            fill="none"
            className="overflow-visible"
          >
            {/* Subtle outer lime ambient ring */}
            <circle
              cx="68"
              cy="68"
              r="67"
              stroke="rgba(198, 245, 42, 0.55)"
              strokeWidth="1.25"
            />
            {/* Crisp inner architectural hairline bezel */}
            <circle
              cx="68"
              cy="68"
              r="63.5"
              stroke="rgba(245, 245, 245, 0.16)"
              strokeWidth="0.75"
            />
            {/* Delicate glass specular reflection arc */}
            <path
              d="M 27 50 A 45 45 0 0 1 56 24"
              stroke="rgba(245, 245, 245, 0.34)"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            {/* Subtle precision center reticle dot */}
            <circle
              cx="68"
              cy="68"
              r="1.5"
              fill="rgba(198, 245, 42, 0.5)"
            />
            {/* Minimal handle collar */}
            <line
              x1="115.5"
              y1="115.5"
              x2="124"
              y2="124"
              stroke="rgba(198, 245, 42, 0.72)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Minimal brushed charcoal handle */}
            <line
              x1="124"
              y1="124"
              x2="154"
              y2="154"
              stroke="rgba(245, 245, 245, 0.42)"
              strokeWidth="5.5"
              strokeLinecap="round"
            />
            <line
              x1="124"
              y1="124"
              x2="154"
              y2="154"
              stroke="#0D100E"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {/* Subtle lime tip accent */}
            <circle cx="154" cy="154" r="1.4" fill="#C6F52A" />
          </svg>
        </div>
      )}
    </div>
  );
}
