import type { Stroke, StrokePoint, TextItem } from '../types/folio';
import { getStrokeBounds, simplifyPoints } from './strokeMath';

/**
 * 100% Local, Offline, Zero-API, Zero-Credit Converter:
 * - Preserves aspect ratio when matching glyphs (tall 'l'/'h' are never squished into 'e'!).
 * - Never collapses multi-letter words (e.g. "hello") into a single character box.
 * - Automatically splits connected / cursive wide strokes into individual characters via ink projection valleys.
 * - Protects handwritten words from false-positive arrow detection.
 */

export type ConvertMode = 'auto' | 'text' | 'shapes';

const CHAR_SET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-=/()!?'.split('');
const GRID = 20;

interface GlyphTemplate {
  ch: string;
  vec: Float32Array;
  norm: number;
  sum: number;
  aspect: number;
  isLower: boolean;
  isAscender: boolean;
  isDescender: boolean;
  isDigit: boolean;
}

const ASCENDERS = new Set('bdfhkltABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?()'.split(''));
const DESCENDERS = new Set('gjpqy'.split(''));

let cachedGlyphTemplates: GlyphTemplate[] | null = null;

/** Render a canvas bitmap centered inside GRID x GRID WITHOUT distorting its aspect ratio! */
function fitAspectToGrid(
  src: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  gridCanvas: HTMLCanvasElement,
  gridCtx: CanvasRenderingContext2D
): { vec: Float32Array; norm: number; sum: number; aspect: number } {
  const pad = 1.5;
  const maxDim = GRID - pad * 2;
  const scale = maxDim / Math.max(1, Math.max(sw, sh));
  const dw = Math.max(1.2, sw * scale);
  const dh = Math.max(1.2, sh * scale);
  const dx = (GRID - dw) * 0.5;
  const dy = (GRID - dh) * 0.5;

  gridCtx.clearRect(0, 0, GRID, GRID);
  gridCtx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
  const gd = gridCtx.getImageData(0, 0, GRID, GRID).data;
  const vec = new Float32Array(GRID * GRID);
  let sq = 0;
  let sum = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = gd[i * 4 + 3] / 255;
    vec[i] = v;
    sq += v * v;
    sum += v;
  }
  return {
    vec,
    norm: Math.sqrt(sq) || 1,
    sum: sum || 1,
    aspect: sw / Math.max(1, sh),
  };
}

function buildGlyphTemplates(): GlyphTemplate[] {
  if (cachedGlyphTemplates) return cachedGlyphTemplates;
  const out: GlyphTemplate[] = [];
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;

  const g = document.createElement('canvas');
  g.width = GRID;
  g.height = GRID;
  const gctx = g.getContext('2d', { willReadFrequently: true });
  if (!gctx) return out;

  const fontVariants = [
    '500 38px "Plus Jakarta Sans", system-ui, sans-serif',
    '400 40px "Lora", Georgia, serif',
    '600 44px "Caveat", cursive',
  ];

  for (const font of fontVariants) {
    for (const ch of CHAR_SET) {
      ctx.clearRect(0, 0, 64, 64);
      ctx.fillStyle = '#000';
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, 32, 33);
      const img = ctx.getImageData(0, 0, 64, 64).data;

      let minX = 64;
      let minY = 64;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          if (img[(y * 64 + x) * 4 + 3] > 50) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX <= minX || maxY <= minY) continue;
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const fitted = fitAspectToGrid(canvas, minX, minY, bw, bh, g, gctx);
      out.push({
        ch,
        ...fitted,
        isLower: ch >= 'a' && ch <= 'z',
        isAscender: ASCENDERS.has(ch),
        isDescender: DESCENDERS.has(ch),
        isDigit: ch >= '0' && ch <= '9',
      });
    }
  }
  cachedGlyphTemplates = out;
  return out;
}

