import { useState } from 'react';
import {
  ArrowUpRight,
  Circle,
  Cloud,
  Diamond,
  Hand,
  MousePointer2,
  Square,
  StickyNote,
  Triangle,
  Type,
} from 'lucide-react';
import type { CanvasTool, ShapeVariant } from '../engine';
import { useAppStore } from '../store/useAppStore';

const SHAPES: { variant: ShapeVariant; label: string; icon: typeof Square }[] = [
  { variant: 'rounded', label: 'Box', icon: Square },
  { variant: 'circle', label: 'Circle', icon: Circle },
  { variant: 'triangle', label: 'Triangle', icon: Triangle },
  { variant: 'diamond', label: 'Diamond', icon: Diamond },
  { variant: 'cloud', label: 'Cloud', icon: Cloud },
];

/**
 * ClickUp-inspired floating bottom whiteboard dock.
 * Keeps notes, shapes, text, and freeform arrows completely separate from the System Components inventory.
 */
export function WhiteboardDock() {
  const activeTool = useAppStore((s) => s.activeTool);
  const activeShapeVariant = useAppStore((s) => s.activeShapeVariant);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const setActiveShapeVariant = useAppStore((s) => s.setActiveShapeVariant);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);

  const selectTool = (tool: CanvasTool) => {
    setActiveTool(tool);
    setShapeMenuOpen(false);
  };

  const activeHint =
    activeTool === 'arrow'
      ? 'Drag from anywhere on a card or shape to another to connect'
      : activeTool === 'shape'
        ? `Click & drag anywhere on canvas to draw a ${activeShapeVariant}`
        : activeTool === 'sticky'
          ? 'Click or drag on canvas to place a Sticky Note'
          : activeTool === 'text'
            ? 'Click anywhere on canvas to type'
            : null;

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center select-none">
      {/* Contextual whisper hint only while drawing/connecting */}
      {activeHint && (
        <div className="mb-2 px-3 py-1 rounded-full bg-slate-900/90 text-white text-[11px] font-medium shadow-md">
          {activeHint} <span className="opacity-60 ml-1">(Esc to cancel)</span>
        </div>
      )}

      {/* Shape picker popover above dock */}
      {shapeMenuOpen && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setShapeMenuOpen(false)} />
          <div className="relative z-30 mb-2 flex items-center gap-1 bg-white border border-slate-200 rounded-2xl p-1.5 shadow-xl">
            {SHAPES.map((s) => {
              const Icon = s.icon;
              const isChosen = activeTool === 'shape' && activeShapeVariant === s.variant;
              return (
                <button
                  key={s.variant}
                  type="button"
                  onClick={() => {
                    setActiveShapeVariant(s.variant);
                    setShapeMenuOpen(false);
                  }}
                  className={`flex flex-col items-center gap-1 px-3 py-2 rounded-xl text-[10px] font-medium transition cursor-pointer ${
                    isChosen
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Main ClickUp-style Floating Dock */}
      <div className="flex items-center gap-1 bg-white/98 backdrop-blur-md border border-slate-200/95 rounded-2xl px-2 py-1.5 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.16)]">
        <DockButton
          active={activeTool === 'hand'}
          onClick={() => selectTool('hand')}
          icon={Hand}
          label="Pan"
          shortcut="H"
        />
        <DockButton
          active={activeTool === 'select'}
          onClick={() => selectTool('select')}
          icon={MousePointer2}
          label="Select"
          shortcut="V"
        />

        <div className="w-px h-5 bg-slate-200 mx-0.5" />

        <DockButton
          active={activeTool === 'arrow'}
          onClick={() => selectTool('arrow')}
          icon={ArrowUpRight}
          label="Connect"
          shortcut="A"
        />
        <DockButton
          active={activeTool === 'shape'}
          onClick={() => {
            if (activeTool === 'shape') setShapeMenuOpen((o) => !o);
            else {
              setActiveTool('shape');
              setShapeMenuOpen(true);
            }
          }}
          icon={Square}
          label="Shape"
          shortcut="S"
        />
        <DockButton
          active={activeTool === 'sticky'}
          onClick={() => selectTool('sticky')}
          icon={StickyNote}
          label="Note"
          shortcut="N"
        />
        <DockButton
          active={activeTool === 'text'}
          onClick={() => selectTool('text')}
          icon={Type}
          label="Text"
          shortcut="T"
        />
      </div>
    </div>
  );
}

function DockButton({
  active,
  onClick,
  icon: Icon,
  label,
  shortcut,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof MousePointer2;
  label: string;
  shortcut: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
        active
          ? 'bg-slate-900 text-white shadow-xs'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
      title={`${label} (${shortcut})`}
    >
      <Icon className="w-4 h-4" />
      <span className="hidden sm:inline">{label}</span>
      <kbd
        className={`text-[9.5px] font-mono-num font-semibold px-1 py-0.5 rounded leading-none ${
          active
            ? 'bg-white/20 text-white/95'
            : 'bg-slate-100 text-slate-400 group-hover:bg-slate-200/80 group-hover:text-slate-600'
        }`}
      >
        {shortcut}
      </kbd>
    </button>
  );
}
