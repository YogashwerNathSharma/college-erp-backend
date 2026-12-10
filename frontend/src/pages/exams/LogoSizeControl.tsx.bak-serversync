import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Shared report-card toolbox + appearance settings used by EVERY report card page
 * (single, bulk, consolidated, consolidated bulk):
 *   - School logo size
 *   - Student photo size
 *   - Watermark darkness (opacity)
 *   - School name left/right position
 *   - Student photo left/right position
 * Every other toolbox option is remembered too (useSaved / stickyParam).
 * Saved in localStorage so the same values apply everywhere — on screen AND in print.
 *
 * LAYOUT RULE: logo / photo are drawn inside FIXED-size boxes with absolute
 * positioning, and the name shift uses transform — so changing any of these
 * never moves or re-wraps the student info / marks tables.
 */

// ---------- generic persisted number ----------
function usePersistedNumber(key: string, def: number, min: number, max: number) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const [value, setValue] = useState<number>(() => {
    const raw = localStorage.getItem(key);
    const saved = raw === null ? NaN : Number(raw);
    return Number.isFinite(saved) ? clamp(saved) : def;
  });
  useEffect(() => {
    localStorage.setItem(key, String(value));
  }, [key, value]);
  const update = (n: number) => setValue(clamp(n));
  return [value, update] as const;
}

// ---------- Logo ----------
export const DEFAULT_LOGO_SIZE = 100;
export const MIN_LOGO_SIZE = 50;
export const MAX_LOGO_SIZE = 160;
export const LOGO_BOX = 100;

export function useLogoSize() {
  return usePersistedNumber("reportCardLogoSize", DEFAULT_LOGO_SIZE, MIN_LOGO_SIZE, MAX_LOGO_SIZE);
}

// ---------- Student photo (width; height keeps 72:86 passport ratio) ----------
export const DEFAULT_PHOTO_WIDTH = 72;
export const MIN_PHOTO_WIDTH = 50;
export const MAX_PHOTO_WIDTH = 140;
export const PHOTO_RATIO = 86 / 72;
export const PHOTO_BOX_W = 72;
export const PHOTO_BOX_H = 86;

export function usePhotoSize() {
  const [w, setW] = usePersistedNumber("reportCardPhotoWidth", DEFAULT_PHOTO_WIDTH, MIN_PHOTO_WIDTH, MAX_PHOTO_WIDTH);
  const h = Math.round(w * PHOTO_RATIO);
  return [w, h, setW] as const;
}

// ---------- Watermark darkness (percent opacity) ----------
export const DEFAULT_WATERMARK = 8;
export const MIN_WATERMARK = 0;
export const MAX_WATERMARK = 40;

export function useWatermarkOpacity() {
  const [pct, setPct] = usePersistedNumber("reportCardWatermarkOpacity", DEFAULT_WATERMARK, MIN_WATERMARK, MAX_WATERMARK);
  return [pct, pct / 100, setPct] as const;
}

// ---------- Watermark size (top stays fixed; width grows left+right, height grows down) ----------
export const DEFAULT_WM_WIDTH = 460;
export const MIN_WM_WIDTH = 150;
export const MAX_WM_WIDTH = 800;
export const DEFAULT_WM_HEIGHT = 520;
export const MIN_WM_HEIGHT = 150;
export const MAX_WM_HEIGHT = 900;

export function useWatermarkSize() {
  const [w, setW] = usePersistedNumber("reportCardWatermarkWidth", DEFAULT_WM_WIDTH, MIN_WM_WIDTH, MAX_WM_WIDTH);
  const [h, setH] = usePersistedNumber("reportCardWatermarkHeight", DEFAULT_WM_HEIGHT, MIN_WM_HEIGHT, MAX_WM_HEIGHT);
  return [w, setW, h, setH] as const;
}

// ---------- School name horizontal shift (px, − = left, + = right) ----------
export const DEFAULT_NAME_OFFSET = 0;
export const MIN_NAME_OFFSET = -150;
export const MAX_NAME_OFFSET = 150;

