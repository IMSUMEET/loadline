import { useMemo } from 'react';
import { ChevronLeft, Plus } from 'lucide-react';
import {
  COMPONENT_CATEGORIES,
  defaultComponentRegistry,
  type ComponentType,
} from '../engine';
import { useAppStore } from '../store/useAppStore';
import { ComponentIcon } from './icons';

/**
 * Dedicated System Design Component Inventory (separate from ClickUp-style Notes & Shapes dock).
 */
export function ComponentPalette() {
  const paletteOpen = useAppStore((s) => s.paletteOpen);
  const togglePalette = useAppStore((s) => s.togglePalette);
  const addNode = useAppStore((s) => s.addNode);

  const plugins = useMemo(() => defaultComponentRegistry.getAll(), []);

  if (!paletteOpen) {
    return (
      <button
        onClick={togglePalette}
        className="absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200 shadow-sm hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
        title="Open System Components"
      >
        <Plus className="w-4 h-4 text-indigo-600" />
        Components
      </button>
    );
  }

  const handleDragComponent = (event: React.DragEvent, type: ComponentType) => {
    event.dataTransfer.setData('application/loadline-component', type);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside className="w-[230px] shrink-0 h-full bg-white border-r border-slate-200/90 flex flex-col z-20 select-none">
      <div className="px-3.5 py-3 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Components
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">System building blocks</p>
        </div>
        <button
          onClick={togglePalette}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          title="Collapse sidebar"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {COMPONENT_CATEGORIES.map((cat) => {
          const items = plugins.filter((p) => p.meta.category === cat.id);
          if (items.length === 0) return null;
          return (
            <div key={cat.id}>
              <div className="px-1 mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cat.accent }} />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {cat.label}
                </span>
              </div>
              <div className="space-y-1.5">
                {items.map((plugin) => (
                  <div
                    key={plugin.meta.type}
                    draggable
                    onDragStart={(e) => handleDragComponent(e, plugin.meta.type)}
                    onClick={() => addNode(plugin.meta.type)}
                    className="group flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl border border-slate-200/80 bg-gradient-to-r from-sky-50/50 to-white hover:border-sky-300 hover:shadow-xs active:scale-[0.99] transition cursor-grab active:cursor-grabbing"
                  >
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: plugin.meta.tintBg }}
                    >
                      <ComponentIcon
                        name={plugin.meta.icon}
                        className="w-4 h-4"
                        style={{ color: plugin.meta.accentColor }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        {plugin.meta.name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">Traffic entry</div>
                    </div>
                    <Plus className="w-3.5 h-3.5 text-slate-300 group-hover:text-sky-600 shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50/70 text-[10px] text-slate-500 flex items-center justify-between">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-sky-500" /> Read
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-orange-500" /> Write
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-rose-500" /> Drop
        </span>
      </div>
    </aside>
  );
}
