import { Position, type Node } from '@xyflow/react';
import {
  resolveCacheSpecs,
  resolveDatabaseSpecs,
  resolveServerHardware,
  type ComponentConfig,
  type RelativeAnchor,
  type ShapeVariant,
} from '../../engine';
import { sampleDynamicCloudPolygon } from '../nodes/cloudGeometry';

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
    return sampleDynamicCloudPolygon(w, h, pos.x, pos.y, 6);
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
  const defaultW = node.type === 'systemComponent' ? 196 : 160;
  const defaultH = node.type === 'systemComponent' ? 170 : 110;
  const w = node.measured?.width ?? (typeof node.width === 'number' ? node.width : defaultW);
  const h = node.measured?.height ?? (typeof node.height === 'number' ? node.height : defaultH);
  const pos = node.position;
  const variant: ShapeVariant =
    node.type === 'shapeNode'
      ? ((node.data as { shapeVariant?: ShapeVariant })?.shapeVariant ?? 'rounded')
      : 'rounded';
  return { w, h, pos, variant };
}

/**
 * Exact 1:1 pixel hull of our 148×112 (viewBox 156×118 -> scale 0.9487) 2.5D isometric art
 * centered at the top of every 196px-wide SystemComponentNode.
 * Guarantees ZERO arrow overlap AND ZERO awkward gap on Users, Load Balancer, and Server!
 */
