"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { CROP_HANDLES, MIN_CROP_SIZE, moveCrop, resizeCrop, type Crop, type CropHandle, type PhotoPoint } from "@/lib/kids/cleanup";

type Props = {
  source: ImageData;
  crop: Crop;
  onChange: (crop: Crop) => void;
  disabled?: boolean;
};

const cursors: Record<CropHandle, string> = {
  "top-left": "cursor-nwse-resize", top: "cursor-ns-resize", "top-right": "cursor-nesw-resize",
  right: "cursor-ew-resize", "bottom-right": "cursor-nwse-resize", bottom: "cursor-ns-resize",
  "bottom-left": "cursor-nesw-resize", left: "cursor-ew-resize",
};
const percent = (value: number) => value * 100 + "%";
const directions: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export default function CropEditor({ source, crop, onChange, disabled }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [selection, setSelection] = useState<Crop | null>(null);
  const gesture = useRef<{ pointer: number; target: "new" | "move" | CropHandle; start: PhotoPoint; crop: Crop } | null>(null);
  const box = selection ?? crop;

  useEffect(() => {
    canvas.current?.getContext("2d")?.putImageData(source, 0, 0);
  }, [source]);

  function point(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  }

  function getCrop(position: PhotoPoint, current: NonNullable<typeof gesture.current>) {
    const { start, target } = current;
    const dx = position.x - start.x, dy = position.y - start.y;
    if (target === "move") return moveCrop(current.crop, dx, dy);
    if (target !== "new") return resizeCrop(current.crop, target, dx, dy);
    const x = Math.max(0, Math.min(1, position.x));
    const y = Math.max(0, Math.min(1, position.y));
    return { left: Math.min(start.x, x), top: Math.min(start.y, y), right: Math.max(start.x, x), bottom: Math.max(start.y, y) };
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (disabled || event.button !== 0 || !event.isPrimary || gesture.current) return;
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-crop-target]")?.dataset.cropTarget : undefined;
    gesture.current = { pointer: event.pointerId, start: point(event), target: (target ?? "new") as "new" | "move" | CropHandle, crop };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    gesture.current = null;
    setSelection(null);
    if (event.type !== "pointerup") return;
    const next = getCrop(point(event), current);
    if (next.right - next.left >= MIN_CROP_SIZE - 1e-8 && next.bottom - next.top >= MIN_CROP_SIZE - 1e-8) onChange(next);
  }

  return <div className="px-5">
    <div role="group" aria-label="Crop area"
      style={{ width: `min(100%, ${source.width}px, ${52 * source.width / source.height}svh)` }}
      className="relative mx-auto touch-none select-none"
      onPointerDown={start}
      onPointerMove={event => {
        if (gesture.current?.pointer === event.pointerId) setSelection(getCrop(point(event), gesture.current));
      }}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      <div className="relative overflow-hidden rounded-lg bg-white ring-1 ring-forest/30">
        <canvas ref={canvas} className="block h-auto w-full" width={source.width} height={source.height} role="img" aria-label="Original uploaded photo"/>
        <div aria-hidden="true" data-crop-target="move" className="absolute cursor-move border-2 border-white shadow-[0_0_0_100vmax_#211705a6]"
          style={{ left: percent(box.left), top: percent(box.top), width: percent(box.right - box.left), height: percent(box.bottom - box.top) }}/>
      </div>
      {CROP_HANDLES.map(handle => {
        const x = handle.includes("left") ? box.left : handle.includes("right") ? box.right : (box.left + box.right) / 2;
        const y = handle.includes("top") ? box.top : handle.includes("bottom") ? box.bottom : (box.top + box.bottom) / 2;
        const corner = handle.includes("-");
        const horizontal = handle === "top" || handle === "bottom";
        return <button key={handle} type="button" data-crop-target={handle} disabled={disabled} aria-label={`Resize crop ${handle.replace("-", " ")}`}
          className={`absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-[-6px] focus-visible:outline-forest ${cursors[handle]}`}
          style={{ left: percent(x), top: percent(y) }}
          onKeyDown={event => {
            const direction = directions[event.key];
            if (!direction) return;
            event.preventDefault();
            const step = event.shiftKey ? .05 : .01;
            onChange(resizeCrop(crop, handle, step * direction[0], step * direction[1]));
          }}>
          <span aria-hidden="true" className={`pointer-events-none rounded-full border border-forest bg-white shadow ${corner ? "size-3.5" : horizontal ? "h-2 w-6" : "h-6 w-2"}`}/>
        </button>;
      })}
    </div>
  </div>;
}
