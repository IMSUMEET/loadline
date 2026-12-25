import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import { Trash2 } from 'lucide-react';
import type { NotesFont, PastelColor, TextAlignH, TextAlignV, TextSize } from '../../engine';
import { useAppStore } from '../../store/useAppStore';
import {
  ColorPickerDropdown,
  getAnnotationTextClass,
  H_ALIGN_CLASS,
  TextFormatControls,
  V_ALIGN_CLASS,
} from './TextFormatControls';

export interface StickyNoteData extends Record<string, unknown> {
  color: PastelColor;
  title?: string;
  content: string;
  font?: NotesFont;
  fontSize?: TextSize;
  textAlign?: TextAlignH;
  verticalAlign?: TextAlignV;
}

export const PASTEL_THEMES: Record<
  PastelColor,
  { bg: string; border: string; headerBg: string; swatch: string; text: string }
> = {
  yellow: { bg: '#FEF9C3', border: '#B45309', headerBg: '#FEF08A', swatch: '#EAB308', text: '#3F2A04' },
  pink: { bg: '#FCE7F3', border: '#BE185D', headerBg: '#FBCFE8', swatch: '#EC4899', text: '#4C0D29' },
  mint: { bg: '#DCFCE7', border: '#15803D', headerBg: '#BBF7D0', swatch: '#22C55E', text: '#0B3520' },
  sky: { bg: '#DBEAFE', border: '#1D4ED8', headerBg: '#BFDBFE', swatch: '#3B82F6', text: '#0C2D48' },
  peach: { bg: '#FED7AA', border: '#C2410C', headerBg: '#FDBA74', swatch: '#F97316', text: '#431807' },
  lavender: { bg: '#EDE9FE', border: '#6D28D9', headerBg: '#DDD6FE', swatch: '#8B5CF6', text: '#2E1065' },
  white: { bg: '#FFFFFF', border: '#334155', headerBg: '#F8FAFC', swatch: '#FFFFFF', text: '#0F172A' },
};

const COLOR_OPTIONS: { id: PastelColor; swatch: string; label: string }[] = (
  ['yellow', 'mint', 'sky', 'pink', 'peach', 'lavender', 'white'] as PastelColor[]
).map((c) => ({
  id: c,
  swatch: PASTEL_THEMES[c].swatch,
  label: c.charAt(0).toUpperCase() + c.slice(1),
}));

