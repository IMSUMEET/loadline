export interface CloudSegment {
  p0: [number, number];
  c1: [number, number];
  c2: [number, number];
  p1: [number, number];
}

/**
 * Shared procedural ClickUp-style Cloud contour generator (1:1 pixel space).
 * Used by BOTH ShapeNode (SVG rendering) AND floatingEdgeMath (0px-gap arrow clipping)!
 */
export function computeCloudSegments(w: number, h: number): CloudSegment[] {
  const safeW = Math.max(24, w);
  const safeH = Math.max(24, h);
  const minDim = Math.min(safeW, safeH);
  const puffInset = Math.min(15, Math.max(7, minDim * 0.14));
  const rx = Math.max(8, safeW / 2 - puffInset - 2);
  const ry = Math.max(8, safeH / 2 - puffInset - 2);
  const cx = safeW / 2;
  const cy = safeH / 2;

  const samples = 240;
  const rawPts: [number, number][] = [];
  const cumLen: number[] = [0];

  for (let i = 0; i <= samples; i++) {
    const theta = (i / samples) * Math.PI * 2;
    const x = cx + Math.cos(theta) * rx;
    const y = cy + Math.sin(theta) * ry;
    rawPts.push([x, y]);
    if (i > 0) {
      const prev = rawPts[i - 1];
      cumLen.push(cumLen[i - 1] + Math.hypot(x - prev[0], y - prev[1]));
    }
  }

  const totalPerim = cumLen[samples];
  const targetBumpPx = 34;
  const numBumps = Math.max(6, Math.min(36, Math.round(totalPerim / targetBumpPx)));
  const step = totalPerim / numBumps;

  const knots: [number, number][] = [];
  let sIdx = 0;
  for (let k = 0; k < numBumps; k++) {
    const targetDist = k * step;
    while (sIdx < samples - 1 && cumLen[sIdx + 1] < targetDist) sIdx++;
    const segLen = cumLen[sIdx + 1] - cumLen[sIdx] || 1;
    const t = Math.max(0, Math.min(1, (targetDist - cumLen[sIdx]) / segLen));
    const p0 = rawPts[sIdx];
    const p1 = rawPts[sIdx + 1];
    knots.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
  }

  const segments: CloudSegment[] = [];
  for (let i = 0; i < numBumps; i++) {
    const a = knots[i];
    const b = knots[(i + 1) % numBumps];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const chord = Math.hypot(dx, dy) || 1;

    let nx = dy / chord;
    let ny = -dx / chord;
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    if (nx * (mx - cx) + ny * (my - cy) < 0) {
      nx = -nx;
      ny = -ny;
    }

    const puffH = Math.min(puffInset * 1.15, chord * 0.48);
    segments.push({
      p0: a,
      c1: [a[0] + dx * 0.12 + nx * puffH, a[1] + dy * 0.12 + ny * puffH],
      c2: [b[0] - dx * 0.12 + nx * puffH, b[1] - dy * 0.12 + ny * puffH],
      p1: b,
    });
  }

  return segments;
}

export function buildDynamicCloudPath(w: number, h: number): string {
  const segs = computeCloudSegments(w, h);
  if (segs.length === 0) return '';
  const parts: string[] = [`M ${segs[0].p0[0].toFixed(2)} ${segs[0].p0[1].toFixed(2)}`];
  for (const s of segs) {
    parts.push(
      `C ${s.c1[0].toFixed(2)} ${s.c1[1].toFixed(2)}, ${s.c2[0].toFixed(2)} ${s.c2[1].toFixed(2)}, ${s.p1[0].toFixed(2)} ${s.p1[1].toFixed(2)}`
    );
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Samples the exact cubic Bezier cloud outline into a tight polygon for <0.5px arrow clipping
 * (works on BOTH cloud peaks AND cloud valleys!).
 */
export function sampleDynamicCloudPolygon(
  w: number,
  h: number,
  offsetX: number,
  offsetY: number,
  stepsPerPuff = 6
): { x: number; y: number }[] {
  const segs = computeCloudSegments(w, h);
  const poly: { x: number; y: number }[] = [];

  for (const s of segs) {
    for (let k = 0; k < stepsPerPuff; k++) {
      const t = k / stepsPerPuff;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      const x =
        mt2 * mt * s.p0[0] +
        3 * mt2 * t * s.c1[0] +
        3 * mt * t2 * s.c2[0] +
        t2 * t * s.p1[0];
      const y =
        mt2 * mt * s.p0[1] +
        3 * mt2 * t * s.c1[1] +
        3 * mt * t2 * s.c2[1] +
        t2 * t * s.p1[1];
      poly.push({ x: offsetX + x, y: offsetY + y });
    }
  }

  return poly;
}