function getIsometricComponentHull(
  node: Node,
  pos: Point,
  w: number
): { poly: Point[]; center: Point } {
  const s = 148 / 156; // Exact SVG-to-CSS pixel ratio
  const cx = pos.x + w / 2;
  const artTop = pos.y + 6; // Matches pt-1.5 (6px) in SystemComponentNode
  const data = node.data as { componentType?: string; config?: ComponentConfig };
  const compType = data?.componentType;

  // Map SVG (svgX, svgY) directly into exact canvas flow coordinates!
  const pt = (svgX: number, svgY: number): Point => ({
    x: cx + (svgX - 78) * s,
    y: artTop + svgY * s,
  });

  // API Gateway upright 2.5D sculpted gatehouse silhouette (tight 1:1 hull!)
  if (compType === 'api_gateway') {
    const poly: Point[] = [
      pt(50, 11),
      pt(122, 11),
      pt(122, 93),
      pt(111, 103),
      pt(33, 103),
      pt(33, 20),
    ];
    return { poly, center: pt(78, 58) };
  }

  // Load Balancer 2.5D precision balance scale silhouette (tight 1:1 hull — zero overlap, zero gap!)
  if (compType === 'load_balancer') {
    const poly: Point[] = [
      pt(78, 17),
      pt(133, 28),
      pt(147, 64),
      pt(147, 71),
      pt(111, 92),
      pt(78, 108),
      pt(45, 92),
      pt(9, 71),
      pt(9, 64),
      pt(23, 28),
    ];
    return { poly, center: pt(78, 60) };
  }

  // Redis Cache 2.5D stacked isometric diamond wafer hull (adapts dynamically to S..MAX wafer count!)
  if (compType === 'cache') {
    const specs = resolveCacheSpecs(data?.config);
    const cxSvg = 78;
    const rx = 44;
    const ry = 21;
    const slabThick = 10.5;
    const gapY = 14;
    const bottomCenterY = 82;
    const topCenterY = bottomCenterY - (specs.sizeMeta.waferCount - 1) * gapY;
    const poly: Point[] = [
      pt(cxSvg, topCenterY - ry),
      pt(cxSvg + rx, topCenterY),
      pt(cxSvg + rx, bottomCenterY + slabThick),
      pt(cxSvg, bottomCenterY + ry + slabThick),
      pt(cxSvg - rx, bottomCenterY + slabThick),
      pt(cxSvg - rx, topCenterY),
    ];
    return { poly, center: pt(cxSvg, (topCenterY + bottomCenterY) / 2) };
  }

  // Database 2.5D stacked cylindrical drum (adapts dynamically to S / M / L / XL / MAX height!)
  if (compType === 'database') {
    const specs = resolveDatabaseSpecs(data?.config);
    const cxSvg = 78;
    const rx = 39;
    const ry = 14.5;
    const bottomY = 92;
    const topY = bottomY - specs.sizeMeta.stackHeight;
    const poly: Point[] = [
      pt(cxSvg, topY - ry),
      pt(cxSvg + rx * 0.72, topY - ry * 0.68),
      pt(cxSvg + rx, topY),
      pt(cxSvg + rx, bottomY),
      pt(cxSvg + rx * 0.72, bottomY + ry * 0.68),
      pt(cxSvg, bottomY + ry),
      pt(cxSvg - rx * 0.72, bottomY + ry * 0.68),
      pt(cxSvg - rx, bottomY),
      pt(cxSvg - rx, topY),
      pt(cxSvg - rx * 0.72, topY - ry * 0.68),
    ];
    return { poly, center: pt(cxSvg, (topY + bottomY) / 2) };
  }

  // Server 2.5D rack tower (adapts dynamically to S / M / L / XL / MAX tower height!)
  if (compType === 'server') {
    const hw = resolveServerHardware(data?.config);
    const floorY = 108;
    const depthY = 19.5;
    const topY = floorY - hw.towerHeight - depthY * 2;
    const poly: Point[] = [
      pt(78, topY),
      pt(118, topY + depthY),
      pt(118, floorY - depthY),
      pt(78, floorY),
      pt(38, floorY - depthY),
      pt(38, topY + depthY),
    ];
    return { poly, center: pt(78, (topY + floorY) / 2) };
  }

  // Users 2.5D isometric pedestal (x: 20..136, y: 18..108)
  const poly: Point[] = [
    pt(78, 18),
    pt(115, 38),
    pt(137, 70),
    pt(137, 80),
    pt(78, 108),
    pt(19, 80),
    pt(19, 70),
    pt(41, 38),
  ];
  return { poly, center: pt(78, 66) };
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

  // For 2.5D System Components, hug the exact sculpted isometric hull tightly!
  if (node.type === 'systemComponent') {
    const { poly, center } = getIsometricComponentHull(node, pos, w);
    const isDefaultCenter = Math.hypot(rx - 0.5, ry - 0.5) < 0.14;
    const rawAnchor: Point = isDefaultCenter
      ? center
      : { x: pos.x + rx * w, y: pos.y + ry * h };

    // Keep the effective origin inside the 2.5D sculpture hull if user dropped near/outside it
    const anchor = pointInPolygon(rawAnchor, poly) ? rawAnchor : center;
    const dx = aimPoint.x - anchor.x;
    const dy = aimPoint.y - anchor.y;
    const len = Math.hypot(dx, dy);
    const dir = len > 1e-4 ? { x: dx / len, y: dy / len } : { x: 1, y: 0 };

    const hit = rayPolygonIntersect(anchor, dir, poly) ?? anchor;
    const boundary: Point = {
      x: hit.x + dir.x * paddingPx,
      y: hit.y + dir.y * paddingPx,
    };
    const posSide = directionToPos(anchor, aimPoint);
    const guideDist = Math.hypot(hit.x - anchor.x, hit.y - anchor.y);
    return { anchor, boundary, posSide, hasInteriorGuide: guideDist > 4 };
  }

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

  if (variant === 'circle') {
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

  if (variant === 'circle') {
    const cx = pos.x + w / 2;
    const cy = pos.y + h / 2;
    const rx = Math.max(1, w / 2 + pad);
    const ry = Math.max(1, h / 2 + pad);
    const nx = (pt.x - cx) / rx;
    const ny = (pt.y - cy) / ry;
    return nx * nx + ny * ny <= 1;
  }

  if (variant === 'diamond' || variant === 'triangle' || variant === 'cloud') {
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
        if (sourceNode.type === 'systemComponent') {
          return getIsometricComponentHull(sourceNode, b.pos, b.w).center;
        }
        return {
          x: b.pos.x + (sourceAnchor?.rx ?? 0.5) * b.w,
          y: b.pos.y + (sourceAnchor?.ry ?? 0.5) * b.h,
        };
      })()
    : sourcePoint ?? null;

  const rawTgt: Point | null = targetNode
    ? (() => {
        const b = getNodeBox(targetNode);
        if (targetNode.type === 'systemComponent') {
          return getIsometricComponentHull(targetNode, b.pos, b.w).center;
        }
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
