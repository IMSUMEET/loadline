import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import { Trash2 } from 'lucide-react';
import type {
  NotesFont,
  PastelColor,
  ShapeVariant,
  TextAlignH,
  TextAlignV,
  TextSize,
} from '../../engine';
import { useAppStore } from '../../store/useAppStore';
import { PASTEL_THEMES } from './StickyNoteNode';
import {
  ColorPickerDropdown,
  getAnnotationTextClass,
  H_ALIGN_CLASS,
  ShapePickerDropdown,
  TextFormatControls,
  V_ALIGN_CLASS,
} from './TextFormatControls';

export interface ShapeNodeData extends Record<string, unknown> {
  shapeVariant: ShapeVariant;
  color: PastelColor;
  content: string;
  font?: NotesFont;
  fontSize?: TextSize;
  textAlign?: TextAlignH;
  verticalAlign?: TextAlignV;
}

const COLOR_OPTIONS: { id: PastelColor; swatch: string; label: string }[] = (
  ['sky', 'peach', 'lavender', 'mint', 'pink', 'yellow', 'white'] as PastelColor[]
).map((c) => ({
  id: c,
  swatch: PASTEL_THEMES[c].swatch,
  label: c.charAt(0).toUpperCase() + c.slice(1),
}));

/**
 * Builds a clean polygon SVG path with subtle uniform pixel-exact corner rounding
 * (never distorted by aspect ratio!).
 */
