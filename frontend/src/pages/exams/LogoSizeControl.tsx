import React, { useEffect, useState } from "react";

/**
 * Shared school-logo size setting for every report card page
 * (single, bulk, consolidated, consolidated bulk). Saved in localStorage so the
 * same size is used everywhere — on screen AND in print.
 */
const STORAGE_KEY = "reportCardLogoSize";
export const DEFAULT_LOGO_SIZE = 100;
export const MIN_LOGO_SIZE = 50;
export const MAX_LOGO_SIZE = 160;
const STEP = 5;

const clamp = (n: number) => Math.min(MAX_LOGO_SIZE, Math.max(MIN_LOGO_SIZE, Math.round(n)));

export function useLogoSize() {
  const [size, setSize] = useState<number>(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    return saved ? clamp(saved) : DEFAULT_LOGO_SIZE;
  });
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, String(size));
  }, [size]);
  const update = (n: number) => setSize(clamp(n));
  return [size, update] as const;
}

interface Props {
  value: number;
  onChange: (n: number) => void;
  dark?: boolean;
}

export const LogoSizeControl: React.FC<Props> = ({ value, onChange, dark }) => {
  const btn = "w-7 h-7 flex items-center justify-center rounded border border-gray-300 bg-white text-gray-700 text-base font-bold hover:bg-gray-100 disabled:opacity-40";
  return (
    <div className={`flex items-center gap-2 text-sm font-medium print:hidden ${dark ? "text-white" : "text-gray-700"}`}>
      <span>Logo Size:</span>
      <button type="button" className={btn} onClick={() => onChange(value - STEP)} disabled={value <= MIN_LOGO_SIZE} title="Logo chhota karo">−</button>
      <input
        type="range"
        min={MIN_LOGO_SIZE}
        max={MAX_LOGO_SIZE}
        step={STEP}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-24 cursor-pointer"
        title="Logo size"
      />
      <button type="button" className={btn} onClick={() => onChange(value + STEP)} disabled={value >= MAX_LOGO_SIZE} title="Logo bada karo">+</button>
      <span className="w-12 tabular-nums">{value}px</span>
      {value !== DEFAULT_LOGO_SIZE && (
        <button type="button" className="text-xs underline opacity-80 hover:opacity-100" onClick={() => onChange(DEFAULT_LOGO_SIZE)} title="Default (100px)">
          Reset
        </button>
      )}
    </div>
  );
};

export default LogoSizeControl;