function matchSample(
  sample: { vec: Float32Array; norm: number; sum: number; aspect: number },
  relHeightRatio: number,
  preferLower: boolean,
  isFirstInWord: boolean,
  strokeCount: number,
  hasDot: boolean
): { ch: string; score: number } {
  const templates = buildGlyphTemplates();
  const { vec, norm, sum, aspect } = sample;

  // Crisp fast path for genuinely tall thin vertical bars ('l', 'I', '1') and horizontal dashes ('-')
  if (aspect < 0.25 && strokeCount === 1) {
    return {
      ch: isFirstInWord && !preferLower ? 'I' : 'l',
      score: 0.9,
    };
  }
  if (aspect > 2.6 && strokeCount === 1) {
    return { ch: '-', score: 0.9 };
  }

  const isTall = relHeightRatio >= 0.78;
  const isShort = relHeightRatio <= 0.68;

  let bestCh = '?';
  let bestScore = -1;

  for (const t of templates) {
    let dot = 0;
    let overlap = 0;
    for (let i = 0; i < vec.length; i++) {
      const a = vec[i];
      const b = t.vec[i];
      dot += a * b;
      if (a > 0 && b > 0) overlap += Math.min(a, b);
    }
    const cos = dot / (norm * t.norm);
    const dice = (2 * overlap) / (sum + t.sum);
    const aspectPenalty = Math.min(
      0.38,
      Math.abs(Math.log(Math.max(0.12, aspect) / Math.max(0.12, t.aspect))) * 0.2
    );

    let score = cos * 0.58 + dice * 0.42 - aspectPenalty;

    // Smart typographic & stroke-count priors
    if (hasDot && (t.ch === 'i' || t.ch === 'j' || t.ch === '!')) score += 0.14;
    if (preferLower && t.isLower) score += 0.065;
    if (!preferLower && isFirstInWord && !t.isLower && !t.isDigit) score += 0.035;
    if (isTall && t.isAscender) score += 0.04;
    if (isShort && t.isLower && !t.isAscender) score += 0.055;
    if (isShort && !t.isLower) score -= 0.035;
    // Penalize matching digits inside normal handwriting unless shape is super strong
    if (t.isDigit && preferLower) score -= 0.04;

    if (score > bestScore) {
      bestScore = score;
      bestCh = t.ch;
    }
  }
  return { ch: bestCh, score: bestScore };
}

/**
 * Render a group of strokes onto a high-res canvas and automatically segment wide connected/cursive
 * runs (e.g. "hello" drawn in 1 stroke) into individual character boxes using vertical ink projection valleys!
 */
