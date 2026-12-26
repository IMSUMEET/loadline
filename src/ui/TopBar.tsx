import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  BookOpen,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  FileJson,
  Image as ImageIcon,
  Layers,
  Pause,
  Play,
  Plus,
  Redo2,
  Undo2,
  Upload,
} from 'lucide-react';
import { formatTrafficRate, STARTER_TEMPLATES, type ProjectDocument } from '../engine';
import { useAppStore } from '../store/useAppStore';

function sliderToMult(val: number): number {
  const minLog = Math.log(0.1);
  const maxLog = Math.log(20);
  return Number(Math.exp(minLog + (val / 100) * (maxLog - minLog)).toFixed(2));
}

function multToSlider(mult: number): number {
  const minLog = Math.log(0.1);
  const maxLog = Math.log(20);
  const clamped = Math.max(0.1, Math.min(20, mult));
  return Math.round(((Math.log(clamped) - minLog) / (maxLog - minLog)) * 100);
}

export function TopBar({
  canvasContainerRef,
}: {
  canvasContainerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const projectName = useAppStore((s) => s.projectName);
  const setProjectName = useAppStore((s) => s.setProjectName);
  const scenario = useAppStore((s) => s.scenario);
  const summary = useAppStore((s) => s.simulation.summary);
  const notesOpen = useAppStore((s) => s.notesOpen);
  const toggleNotes = useAppStore((s) => s.toggleNotes);
  const showAllCanvasNotes = useAppStore((s) => s.showAllCanvasNotes);
  const toggleShowAllCanvasNotes = useAppStore((s) => s.toggleShowAllCanvasNotes);
  const setTrafficMultiplier = useAppStore((s) => s.setTrafficMultiplier);
  const toggleSimulating = useAppStore((s) => s.toggleSimulating);
  const loadTemplate = useAppStore((s) => s.loadTemplate);
  const loadBlankCanvas = useAppStore((s) => s.loadBlankCanvas);
  const exportDocument = useAppStore((s) => s.exportDocument);
  const importDocument = useAppStore((s) => s.importDocument);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const canUndo = useAppStore((s) => s.past.length > 0);
  const canRedo = useAppStore((s) => s.future.length > 0);

  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportJson = () => {
    const doc = exportDocument();
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'design'}.loadline.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
  };

  const handleExportPng = async () => {
    if (!canvasContainerRef.current) return;
    try {
      const dataUrl = await toPng(canvasContainerRef.current, {
        backgroundColor: '#f8fafc',
        pixelRatio: 2,
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'design'}.png`;
      a.click();
    } catch {
      // Ignore
    }
    setExportOpen(false);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ProjectDocument;
        if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
          importDocument({
            ...parsed,
            annotations: Array.isArray(parsed.annotations) ? parsed.annotations : [],
            version: 6,
          });
        }
      } catch {
        // Ignore
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setExportOpen(false);
  };

  return (
    <header className="h-13 shrink-0 bg-white border-b border-slate-200/90 px-3.5 flex items-center justify-between gap-3 z-30 select-none">
      {/* Left: Brand + Title + Reset + Notes + Show Canvas Notes */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-xs">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="12" cy="12" r="7" />
              <line x1="3" y1="12" x2="21" y2="12" />
            </svg>
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-900 hidden sm:inline">
            Loadline
          </span>
        </div>

        <span className="text-slate-300 hidden sm:inline">/</span>

        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          className="text-xs font-semibold text-slate-800 bg-transparent hover:bg-slate-100 focus:bg-white border border-transparent focus:border-indigo-400 rounded-md px-2 py-1 w-32 md:w-44 truncate focus:outline-none transition"
          title="Rename design"
        />

        {/* Templates / New */}
        <div className="relative">
          <button
            onClick={() => {
              setTemplatesOpen((o) => !o);
              setExportOpen(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100/80 hover:bg-slate-200/70 transition cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-indigo-600" />
            <span>New</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {templatesOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setTemplatesOpen(false)} />
              <div className="absolute left-0 mt-1.5 w-[310px] rounded-xl bg-white border border-slate-200 shadow-xl p-2 z-40 space-y-1">
                {STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => {
                      loadTemplate(tpl.id);
                      setTemplatesOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 transition cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-slate-800">{tpl.name}</div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{tpl.tagline}</p>
                  </button>
                ))}
                <div className="border-t border-slate-100 pt-1">
                  <button
                    onClick={() => {
                      loadBlankCanvas();
                      setTemplatesOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Empty Canvas
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Whole-Design Notes Drawer Toggle */}
        <button
          onClick={toggleNotes}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
            notesOpen
              ? 'bg-amber-50 text-amber-900 border-amber-300'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
          }`}
          title="Open main design notebook"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Notebook</span>
        </button>

        {/* Global Show/Hide Inline Component Notes on Canvas */}
        <button
          onClick={toggleShowAllCanvasNotes}
          className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
            showAllCanvasNotes
              ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              : 'bg-slate-100 text-slate-400 border-slate-200'
          }`}
          title={
            showAllCanvasNotes
              ? 'Component notes are shown on canvas (click to hide all)'
              : 'Component notes are hidden on canvas (click to show all)'
          }
        >
          {showAllCanvasNotes ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span className="hidden xl:inline">Card Notes</span>
        </button>
      </div>

      {/* Center: Live Traffic Control */}
      <div className="flex items-center gap-2.5 bg-slate-50 border border-slate-200/90 rounded-xl px-2.5 py-1">
        <button
          onClick={toggleSimulating}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
            scenario.isSimulating
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
          title="Play / Pause live flow (Space)"
        >
          {scenario.isSimulating ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span className="hidden lg:inline">{scenario.isSimulating ? 'Live' : 'Paused'}</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500 hidden sm:inline">Load</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={multToSlider(scenario.trafficMultiplier)}
            onChange={(e) => setTrafficMultiplier(sliderToMult(Number(e.target.value)))}
            className="w-24 md:w-32 accent-blue-600 cursor-pointer h-1.5"
            title="Stress-test traffic multiplier"
          />
          <button
            type="button"
            onClick={() => setTrafficMultiplier(1)}
            disabled={scenario.trafficMultiplier === 1}
            className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-mono-num font-bold border transition ${
              scenario.trafficMultiplier === 1
                ? 'bg-white border-slate-200 text-slate-500 cursor-default'
                : 'bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100 cursor-pointer'
            }`}
            title={
              scenario.trafficMultiplier === 1
                ? '1× baseline traffic'
                : 'Click to reset multiplier back to 1×'
            }
          >
            {scenario.trafficMultiplier}×
          </button>
          <span className="text-xs font-mono-num font-semibold text-slate-800 min-w-[86px] text-right">
            {formatTrafficRate(summary.totalRps, summary.displayUnit)}
          </span>
        </div>
      </div>

      {/* Right: Undo/Redo + Export */}
      <div className="flex items-center gap-1">
        <button
          onClick={undo}
          disabled={!canUndo}
          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
          title="Undo (Cmd/Ctrl+Z)"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          onClick={redo}
          disabled={!canRedo}
          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
          title="Redo (Cmd/Ctrl+Shift+Z)"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="relative">
          <button
            onClick={() => {
              setExportOpen((o) => !o);
              setTemplatesOpen(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>

          {exportOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setExportOpen(false)} />
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white border border-slate-200 shadow-xl p-1.5 z-40 space-y-0.5">
                <button
                  onClick={handleExportPng}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                  Save Image (PNG)
                </button>
                <button
                  onClick={handleExportJson}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                  Save Design (JSON)
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-sky-600" />
                  Import Design (JSON)
                </button>
              </div>
            </>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleImportFile}
          className="hidden"
        />
      </div>
    </header>
  );
}
