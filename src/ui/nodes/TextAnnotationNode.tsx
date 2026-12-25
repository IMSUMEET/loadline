import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import { Trash2 } from 'lucide-react';
import type { NotesFont, TextAlignH, TextSize } from '../../engine';
import { useAppStore } from '../../store/useAppStore';
import { getAnnotationTextClass, H_ALIGN_CLASS, TextFormatControls } from './TextFormatControls';

export interface TextAnnotationData extends Record<string, unknown> {
  content: string;
  font?: NotesFont;
  fontSize?: TextSize;
  textAlign?: TextAlignH;
}

export const TextAnnotationNode = memo(function TextAnnotationNode({
  id,
  data,
  selected,
  width,
  height,
}: NodeProps) {
  const textData = data as TextAnnotationData;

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

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el || !isEditing) return;
    el.style.height = 'auto';
    const nextTextH = el.scrollHeight;
    el.style.height = `${nextTextH}px`;
    const neededBoxH = nextTextH + 16;
    if (typeof height === 'number' && neededBoxH > height) {
      updateAnnotationDimensions(id, width ?? 200, neededBoxH, false);
    }
  }, [
    textData.content,
    textData.font,
    textData.fontSize,
    isEditing,
    id,
    width,
    height,
    updateAnnotationDimensions,
  ]);

  const font = textData.font ?? globalFont;
  const fontSize: TextSize = textData.fontSize ?? 'md';
  const textAlign: TextAlignH = textData.textAlign ?? 'left';
  const textClass = `${getAnnotationTextClass(font, fontSize)} ${H_ALIGN_CLASS[textAlign]}`;

  return (
    <div
      className="relative w-full h-full"
      onDoubleClick={(e) => {
        if (isArrowMode) return;
        e.stopPropagation();
        setEditingId(id);
      }}
    >
      <NodeResizer
        isVisible={Boolean(selected) && !isEditing && !isArrowMode}
        minWidth={90}
        minHeight={36}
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
        <div className="nodrag absolute -top-11 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-white border border-slate-200 rounded-full px-2.5 py-1 shadow-lg z-30 whitespace-nowrap">
          <TextFormatControls
            font={font}
            fontSize={fontSize}
            textAlign={textAlign}
            verticalAlign="top"
            showVerticalAlign={false}
            onChange={(patch) => updateAnnotation(id, patch)}
          />
          <div className="w-px h-3.5 bg-slate-200 mx-0.5" />
          <button
            type="button"
            onClick={() => removeAnnotation(id)}
            className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
            title="Delete text"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="relative w-full h-full px-1 py-0.5">
        {isEditing ? (
          <textarea
            ref={textareaRef}
            value={textData.content ?? ''}
            onChange={(e) => updateAnnotation(id, { content: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditingId(null);
            }}
            placeholder="Type text..."
            rows={1}
            className={`nodrag w-full bg-transparent text-slate-800 resize-none overflow-hidden focus:outline-none ${textClass}`}
          />
        ) : (
          <div className={`w-full whitespace-pre-wrap break-words text-slate-800 select-none ${textClass}`}>
            {textData.content || <span className="text-slate-400">Text</span>}
          </div>
        )}
      </div>
    </div>
  );
});
