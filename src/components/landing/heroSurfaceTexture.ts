/**
 * Deterministic offscreen texture generator for the CodeNexa hero stage.
 *
 * Produces two pixel-aligned canvases uploaded to WebGL:
 * 1. `baseCanvas`   — Deep charcoal (#080A09) architectural grid, orbital arcs,
 *                     sparse cryptic decoy characters, and subtle resting traces
 *                     of the hidden CodeNexa motto.
 * 2. `secretCanvas` — Isolated luminance mask of the hidden motto
 *                     "WRITE BETTER. THINK DEEPER. BUILD SMARTER."
 *                     so the GLSL liquid shader can gently refract and reveal
 *                     nearby letters as the cursor's water lens glides over them.
 */

export const HERO_SECRET_MESSAGE = "WRITE BETTER. THINK DEEPER. BUILD SMARTER.";

const DECOY_ALPHABET = "ACDEFGHJKLMNPQRSTUVWXYZ";

// Deterministic PRNG (Mulberry32) so glyph layout never flickers across resizes
function createPrng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PlacedGlyph {
  char: string;
  x: number;
  y: number;
  isAccent: boolean;
}

function buildSecretGlyphLayout(
  cssWidth: number,
  cssHeight: number
): PlacedGlyph[] {
  const glyphs: PlacedGlyph[] = [];
  const isCompact = cssWidth < 768;
  const isTablet = cssWidth >= 768 && cssWidth < 1024;

  // Phrase segments placed in quiet, non-overlapping editorial negative space:
  // 1) Upper-right hero space beside headline
  // 2) Mid-right orbital arc corridor above ProductShowcase
  // 3) Quiet lower architectural footer band beneath ProductShowcase
  const segments: Array<{
    text: string;
    startXRatio: number;
    endXRatio: number;
    baseYRatio: number;
    waveAmpPx: number;
    accentIndices: Set<number>;
  }> = isCompact
    ? [
        {
          text: "WRITE BETTER.",
          startXRatio: 0.08,
          endXRatio: 0.92,
          baseYRatio: 0.042,
          waveAmpPx: 4,
          accentIndices: new Set([0, 6]),
        },
        {
          text: "THINK DEEPER.",
          startXRatio: 0.08,
          endXRatio: 0.92,
          baseYRatio: 0.425,
          waveAmpPx: 4,
          accentIndices: new Set([0, 6]),
        },
        {
          text: "BUILD SMARTER.",
          startXRatio: 0.08,
          endXRatio: 0.92,
          baseYRatio: 0.945,
          waveAmpPx: 4,
          accentIndices: new Set([0, 6]),
        },
      ]
    : isTablet
    ? [
        {
          text: "WRITE BETTER.",
          startXRatio: 0.56,
          endXRatio: 0.95,
          baseYRatio: 0.135,
          waveAmpPx: 7,
          accentIndices: new Set([0, 6]),
        },
        {
          text: "THINK DEEPER.",
          startXRatio: 0.56,
          endXRatio: 0.95,
          baseYRatio: 0.285,
          waveAmpPx: 8,
          accentIndices: new Set([0, 6]),
        },
        {
          text: "BUILD SMARTER.",
          startXRatio: 0.16,
          endXRatio: 0.84,
          baseYRatio: 0.942,
          waveAmpPx: 6,
          accentIndices: new Set([0, 6]),
        },
      ]
    : [
        {
          text: "WRITE BETTER.",
          startXRatio: 0.58,
          endXRatio: 0.945,
          baseYRatio: 0.132,
          waveAmpPx: 9,
          accentIndices: new Set([0, 6]),
        },
        {
          text: "THINK DEEPER.",
          startXRatio: 0.59,
          endXRatio: 0.95,
          baseYRatio: 0.288,
          waveAmpPx: 10,
          accentIndices: new Set([0, 6]),
        },
        {
          text: "BUILD SMARTER.",
          startXRatio: 0.18,
          endXRatio: 0.82,
          baseYRatio: 0.942,
          waveAmpPx: 7,
          accentIndices: new Set([0, 6]),
        },
      ];

  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const seg = segments[sIdx];
    const chars = Array.from(seg.text);
    const total = Math.max(1, chars.length - 1);

    chars.forEach((char, idx) => {
      if (char === " ") return;
      const t = idx / total;
      const x = cssWidth * (seg.startXRatio + (seg.endXRatio - seg.startXRatio) * t);
      const waveOffset = Math.sin(t * Math.PI * 1.6 + sIdx * 1.1) * seg.waveAmpPx;
      const y = cssHeight * seg.baseYRatio + waveOffset;
      glyphs.push({
        char,
        x,
        y,
        isAccent: seg.accentIndices.has(idx),
      });
    });
  }

  return glyphs;
}

