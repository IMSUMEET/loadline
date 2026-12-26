import { useEffect, useRef } from 'react';
import { useViewport } from '@xyflow/react';
import { useAppStore } from '../../store/useAppStore';

interface Particle {
  distancePx: number; // Position in flow-space pixels along the SVG curve (guarantees true velocity proportionality!)
  kind: 'read' | 'write' | 'drop';
  color: string;
  radius: number;
}

const COLORS = {
  read: '#0284c7', // Crisp Ocean Blue for reads
  write: '#10b981', // Vibrant Emerald Green for writes (maximum RGB contrast vs Blue Reads & Red Drops!)
  drop: '#ef4444', // Bright Crimson Red (+ X mark) for crashed/dropped packets
};

/**
 * Strictly monotonic velocity curve (in flow-space pixels/sec) scaled relative to the live canvas's peak flow!
 * Guarantees that at ANY scale (600/min or 7.0M/min), a 20% cache-miss or 1% write arrow
 * visibly glides much slower & calmer than a 100% traffic ingress arrow!
 */
function computeFlowSpeedPxPerSec(
  totalRps: number,
  maxSystemRps: number,
  isFailed: boolean
): number {
  const rel = Math.max(0, Math.min(1, totalRps / Math.max(0.01, maxSystemRps)));
  // Smooth power curve across the active system's dynamic range:
  //   rel = 0.01 (1% writes)       -> ~64 px/s (calm trickle)
  //   rel = 0.10 (10% cache miss)  -> ~120 px/s (light sparse flow)
  //   rel = 0.50 (50% read branch) -> ~218 px/s (brisk stream)
  //   rel = 1.00 (100% ingress)    -> ~305 px/s (fast full stream)
  const normalSpeed = 42 + Math.pow(rel, 0.52) * 263;
  return isFailed ? Math.min(52, normalSpeed * 0.25) : normalSpeed;
}

/**
 * Computes particle spacing (in flow-space pixels) inversely proportional to relative system flow:
 * - 100% ingress (rel = 1.0) -> tight ~42px spacing (dense stream)
 * - 20% cache miss (rel = 0.1) -> wide ~148px spacing (few sparse dots!)
 * - 1% writes (rel = 0.01) -> wide ~230px spacing (1–2 occasional dots!)
 */
function computeSpacingPx(totalRps: number, maxSystemRps: number): number {
  const rel = Math.max(0, Math.min(1, totalRps / Math.max(0.01, maxSystemRps)));
  return Math.max(40, Math.min(240, 240 - Math.pow(rel, 0.45) * 198));
}

/**
 * 60fps imperative Canvas particle layer synced to React Flow's viewport.
 * Runs completely outside React state updates—zero re-renders per frame!
 */