export function useNameOffset() {
  return usePersistedNumber("reportCardNameOffset", DEFAULT_NAME_OFFSET, MIN_NAME_OFFSET, MAX_NAME_OFFSET);
}

// ---------- School logo horizontal shift (px, − = left, + = right) ----------
export const DEFAULT_LOGO_OFFSET = 0;
export const MIN_LOGO_OFFSET = -60;
export const MAX_LOGO_OFFSET = 200;

export function useLogoOffset() {
  return usePersistedNumber("reportCardLogoOffset", DEFAULT_LOGO_OFFSET, MIN_LOGO_OFFSET, MAX_LOGO_OFFSET);
}

// ---------- Student photo horizontal shift (px, − = left, + = right) ----------
export const DEFAULT_PHOTO_OFFSET = 0;
export const MIN_PHOTO_OFFSET = -200;
export const MAX_PHOTO_OFFSET = 60;

export function usePhotoOffset() {
  return usePersistedNumber("reportCardPhotoOffset", DEFAULT_PHOTO_OFFSET, MIN_PHOTO_OFFSET, MAX_PHOTO_OFFSET);
}

// ---------- Remember ANY toolbox value (string / boolean) until the user changes it ----------
export function useSaved<T extends string | boolean>(key: string, def: T) {
  const storageKey = `reportCardSetting:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw === null) return def;
      return (typeof def === "boolean" ? raw === "true" : raw) as T;
    } catch { return def; }
  });
  useEffect(() => {
    try { localStorage.setItem(storageKey, String(value)); } catch { /* ignore */ }
  }, [storageKey, value]);
  return [value, setValue] as const;
}

/**
 * URL options (template / terms / grade columns) that also stick:
 * - value in the URL  -> use it and remember it
 * - not in the URL    -> use the last remembered value (or null = page default)
 */
export function stickyParam(sp: URLSearchParams, key: string, group: string): string | null {
  const storageKey = `reportCardParam:${group}:${key}`;
  const v = sp.get(key);
  try {
    if (v !== null) localStorage.setItem(storageKey, v);
    else return localStorage.getItem(storageKey);
  } catch { /* ignore */ }
  return v;
}

// ============================================================
// Toolbox layout pieces (mobile friendly)
// ============================================================

/** Collapsible toolbox card. Open by default on desktop, closed on mobile. */
export const ToolboxPanel: React.FC<{ title?: string; children: React.ReactNode }> = ({ title = "Report Card Tools", children }) => {
  // Open / closed state is remembered too (default: open on desktop, closed on mobile)
  const [open, setOpen] = useSaved<boolean>("toolboxOpen", typeof window === "undefined" ? true : window.innerWidth >= 768);
  return (
    <div className="print:hidden max-w-[850px] mx-auto px-3 md:px-6 pt-3 md:pt-4">
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-semibold text-gray-800"
        >
          <span>🛠️ {title}</span>
          <span className="text-xs font-medium text-gray-700">{open ? "▲ Chhupao" : "▼ Dikhao"}</span>
        </button>
        {open && <div className="border-t border-gray-200 p-3 grid grid-cols-1 md:grid-cols-2 gap-3">{children}</div>}
      </div>
    </div>
  );
};

/** One category box inside the toolbox. `wide` = full width on desktop. */
export const ToolGroup: React.FC<{ title: string; wide?: boolean; children: React.ReactNode }> = ({ title, wide, children }) => (
  <div className={`rounded-lg border border-gray-200 bg-gray-50 p-3 flex flex-col gap-3 min-w-0 ${wide ? "md:col-span-2" : ""}`}>
    <div className="text-xs font-bold uppercase tracking-wide text-gray-800">{title}</div>
    {children}
  </div>
);

/** Label + control row. Label stacks above the control on small screens. */
export const ToolRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm min-w-0">
    <span className="w-full sm:w-32 shrink-0 font-semibold text-gray-900">{label}</span>
    <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">{children}</div>
  </div>
);

// ---------- Generic +/- slider control ----------
interface SizeControlProps {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  step: number;
  def: number;
  unit?: string;
  dark?: boolean;
}

export const SizeControl: React.FC<SizeControlProps> = ({ label, value, onChange, min, max, step, def, unit = "px" }) => {
  const btn = "w-8 h-8 shrink-0 flex items-center justify-center rounded border border-gray-400 bg-white text-gray-900 text-base font-bold hover:bg-gray-100 disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm print:hidden min-w-0">
      <span className="w-full sm:w-32 shrink-0 font-semibold text-gray-900">{label}</span>
      <div className="flex flex-1 items-center gap-2 min-w-0">
        <button type="button" className={btn} onClick={() => onChange(value - step)} disabled={value <= min} title={`${label} kam karo`}>−</button>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 min-w-[60px] w-full cursor-pointer accent-primary-600"
          title={label}
        />
        <button type="button" className={btn} onClick={() => onChange(value + step)} disabled={value >= max} title={`${label} badhao`}>+</button>
        {/* Value with its own Reset right below it — stays inside the box */}
        <div className="w-12 shrink-0 flex flex-col items-end leading-tight">
          <span className="tabular-nums text-gray-900">{value}{unit}</span>
          <button
            type="button"
            className={`text-[11px] text-primary-600 underline ${value === def ? "invisible" : ""}`}
            onClick={() => onChange(def)}
            title={`Default (${def}${unit})`}
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
};

interface Props {
  value: number;
  onChange: (n: number) => void;
  dark?: boolean;
}

export const LogoSizeControl: React.FC<Props> = (p) => (
  <SizeControl label="Logo Size" min={MIN_LOGO_SIZE} max={MAX_LOGO_SIZE} step={5} def={DEFAULT_LOGO_SIZE} {...p} />
);

export const PhotoSizeControl: React.FC<Props> = (p) => (
  <SizeControl label="Photo Size" min={MIN_PHOTO_WIDTH} max={MAX_PHOTO_WIDTH} step={4} def={DEFAULT_PHOTO_WIDTH} {...p} />
);

export const WatermarkControl: React.FC<Props> = (p) => (
  <SizeControl label="Watermark Dark" min={MIN_WATERMARK} max={MAX_WATERMARK} step={1} def={DEFAULT_WATERMARK} unit="%" {...p} />
);

export const WatermarkWidthControl: React.FC<Props> = (p) => (
  <SizeControl label="Watermark ↔ Width" min={MIN_WM_WIDTH} max={MAX_WM_WIDTH} step={10} def={DEFAULT_WM_WIDTH} {...p} />
);

export const WatermarkHeightControl: React.FC<Props> = (p) => (
  <SizeControl label="Watermark ↓ Height" min={MIN_WM_HEIGHT} max={MAX_WM_HEIGHT} step={10} def={DEFAULT_WM_HEIGHT} {...p} />
);

export const LogoOffsetControl: React.FC<Props> = (p) => (
  <SizeControl label="Logo ← Left / Right →" min={MIN_LOGO_OFFSET} max={MAX_LOGO_OFFSET} step={2} def={DEFAULT_LOGO_OFFSET} {...p} />
);

export const PhotoOffsetControl: React.FC<Props> = (p) => (
  <SizeControl label="Photo ← Left / Right →" min={MIN_PHOTO_OFFSET} max={MAX_PHOTO_OFFSET} step={2} def={DEFAULT_PHOTO_OFFSET} {...p} />
);

export const NameOffsetControl: React.FC<Props> = (p) => (
  <SizeControl label="Name ← Left / Right →" min={MIN_NAME_OFFSET} max={MAX_NAME_OFFSET} step={2} def={DEFAULT_NAME_OFFSET} {...p} />
);

/** Design controls split into separate boxes: Logo | Photo | Watermark | School Name. */
export const ReportCardAppearanceControls: React.FC<{
  logoSize: number; setLogoSize: (n: number) => void;
  photoW: number; setPhotoW: (n: number) => void;
  wmPct: number; setWmPct: (n: number) => void;
  nameX: number; setNameX: (n: number) => void;
  photoX: number; setPhotoX: (n: number) => void;
  logoX?: number; setLogoX?: (n: number) => void;
  wmW?: number; setWmW?: (n: number) => void;
  wmH?: number; setWmH?: (n: number) => void;
  /** Extra rows for the School Name box (e.g. School Name Color). */
  children?: React.ReactNode;
  dark?: boolean;
}> = ({ logoSize, setLogoSize, photoW, setPhotoW, wmPct, setWmPct, nameX, setNameX, photoX, setPhotoX, logoX, setLogoX, wmW, setWmW, wmH, setWmH, children }) => (
  <>
    <ToolGroup title="🏫 Logo">
      <LogoSizeControl value={logoSize} onChange={setLogoSize} />
      {logoX !== undefined && setLogoX && <LogoOffsetControl value={logoX} onChange={setLogoX} />}
    </ToolGroup>

    <ToolGroup title="🧑‍🎓 Student Photo">
      <PhotoSizeControl value={photoW} onChange={setPhotoW} />
      <PhotoOffsetControl value={photoX} onChange={setPhotoX} />
    </ToolGroup>

    <ToolGroup title="💧 Watermark">
      <WatermarkControl value={wmPct} onChange={setWmPct} />
      {wmW !== undefined && setWmW && <WatermarkWidthControl value={wmW} onChange={setWmW} />}
      {wmH !== undefined && setWmH && <WatermarkHeightControl value={wmH} onChange={setWmH} />}
    </ToolGroup>

    <ToolGroup title="🔤 School Name">
      {children}
      <NameOffsetControl value={nameX} onChange={setNameX} />
    </ToolGroup>
  </>
);

/**
 * Watermark zone = "Academic Achievements" heading + marks table.
 * The watermark's top / height are stored as % of this zone, measured on SCREEN.
 * In print the table rows get shorter (A4 fit), the zone shrinks, and the
 * watermark shrinks with it — so it covers exactly the same rows as on screen.
 * The zone adds no margin/padding, so the report card layout does not change.
 */
export const WatermarkZone: React.FC<{
  src?: string; show: boolean; opacity: number;
  top?: number; width: number; height: number;
  children: React.ReactNode;
}> = ({ src, show, opacity, top = 98, width, height, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [zoneH, setZoneH] = useState(0);
  // true from "beforeprint" until "afterprint": the print layout (smaller rows, zoom)
  // must NEVER be measured, otherwise the watermark loses the height set on screen.
  const printingRef = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const isPrinting = () =>
      printingRef.current || (window.matchMedia ? window.matchMedia("print").matches : false);
    const measure = () => {
      if (isPrinting()) return;
      const h = el.offsetHeight;
      if (h > 0) setZoneH((prev) => (Math.abs(prev - h) > 0.5 ? h : prev));
    };
    const onBefore = () => { printingRef.current = true; };
    const onAfter = () => { printingRef.current = false; requestAnimationFrame(measure); };
    window.addEventListener("beforeprint", onBefore);
    window.addEventListener("afterprint", onAfter);
    const mq = window.matchMedia ? window.matchMedia("print") : null;
    const onMq = (e: MediaQueryListEvent) => { printingRef.current = e.matches; if (!e.matches) requestAnimationFrame(measure); };
    mq?.addEventListener?.("change", onMq);
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      window.removeEventListener("beforeprint", onBefore);
      window.removeEventListener("afterprint", onAfter);
      mq?.removeEventListener?.("change", onMq);
    };
  }, []);
  const topCss = zoneH ? `${(top / zoneH) * 100}%` : `${top}px`;
  const hCss = zoneH ? `${(height / zoneH) * 100}%` : `${height}px`;
  return (
    <div ref={ref} className="watermark-zone" style={{ position: "relative" }}>
      {src && show && (
        <img
          className="report-watermark"
          src={src}
          alt=""
          style={{ position: "absolute", top: topCss, left: "50%", transform: "translateX(-50%)", width: `${width}px`, height: hCss, maxWidth: "none", maxHeight: "none", opacity, objectFit: "fill", pointerEvents: "none", zIndex: 5 }}
        />
      )}
      {children}
    </div>
  );
};

export default LogoSizeControl;
