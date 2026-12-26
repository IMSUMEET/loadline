import { useMemo, useRef } from 'react';
import { Boxes, ChevronDown, X } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';
import {
  defaultComponentRegistry,
  type ComponentAccent,
  type ComponentType,
} from '../engine';
import { useAppStore } from '../store/useAppStore';
import { ComponentIsometricArt } from './nodes/isometric/IsometricRegistry';

const DEFAULT_PREVIEW_ACCENT: Record<ComponentType, ComponentAccent> = {
  traffic: 'sky',
  api_gateway: 'violet',
  load_balancer: 'teal',
  server: 'graphite',
  cache: 'rose',
  database: 'amber',
};

/**
 * Floating Top Component Inventory (replaces bulky left sidebar for a full-bleed canvas!).
 * - Click the top-left "Components" pill to open the sleek visual tray showing every
 *   component's real 2.5D sculpture + short name.
 * - Click any tile to drop it cleanly into the center of your current viewport, OR
 *   drag & drop directly from the tray onto any exact spot on the canvas!
 */
export function ComponentPalette({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const paletteOpen = useAppStore((s) => s.paletteOpen);
  const togglePalette = useAppStore((s) => s.togglePalette);
  const addNode = useAppStore((s) => s.addNode);
  const { screenToFlowPosition } = useReactFlow();
  const dropCountRef = useRef(0);

  const plugins = useMemo(() => defaultComponentRegistry.getAll(), []);

  const handleDragComponent = (event: React.DragEvent, type: ComponentType) => {
    event.dataTransfer.setData('application/loadline-component', type);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleClickAdd = (type: ComponentType) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const idx = dropCountRef.current % 5;
      dropCountRef.current += 1;
      const offset = (idx - 2) * 34;
      const centerFlow = screenToFlowPosition({
        x: rect.left + rect.width * 0.5 + offset,
        y: rect.top + rect.height * 0.5 + offset * 0.6,
      });
      addNode(type, { x: Math.round(centerFlow.x - 98), y: Math.round(centerFlow.y - 68) });
    } else {
      addNode(type);
    }
  };

  return (
    <div className="absolute top-3 left-3 z-25 flex flex-col items-start gap-2 select-none max-w-[calc(100%-24px)]">
      {/* Crisp Top-Left Inventory Trigger Pill */}
      <button
        type="button"
        onClick={togglePalette}
        className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border transition cursor-pointer shadow-sm ${
          paletteOpen
            ? 'bg-slate-900 text-white border-slate-900 shadow-md'
            : 'bg-white/95 backdrop-blur-md text-slate-800 border-slate-200/95 hover:border-blue-300 hover:text-blue-700'
        }`}
        title="Open System Component Inventory"
      >
        <Boxes className={`w-4 h-4 ${paletteOpen ? 'text-sky-400' : 'text-blue-600'}`} />
        <span>Components</span>
        <span
          className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono-num font-bold leading-none ${
            paletteOpen ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500'
          }`}
        >
          {plugins.length}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform ${
            paletteOpen ? 'rotate-180 text-white/80' : 'text-slate-400'
          }`}
        />
      </button>

      {/* Expandable Top Visual 2.5D Component Inventory Tray */}
      {paletteOpen && (
        <div className="rounded-2xl bg-white/98 backdrop-blur-md border border-slate-200/95 shadow-[0_14px_38px_-10px_rgba(15,23,42,0.18)] p-2.5 max-w-full">
          <div className="flex items-center justify-between gap-4 px-1 pb-2 mb-2 border-b border-slate-100">
            <span className="text-[10.5px] font-semibold text-slate-500">
              Click to drop or drag onto canvas
            </span>
            <button
              type="button"
              onClick={togglePalette}
              className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              title="Close inventory (Esc)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-stretch gap-2 overflow-x-auto pb-0.5">
            {plugins.map((plugin) => (
              <div
                key={plugin.meta.type}
                draggable
                onDragStart={(e) => handleDragComponent(e, plugin.meta.type)}
                onClick={() => handleClickAdd(plugin.meta.type)}
                className="group w-[98px] shrink-0 rounded-xl border border-slate-200/85 bg-slate-50/60 hover:bg-white hover:border-blue-400 hover:shadow-sm active:scale-[0.98] px-2 py-2 flex flex-col items-center justify-between gap-1 transition cursor-grab active:cursor-grabbing"
                title={`${plugin.meta.name} — Click to drop or drag onto canvas`}
              >
                {/* Live miniature 2.5D Isometric Sculpture preview! */}
                <div className="w-[74px] h-[54px] flex items-center justify-center overflow-hidden pointer-events-none">
                  <div className="scale-[0.47] origin-center">
                    <ComponentIsometricArt
                      type={plugin.meta.type}
                      status="healthy"
                      config={plugin.defaultConfig}
                      pattern={plugin.meta.defaultPattern}
                      accent={DEFAULT_PREVIEW_ACCENT[plugin.meta.type] ?? 'sky'}
                      hideBadges
                    />
                  </div>
                </div>

                {/* Short component name */}
                <span className="text-[11px] font-bold text-slate-800 group-hover:text-blue-700 text-center leading-tight truncate w-full">
                  {plugin.meta.shortName}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