export const StickyNoteNode = memo(function StickyNoteNode({
  id,
  data,
  selected,
  width,
  height,
}: NodeProps) {
  const noteData = data as StickyNoteData;
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const updateAnnotation = useAppStore((s) => s.updateAnnotation);
  const updateAnnotationDimensions = useAppStore((s) => s.updateAnnotationDimensions);
  const removeAnnotation = useAppStore((s) => s.removeAnnotation);
  const globalFont = useAppStore((s) => s.notesFont);
  const isArrowMode = useAppStore((s) => s.activeTool === 'arrow');
  const editingId = useAppStore((s) => s.editingAnnotationId);
  const setEditingId = useAppStore((s) => s.setEditingAnnotationId);

  const isEditing = editingId === id;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (isEditing) textareaRef.current?.focus();
  }, [isEditing]);

  // Auto-grow sticky note height smoothly as you write more lines — ZERO scrollbars!
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el || !isEditing) return;
    el.style.height = 'auto';
    const nextTextH = el.scrollHeight;
    el.style.height = `${nextTextH}px`;
    const neededBoxH = nextTextH + 56;
    if (typeof height === 'number' && neededBoxH > height) {
      updateAnnotationDimensions(id, width ?? 230, neededBoxH, false);
    }
  }, [
    noteData.content,
    noteData.font,
    noteData.fontSize,
    isEditing,
    id,
    width,
    height,
    updateAnnotationDimensions,
  ]);

  const color = noteData.color ?? 'yellow';
  const theme = PASTEL_THEMES[color] ?? PASTEL_THEMES.yellow;
  const font = noteData.font ?? globalFont;
  const fontSize: TextSize = noteData.fontSize ?? 'md';
  const textAlign: TextAlignH = noteData.textAlign ?? 'left';
  const verticalAlign: TextAlignV = noteData.verticalAlign ?? 'top';
  const textClass = `${getAnnotationTextClass(font, fontSize)} ${H_ALIGN_CLASS[textAlign]}`;

  return (
    <div
      className="relative w-full h-full flex flex-col"
      onDoubleClick={(e) => {
        if (isArrowMode) return;
        e.stopPropagation();
        setEditingId(id);
      }}
    >
      <NodeResizer
        isVisible={Boolean(selected) && !isEditing && !isArrowMode}
        minWidth={160}
        minHeight={100}
        onResize={(_evt, params) =>
          updateAnnotationDimensions(id, params.width, params.height, false, {
            x: params.x,
            y: params.y,
          })
        }
        onResizeEnd={(_evt, params) =>
          updateAnnotationDimensions(id, params.width, params.height, true, {
            x: params.x,
            y: params.y,
          })
        }
      />

      {selected && !isEditing && !isArrowMode && (
        <div className="nodrag absolute -top-12 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1 shadow-lg z-30 whitespace-nowrap">
          <TextFormatControls
            font={font}
            fontSize={fontSize}
            textAlign={textAlign}
            verticalAlign={verticalAlign}
            openMenu={openMenu}
            onOpenMenuChange={setOpenMenu}
            onChange={(patch) => updateAnnotation(id, patch)}
          />
          <div className="w-px h-4 bg-slate-200 mx-0.5" />
          <ColorPickerDropdown
            value={color}
            currentSwatch={theme.swatch}
            options={COLOR_OPTIONS}
            isOpen={openMenu === 'color'}
            onToggle={() => setOpenMenu((m) => (m === 'color' ? null : 'color'))}
            onSelect={(nextColor) => {
              updateAnnotation(id, { color: nextColor });
              setOpenMenu(null);
            }}
            title="Note Color"
          />
          <div className="w-px h-4 bg-slate-200 mx-0.5" />
          <button
            type="button"
            onClick={() => removeAnnotation(id)}
            className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition cursor-pointer"
            title="Delete sticky note"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        className={`relative w-full h-full rounded-[4px] border-2 shadow-[0_3px_12px_-4px_rgba(15,23,42,0.1)] flex flex-col ${
          isArrowMode ? 'hover:ring-2 hover:ring-indigo-400/70' : ''
        }`}
        style={{
          backgroundColor: theme.bg,
          borderColor: theme.border,
        }}
      >
        {isEditing ? (
          <div className={`nodrag flex-1 flex flex-col ${V_ALIGN_CLASS[verticalAlign]} px-2.5 py-2 gap-1`}>
            <input
              type="text"
              value={noteData.title ?? ''}
              onChange={(e) => updateAnnotation(id, { title: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditingId(null);
              }}
              placeholder="Heading..."
              className={`w-full bg-transparent text-xs font-bold focus:outline-none placeholder:opacity-40 ${H_ALIGN_CLASS[textAlign]}`}
              style={{ color: theme.text }}
            />
            <textarea
              ref={textareaRef}
              value={noteData.content ?? ''}
              onChange={(e) => updateAnnotation(id, { content: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditingId(null);
              }}
              placeholder="Write anything..."
              rows={2}
              className={`w-full bg-transparent resize-none overflow-hidden focus:outline-none placeholder:opacity-45 ${textClass}`}
              style={{ color: theme.text }}
            />
          </div>
        ) : (
          <div className={`flex-1 flex flex-col ${V_ALIGN_CLASS[verticalAlign]} px-2.5 py-2 gap-1 select-none overflow-hidden`}>
            {noteData.title && (
              <div
                className={`text-xs font-bold break-words ${H_ALIGN_CLASS[textAlign]}`}
                style={{ color: theme.text }}
              >
                {noteData.title}
              </div>
            )}
            <div className={`whitespace-pre-wrap break-words ${textClass}`} style={{ color: theme.text }}>
              {noteData.content || (
                <span className="opacity-45 italic">Double-click to write...</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
