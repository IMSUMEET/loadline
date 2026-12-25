import { Feather, X } from 'lucide-react';
import type { NotesFont } from '../engine';
import { useAppStore } from '../store/useAppStore';

const FONT_OPTIONS: { id: NotesFont; label: string; sampleClass: string }[] = [
  { id: 'hand', label: 'Hand', sampleClass: 'notes-font-hand !text-[13px] !leading-none' },
  { id: 'sans', label: 'Sans', sampleClass: 'text-[11px] font-sans' },
  { id: 'mono', label: 'Mono', sampleClass: 'text-[11px] font-mono-num' },
];

const FONT_CLASS: Record<NotesFont, string> = {
  hand: 'notes-font-hand',
  sans: 'notes-font-sans',
  mono: 'notes-font-mono',
};

export function DesignNotesDrawer() {
  const notesOpen = useAppStore((s) => s.notesOpen);
  const toggleNotes = useAppStore((s) => s.toggleNotes);
  const designNotes = useAppStore((s) => s.designNotes);
  const setDesignNotes = useAppStore((s) => s.setDesignNotes);
  const notesFont = useAppStore((s) => s.notesFont);
  const setNotesFont = useAppStore((s) => s.setNotesFont);

  if (!notesOpen) return null;

  return (
    <aside className="w-[360px] shrink-0 h-full bg-[#FFFEFA] border-r border-slate-200/90 flex flex-col z-20 shadow-[4px_0_24px_-12px_rgba(15,23,42,0.08)]">
      <div className="px-4 py-3 border-b border-slate-200/70 flex items-center justify-between gap-2 bg-white/80">
        <div className="flex items-center gap-2">
          <Feather className="w-4 h-4 text-amber-600" />
          <h2 className="text-xs font-semibold text-slate-800">Notebook</h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-100/90 p-0.5 rounded-lg border border-slate-200/70">
            {FONT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setNotesFont(opt.id)}
                className={`px-2 py-0.5 rounded-md transition cursor-pointer ${opt.sampleClass} ${
                  notesFont === opt.id
                    ? 'bg-white text-slate-900 shadow-xs font-medium'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={toggleNotes}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            title="Close notebook"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Completely blank, welcoming warm paper */}
      <div className="flex-1 flex flex-col min-h-0 px-5 py-4">
        <textarea
          value={designNotes}
          onChange={(e) => setDesignNotes(e.target.value)}
          placeholder="Write anything..."
          spellCheck
          className={`flex-1 w-full bg-transparent text-slate-800 placeholder:text-slate-400/70 resize-none focus:outline-none ${FONT_CLASS[notesFont]}`}
        />
      </div>
    </aside>
  );
}