function isInReadabilityExclusionZone(
  x: number,
  y: number,
  cssWidth: number,
  cssHeight: number
): boolean {
  const nx = x / Math.max(cssWidth, 1);
  const ny = y / Math.max(cssHeight, 1);

  // Protect left-aligned hero headline, description, and CTA buttons
  if (nx > 0.05 && nx < 0.6 && ny > 0.06 && ny < 0.42) {
    return true;
  }

  // Protect ProductShowcase core interactive pane
  if (nx > 0.06 && nx < 0.94 && ny > 0.44 && ny < 0.89) {
    return true;
  }

  return false;
}

export function paintHeroTextures(params: {
  baseCanvas: HTMLCanvasElement;
  secretCanvas: HTMLCanvasElement;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
}) {
  const { baseCanvas, secretCanvas, cssWidth, cssHeight, dpr } = params;
  const w = Math.max(1, Math.round(cssWidth * dpr));
  const h = Math.max(1, Math.round(cssHeight * dpr));

  baseCanvas.width = w;
  baseCanvas.height = h;
  secretCanvas.width = w;
  secretCanvas.height = h;

  const baseCtx = baseCanvas.getContext("2d");
  const secretCtx = secretCanvas.getContext("2d");
  if (!baseCtx || !secretCtx) return;

  // Prepare secret mask canvas (pure black background)
  secretCtx.save();
  secretCtx.scale(dpr, dpr);
  secretCtx.fillStyle = "#000000";
  secretCtx.fillRect(0, 0, cssWidth, cssHeight);

  // Prepare base hero surface canvas (#080A09)
  baseCtx.save();
  baseCtx.scale(dpr, dpr);
  baseCtx.fillStyle = "#080A09";
  baseCtx.fillRect(0, 0, cssWidth, cssHeight);

  // Subtle right-side atmospheric lime-charcoal depth glow
  const glowX = cssWidth * 0.78;
  const glowY = cssHeight * 0.22;
  const glowRadius = Math.max(cssWidth * 0.4, 300);
  const ambientGrad = baseCtx.createRadialGradient(
    glowX,
    glowY,
    0,
    glowX,
    glowY,
    glowRadius
  );
  ambientGrad.addColorStop(0, "rgba(198, 245, 42, 0.06)");
  ambientGrad.addColorStop(0.4, "rgba(198, 245, 42, 0.02)");
  ambientGrad.addColorStop(0.78, "rgba(41, 45, 42, 0.018)");
  ambientGrad.addColorStop(1, "rgba(8, 10, 9, 0)");
  baseCtx.fillStyle = ambientGrad;
  baseCtx.fillRect(0, 0, cssWidth, cssHeight);

  // Subtle lower balance sheen behind ProductShowcase perimeter
  const lowerGlow = baseCtx.createRadialGradient(
    cssWidth * 0.5,
    cssHeight * 0.68,
    0,
    cssWidth * 0.5,
    cssHeight * 0.68,
    Math.max(cssWidth * 0.48, 340)
  );
  lowerGlow.addColorStop(0, "rgba(198, 245, 42, 0.032)");
  lowerGlow.addColorStop(1, "rgba(8, 10, 9, 0)");
  baseCtx.fillStyle = lowerGlow;
  baseCtx.fillRect(0, 0, cssWidth, cssHeight);

  // Architectural hairline grid (#292D2A)
  const minorStep = 32;
  const majorStep = 96;

  baseCtx.lineWidth = 1;
  baseCtx.strokeStyle = "rgba(41, 45, 42, 0.20)";
  baseCtx.beginPath();
  for (let x = 0.5; x < cssWidth; x += minorStep) {
    baseCtx.moveTo(x, 0);
    baseCtx.lineTo(x, cssHeight);
  }
  for (let y = 0.5; y < cssHeight; y += minorStep) {
    baseCtx.moveTo(0, y);
    baseCtx.lineTo(cssWidth, y);
  }
  baseCtx.stroke();

  baseCtx.strokeStyle = "rgba(41, 45, 42, 0.42)";
  baseCtx.beginPath();
  for (let x = 0.5; x < cssWidth; x += majorStep) {
    baseCtx.moveTo(x, 0);
    baseCtx.lineTo(x, cssHeight);
  }
  for (let y = 0.5; y < cssHeight; y += majorStep) {
    baseCtx.moveTo(0, y);
    baseCtx.lineTo(cssWidth, y);
  }
  baseCtx.stroke();

  // Precision crosshair ticks on major intersections
  for (let x = majorStep; x < cssWidth; x += majorStep) {
    for (let y = majorStep; y < cssHeight; y += majorStep) {
      const distFromGlow = Math.hypot(x - glowX, y - glowY);
      const isAccentNode = distFromGlow < glowRadius * 0.52;
      baseCtx.strokeStyle = isAccentNode
        ? "rgba(198, 245, 42, 0.24)"
        : "rgba(160, 165, 161, 0.14)";
      baseCtx.beginPath();
      baseCtx.moveTo(x - 3.5, y + 0.5);
      baseCtx.lineTo(x + 4.5, y + 0.5);
      baseCtx.moveTo(x + 0.5, y - 3.5);
      baseCtx.lineTo(x + 0.5, y + 4.5);
      baseCtx.stroke();
    }
  }

  // Subtle concentric architectural arcs in the upper-right negative space
  const arcCenterX = cssWidth * 0.81;
  const arcCenterY = cssHeight * 0.24;
  const radii = [85, 155, 230, 310];
  radii.forEach((radius, idx) => {
    baseCtx.beginPath();
    baseCtx.arc(arcCenterX, arcCenterY, radius, 0, Math.PI * 2);
    baseCtx.strokeStyle =
      idx === 1 ? "rgba(198, 245, 42, 0.10)" : "rgba(41, 45, 42, 0.38)";
    baseCtx.lineWidth = 1;
    baseCtx.stroke();
  });

  // --------------------------------------------------------------------------
  // Secret Alphabet / Cryptic Letter Patterns
  // --------------------------------------------------------------------------
  const rng = createPrng(20261229);
  const secretGlyphs = buildSecretGlyphLayout(cssWidth, cssHeight);

  const fontStack =
    '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  baseCtx.textAlign = "center";
  baseCtx.textBaseline = "middle";
  secretCtx.textAlign = "center";
  secretCtx.textBaseline = "middle";

  // 1. Scattered uppercase alphabet letters across quiet grid negative space:
  //    Desktop: varied 22–36px uppercase glyphs with curated editorial spacing.
  //    Extremely subtle on baseCanvas outside the lens; crisp lime-green reveal inside.
  const isMobile = cssWidth < 640;
  const isTablet = cssWidth >= 640 && cssWidth < 1024;
  const decoySizes = isMobile
    ? [16, 18, 20, 22]
    : isTablet
    ? [20, 24, 28, 30]
    : [22, 26, 30, 34, 36];
  const decoySpacingX = isMobile ? 68 : isTablet ? 86 : 98;
  const decoySpacingY = isMobile ? 62 : isTablet ? 78 : 88;
  const secretClearance = isMobile ? 34 : isTablet ? 44 : 52;

  for (let gx = 36; gx < cssWidth - 28; gx += decoySpacingX) {
    for (let gy = 36; gy < cssHeight - 28; gy += decoySpacingY) {
      if (rng() > 0.46) continue;
      const x = gx + (rng() - 0.5) * (decoySpacingX * 0.34);
      const y = gy + (rng() - 0.5) * (decoySpacingY * 0.3);

      if (isInReadabilityExclusionZone(x, y, cssWidth, cssHeight)) continue;

      // Avoid crowding near secret message characters
      const tooCloseToSecret = secretGlyphs.some(
        (sg) => Math.hypot(sg.x - x, sg.y - y) < secretClearance
      );
      if (tooCloseToSecret) continue;

      const ch =
        DECOY_ALPHABET[Math.floor(rng() * DECOY_ALPHABET.length)] ?? "X";
      const glyphSize =
        decoySizes[Math.floor(rng() * decoySizes.length)] ?? 26;
      const fontWeight = glyphSize >= 30 ? 600 : 500;
      const isFaintLime = rng() < 0.22;

      baseCtx.font = `${fontWeight} ${glyphSize}px ${fontStack}`;
      secretCtx.font = `${fontWeight} ${glyphSize}px ${fontStack}`;

      // Resting state: very dark and subtle against #080A09
      baseCtx.fillStyle = isFaintLime
        ? "rgba(198, 245, 42, 0.036)"
        : "rgba(160, 165, 161, 0.026)";
      baseCtx.fillText(ch, x, y);

      // Inside lens: clearly readable lime-green illumination
      secretCtx.fillStyle = isFaintLime
        ? "rgba(198, 245, 42, 0.92)"
        : "rgba(198, 245, 42, 0.72)";
      secretCtx.fillText(ch, x, y);
    }
  }

  // 2. Hidden message: "WRITE BETTER. THINK DEEPER. BUILD SMARTER."
  //    Responsive uppercase sizing (22–28px on desktop) — dark at rest,
  //    bright crisp #C6F52A beneath the magnifying-glass lens.
  const secretBaseSize = isMobile
    ? 15
    : isTablet
    ? 19
    : Math.min(26, Math.max(22, Math.round(cssWidth * 0.017)));
  const secretAccentSize = secretBaseSize + (isMobile ? 2 : 4);

  for (const glyph of secretGlyphs) {
    const size = glyph.isAccent ? secretAccentSize : secretBaseSize;
    baseCtx.font = `600 ${size}px ${fontStack}`;
    secretCtx.font = `600 ${size}px ${fontStack}`;

    baseCtx.fillStyle = glyph.isAccent
      ? "rgba(198, 245, 42, 0.052)"
      : "rgba(160, 165, 161, 0.036)";
    baseCtx.fillText(glyph.char, glyph.x, glyph.y);

    // Stronger lime-green luminance inside secretCanvas for clear lens discovery
    secretCtx.fillStyle = glyph.isAccent ? "#EAFF8A" : "#C6F52A";
    secretCtx.fillText(glyph.char, glyph.x, glyph.y);
  }

  // Soft perimeter edge vignettes into pure #080A09
  const vignetteBottom = baseCtx.createLinearGradient(
    0,
    cssHeight * 0.9,
    0,
    cssHeight
  );
  vignetteBottom.addColorStop(0, "rgba(8, 10, 9, 0)");
  vignetteBottom.addColorStop(1, "#080A09");
  baseCtx.fillStyle = vignetteBottom;
  baseCtx.fillRect(0, cssHeight * 0.9, cssWidth, cssHeight * 0.1);

  const vignetteTop = baseCtx.createLinearGradient(0, 0, 0, cssHeight * 0.08);
  vignetteTop.addColorStop(0, "rgba(8, 10, 9, 0.8)");
  vignetteTop.addColorStop(1, "rgba(8, 10, 9, 0)");
  baseCtx.fillStyle = vignetteTop;
  baseCtx.fillRect(0, 0, cssWidth, cssHeight * 0.08);

  baseCtx.restore();
  secretCtx.restore();
}
