"use client";

import React, { useEffect, useRef, useState } from "react";
import { paintHeroTextures } from "@/components/landing/heroSurfaceTexture";

const MAX_RIPPLES = 20;
const RIPPLE_LIFETIME_SEC = 2.6;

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
uniform vec4 u_ripples[MAX_RIPPLES];

// Convert UV into isotropic pixel-balanced coordinates so ripples stay circular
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
    float stretch = 1.0 + min(speed * 8.0, 0.4);
    vec2 warped = dir * (along / stretch) + perp;

    float r2 = dot(warped, warped);
    float sigma = 0.088;
    float s2 = sigma * sigma;
    float gauss = exp(-r2 / (2.0 * s2));
    float meniscus = (1.0 - 0.55 * (r2 / s2)) * gauss;
    h += meniscus * 0.021 * u_cursorStrength;
  }

  // 2. Smoothly expanding damped circular capillary ripples
  for (int i = 0; i < MAX_RIPPLES; i++) {
    vec4 rip = u_ripples[i];
    float strength = rip.w;
    if (strength <= 0.0005) {
      continue;
    }

    float age = u_time - rip.z;
    if (age <= 0.0 || age >= 2.6) {
      continue;
    }

    vec2 rp = toIsotropic(rip.xy, res);
    float dist = length(p - rp);

    float waveSpeed = 0.32;
    float radius = age * waveSpeed;
    float band = dist - radius;

    float width = 0.022 + age * 0.02;
    float envelope = exp(-(band * band) / (2.0 * width * width));

    float fadeIn = smoothstep(0.0, 0.06, age);
    float fadeOut = exp(-age * 1.48) * (1.0 - smoothstep(2.0, 2.6, age));
    float radialAtten = 1.0 / (1.0 + dist * 4.4);

    float wave = cos(band * 56.0 - age * 5.0);
    h += wave * envelope * fadeIn * fadeOut * radialAtten * strength * 0.016;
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

  vec3 normal = normalize(vec3(-maskedGrad.x * 1.42, -maskedGrad.y * 1.42, 1.0));
  float slope = length(normal.xy);

  // Convert isotropic displacement cleanly back into UV space
  vec2 refractUv = (normal.xy * refDim / max(u_resolution, vec2(1.0))) * 0.046;

  // Subtle chromatic dispersion proportional strictly to active liquid slope
  vec2 uvR = clamp(v_uv + refractUv * 1.10, 0.001, 0.999);
  vec2 uvG = clamp(v_uv + refractUv * 1.00, 0.001, 0.999);
  vec2 uvB = clamp(v_uv + refractUv * 0.90, 0.001, 0.999);

  vec3 refracted;
  refracted.r = texture2D(u_texture, uvR).r;
  refracted.g = texture2D(u_texture, uvG).g;
  refracted.b = texture2D(u_texture, uvB).b;

  // Sample hidden secret message mask through the exact same liquid refraction UVs
  vec3 secretSample = texture2D(u_secretTexture, uvG).rgb;
  vec2 cp = toIsotropic(u_cursor, u_resolution);
  float cursorDist = length(p - cp);
  float lensReveal = exp(-(cursorDist * cursorDist) / (2.0 * 0.16 * 0.16)) * u_cursorStrength;
  float waveReveal = smoothstep(0.015, 0.16, slope) * 0.72;
  float secretReveal = clamp(lensReveal * 0.62 + waveReveal * 0.45, 0.0, 0.78) * edgeMask;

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

  float depthShade = clamp(h0 * 1.5, -0.018, 0.024) * edgeMask;
  vec3 color = refracted + depthShade;

  // Gently illuminate secret message letters when explored by the liquid lens / ripples
  color += secretSample * secretReveal * 0.75;

  color += whiteSpec * specKey * 0.15 * activity;
  color += limeTint * specRim * 0.12 * activity;
  color += mix(whiteSpec, limeTint, 0.55) * fresnel * 0.14 * activity;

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

    // Offscreen surface + secret-alphabet canvases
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
    const uRipples = gl.getUniformLocation(program, "u_ripples");

    gl.uniform1i(uTexture, 0);
    gl.uniform1i(uSecretTexture, 1);

    let rafId: number | null = null;
    let isDisposed = false;
    let isVisible = true;
    const startEpoch = performance.now();

    let pointerInside = false;
    let targetX = 0.5;
    let targetY = 0.5;
    let currentX = 0.5;
    let currentY = 0.5;
    let velX = 0;
    let velY = 0;
    let cursorStrength = 0;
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
    };

    const resizeCanvas = () => {
      if (isDisposed || gl.isContextLost()) return;
      const rect = container.getBoundingClientRect();
      const cssWidth = Math.max(1, Math.round(rect.width));
      const cssHeight = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uResolution, canvas.width, canvas.height);

      paintHeroTextures({
        baseCanvas: baseTextureCanvas,
        secretCanvas: secretTextureCanvas,
        cssWidth,
        cssHeight,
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

      const followRate = 1 - Math.exp(-11.5 * dt);
      const prevX = currentX;
      const prevY = currentY;
      currentX += (targetX - currentX) * followRate;
      currentY += (targetY - currentY) * followRate;

      const instVelX = dt > 0 ? (currentX - prevX) / dt : 0;
      const instVelY = dt > 0 ? (currentY - prevY) / dt : 0;
      const velBlend = 1 - Math.exp(-9.0 * dt);
      velX += (instVelX * 0.14 - velX) * velBlend;
      velY += (instVelY * 0.14 - velY) * velBlend;

      const timeSinceMove = nowSec - lastMoveTime;
      const targetStrength =
        pointerInside && timeSinceMove < 0.85
          ? 1.0
          : pointerInside
          ? Math.max(0.0, 1.0 - (timeSinceMove - 0.85) * 0.9)
          : 0.0;

      const strengthRate = 1 - Math.exp(-(pointerInside ? 7.5 : 4.2) * dt);
      cursorStrength += (targetStrength - cursorStrength) * strengthRate;
      if (cursorStrength < 0.0004) cursorStrength = 0;

      renderFrame(nowSec);

      const hasActiveRipple = ripples.some(
        (r) => r.strength > 0 && nowSec - r.startTime < RIPPLE_LIFETIME_SEC
      );
      const isMoving =
        Math.hypot(targetX - currentX, targetY - currentY) > 0.0008 ||
        Math.hypot(velX, velY) > 0.0008 ||
        cursorStrength > 0.0005;

      if (hasActiveRipple || isMoving) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const ensureAnimating = () => {
      if (rafId === null && !isDisposed && isVisible) {
        lastTickMs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const updatePointer = (
      clientX: number,
      clientY: number,
      forceRipple = false,
      rippleBoost = 1.0
    ) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
      const ny = Math.min(
        Math.max(1 - (clientY - rect.top) / rect.height, 0),
        1
      );

      const nowSec = getElapsedSec();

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

      if (forceRipple || (movedDist > 0.036 && sinceLastRipple > 0.08)) {
        const speedFactor = Math.min(movedDist * 8.5, 1.0);
        const strength = forceRipple
          ? 0.92 * rippleBoost
          : (0.35 + speedFactor * 0.48) * rippleBoost;
        spawnRipple(nx, ny, strength, nowSec);
      }

      ensureAnimating();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      updatePointer(e.clientX, e.clientY, false, 1.0);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      updatePointer(e.clientX, e.clientY, true, 1.1);
    };

    const onPointerLeave = () => {
      pointerInside = false;
      ensureAnimating();
    };

    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      updatePointer(touch.clientX, touch.clientY, true, 1.0);
    };

    const onTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      updatePointer(touch.clientX, touch.clientY, false, 0.85);
    };

    const onTouchEnd = () => {
      pointerInside = false;
      ensureAnimating();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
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
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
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
    </div>
  );
}