function segmentGlyphGroupIntoChars(
  strokes: Stroke[],
  lineMaxH: number
): Array<{
  sample: { vec: Float32Array; norm: number; sum: number; aspect: number };
  boxW: number;
  boxH: number;
  strokeCount: number;
  hasDot: boolean;
}> {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of strokes) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  const bw = Math.max(4, maxX - minX);
  const bh = Math.max(8, maxY - minY);
  const targetH = 44;
  const scale = targetH / bh;
  const stripW = Math.max(8, Math.min(480, Math.round(bw * scale) + 8));
  const stripH = targetH + 8;

  const strip = document.createElement('canvas');
  strip.width = stripW;
  strip.height = stripH;
  const sctx = strip.getContext('2d', { willReadFrequently: true })!;
  sctx.strokeStyle = '#000';
  sctx.lineCap = 'round';
  sctx.lineJoin = 'round';
  sctx.lineWidth = Math.max(2.6, Math.min(4.8, targetH * 0.085));

  for (const s of strokes) {
    const pts = s.points;
    if (pts.length === 0) continue;
    sctx.beginPath();
    sctx.moveTo(4 + (pts[0].x - minX) * scale, 4 + (pts[0].y - minY) * scale);
    for (let i = 1; i < pts.length; i++) {
      sctx.lineTo(4 + (pts[i].x - minX) * scale, 4 + (pts[i].y - minY) * scale);
    }
    if (pts.length === 1) {
      sctx.lineTo(4 + (pts[0].x - minX) * scale + 0.5, 4 + (pts[0].y - minY) * scale);
    }
    sctx.stroke();
  }

  const g = document.createElement('canvas');
  g.width = GRID;
  g.height = GRID;
  const gctx = g.getContext('2d', { willReadFrequently: true })!;

  const hasDot =
    strokes.length >= 2 &&
    strokes.some((s) => {
      const b = getStrokeBounds(s);
      return b.x2 - b.x1 <= 10 && b.y2 - b.y1 <= 10;
    });

  // If width fits inside a single character, match as-is (no splitting needed)
  if (bw <= Math.max(lineMaxH * 1.05, bh * 1.15)) {
    const img = sctx.getImageData(0, 0, stripW, stripH).data;
    const tight = findTightBounds(img, stripW, stripH, 0, stripW);
    if (!tight) return [];
    return [
      {
        sample: fitAspectToGrid(strip, tight.x1, tight.y1, tight.x2 - tight.x1 + 1, tight.y2 - tight.y1 + 1, g, gctx),
        boxW: bw,
        boxH: bh,
        strokeCount: strokes.length,
        hasDot,
      },
    ];
  }

  // Wide connected/cursive stroke! Find vertical ink projection valleys to split into individual letters.
  const img = sctx.getImageData(0, 0, stripW, stripH).data;
  const rawProj = new Float32Array(stripW);
  for (let x = 0; x < stripW; x++) {
    let colSum = 0;
    for (let y = 0; y < stripH; y++) {
      colSum += img[(y * stripW + x) * 4 + 3] / 255;
    }
    rawProj[x] = colSum;
  }

  // Smooth projection lightly (3-tap)
  const proj = new Float32Array(stripW);
  for (let x = 0; x < stripW; x++) {
    const a = rawProj[Math.max(0, x - 1)];
    const b = rawProj[x];
    const c = rawProj[Math.min(stripW - 1, x + 1)];
    proj[x] = (a + b * 2 + c) * 0.25;
  }

  let peakProj = 0;
  for (let x = 0; x < stripW; x++) {
    if (proj[x] > peakProj) peakProj = proj[x];
  }

  // Collect candidate valley cut positions
  const minCharPx = Math.max(11, Math.round(targetH * 0.26));
  const cuts: number[] = [0];
  let x = minCharPx;
  while (x < stripW - minCharPx) {
    // Low ink valley (either clean whitespace gap or thin ligature bridge)
    const isLocalMin = proj[x] <= proj[x - 1] && proj[x] <= proj[x + 1];
    if (isLocalMin && proj[x] <= peakProj * 0.36) {
      if (x - cuts[cuts.length - 1] >= minCharPx) {
        cuts.push(x);
        x += Math.round(minCharPx * 0.7);
        continue;
      }
    }
    x++;
  }
  cuts.push(stripW);

  // If no clean valleys found, fall back to uniform pitch slicing based on character aspect
  if (cuts.length <= 2) {
    const estCount = Math.max(2, Math.round(bw / Math.max(16, bh * 0.56)));
    cuts.length = 0;
    for (let i = 0; i <= estCount; i++) {
      cuts.push(Math.round((i / estCount) * stripW));
    }
  }

  const out: Array<{
    sample: { vec: Float32Array; norm: number; sum: number; aspect: number };
    boxW: number;
    boxH: number;
    strokeCount: number;
    hasDot: boolean;
  }> = [];

  for (let i = 0; i < cuts.length - 1; i++) {
    const cx1 = cuts[i];
    const cx2 = cuts[i + 1];
    if (cx2 - cx1 < 4) continue;
    const tight = findTightBounds(img, stripW, stripH, cx1, cx2);
    if (!tight) continue;
    const tw = tight.x2 - tight.x1 + 1;
    const th = tight.y2 - tight.y1 + 1;
    if (tw < 2 || th < 6) continue;
    out.push({
      sample: fitAspectToGrid(strip, tight.x1, tight.y1, tw, th, g, gctx),
      boxW: tw / scale,
      boxH: th / scale,
      strokeCount: 1,
      hasDot: false,
    });
  }

  return out;
}

function findTightBounds(
  img: Uint8ClampedArray,
  w: number,
  h: number,
  xStart: number,
  xEnd: number
): { x1: number; y1: number; x2: number; y2: number } | null {
  let x1 = xEnd;
  let y1 = h;
  let x2 = xStart;
  let y2 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = xStart; x < xEnd; x++) {
      if (img[(y * w + x) * 4 + 3] > 40) {
        if (x < x1) x1 = x;
        if (x > x2) x2 = x;
        if (y < y1) y1 = y;
        if (y > y2) y2 = y;
      }
    }
  }
  if (x2 < x1 || y2 < y1) return null;
  return { x1, y1, x2, y2 };
}

/**
 * Light offline word-level cleanup: fixes obvious single-character digit/letter mixups ONLY inside words.
 */
function cleanWordLookalikes(word: string): string {
  if (word.length < 2) return word;
  const letters = (word.match(/[A-Za-z]/g) || []).length;
  const digits = (word.match(/[0-9]/g) || []).length;
  if (letters >= 2 && digits > 0 && letters >= digits * 2) {
    return word
      .replace(/0/g, word === word.toUpperCase() ? 'O' : 'o')
      .replace(/1/g, 'l')
      .replace(/5/g, word === word.toUpperCase() ? 'S' : 's')
      .replace(/8/g, 'B');
  }
  if (digits >= 2 && letters === 1) {
    return word.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/[Ss]/g, '5');
  }
  return word;
}

