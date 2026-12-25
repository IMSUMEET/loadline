import { Position, type Node } from '@xyflow/react';
import type { RelativeAnchor, ShapeVariant } from '../../engine';

export interface Point {
  x: number;
  y: number;
}

function raySegmentIntersect(p0: Point, dir: Point, a: Point, b: Point): number | null {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const denom = dir.x * vy - dir.y * vx;
  if (Math.abs(denom) < 1e-8) return null;

  const dx = a.x - p0.x;
  const dy = a.y - p0.y;
  const t = (dx * vy - dy * vx) / denom;
  const u = (dx * dir.y - dy * dir.x) / denom;

  if (t > -1e-4 && u >= -1e-4 && u <= 1 + 1e-4) return Math.max(0, t);
  return null;
}

function rayPolygonIntersect(origin: Point, dir: Point, poly: Point[]): Point | null {
  let bestT = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const t = raySegmentIntersect(origin, dir, a, b);
    if (t !== null && t < bestT) bestT = t;
  }
  if (!Number.isFinite(bestT)) return null;
  return { x: origin.x + dir.x * bestT, y: origin.y + dir.y * bestT };
}

function getShapePolygon(pos: Point, w: number, h: number, variant: ShapeVariant): Point[] {
  if (variant === 'diamond') {
    return [
      { x: pos.x + w / 2, y: pos.y + h * 0.03 },
      { x: pos.x + w * 0.97, y: pos.y + h / 2 },
      { x: pos.x + w / 2, y: pos.y + h * 0.97 },
      { x: pos.x + w * 0.03, y: pos.y + h / 2 },
    ];
  }
  if (variant === 'triangle') {
    return [
      { x: pos.x + w / 2, y: pos.y + h * 0.04 },
      { x: pos.x + w * 0.96, y: pos.y + h * 0.96 },
      { x: pos.x + w * 0.04, y: pos.y + h * 0.96 },
    ];
  }
  if (variant === 'cloud') {
    const normCloud: [number, number][] = [
      [0.27, 0.85],
      [0.75, 0.85],
      [0.91, 0.78],
      [0.96, 0.58],
      [0.88, 0.37],
      [0.79, 0.33],
      [0.72, 0.14],
      [0.54, 0.07],
      [0.37, 0.15],
      [0.3, 0.32],
      [0.16, 0.33],
      [0.06, 0.48],
      [0.05, 0.65],
      [0.14, 0.8],
    ];
    return normCloud.map(([nx, ny]) => ({ x: pos.x + nx * w, y: pos.y + ny * h }));
  }
  return [
    { x: pos.x, y: pos.y },
    { x: pos.x + w, y: pos.y },
    { x: pos.x + w, y: pos.y + h },
    { x: pos.x, y: pos.y + h },
  ];
}

