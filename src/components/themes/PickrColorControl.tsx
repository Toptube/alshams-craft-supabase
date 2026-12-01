import React, { useCallback, useEffect, useRef, useState } from 'react';

interface PickrColorControlProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  presets?: string[];
}

interface HSV {
  h: number;
  s: number;
  v: number;
}

function hexToHsv(hex: string): HSV {
  const clean = (hex || '#EA580C').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);

  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h: Math.round(h), s: Math.round(s), v: Math.round(v) };
}

function hsvToHex(h: number, s: number, v: number): string {
  const sNorm = s / 100;
  const vNorm = v / 100;
  const c = vNorm * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = vNorm - c;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

const DEFAULT_CRAFT_SWATCHES = [
  '#F5F2EC',
  '#FFFFFF',
  '#1C1917',
  '#B45309',
  '#EA580C',
  '#9A3412',
  '#0F766E',
  '#1D4ED8',
  '#C9A227',
  '#7C2D12',
];

export const PickrColorControl: React.FC<PickrColorControlProps> = ({
  label,
  value,
  onChange,
  presets = DEFAULT_CRAFT_SWATCHES,
}) => {
  const safeValue = /^#[0-9A-Fa-f]{6}$/.test(value || '') ? value : '#EA580C';
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(safeValue));
  const [hexInput, setHexInput] = useState(safeValue.toUpperCase());
  const wrapperRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHsv(hexToHsv(safeValue));
    setHexInput(safeValue.toUpperCase());
  }, [safeValue]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const pickFromArea = useCallback(
    (clientX: number, clientY: number) => {
      const rect = areaRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const next: HSV = {
        h: hsv.h,
        s: Math.round(x * 100),
        v: Math.round((1 - y) * 100),
      };
      setHsv(next);
      onChange(hsvToHex(next.h, next.s, next.v));
    },
    [hsv.h, onChange]
  );

  const handleAreaPointerDown = (e: React.PointerEvent) => {
    pickFromArea(e.clientX, e.clientY);
    const onMove = (ev: PointerEvent) => pickFromArea(ev.clientX, ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex items-center justify-between gap-2 py-1.5">
        <span className="text-xs font-bold text-[#334155] dark:text-[#CBD5E1] truncate">
          {label}
        </span>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#132040] hover:border-[#EA580C] transition-colors shrink-0 cursor-pointer"
        >
          <span
            className="w-4 h-4 rounded border border-black/15 dark:border-white/20 shrink-0"
            style={{ backgroundColor: safeValue }}
          />
          <span className="text-[11px] font-mono tabular-nums font-bold text-[#0C1427] dark:text-[#F7F3EA]">
            {safeValue.toUpperCase()}
          </span>
        </button>
      </div>

      {open && (
        <div className="mt-1.5 z-50 w-full rounded-xl border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E] p-3 shadow-2xl">
          <div
            ref={areaRef}
            onPointerDown={handleAreaPointerDown}
            className="relative w-full h-32 rounded-lg cursor-crosshair overflow-hidden mb-2.5 border border-black/15 dark:border-white/15 touch-none"
            style={{ backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-white to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
            <div
              className="absolute w-3.5 h-3.5 -ml-1.5 -mt-1.5 rounded-full border-2 border-white shadow"
              style={{
                left: `${hsv.s}%`,
                top: `${100 - hsv.v}%`,
                backgroundColor: safeValue,
              }}
            />
          </div>

          <input
            type="range"
            min={0}
            max={359}
            value={hsv.h}
            onChange={(e) => {
              const h = Number(e.target.value);
              const next = { ...hsv, h };
              setHsv(next);
              onChange(hsvToHex(next.h, next.s, next.v));
            }}
            className="w-full h-2.5 rounded-full appearance-none cursor-pointer mb-2.5"
            style={{
              background:
                'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)',
            }}
          />

          <div className="flex items-center gap-2 mb-2.5">
            <input
              type="text"
              value={hexInput}
              dir="ltr"
              onChange={(e) => {
                const val = e.target.value;
                setHexInput(val);
                if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
                  onChange(val.toUpperCase());
                }
              }}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#D4CCBC] dark:border-[#22355E] bg-[#F7F3EA] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] rounded-lg focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {presets.map((sw) => (
              <button
                key={sw}
                type="button"
                onClick={() => onChange(sw)}
                className="h-6 rounded-md border border-black/15 dark:border-white/20 transition-transform hover:scale-105 cursor-pointer"
                style={{ backgroundColor: sw }}
                title={sw}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