export function ParticleOverlay({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewport = useViewport();
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    const particlesByEdge = new Map<string, Particle[]>();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const rect = container.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);

      const state = useAppStore.getState();
      const { isSimulating } = state.scenario;
      const edgeFlows = state.simulation.edgeFlows;
      const vp = viewportRef.current;

      if (isSimulating) {
        const pathEls = container.querySelectorAll<SVGPathElement>('path[data-loadline-edge]');
        const activeIds = new Set<string>();

        // Peak active flow on the canvas anchors relative visual speed & density!
        let maxSystemRps = 0;
        for (const f of Object.values(edgeFlows)) {
          if (f && f.totalRps > maxSystemRps) maxSystemRps = f.totalRps;
        }
        if (maxSystemRps <= 0.01) maxSystemRps = 1;

        for (const pathEl of pathEls) {
          const edgeId = pathEl.dataset.loadlineEdge;
          if (!edgeId) continue;
          const flow = edgeFlows[edgeId];
          if (!flow || flow.totalRps <= 0.01) continue;

          activeIds.add(edgeId);
          const totalLen = pathEl.getTotalLength();
          if (totalLen < 4) continue;

          const isFailed = flow.status === 'failed';
          const speedPxPerSec = computeFlowSpeedPxPerSec(flow.totalRps, maxSystemRps, isFailed);
          const spacingPx = computeSpacingPx(flow.totalRps, maxSystemRps);
          const desiredCount = Math.max(1, Math.min(16, Math.round(totalLen / spacingPx)));

          let list = particlesByEdge.get(edgeId);
          if (!list) {
            list = [];
            particlesByEdge.set(edgeId, list);
          }

          const readRatio = flow.totalRps > 0 ? flow.readRps / flow.totalRps : 0.5;
          const dropRatio = isFailed
            ? 0.92
            : flow.totalRps > 0
              ? flow.droppedRps / flow.totalRps
              : 0;
          const activeRoutes = flow.routes && flow.routes.length > 0 ? flow.routes : null;
          const routeTotalRps = activeRoutes
            ? activeRoutes.reduce((s, r) => s + Math.max(0, r.rps), 0)
            : 0;

          const pickParticleStyle = (roll: number): { kind: Particle['kind']; color: string } => {
            if (dropRatio > 0.05 && roll < dropRatio) {
              return { kind: 'drop', color: COLORS.drop };
            }
            if (activeRoutes && routeTotalRps > 0.01) {
              let target = roll * routeTotalRps;
              for (const rt of activeRoutes) {
                target -= Math.max(0, rt.rps);
                if (target <= 0) {
                  return {
                    kind: rt.isWrite ? 'write' : 'read',
                    color: rt.color ?? (rt.isWrite ? COLORS.write : COLORS.read),
                  };
                }
              }
              const last = activeRoutes[activeRoutes.length - 1];
              return {
                kind: last.isWrite ? 'write' : 'read',
                color: last.color ?? (last.isWrite ? COLORS.write : COLORS.read),
              };
            }
            const k: Particle['kind'] = roll < readRatio ? 'read' : 'write';
            return { kind: k, color: COLORS[k] };
          };

          while (list.length < desiredCount) {
            const idx = list.length;
            const roll = (idx * 0.37) % 1;
            const picked = pickParticleStyle(roll);
            list.push({
              distancePx: (idx / desiredCount) * totalLen,
              kind: picked.kind,
              color: picked.color,
              radius: picked.kind === 'drop' ? 3.8 : 3.2,
            });
          }
          if (list.length > desiredCount) {
            list.length = desiredCount;
          }

          for (let i = 0; i < list.length; i++) {
            const p = list[i];
            p.distancePx += speedPxPerSec * dt;

            // Wrap cleanly at path end (or bounce/fade at 92% when target has CRASHED)
            const maxTravel = isFailed ? totalLen * 0.92 : totalLen;
            if (p.distancePx >= maxTravel) {
              p.distancePx = p.distancePx % Math.max(1, maxTravel);
              const picked = pickParticleStyle(Math.random());
              p.kind = picked.kind;
              p.color = picked.color;
              p.radius = picked.kind === 'drop' ? 3.8 : 3.2;
            } else if (isFailed) {
              p.kind = 'drop';
              p.color = COLORS.drop;
              p.radius = 3.8;
            }

            const clampedDist = Math.min(totalLen, Math.max(0, p.distancePx));
            const pt = pathEl.getPointAtLength(clampedDist);
            const sx = pt.x * vp.zoom + vp.x;
            const sy = pt.y * vp.zoom + vp.y;

            if (sx < -20 || sy < -20 || sx > rect.width + 20 || sy > rect.height + 20) {
              continue;
            }

            const rad = Math.max(2.2, Math.min(5, p.radius * Math.sqrt(vp.zoom)));
            const color = p.color || COLORS[p.kind];

            // Outer halo
            ctx.beginPath();
            ctx.arc(sx, sy, rad + (isFailed ? 3.2 : 2.2), 0, Math.PI * 2);
            ctx.fillStyle = `${color}${isFailed ? '38' : '26'}`;
            ctx.fill();

            // Crisp core dot
            ctx.beginPath();
            ctx.arc(sx, sy, rad, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();

            if (p.kind === 'drop') {
              // Crisp white X inside dropped red packets so drops are 100% unmistakable!
              const xr = rad * 0.52;
              ctx.beginPath();
              ctx.moveTo(sx - xr, sy - xr);
              ctx.lineTo(sx + xr, sy + xr);
              ctx.moveTo(sx + xr, sy - xr);
              ctx.lineTo(sx - xr, sy + xr);
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = Math.max(1.2, rad * 0.34);
              ctx.lineCap = 'round';
              ctx.stroke();
            } else {
              // Specular highlight
              ctx.beginPath();
              ctx.arc(sx - rad * 0.28, sy - rad * 0.28, rad * 0.3, 0, Math.PI * 2);
              ctx.fillStyle = '#ffffffcc';
              ctx.fill();
            }
          }
        }

        for (const key of particlesByEdge.keys()) {
          if (!activeIds.has(key)) particlesByEdge.delete(key);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [containerRef]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-10"
      aria-hidden="true"
    />
  );
}