function pointInPolygon(pt: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function getNodeBox(node: Node) {
  const w = node.measured?.width ?? (typeof node.width === 'number' ? node.width : 252);
  const h = node.measured?.height ?? (typeof node.height === 'number' ? node.height : 120);
  const pos = node.position;
  const variant: ShapeVariant =
    node.type === 'shapeNode'
      ? ((node.data as { shapeVariant?: ShapeVariant })?.shapeVariant ?? 'rounded')
      : 'rounded';
  return { w, h, pos, variant };
}

function resolveHookedBoundary(
  node: Node,
  relAnchor: RelativeAnchor | undefined,
  aimPoint: Point,
  paddingPx: number
): { anchor: Point; boundary: Point; posSide: Position; hasInteriorGuide: boolean } {
  const { w, h, pos, variant } = getNodeBox(node);
  const rx = Math.min(1, Math.max(0, relAnchor?.rx ?? 0.5));
  const ry = Math.min(1, Math.max(0, relAnchor?.ry ?? 0.5));

  const anchor: Point = {
    x: pos.x + rx * w,
    y: pos.y + ry * h,
  };

  const dx = aimPoint.x - anchor.x;
  const dy = aimPoint.y - anchor.y;
  const len = Math.hypot(dx, dy);
  const dir = len > 1e-4 ? { x: dx / len, y: dy / len } : { x: 1, y: 0 };

  let hit: Point = anchor;
  let insideShape = false;

  if (variant === 'circle' || variant === 'cloud') {
    const cx = pos.x + w / 2;
    const cy = pos.y + h / 2;
    const erx = Math.max(1, w / 2);
    const ery = Math.max(1, h / 2);
    const ox = (anchor.x - cx) / erx;
    const oy = (anchor.y - cy) / ery;
    insideShape = ox * ox + oy * oy < 0.94;

    if (insideShape) {
      const vx = dir.x / erx;
      const vy = dir.y / ery;
      const a = vx * vx + vy * vy;
      const b = 2 * (ox * vx + oy * vy);
      const c = ox * ox + oy * oy - 1;
      const disc = Math.max(0, b * b - 4 * a * c);
      const t = (-b + Math.sqrt(disc)) / (2 * a || 1);
      hit = { x: anchor.x + dir.x * t, y: anchor.y + dir.y * t };
    } else {
      const angle = Math.atan2((anchor.y - cy) / ery, (anchor.x - cx) / erx);
      hit = { x: cx + Math.cos(angle) * erx, y: cy + Math.sin(angle) * ery };
    }
  } else {
    const poly = getShapePolygon(pos, w, h, variant);
    const nearBoxEdge = rx <= 0.03 || rx >= 0.97 || ry <= 0.03 || ry >= 0.97;

    if (!nearBoxEdge && pointInPolygon(anchor, poly)) {
      insideShape = true;
      const intersected = rayPolygonIntersect(anchor, dir, poly);
      if (intersected) hit = intersected;
    } else if (variant !== 'rounded') {
      const centroid = {
        x: pos.x + w / 2,
        y: pos.y + (variant === 'triangle' ? h * 0.62 : h / 2),
      };
      const cdx = anchor.x - centroid.x;
      const cdy = anchor.y - centroid.y;
      const clen = Math.hypot(cdx, cdy) || 1;
      const projected = rayPolygonIntersect(centroid, { x: cdx / clen, y: cdy / clen }, poly);
      if (projected) hit = projected;
    }
  }

  // Always stop cleanly at the outer edge of the component/shape — NEVER draw solid line inside!
  const boundary: Point = {
    x: hit.x + dir.x * paddingPx,
    y: hit.y + dir.y * paddingPx,
  };

  const posSide = directionToPos(anchor, aimPoint);
  const guideDist = Math.hypot(hit.x - anchor.x, hit.y - anchor.y);
  return { anchor, boundary, posSide, hasInteriorGuide: insideShape && guideDist > 4 };
}

function directionToPos(from: Point, to: Point): Position {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? Position.Right : Position.Left;
  return dy >= 0 ? Position.Bottom : Position.Top;
}

export function isPointInsideNode(pt: Point, node: Node, pad = 0): boolean {
  const { w, h, pos, variant } = getNodeBox(node);
  if (
    pt.x < pos.x - pad ||
    pt.x > pos.x + w + pad ||
    pt.y < pos.y - pad ||
    pt.y > pos.y + h + pad
  ) {
    return false;
  }

  if (variant === 'circle' || variant === 'cloud') {
    const cx = pos.x + w / 2;
    const cy = pos.y + h / 2;
    const rx = Math.max(1, w / 2 + pad);
    const ry = Math.max(1, h / 2 + pad);
    const nx = (pt.x - cx) / rx;
    const ny = (pt.y - cy) / ry;
    return nx * nx + ny * ny <= 1;
  }

  if (variant === 'diamond' || variant === 'triangle') {
    const poly = getShapePolygon(
      { x: pos.x - pad, y: pos.y - pad },
      w + pad * 2,
      h + pad * 2,
      variant
    );
    return pointInPolygon(pt, poly);
  }

  return true;
}

/**
 * Resolves any combination of hooked node endpoints and free-floating canvas points!
 */
export function resolveArrowEndpoints(params: {
  sourceNode?: Node;
  sourceAnchor?: RelativeAnchor;
  sourcePoint?: Point;
  targetNode?: Node;
  targetAnchor?: RelativeAnchor;
  targetPoint?: Point;
  curveOffset?: Point;
}): {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  rawMid: Point;
  sourceAnchorPt: Point;
  targetAnchorPt: Point;
  sourceHooked: boolean;
  targetHooked: boolean;
  sourcePos: Position;
  targetPos: Position;
} | null {
  const {
    sourceNode,
    sourceAnchor,
    sourcePoint,
    targetNode,
    targetAnchor,
    targetPoint,
    curveOffset,
  } = params;

  const rawSrc: Point | null = sourceNode
    ? (() => {
        const b = getNodeBox(sourceNode);
        return {
          x: b.pos.x + (sourceAnchor?.rx ?? 0.5) * b.w,
          y: b.pos.y + (sourceAnchor?.ry ?? 0.5) * b.h,
        };
      })()
    : sourcePoint ?? null;

  const rawTgt: Point | null = targetNode
    ? (() => {
        const b = getNodeBox(targetNode);
        return {
          x: b.pos.x + (targetAnchor?.rx ?? 0.5) * b.w,
          y: b.pos.y + (targetAnchor?.ry ?? 0.5) * b.h,
        };
      })()
    : targetPoint ?? null;

  if (!rawSrc || !rawTgt) return null;

  const rawMid: Point = {
    x: (rawSrc.x + rawTgt.x) / 2,
    y: (rawSrc.y + rawTgt.y) / 2,
  };

  const hasBend = Boolean(curveOffset && Math.hypot(curveOffset.x, curveOffset.y) > 2);
  // Aim toward the Quadratic Bezier control point when bent so edges clip cleanly toward the curve!
  const aimPoint: Point | null =
    hasBend && curveOffset
      ? {
          x: rawMid.x + curveOffset.x * 2,
          y: rawMid.y + curveOffset.y * 2,
        }
      : null;

  const srcRes = sourceNode
    ? resolveHookedBoundary(sourceNode, sourceAnchor, aimPoint ?? rawTgt, 2)
    : {
        anchor: rawSrc,
        boundary: rawSrc,
        posSide: directionToPos(rawSrc, aimPoint ?? rawTgt),
        hasInteriorGuide: false,
      };

  const tgtRes = targetNode
    ? resolveHookedBoundary(targetNode, targetAnchor, aimPoint ?? rawSrc, 4)
    : {
        anchor: rawTgt,
        boundary: rawTgt,
        posSide: directionToPos(rawTgt, aimPoint ?? rawSrc),
        hasInteriorGuide: false,
      };

  return {
    sx: srcRes.boundary.x,
    sy: srcRes.boundary.y,
    tx: tgtRes.boundary.x,
    ty: tgtRes.boundary.y,
    rawMid,
    sourceAnchorPt: srcRes.anchor,
    targetAnchorPt: tgtRes.anchor,
    sourceHooked: srcRes.hasInteriorGuide,
    targetHooked: tgtRes.hasInteriorGuide,
    sourcePos: srcRes.posSide,
    targetPos: tgtRes.posSide,
  };
}
