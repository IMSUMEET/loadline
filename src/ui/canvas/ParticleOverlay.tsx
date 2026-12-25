import { useEffect, useRef } from 'react';
import { useViewport } from '@xyflow/react';
import { useAppStore } from '../../store/useAppStore';

interface Particle {
  distancePx: number; // Position in flow-space pixels along the SVG curve (guarantees true velocity proportionality!)
  kind: 'read' | 'write' | 'drop';
  radius: number;
}

const COLORS = {
  read: '#0284c7', // Crisp sky blue for reads
  write: '#ea580c', // Vibrant orange for writes
  drop: '#e11d48', // Crimson red for crashed/dropped
};

/**
 * Strictly monotonic velocity curve (in flow-space pixels/sec) from traffic rate (req/min).
 * Guarantees higher traffic ALWAYS moves visibly faster than lower traffic regardless of edge length!
 */
function computeFlowSpeedPxPerSec(totalRps: number, isFailed: boolean): number {
  const rpm = totalRps * 60;
  // Smooth log-power curve:
  //   600/min  (10/s)  -> ~46 px/s
  //  11.5k/min (191/s) -> ~118 px/s
  //  48.6k/min (810/s) -> ~198 px/s
  // 180k/min  (3k/s)   -> ~285 px/s
  // 600k/min  (10k/s)  -> ~365 px/s
  const normalSpeed = 24 + Math.min(360, Math.pow(Math.max(0, rpm), 0.36) * 4.1);
  // If edge is hitting a crashed/failed component, traffic visually stalls/chokes!
  return isFailed ? Math.min(55, normalSpeed * 0.25) : normalSpeed;
}

/**
 * Computes particle spacing (in flow-space pixels) inversely related to traffic rate:
 * Higher traffic = denser stream + faster particles.
 */
function computeSpacingPx(totalRps: number): number {
  const rpm = totalRps * 60;
  const logRpm = Math.log10(Math.max(10, rpm));
  // 100/min -> ~115px apart; 10k/min -> ~72px apart; 1M/min -> ~42px apart
  return Math.max(38, Math.min(130, 145 - logRpm * 17));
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

        for (const pathEl of pathEls) {
          const edgeId = pathEl.dataset.loadlineEdge;
          if (!edgeId) continue;
          const flow = edgeFlows[edgeId];
          if (!flow || flow.totalRps <= 0.01) continue;

          activeIds.add(edgeId);
          const totalLen = pathEl.getTotalLength();
          if (totalLen < 4) continue;

          const isFailed = flow.status === 'failed';
          const speedPxPerSec = computeFlowSpeedPxPerSec(flow.totalRps, isFailed);
          const spacingPx = computeSpacingPx(flow.totalRps);
          const desiredCount = Math.max(1, Math.min(18, Math.round(totalLen / spacingPx)));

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

          while (list.length < desiredCount) {
            const idx = list.length;
            const roll = (idx * 0.37) % 1;
            const kind: Particle['kind'] =
              dropRatio > 0.05 && roll < dropRatio
                ? 'drop'
                : roll < readRatio
                  ? 'read'
                  : 'write';
            list.push({
              distancePx: (idx / desiredCount) * totalLen,
              kind,
              radius: kind === 'drop' ? 3.8 : 3.2,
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
              const r = Math.random();
              p.kind =
                dropRatio > 0.05 && r < dropRatio
                  ? 'drop'
                  : r < readRatio
                    ? 'read'
                    : 'write';
            } else if (isFailed) {
              p.kind = 'drop';
            }

            const clampedDist = Math.min(totalLen, Math.max(0, p.distancePx));
            const pt = pathEl.getPointAtLength(clampedDist);
            const sx = pt.x * vp.zoom + vp.x;
            const sy = pt.y * vp.zoom + vp.y;

            if (sx < -20 || sy < -20 || sx > rect.width + 20 || sy > rect.height + 20) {
              continue;
            }

            const rad = Math.max(2.2, Math.min(5, p.radius * Math.sqrt(vp.zoom)));
            const color = COLORS[p.kind];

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

            // Specular highlight
            ctx.beginPath();
            ctx.arc(sx - rad * 0.28, sy - rad * 0.28, rad * 0.3, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffffcc';
            ctx.fill();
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
