import { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ChevronDown,
  Circle,
  Cloud,
  Diamond,
  Square,
  Triangle,
} from 'lucide-react';
import type { NotesFont, ShapeVariant, TextAlignH, TextAlignV, TextSize } from '../../engine';

export const TEXT_SIZE_OPTIONS: { id: TextSize; short: string; label: string }[] = [
  { id: 'sm', short: 'S', label: 'Small' },
  { id: 'md', short: 'M', label: 'Medium' },
  { id: 'lg', short: 'L', label: 'Large' },
  { id: 'xl', short: 'XL', label: 'Extra Large' },
];

export const TEXT_FONT_OPTIONS: { id: NotesFont; label: string; sampleClass: string }[] = [
  { id: 'hand', label: 'Handwritten', sampleClass: 'notes-font-hand !text-[15px]' },
  { id: 'sans', label: 'Sans', sampleClass: 'text-xs font-medium' },
  { id: 'mono', label: 'Mono', sampleClass: 'font-mono-num text-[11px]' },
];

export const SHAPE_OPTIONS: { id: ShapeVariant; label: string; icon: typeof Square }[] = [
  { id: 'rounded', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'triangle', label: 'Triangle', icon: Triangle },
  { id: 'diamond', label: 'Diamond', icon: Diamond },
  { id: 'cloud', label: 'Cloud', icon: Cloud },
];

const SIZE_CLASSES: Record<NotesFont, Record<TextSize, string>> = {
  hand: {
    sm: 'notes-font-hand !text-[11.5px] !leading-[1.3]',
    md: 'notes-font-hand !text-[13.5px] !leading-[1.35]',
    lg: 'notes-font-hand !text-[16.5px] !leading-[1.3]',
    xl: 'notes-font-hand !text-[21px] !leading-tight',
  },
  sans: {
    sm: 'text-[9.5px] leading-[1.35]',
    md: 'text-[11.5px] leading-[1.4]',
    lg: 'text-[14px] font-medium leading-snug',
    xl: 'text-[18px] font-semibold leading-tight',
  },
  mono: {
    sm: 'font-mono-num text-[9px] leading-[1.35]',
    md: 'font-mono-num text-[10.5px] leading-[1.4]',
    lg: 'font-mono-num text-[13px] leading-snug',
    xl: 'font-mono-num text-[16px] font-medium leading-tight',
  },
};

export function getAnnotationTextClass(font: NotesFont, size: TextSize): string {
  return SIZE_CLASSES[font]?.[size] ?? SIZE_CLASSES.hand.md;
}

export const H_ALIGN_CLASS: Record<TextAlignH, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

export const V_ALIGN_CLASS: Record<TextAlignV, string> = {
  top: 'justify-start',
  middle: 'justify-center',
  bottom: 'justify-end',
};

/**
 * Scalable Shape Icon Dropdown — stays a single compact icon button on the toolbar
 * even when we scale to 100+ shapes in the popover grid!
 */