function buildRoundedPolygonPath(points: [number, number][], cornerRadius = 4): string {
  const n = points.length;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const len1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const len2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(cornerRadius, len1 * 0.25, len2 * 0.25);
    const p1x = curr[0] + (v1x / len1) * r;
    const p1y = curr[1] + (v1y / len1) * r;
    const p2x = curr[0] + (v2x / len2) * r;
    const p2y = curr[1] + (v2y / len2) * r;

    if (i === 0) parts.push(`M ${p1x.toFixed(2)} ${p1y.toFixed(2)}`);
    else parts.push(`L ${p1x.toFixed(2)} ${p1y.toFixed(2)}`);
    parts.push(`Q ${curr[0].toFixed(2)} ${curr[1].toFixed(2)} ${p2x.toFixed(2)} ${p2y.toFixed(2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Procedural ClickUp-style scalloped Cloud generator in exact 1:1 pixel coordinates!
 * Dynamically adds more balanced puffs as the cloud grows larger and uses fewer
 * crisp puffs when small — never stretches or flattens at any aspect ratio.
 */
function buildDynamicCloudPath(w: number, h: number): string {
  const minDim = Math.min(w, h);
  const puffInset = Math.min(15, Math.max(7, minDim * 0.14));
  const rx = Math.max(8, w / 2 - puffInset - 2);
  const ry = Math.max(8, h / 2 - puffInset - 2);
  const cx = w / 2;
  const cy = h / 2;

  // Oversample the base ellipse to walk exact equal arc-length intervals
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
  // ~34px target puff width => ~6–8 puffs on small clouds, 10–14 on medium, 18–32+ on large clouds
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

  const parts: string[] = [`M ${knots[0][0].toFixed(2)} ${knots[0][1].toFixed(2)}`];

  for (let i = 0; i < numBumps; i++) {
    const a = knots[i];
    const b = knots[(i + 1) % numBumps];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const chord = Math.hypot(dx, dy) || 1;

    // Outward normal pointing away from ellipse center
    let nx = dy / chord;
    let ny = -dx / chord;
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    if (nx * (mx - cx) + ny * (my - cy) < 0) {
      nx = -nx;
      ny = -ny;
    }

    // Lush plump puff height proportional to chord, capped to stay inside bounding box
    const puffH = Math.min(puffInset * 1.15, chord * 0.48);
    const c1x = a[0] + dx * 0.12 + nx * puffH;
    const c1y = a[1] + dy * 0.12 + ny * puffH;
    const c2x = b[0] - dx * 0.12 + nx * puffH;
    const c2y = b[1] - dy * 0.12 + ny * puffH;

    parts.push(
      `C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${b[0].toFixed(2)} ${b[1].toFixed(2)}`
    );
  }

  parts.push('Z');
  return parts.join(' ');
}

export function ShapeSvg({
  variant,
  fill,
  stroke,
  dashed = false,
  width = 160,
  height = 110,
}: {
  variant: ShapeVariant;
  fill: string;
  stroke: string;
  dashed?: boolean;
  width?: number;
  height?: number;
}) {
  const w = Math.max(24, width);
  const h = Math.max(24, height);
  const dash = dashed ? '5 4' : undefined;
  const strokeW = 2.5;

  // Box uses crisp ClickUp-style architectural corners (2px radius) that match the selection frame flush!
  if (variant === 'rounded') {
    return (
      <div
        className="w-full h-full rounded-[2px] shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
        style={{
          backgroundColor: fill,
          border: `${strokeW}px ${dashed ? 'dashed' : 'solid'} ${stroke}`,
        }}
      />
    );
  }

  if (variant === 'circle') {
    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full overflow-visible">
        <ellipse
          cx={w / 2}
          cy={h / 2}
          rx={Math.max(1, w / 2 - 1)}
          ry={Math.max(1, h / 2 - 1)}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeW}
          strokeDasharray={dash}
        />
      </svg>
    );
  }

  if (variant === 'triangle') {
    const pad = 2;
    const d = buildRoundedPolygonPath(
      [
        [w / 2, pad],
        [w - pad, h - pad],
        [pad, h - pad],
      ],
      4
    );
    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full overflow-visible">
        <path
          d={d}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeW}
          strokeDasharray={dash}
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (variant === 'diamond') {
    const pad = 2;
    const d = buildRoundedPolygonPath(
      [
        [w / 2, pad],
        [w - pad, h / 2],
        [w / 2, h - pad],
        [pad, h / 2],
      ],
      4
    );
    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full overflow-visible">
        <path
          d={d}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeW}
          strokeDasharray={dash}
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Dynamic ClickUp-style scalloped Cloud — adapts puff count smoothly to width & height!
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full overflow-visible">
      <path
        d={buildDynamicCloudPath(w, h)}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeW}
        strokeDasharray={dash}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const ShapeNode = memo(function ShapeNode({
  id,
  data,
  selected,
  width,
  height,
}: NodeProps) {
  const shapeData = data as ShapeNodeData;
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

  // Auto-grow shape height cleanly if typed text grows taller — ZERO scrollbars!
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el || !isEditing) return;
    el.style.height = 'auto';
    const nextTextH = el.scrollHeight;
    el.style.height = `${nextTextH}px`;
    const neededBoxH = nextTextH + (shapeData.shapeVariant === 'triangle' ? 68 : 42);
    if (typeof height === 'number' && neededBoxH > height) {
      updateAnnotationDimensions(id, width ?? 160, neededBoxH, false);
    }
  }, [
    shapeData.content,
    shapeData.font,
    shapeData.fontSize,
    shapeData.shapeVariant,
    isEditing,
    id,
    width,
    height,
    updateAnnotationDimensions,
  ]);

  const variant = shapeData.shapeVariant ?? 'rounded';
  const color = shapeData.color ?? 'sky';
  const theme = PASTEL_THEMES[color] ?? PASTEL_THEMES.sky;
  const font = shapeData.font ?? globalFont;
  const fontSize: TextSize = shapeData.fontSize ?? 'md';
  const textAlign: TextAlignH = shapeData.textAlign ?? 'center';
  const verticalAlign: TextAlignV = shapeData.verticalAlign ?? 'middle';
  const textClass = `${getAnnotationTextClass(font, fontSize)} ${H_ALIGN_CLASS[textAlign]}`;

  return (
    <div
      className="relative w-full h-full flex items-center justify-center"
      onDoubleClick={(e) => {
        if (isArrowMode) return;
        e.stopPropagation();
        setEditingId(id);
      }}
    >
      {/* Real-time 60fps resizing ONLY when actually selected — never on hover! */}
      <NodeResizer
        isVisible={Boolean(selected) && !isEditing && !isArrowMode}
        minWidth={80}
        minHeight={60}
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
          <ShapePickerDropdown
            value={variant}
            isOpen={openMenu === 'shape'}
            onToggle={() => setOpenMenu((m) => (m === 'shape' ? null : 'shape'))}
            onSelect={(nextVariant) => {
              updateAnnotation(id, { shapeVariant: nextVariant });
              setOpenMenu(null);
            }}
          />
          <div className="w-px h-4 bg-slate-200 mx-0.5" />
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
            title="Fill Color"
          />
          <div className="w-px h-4 bg-slate-200 mx-0.5" />
          <button
            type="button"
            onClick={() => removeAnnotation(id)}
            className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition cursor-pointer"
            title="Delete shape"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        className={`relative w-full h-full flex flex-col items-stretch ${V_ALIGN_CLASS[verticalAlign]} ${
          variant === 'rounded' ? 'px-2.5 py-2' : 'px-4 py-3'
        } ${isArrowMode ? 'hover:drop-shadow-[0_0_6px_rgba(37,99,235,0.45)]' : ''}`}
      >
        <div className="absolute inset-0 pointer-events-none">
          <ShapeSvg
            variant={variant}
            fill={theme.bg}
            stroke={theme.border}
            width={typeof width === 'number' ? width : 160}
            height={typeof height === 'number' ? height : 110}
          />
        </div>

        {isEditing ? (
          <textarea
            ref={textareaRef}
            value={shapeData.content ?? ''}
            onChange={(e) => updateAnnotation(id, { content: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditingId(null);
            }}
            placeholder="Type..."
            rows={1}
            className={`nodrag relative z-10 w-full bg-transparent resize-none overflow-hidden focus:outline-none placeholder:opacity-45 ${
              variant === 'triangle' ? 'mt-5' : ''
            } ${textClass}`}
            style={{ color: theme.text }}
          />
        ) : (
          <div
            className={`relative z-10 w-full whitespace-pre-wrap break-words select-none pointer-events-none ${
              variant === 'triangle' ? 'mt-5' : ''
            } ${textClass}`}
            style={{ color: theme.text }}
          >
            {shapeData.content || <span className="opacity-40">Double-click</span>}
          </div>
        )}
      </div>
    </div>
  );
});
