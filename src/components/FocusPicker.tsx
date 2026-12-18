"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { SubmitButton } from "./FormBits";

/**
 * Chooses which part of a project's main picture stays in view where a slot
 * crops it. Tap the picture, or use the two sliders with a keyboard.
 */
export function FocusPicker({
  action,
  src,
  focusX,
  focusY,
}: {
  action: (formData: FormData) => Promise<void>;
  /** The whole picture, not the thumbnail */
  src: string;
  focusX: number | null;
  focusY: number | null;
}) {
  const F = useI18n().t.projectForm;
  // The same defaults as <Cover>.
  const [x, setX] = useState(focusX ?? 50);
  const [y, setY] = useState(focusY ?? 30);
  const objectPosition = `${x}% ${y}%`;

  function pick(e: React.MouseEvent<HTMLButtonElement>) {
    if (e.detail === 0) return; // not a pointer click, so there is no point to read
    const box = e.currentTarget.getBoundingClientRect();
    const percent = (n: number) => Math.round(Math.min(100, Math.max(0, n * 100)));
    setX(percent((e.clientX - box.left) / box.width));
    setY(percent((e.clientY - box.top) / box.height));
  }

  const sliders = [
    { name: "focusX", label: F.focusX, value: x, set: setX },
    { name: "focusY", label: F.focusY, value: y, set: setY },
  ];

  return (
    <form action={action} className="mt-3">
      <fieldset className="min-w-0 space-y-3">
        <legend className="label">{F.focus}</legend>
        <div className="text-center">
          {/* Pointer shortcut only: keyboard users have the sliders. The button is exactly as big as the picture. */}
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={pick} className="relative inline-block max-w-full cursor-crosshair align-top">
            <img src={src} alt="" className="block max-h-80 max-w-full object-contain" data-testid="focus-picture" />
            <span
              className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-600/60 ring-1 ring-black"
              style={{ left: `${x}%`, top: `${y}%` }}
            />
          </button>
        </div>
        {sliders.map((s) => (
          <label key={s.name} className="block">
            <span className="label mb-0">{s.label}</span>
            <input
              type="range"
              name={s.name}
              min={0}
              max={100}
              value={s.value}
              onChange={(e) => s.set(Number(e.target.value))}
              className="block h-11 w-full accent-brand-600"
            />
          </label>
        ))}
        <div className="flex items-start justify-center gap-3" aria-hidden="true">
          {["aspect-[4/5]", "aspect-square"].map((shape) => (
            <img key={shape} src={src} alt="" className={`w-20 rounded-lg object-cover ${shape}`} style={{ objectPosition }} />
          ))}
        </div>
        <SubmitButton className="btn-secondary w-full">{F.focusSave}</SubmitButton>
      </fieldset>
    </form>
  );
}