export function ShapePickerDropdown({
  value,
  isOpen,
  onToggle,
  onSelect,
}: {
  value: ShapeVariant;
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (variant: ShapeVariant) => void;
}) {
  const current = SHAPE_OPTIONS.find((s) => s.id === value) ?? SHAPE_OPTIONS[0];
  const CurrentIcon = current.icon;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className={`flex items-center gap-0.5 px-1.5 py-1 rounded-md transition cursor-pointer ${
          isOpen ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-100'
        }`}
        title={`Shape: ${current.label}`}
      >
        <CurrentIcon className="w-3.5 h-3.5" />
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-[156px] max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 z-40">
          <div className="text-[9.5px] font-medium text-slate-400 px-1 mb-1">Shapes</div>
          <div className="grid grid-cols-3 gap-1">
            {SHAPE_OPTIONS.map((item) => {
              const Icon = item.icon;
              const active = value === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 p-1.5 rounded-lg transition cursor-pointer ${
                    active
                      ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-500/30'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                  title={item.label}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[9px] leading-none truncate max-w-full">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Scalable Color Swatch Dropdown — a single crisp swatch circle + chevron on the toolbar
 * that expands into a clean grid popover (scales cleanly to dozens of colors!).
 */
export function ColorPickerDropdown<T extends string>({
  value,
  currentSwatch,
  options,
  isOpen,
  onToggle,
  onSelect,
  title = 'Color',
}: {
  value: T;
  currentSwatch: string;
  options: { id: T; swatch: string; label: string }[];
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (id: T) => void;
  title?: string;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className={`flex items-center gap-1 px-1.5 py-1 rounded-md transition cursor-pointer ${
          isOpen ? 'bg-blue-50' : 'hover:bg-slate-100'
        }`}
        title={title}
      >
        <span
          className="w-3.5 h-3.5 rounded-full border border-slate-300/90 shadow-2xs"
          style={{ backgroundColor: currentSwatch }}
        />
        <ChevronDown className="w-3 h-3 text-slate-500 opacity-70" />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl p-2 z-40 w-[132px]">
          <div className="text-[9.5px] font-medium text-slate-400 px-0.5 mb-1.5">{title}</div>
          <div className="grid grid-cols-4 gap-1.5">
            {options.map((c) => {
              const active = value === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelect(c.id)}
                  className={`w-6 h-6 rounded-full border transition cursor-pointer flex items-center justify-center ${
                    active
                      ? 'ring-2 ring-blue-500 ring-offset-1 border-white scale-105'
                      : 'border-slate-300/90 hover:scale-110'
                  }`}
                  style={{ backgroundColor: c.swatch }}
                  title={c.label}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * ClickUp-inspired compact Font + Size (S/M/L/XL) + Alignment (Horizontal + Vertical)
 * dropdown controls for floating Shape, Sticky Note, and Text toolbars.
 */
export function TextFormatControls({
  font,
  fontSize,
  textAlign,
  verticalAlign,
  showVerticalAlign = true,
  openMenu: controlledMenu,
  onOpenMenuChange,
  onChange,
}: {
  font: NotesFont;
  fontSize: TextSize;
  textAlign: TextAlignH;
  verticalAlign: TextAlignV;
  showVerticalAlign?: boolean;
  openMenu?: string | null;
  onOpenMenuChange?: (menu: string | null) => void;
  onChange: (patch: {
    font?: NotesFont;
    fontSize?: TextSize;
    textAlign?: TextAlignH;
    verticalAlign?: TextAlignV;
  }) => void;
}) {
  const [localMenu, setLocalMenu] = useState<string | null>(null);
  const activeMenu = onOpenMenuChange ? (controlledMenu ?? null) : localMenu;
  const setMenu = (m: string | null) => {
    if (onOpenMenuChange) onOpenMenuChange(m);
    else setLocalMenu(m);
  };

  const currentSize = TEXT_SIZE_OPTIONS.find((s) => s.id === fontSize) ?? TEXT_SIZE_OPTIONS[1];
  const AlignIcon =
    textAlign === 'left' ? AlignLeft : textAlign === 'right' ? AlignRight : AlignCenter;

  return (
    <div className="relative flex items-center gap-0.5">
      {/* Font Picker (Aa) */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenu(activeMenu === 'font' ? null : 'font')}
          className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
            activeMenu === 'font'
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title="Font style"
        >
          <span
            className={
              font === 'hand'
                ? 'notes-font-hand !text-[14px] !leading-none'
                : font === 'mono'
                  ? 'font-mono-num text-[11px]'
                  : 'font-semibold'
            }
          >
            Aa
          </span>
          <ChevronDown className="w-3 h-3 opacity-60" />
        </button>

        {activeMenu === 'font' && (
          <div className="absolute left-0 top-full mt-1.5 w-32 bg-white border border-slate-200 rounded-xl shadow-xl p-1 z-40">
            {TEXT_FONT_OPTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onChange({ font: f.id });
                  setMenu(null);
                }}
                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition cursor-pointer ${
                  font === f.id
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className={f.sampleClass}>{f.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Text Size Picker (S / M / L / XL) */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenu(activeMenu === 'size' ? null : 'size')}
          className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
            activeMenu === 'size'
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title="Text size"
        >
          <span>{currentSize.short}</span>
          <ChevronDown className="w-3 h-3 opacity-60" />
        </button>

        {activeMenu === 'size' && (
          <div className="absolute left-0 top-full mt-1.5 w-32 bg-white border border-slate-200 rounded-xl shadow-xl p-1 z-40">
            {TEXT_SIZE_OPTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onChange({ fontSize: s.id });
                  setMenu(null);
                }}
                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[11px] transition cursor-pointer ${
                  fontSize === s.id
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{s.label}</span>
                <span className="text-[10px] font-mono-num opacity-60">{s.short}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Text Alignment Picker (Horizontal: Left/Center/Right + Vertical: Top/Middle/Bottom) */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenu(activeMenu === 'align' ? null : 'align')}
          className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] transition cursor-pointer ${
            activeMenu === 'align'
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
          title="Text alignment"
        >
          <AlignIcon className="w-3.5 h-3.5" />
          <ChevronDown className="w-3 h-3 opacity-60" />
        </button>

        {activeMenu === 'align' && (
          <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 z-40 flex flex-col gap-1.5 min-w-[116px]">
            <div>
              <div className="text-[9.5px] font-medium text-slate-400 px-1 mb-1">Horizontal</div>
              <div className="grid grid-cols-3 gap-0.5">
                {(
                  [
                    { id: 'left', icon: AlignLeft, title: 'Align Left' },
                    { id: 'center', icon: AlignCenter, title: 'Align Center' },
                    { id: 'right', icon: AlignRight, title: 'Align Right' },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChange({ textAlign: item.id })}
                      className={`flex items-center justify-center p-1.5 rounded-lg transition cursor-pointer ${
                        textAlign === item.id
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                      title={item.title}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>

            {showVerticalAlign && (
              <div className="border-t border-slate-100 pt-1.5">
                <div className="text-[9.5px] font-medium text-slate-400 px-1 mb-1">Vertical</div>
                <div className="grid grid-cols-3 gap-0.5">
                  {(
                    [
                      { id: 'top', icon: AlignVerticalJustifyStart, title: 'Align Top' },
                      { id: 'middle', icon: AlignVerticalJustifyCenter, title: 'Align Middle' },
                      { id: 'bottom', icon: AlignVerticalJustifyEnd, title: 'Align Bottom' },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onChange({ verticalAlign: item.id })}
                        className={`flex items-center justify-center p-1.5 rounded-lg transition cursor-pointer ${
                          verticalAlign === item.id
                            ? 'bg-blue-50 text-blue-700'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                        title={item.title}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