function strokePathLen(pts: StrokePoint[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return len;
}

function angleDiff(a: number, b: number): number {
  let d = Math.abs(a - b);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return d;
}

function analyzeCurve(pts: StrokePoint[]) {
  const p0 = pts[0];
  const p1 = pts[pts.length - 1];
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const chord = Math.hypot(dx, dy);
  const pathLen = strokePathLen(pts);
  if (chord < 1 || pts.length < 3) {
    return { isCurved: false, cx: (p0.x + p1.x) / 2, cy: (p0.y + p1.y) / 2, chord, maxDev: 0, pathLen };
  }
  const nx = -dy / chord;
  const ny = dx / chord;
  let maxAbs = 0;
  let apexX = (p0.x + p1.x) / 2;
  let apexY = (p0.y + p1.y) / 2;
  for (let i = 1; i < pts.length - 1; i++) {
    const dev = (pts[i].x - p0.x) * nx + (pts[i].y - p0.y) * ny;
    if (Math.abs(dev) > maxAbs) {
      maxAbs = Math.abs(dev);
      apexX = pts[i].x;
      apexY = pts[i].y;
    }
  }
  const cx = 2 * apexX - (p0.x + p1.x) * 0.5;
  const cy = 2 * apexY - (p0.y + p1.y) * 0.5;
  return { isCurved: maxAbs > Math.max(14, chord * 0.14), cx, cy, chord, maxDev: maxAbs, pathLen };
}

function findProtectedTextStrokeIds(strokes: Stroke[]): Set<string> {
  const protectedIds = new Set<string>();
  const items = strokes
    .map((s) => {
      const b = getStrokeBounds(s);
      return { s, b, w: b.x2 - b.x1, h: b.y2 - b.y1, cy: (b.y1 + b.y2) / 2 };
    })
    .filter((it) => it.h <= 95)
    .sort((a, b) => a.b.y1 - b.b.y1 || a.b.x1 - b.b.x1);

  const lines: Array<typeof items> = [];
  for (const it of items) {
    let placed = false;
    for (const line of lines) {
      const ly1 = Math.min(...line.map((x) => x.b.y1));
      const ly2 = Math.max(...line.map((x) => x.b.y2));
      const lh = Math.max(20, ly2 - ly1);
      if (it.cy >= ly1 - lh * 0.45 && it.cy <= ly2 + lh * 0.45) {
        line.push(it);
        placed = true;
        break;
      }
    }
    if (!placed) lines.push([it]);
  }

  for (const line of lines) {
    line.sort((a, b) => a.b.x1 - b.b.x1);
    let cluster: typeof items = [];
    const flush = () => {
      if (cluster.length >= 2) {
        const totalW =
          Math.max(...cluster.map((c) => c.b.x2)) - Math.min(...cluster.map((c) => c.b.x1));
        if (cluster.length >= 3 || totalW >= 65) {
          cluster.forEach((c) => protectedIds.add(c.s.id));
        }
      }
      cluster = [];
    };
    for (const it of line) {
      if (cluster.length === 0) {
        cluster.push(it);
        continue;
      }
      const prevMaxX = Math.max(...cluster.map((x) => x.b.x2));
      const avgH = cluster.reduce((acc, x) => acc + Math.max(18, x.h), 0) / cluster.length;
      if (it.b.x1 - prevMaxX <= Math.max(38, avgH * 1.4)) cluster.push(it);
      else {
        flush();
        cluster.push(it);
      }
    }
    flush();
  }
  return protectedIds;
}

/** Strict single-stroke arrow, curved arrow, line & large shape detector */
export function detectSingleStrokeShapeOrArrow(pts: StrokePoint[]): Stroke['shape'] | null {
  if (pts.length < 5) return null;
  const len = strokePathLen(pts);
  if (len < 76) return null;

  const start = pts[0];
  const end = pts[pts.length - 1];
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  if (diag < 68) return null;

  const sim = simplifyPoints(pts, Math.max(5, diag * 0.04));
  if (sim.length >= 3 && sim.length <= 14) {
    const tailEnd = sim[sim.length - 2];
    const lastPt = sim[sim.length - 1];
    const headLen = Math.hypot(lastPt.x - tailEnd.x, lastPt.y - tailEnd.y);
    if (headLen >= 10 && headLen <= Math.min(54, diag * 0.35)) {
      let tipIdx = pts.length - 1;
      let bestD = Infinity;
      for (let i = Math.floor(pts.length * 0.52); i < pts.length; i++) {
        const d = Math.hypot(pts[i].x - tailEnd.x, pts[i].y - tailEnd.y);
        if (d < bestD) {
          bestD = d;
          tipIdx = i;
        }
      }
      if (tipIdx >= 4 && tipIdx < pts.length - 1) {
        const shaftPts = pts.slice(0, tipIdx + 1);
        const shaftCurve = analyzeCurve(shaftPts);
        if (shaftCurve.chord >= 62 && headLen <= shaftCurve.chord * 0.38) {
          const refPt = shaftPts[Math.max(0, shaftPts.length - 5)];
          const sAng = Math.atan2(tailEnd.y - refPt.y, tailEnd.x - refPt.x);
          const hAng = Math.atan2(lastPt.y - tailEnd.y, lastPt.x - tailEnd.x);
          const diff = angleDiff(hAng, sAng);
          if (diff > 2.0 && diff < 2.9) {
            return shaftCurve.isCurved
              ? { kind: 'curved-arrow', x1: start.x, y1: start.y, x2: tailEnd.x, y2: tailEnd.y, cx: shaftCurve.cx, cy: shaftCurve.cy }
              : { kind: 'arrow', x1: start.x, y1: start.y, x2: tailEnd.x, y2: tailEnd.y };
          }
        }
      }
    }
  }

  const chord = Math.hypot(end.x - start.x, end.y - start.y);
  if (chord >= 92 && chord / len > 0.95) {
    return { kind: 'line', x1: start.x, y1: start.y, x2: end.x, y2: end.y };
  }

  const isClosed = chord < Math.max(26, diag * 0.22);
  if (isClosed && w > 58 && h > 58) {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    let ellipseErr = 0;
    let rectErr = 0;
    for (const p of pts) {
      ellipseErr += Math.abs(Math.hypot((p.x - cx) / (w / 2), (p.y - cy) / (h / 2)) - 1);
      rectErr +=
        Math.min(Math.abs(p.x - minX), Math.abs(p.x - maxX), Math.abs(p.y - minY), Math.abs(p.y - maxY)) /
        Math.max(w, h);
    }
    ellipseErr /= pts.length;
    rectErr /= pts.length;
    if (ellipseErr < 0.13 && ellipseErr <= rectErr * 1.35) {
      return { kind: 'ellipse', x1: minX, y1: minY, x2: maxX, y2: maxY };
    }
    if (rectErr < 0.08) {
      return { kind: 'rectangle', x1: minX, y1: minY, x2: maxX, y2: maxY };
    }
    if (simplifyPoints(pts, Math.max(12, diag * 0.08)).length === 4) {
      return { kind: 'triangle', x1: minX, y1: minY, x2: maxX, y2: maxY };
    }
  }

  return null;
}

function isArrowBarbAtTip(shaftPts: StrokePoint[], tipAtEnd: boolean, barbPts: StrokePoint[]): boolean {
  if (barbPts.length < 2) return false;
  const barbLen = strokePathLen(barbPts);
  if (barbLen < 8 || barbLen > 62) return false;
  const tip = tipAtEnd ? shaftPts[shaftPts.length - 1] : shaftPts[0];
  const ref = tipAtEnd
    ? shaftPts[Math.max(0, shaftPts.length - Math.max(4, Math.floor(shaftPts.length * 0.25)))]
    : shaftPts[Math.min(shaftPts.length - 1, Math.max(4, Math.floor(shaftPts.length * 0.25)))];
  const shaftAng = Math.atan2(tip.y - ref.y, tip.x - ref.x);

  const b0 = barbPts[0];
  const b1 = barbPts[barbPts.length - 1];
  const bMid = barbPts[Math.floor(barbPts.length / 2)];
  const d0 = Math.hypot(b0.x - tip.x, b0.y - tip.y);
  const d1 = Math.hypot(b1.x - tip.x, b1.y - tip.y);
  const dMid = Math.hypot(bMid.x - tip.x, bMid.y - tip.y);
  if (Math.min(d0, d1, dMid) > 22) return false;

  if (dMid < d0 && dMid < d1 && dMid <= 20 && barbPts.length >= 3) {
    const diff1 = angleDiff(Math.atan2(b0.y - tip.y, b0.x - tip.x), shaftAng);
    const diff2 = angleDiff(Math.atan2(b1.y - tip.y, b1.x - tip.x), shaftAng);
    if (diff1 > 1.85 && diff1 < 2.95 && diff2 > 1.85 && diff2 < 2.95) return true;
  }

  const barbChord = Math.hypot(b1.x - b0.x, b1.y - b0.y);
  if (barbChord / Math.max(1, barbLen) < 0.72) return false;
  const wingFar = d0 <= d1 ? b1 : b0;
  const wingNear = d0 <= d1 ? b0 : b1;
  const diff = angleDiff(Math.atan2(wingFar.y - wingNear.y, wingFar.x - wingNear.x), shaftAng);
  return diff > 1.9 && diff < 2.92;
}

function findMultiStrokeArrows(strokes: Stroke[], protectedIds: Set<string>) {
  const replacedIds = new Set<string>();
  const shapes: Stroke[] = [];
  const byLen = strokes
    .filter((s) => !s.shape && s.tool !== 'highlighter' && s.points.length >= 2 && !protectedIds.has(s.id))
    .map((s) => ({ s, len: strokePathLen(s.points), start: s.points[0], end: s.points[s.points.length - 1] }))
    .sort((a, b) => b.len - a.len);

  for (const cand of byLen) {
    if (replacedIds.has(cand.s.id) || cand.len < 72) continue;
    const curve = analyzeCurve(cand.s.points);
    if (curve.chord < 62 || curve.chord < Math.max(30, curve.pathLen * 0.25)) continue;

    const endHeadIds: string[] = [];
    const startHeadIds: string[] = [];
    for (const other of byLen) {
      if (other.s.id === cand.s.id || replacedIds.has(other.s.id)) continue;
      if (other.len > cand.len * 0.45 || other.len < 8) continue;
      if (isArrowBarbAtTip(cand.s.points, true, other.s.points)) endHeadIds.push(other.s.id);
      else if (isArrowBarbAtTip(cand.s.points, false, other.s.points)) startHeadIds.push(other.s.id);
    }

    if (endHeadIds.length > 0 && endHeadIds.length <= 2) {
      replacedIds.add(cand.s.id);
      endHeadIds.forEach((id) => replacedIds.add(id));
      startHeadIds.slice(0, 2).forEach((id) => replacedIds.add(id));
      const isDouble = startHeadIds.length > 0 && !curve.isCurved;
      shapes.push({
        id: `st_arr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool: 'ballpoint',
        color: cand.s.color,
        width: cand.s.width,
        opacity: cand.s.opacity,
        points: [],
        shape: {
          kind: isDouble ? 'double-arrow' : curve.isCurved ? 'curved-arrow' : 'arrow',
          x1: cand.start.x,
          y1: cand.start.y,
          x2: cand.end.x,
          y2: cand.end.y,
          ...(curve.isCurved ? { cx: curve.cx, cy: curve.cy } : {}),
        },
      });
    } else if (startHeadIds.length > 0 && startHeadIds.length <= 2) {
      replacedIds.add(cand.s.id);
      startHeadIds.forEach((id) => replacedIds.add(id));
      shapes.push({
        id: `st_arr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool: 'ballpoint',
        color: cand.s.color,
        width: cand.s.width,
        opacity: cand.s.opacity,
        points: [],
        shape: {
          kind: curve.isCurved ? 'curved-arrow' : 'arrow',
          x1: cand.end.x,
          y1: cand.end.y,
          x2: cand.start.x,
          y2: cand.start.y,
          ...(curve.isCurved ? { cx: curve.cx, cy: curve.cy } : {}),
        },
      });
    }
  }
  return { replacedIds, shapes };
}

/**
 * Extract isolated arrows, curved arrows, lines, and large geometric shapes while protecting
 * handwritten word clusters from false-positive shape conversion.
 */
export function extractProtectedShapes(targets: Stroke[]): {
  replacedIds: Set<string>;
  shapes: Stroke[];
} {
  const replacedIds = new Set<string>();
  const shapes: Stroke[] = [];
  const protectedTextIds = findProtectedTextStrokeIds(targets);

  const multi = findMultiStrokeArrows(targets, protectedTextIds);
  multi.replacedIds.forEach((id) => replacedIds.add(id));
  shapes.push(...multi.shapes);

  for (const s of targets) {
    if (replacedIds.has(s.id) || protectedTextIds.has(s.id)) continue;
    const shape = detectSingleStrokeShapeOrArrow(s.points);
    if (shape) {
      replacedIds.add(s.id);
      shapes.push({
        id: `st_shp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool: 'ballpoint',
        color: s.color,
        width: s.width,
        opacity: s.opacity,
        points: [],
        shape,
      });
    }
  }

  return { replacedIds, shapes };
}

/**
 * Full offline converter (0 API calls, 0 credits):
 * - Automatically splits connected/cursive words like "hello" into individual letters instead of merging into "e"!
 * - Preserves aspect ratio so narrow letters ('l', 'i', 'h') stay crisp and accurate.
 */
export function convertInkLocally(
  allStrokes: Stroke[],
  targetStrokeIds?: string[],
  fontFamily: TextItem['fontFamily'] = 'sans',
  mode: ConvertMode = 'text'
): {
  nextStrokes: Stroke[];
  newTexts: TextItem[];
  shapesConverted: number;
  textItemsCreated: number;
} {
  const idFilter = targetStrokeIds && targetStrokeIds.length > 0 ? new Set(targetStrokeIds) : null;
  const targets = allStrokes.filter(
    (s) => !s.shape && s.tool !== 'highlighter' && (!idFilter || idFilter.has(s.id))
  );
  const untouched = allStrokes.filter(
    (s) => s.shape || s.tool === 'highlighter' || (idFilter && !idFilter.has(s.id))
  );

  if (targets.length === 0) {
    return { nextStrokes: allStrokes, newTexts: [], shapesConverted: 0, textItemsCreated: 0 };
  }

  const consumed = new Set<string>();
  const convertedShapes: Stroke[] = [];

  if (mode !== 'text') {
    const protectedTextIds = mode === 'shapes' ? new Set<string>() : findProtectedTextStrokeIds(targets);
    const multi = findMultiStrokeArrows(targets, protectedTextIds);
    multi.replacedIds.forEach((id) => consumed.add(id));
    convertedShapes.push(...multi.shapes);

    for (const s of targets) {
      if (consumed.has(s.id) || protectedTextIds.has(s.id)) continue;
      const shape = detectSingleStrokeShapeOrArrow(s.points);
      if (shape) {
        consumed.add(s.id);
        convertedShapes.push({
          id: `st_shp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          tool: 'ballpoint',
          color: s.color,
          width: s.width,
          opacity: s.opacity,
          points: [],
          shape,
        });
      }
    }
  }

  if (mode === 'shapes') {
    const kept = targets.filter((s) => !consumed.has(s.id));
    return {
      nextStrokes: [...untouched, ...kept, ...convertedShapes],
      newTexts: [],
      shapesConverted: convertedShapes.length,
      textItemsCreated: 0,
    };
  }

  // Group remaining ink strokes into horizontal text lines
  const textCandidates = targets
    .filter((s) => !consumed.has(s.id))
    .map((s) => ({ s, b: getStrokeBounds(s) }))
    .sort((a, b) => a.b.y1 - b.b.y1 || a.b.x1 - b.b.x1);

  const lines: Array<Array<{ s: Stroke; b: ReturnType<typeof getStrokeBounds> }>> = [];
  for (const item of textCandidates) {
    const cy = (item.b.y1 + item.b.y2) / 2;
    let placed = false;
    for (const line of lines) {
      const ly1 = Math.min(...line.map((x) => x.b.y1));
      const ly2 = Math.max(...line.map((x) => x.b.y2));
      const lh = Math.max(20, ly2 - ly1);
      if (cy >= ly1 - lh * 0.48 && cy <= ly2 + lh * 0.48) {
        line.push(item);
        placed = true;
        break;
      }
    }
    if (!placed) lines.push([item]);
  }

  const newTexts: TextItem[] = [];
  const keptRawStrokes: Stroke[] = [];

  for (const line of lines) {
    line.sort((a, b) => a.b.x1 - b.b.x1);

    // STRICT character grouping: NEVER merge two distinct side-by-side letters like "h"+"e"+"l"+"l"+"o"!
    const glyphs: Array<Array<{ s: Stroke; b: ReturnType<typeof getStrokeBounds> }>> = [];
    for (const item of line) {
      const prev = glyphs[glyphs.length - 1];
      if (!prev) {
        glyphs.push([item]);
        continue;
      }
      const prevMinX = Math.min(...prev.map((x) => x.b.x1));
      const prevMaxX = Math.max(...prev.map((x) => x.b.x2));
      const prevMinY = Math.min(...prev.map((x) => x.b.y1));
      const prevMaxY = Math.max(...prev.map((x) => x.b.y2));
      const prevW = Math.max(4, prevMaxX - prevMinX);
      const prevH = Math.max(10, prevMaxY - prevMinY);

      const itemW = Math.max(2, item.b.x2 - item.b.x1);
      const itemH = Math.max(2, item.b.y2 - item.b.y1);

      const overlapX = Math.max(0, Math.min(prevMaxX, item.b.x2) - Math.max(prevMinX, item.b.x1));
      const overlapRatio = overlapX / Math.max(1, Math.min(prevW, itemW));
      const isTinyDot = itemW <= 10 && itemH <= 10 && overlapX >= 0;
      const isCrossBar = itemW > itemH * 1.4 && overlapX > 2;
      const combinedW = Math.max(prevMaxX, item.b.x2) - Math.min(prevMinX, item.b.x1);
      const combinedH = Math.max(prevMaxY, item.b.y2) - Math.min(prevMinY, item.b.y1);
      const staysLetterSized = combinedW / Math.max(12, combinedH) <= 1.25;

      if (isTinyDot || isCrossBar || (overlapRatio >= 0.42 && staysLetterSized && prevH > 0)) {
        prev.push(item);
      } else {
        glyphs.push([item]);
      }
    }

    if (glyphs.length === 0) continue;

    const heights = glyphs
      .map((g) => Math.max(...g.map((x) => x.b.y2)) - Math.min(...g.map((x) => x.b.y1)))
      .sort((a, b) => a - b);
    const maxH = heights[heights.length - 1] || 28;
    const medianH = heights[Math.floor(heights.length / 2)] || 24;
    const spaceGap = Math.max(14, medianH * 0.62);

    const words: string[] = [];
    let currentWord = '';
    let prevRight = -1;
    let totalScore = 0;
    let charCount = 0;

    for (const g of glyphs) {
      const gx1 = Math.min(...g.map((x) => x.b.x1));
      const gx2 = Math.max(...g.map((x) => x.b.x2));

      if (prevRight >= 0 && gx1 - prevRight > spaceGap) {
        if (currentWord) words.push(cleanWordLookalikes(currentWord));
        currentWord = '';
      }

      // Automatically split wide connected/cursive strokes (like "hello" written continuously!) into letters
      const charSamples = segmentGlyphGroupIntoChars(
        g.map((x) => x.s),
        maxH
      );

      for (const cs of charSamples) {
        const isFirst = currentWord.length === 0;
        const preferLower = !isFirst;
        const res = matchSample(
          cs.sample,
          cs.boxH / Math.max(1, maxH),
          preferLower,
          isFirst,
          cs.strokeCount,
          cs.hasDot
        );
        currentWord += res.ch;
        totalScore += res.score;
        charCount++;
      }

      prevRight = gx2;
    }
    if (currentWord) words.push(cleanWordLookalikes(currentWord));

    const lineText = words.join(' ').trim();
    const avgScore = charCount > 0 ? totalScore / charCount : 0;
    const minX = Math.min(...line.map((x) => x.b.x1));
    const minY = Math.min(...line.map((x) => x.b.y1));
    const maxX = Math.max(...line.map((x) => x.b.x2));
    const maxY = Math.max(...line.map((x) => x.b.y2));

    if (lineText && (avgScore > 0.12 || charCount >= 1)) {
      line.forEach((x) => consumed.add(x.s.id));
      const estSize = Math.round(
        Math.min(48, Math.max(16, (maxY - minY) * (fontFamily === 'handwriting' || fontFamily === 'cursive' ? 1.12 : 0.85)))
      );
      newTexts.push({
        id: `txt_conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        x: Math.max(8, minX),
        y: Math.max(8, minY),
        width: Math.max(140, maxX - minX + 64),
        text: lineText,
        color: line[0].s.color,
        fontSize: estSize,
        bold: false,
        italic: false,
        fontFamily,
      });
    } else {
      line.forEach((x) => keptRawStrokes.push(x.s));
    }
  }

  return {
    nextStrokes: [...untouched, ...keptRawStrokes, ...convertedShapes],
    newTexts,
    shapesConverted: convertedShapes.length,
    textItemsCreated: newTexts.length,
  };
}
