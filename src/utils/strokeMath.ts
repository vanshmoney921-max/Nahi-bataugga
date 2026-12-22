import type { PressureCurve, ShapeKind, Stroke, StrokePoint } from '../types/folio';

export function mapPressure(raw: number | undefined, curve: PressureCurve, enabled: boolean): number {
  if (!enabled) return 0.55;
  const p = raw && raw > 0 ? Math.min(1, Math.max(0.05, raw)) : 0.5;
  if (curve === 'soft') return Math.pow(p, 0.65);
  if (curve === 'firm') return Math.pow(p, 1.45);
  return p;
}

/** Ramer-Douglas-Peucker simplification for ultra-lightweight storage on 1,000-page files */
export function simplifyPoints(points: StrokePoint[], tolerance = 0.7): StrokePoint[] {
  if (points.length <= 3) return points;
  const sqTol = tolerance * tolerance;
  const first = points[0];
  const last = points[points.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const lenSq = dx * dx + dy * dy;

  let maxDistSq = 0;
  let index = 0;

  for (let i = 1; i < points.length - 1; i++) {
    const pt = points[i];
    let distSq: number;
    if (lenSq === 0) {
      distSq = (pt.x - first.x) ** 2 + (pt.y - first.y) ** 2;
    } else {
      let t = ((pt.x - first.x) * dx + (pt.y - first.y) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const px = first.x + t * dx;
      const py = first.y + t * dy;
      distSq = (pt.x - px) ** 2 + (pt.y - py) ** 2;
    }
    if (distSq > maxDistSq) {
      maxDistSq = distSq;
      index = i;
    }
  }

  if (maxDistSq > sqTol) {
    const left = simplifyPoints(points.slice(0, index + 1), tolerance);
    const right = simplifyPoints(points.slice(index), tolerance);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

export function getStrokeBounds(stroke: Stroke): { x1: number; y1: number; x2: number; y2: number } {
  if (stroke.shape) {
    const pad = stroke.width + 6;
    return {
      x1: Math.min(stroke.shape.x1, stroke.shape.x2) - pad,
      y1: Math.min(stroke.shape.y1, stroke.shape.y2) - pad,
      x2: Math.max(stroke.shape.x1, stroke.shape.x2) + pad,
      y2: Math.max(stroke.shape.y1, stroke.shape.y2) + pad,
    };
  }
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const pt of stroke.points) {
    if (pt.x < x1) x1 = pt.x;
    if (pt.y < y1) y1 = pt.y;
    if (pt.x > x2) x2 = pt.x;
    if (pt.y > y2) y2 = pt.y;
  }
  const pad = stroke.width * 1.4 + 4;
  return { x1: x1 - pad, y1: y1 - pad, x2: x2 + pad, y2: y2 + pad };
}

export function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitTestStroke(stroke: Stroke, px: number, py: number, radius: number): boolean {
  const bounds = getStrokeBounds(stroke);
  if (
    px < bounds.x1 - radius ||
    px > bounds.x2 + radius ||
    py < bounds.y1 - radius ||
    py > bounds.y2 + radius
  ) {
    return false;
  }
  const threshold = radius + stroke.width * 0.5;
  if (stroke.shape) {
    const { kind, x1, y1, x2, y2, cx, cy } = stroke.shape;
    if (kind === 'line' || kind === 'arrow' || kind === 'double-arrow') {
      return pointToSegmentDist(px, py, x1, y1, x2, y2) <= threshold;
    }
    if (kind === 'curved-arrow') {
      const qx = cx ?? (x1 + x2) / 2;
      const qy = cy ?? (y1 + y2) / 2;
      let prevX = x1;
      let prevY = y1;
      for (let i = 1; i <= 10; i++) {
        const t = i / 10;
        const mt = 1 - t;
        const sx = mt * mt * x1 + 2 * mt * t * qx + t * t * x2;
        const sy = mt * mt * y1 + 2 * mt * t * qy + t * t * y2;
        if (pointToSegmentDist(px, py, prevX, prevY, sx, sy) <= threshold + 4) return true;
        prevX = sx;
        prevY = sy;
      }
      return false;
    }
    if (kind === 'rectangle') {
      const rx1 = Math.min(x1, x2);
      const ry1 = Math.min(y1, y2);
      const rx2 = Math.max(x1, x2);
      const ry2 = Math.max(y1, y2);
      return (
        pointToSegmentDist(px, py, rx1, ry1, rx2, ry1) <= threshold ||
        pointToSegmentDist(px, py, rx2, ry1, rx2, ry2) <= threshold ||
        pointToSegmentDist(px, py, rx2, ry2, rx1, ry2) <= threshold ||
        pointToSegmentDist(px, py, rx1, ry2, rx1, ry1) <= threshold
      );
    }
    if (kind === 'triangle') {
      const mx = (x1 + x2) / 2;
      const topY = Math.min(y1, y2);
      const botY = Math.max(y1, y2);
      return (
        pointToSegmentDist(px, py, mx, topY, x2, botY) <= threshold ||
        pointToSegmentDist(px, py, x2, botY, x1, botY) <= threshold ||
        pointToSegmentDist(px, py, x1, botY, mx, topY) <= threshold
      );
    }
    if (kind === 'ellipse') {
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const rx = Math.max(1, Math.abs(x2 - x1) / 2);
      const ry = Math.max(1, Math.abs(y2 - y1) / 2);
      const norm = Math.hypot((px - cx) / rx, (py - cy) / ry);
      return Math.abs(norm - 1) * Math.min(rx, ry) <= threshold + 6;
    }
  }
  const pts = stroke.points;
  if (pts.length === 1) {
    return Math.hypot(px - pts[0].x, py - pts[0].y) <= threshold;
  }
  for (let i = 1; i < pts.length; i++) {
    if (pointToSegmentDist(px, py, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= threshold) {
      return true;
    }
  }
  return false;
}

/** Smart Shape recognition when user holds stylus still briefly at end of stroke */
export function recognizeShape(points: StrokePoint[]): Stroke['shape'] | null {
  if (points.length < 6) return null;
  const start = points[0];
  const end = points[points.length - 1];
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let pathLen = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) pathLen += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
  }

  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  // Ignore letter-sized strokes so handwriting (D, O, A, P, etc.) is never mistaken for a shape
  if (diag < 52 || pathLen < 56) return null;

  const chord = Math.hypot(end.x - start.x, end.y - start.y);

  // Straight line check
  if (chord / pathLen > 0.9) {
    return { kind: 'line', x1: start.x, y1: start.y, x2: end.x, y2: end.y };
  }

  // Closed shape checks
  const isClosed = chord < Math.max(32, diag * 0.28);
  if (isClosed && w > 36 && h > 36) {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const rx = w / 2;
    const ry = h / 2;

    // Compare radial variance to ellipse
    let ellipseErr = 0;
    let rectErr = 0;
    for (const p of points) {
      const eDist = Math.abs(Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) - 1);
      ellipseErr += eDist;
      const dLeft = Math.abs(p.x - minX);
      const dRight = Math.abs(p.x - maxX);
      const dTop = Math.abs(p.y - minY);
      const dBot = Math.abs(p.y - maxY);
      rectErr += Math.min(dLeft, dRight, dTop, dBot) / Math.max(w, h);
    }
    ellipseErr /= points.length;
    rectErr /= points.length;

    if (ellipseErr < 0.14 && ellipseErr <= rectErr * 1.35) {
      return { kind: 'ellipse', x1: minX, y1: minY, x2: maxX, y2: maxY };
    }
    if (rectErr < 0.085) {
      return { kind: 'rectangle', x1: minX, y1: minY, x2: maxX, y2: maxY };
    }
    // Strict triangle heuristic via simplified corners (4 points = 3 vertices closed)
    const simplified = simplifyPoints(points, Math.max(10, diag * 0.08));
    if (simplified.length === 4) {
      return { kind: 'triangle', x1: minX, y1: minY, x2: maxX, y2: maxY };
    }
    return null;
  }

  return null;
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, offsetX = 0, offsetY = 0) {
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.tool === 'highlighter') {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = stroke.opacity;
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = stroke.opacity;
  }

  if (stroke.shape) {
    drawShapeGeometry(
      ctx,
      stroke.shape.kind,
      stroke.shape.x1,
      stroke.shape.y1,
      stroke.shape.x2,
      stroke.shape.y2,
      stroke.width,
      stroke.shape.cx,
      stroke.shape.cy
    );
    ctx.restore();
    return;
  }

  const pts = stroke.points;
  if (pts.length === 0) {
    ctx.restore();
    return;
  }

  if (pts.length === 1) {
    const r = Math.max(0.8, (stroke.width * (stroke.tool === 'fountain' || stroke.tool === 'brush' ? pts[0].p * 1.15 : 1)) / 2);
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Ballpoint and Highlighter use super-fast single path smooth bezier rendering
  if (stroke.tool === 'ballpoint' || stroke.tool === 'highlighter') {
    ctx.lineWidth = stroke.width;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Fountain & Brush pens render pressure/tilt-modulated variable width segments
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const avgP = (p0.p + p1.p) / 2;
    const tiltFactor =
      stroke.tool === 'brush' && (p1.tx !== undefined || p1.ty !== undefined)
        ? 1 + Math.min(0.9, Math.hypot(p1.tx || 0, p1.ty || 0) / 70)
        : 1;
    const widthScale = stroke.tool === 'fountain' ? 0.35 + avgP * 1.15 : 0.25 + avgP * 1.65 * tiltFactor;
    ctx.lineWidth = Math.max(0.6, stroke.width * widthScale);
    ctx.beginPath();
    if (i === 1) {
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
    } else if (i === pts.length - 1) {
      ctx.moveTo((p0.x + pts[i - 2].x) / 2, (p0.y + pts[i - 2].y) / 2);
      ctx.quadraticCurveTo(p0.x, p0.y, p1.x, p1.y);
    } else {
      ctx.moveTo((p0.x + pts[i - 2].x) / 2, (p0.y + pts[i - 2].y) / 2);
      ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawArrowHead(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, angle: number, lineWidth: number) {
  const headLen = Math.max(10, lineWidth * 3.8);
  const spread = Math.PI / 6;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - headLen * Math.cos(angle - spread), tipY - headLen * Math.sin(angle - spread));
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - headLen * Math.cos(angle + spread), tipY - headLen * Math.sin(angle + spread));
  ctx.stroke();
}

export function drawShapeGeometry(
  ctx: CanvasRenderingContext2D,
  kind: ShapeKind,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  lineWidth: number,
  cx?: number,
  cy?: number
) {
  ctx.lineWidth = lineWidth;
  ctx.beginPath();

  if (kind === 'line') {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    return;
  }

  if (kind === 'arrow') {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const angle = Math.atan2(y2 - y1, x2 - x1);
    drawArrowHead(ctx, x2, y2, angle, lineWidth);
    return;
  }

  if (kind === 'double-arrow') {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const angle = Math.atan2(y2 - y1, x2 - x1);
    drawArrowHead(ctx, x2, y2, angle, lineWidth);
    drawArrowHead(ctx, x1, y1, angle + Math.PI, lineWidth);
    return;
  }

  if (kind === 'curved-arrow') {
    const qx = cx ?? (x1 + x2) / 2;
    const qy = cy ?? (y1 + y2) / 2 - Math.min(80, Math.hypot(x2 - x1, y2 - y1) * 0.28);
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(qx, qy, x2, y2);
    ctx.stroke();
    // Exact tangent at end of quadratic Bezier t=1 is (x2 - qx, y2 - qy)
    const angle = Math.atan2(y2 - qy, x2 - qx);
    drawArrowHead(ctx, x2, y2, angle, lineWidth);
    return;
  }

  if (kind === 'rectangle') {
    ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    ctx.stroke();
    return;
  }

  if (kind === 'ellipse') {
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const rx = Math.max(1, Math.abs(x2 - x1) / 2);
    const ry = Math.max(1, Math.abs(y2 - y1) / 2);
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  if (kind === 'triangle') {
    const mx = (x1 + x2) / 2;
    const topY = Math.min(y1, y2);
    const botY = Math.max(y1, y2);
    ctx.moveTo(mx, topY);
    ctx.lineTo(x2, botY);
    ctx.lineTo(x1, botY);
    ctx.closePath();
    ctx.stroke();
  }
}

/** Snap a point onto the ruler line if within snap threshold */
export function snapPointToRuler(
  x: number,
  y: number,
  rulerX: number,
  rulerY: number,
  angleDeg: number,
  threshold = 28
): { x: number; y: number; snapped: boolean } {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const nx = -dy;
  const ny = dx;

  // Check distance to top edge of ruler (-24px in local space) and bottom edge (+24px)
  const relX = x - rulerX;
  const relY = y - rulerY;
  const along = relX * dx + relY * dy;
  const perp = relX * nx + relY * ny;

  const halfH = 26;
  const distTop = Math.abs(perp + halfH);
  const distBot = Math.abs(perp - halfH);

  if (distTop <= threshold && Math.abs(along) <= 270) {
    return {
      x: rulerX + along * dx - halfH * nx,
      y: rulerY + along * dy - halfH * ny,
      snapped: true,
    };
  }
  if (distBot <= threshold && Math.abs(along) <= 270) {
    return {
      x: rulerX + along * dx + halfH * nx,
      y: rulerY + along * dy + halfH * ny,
      snapped: true,
    };
  }
  return { x, y, snapped: false };
}

export function pointInBox(px: number, py: number, x1: number, y1: number, x2: number, y2: number): boolean {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return px >= minX && px <= maxX && py >= minY && py <= maxY;
}
