"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { engravingPixels, eraseStroke, photoCanvas, processDrawing, type Drawing } from "@/lib/kids/browser";
import { cropPixels, FULL_PHOTO, MAX_ERASER_POINTS, MAX_ERASER_STROKES, type Crop, type DrawingAdjustments, type EraserStroke, type PhotoPoint } from "@/lib/kids/cleanup";
import { DEFAULT_DRAWING_CONTRAST } from "@/lib/kids/shapes";

type Props = {
  source: ImageData;
  initial: DrawingAdjustments;
  initialSensitivity: number;
  onApply: (drawing: Drawing, adjustments: DrawingAdjustments, sensitivity: number) => void;
  onDraftChange: (dirty: boolean) => void;
  allowErasing?: boolean;
  disabled?: boolean;
};

const button = "festival-button-secondary";
const minimumCrop = .05;
const round = (value: number) => Math.round(value * 10000) / 10000;
const clamp = (value: number) => round(Math.max(0, Math.min(1, value)));

export default function DrawingAdjustmentEditor({ source, initial, initialSensitivity, onApply, onDraftChange, allowErasing = false, disabled }: Props) {
  const [tool, setTool] = useState<"crop" | "preview" | "erase">("crop");
  const [crop, setCrop] = useState(initial.crop);
  const [selection, setSelection] = useState<Crop | null>(null);
  const [sensitivity, setSensitivity] = useState(initialSensitivity);
  const [diameter, setDiameter] = useState(2.5);
  const [history, setHistory] = useState<EraserStroke[][]>([initial.strokes]);
  const [index, setIndex] = useState(0);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const cropStart = useRef<PhotoPoint | null>(null);
  const stroke = useRef<EraserStroke | null>(null);
  const active = useRef(true);
  const strokes = history[index];
  const cropping = tool === "crop";
  const erasing = tool === "erase";
  const pointCount = strokes.reduce((count, item) => count + item.points.length, 0);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    const view = canvas.current;
    if (!view) return;
    const cropMode = tool === "crop";
    const image = photoCanvas(source, cropMode ? FULL_PHOTO : crop, cropMode ? undefined : sensitivity);
    view.width = image.width;
    view.height = image.height;
    const ctx = view.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    if (!cropMode && strokes.length) {
      for (const item of strokes) eraseStroke(ctx, source, crop, item);
      ctx.putImageData(engravingPixels(ctx), 0, 0);
    }
  }, [source, crop, sensitivity, strokes, tool]);

  function point(event: PointerEvent<HTMLElement>, inCrop: boolean): PhotoPoint {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const x = clamp((event.clientX - left) / width);
    const y = clamp((event.clientY - top) / height);
    if (!inCrop) return { x, y };
    const area = cropPixels(crop, source.width, source.height);
    return { x: clamp((area.left + x * area.width) / source.width), y: clamp((area.top + y * area.height) / source.height) };
  }

  function rectangle(start: PhotoPoint, end: PhotoPoint): Crop {
    return { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y) };
  }

  function record(next: EraserStroke[]) {
    setHistory([...history.slice(0, index + 1), next]);
    setIndex(index + 1);
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || disabled || working) return;
    if (tool === "crop") {
      cropStart.current = point(event, false);
      setSelection(rectangle(cropStart.current, cropStart.current));
    } else if (erasing) {
      if (pointCount >= MAX_ERASER_POINTS || strokes.length >= MAX_ERASER_STROKES) {
        setError("Eraser limit reached. Undo or reset a stroke to continue.");
        return;
      }
      const item = { size: diameter / 100, points: [point(event, true)] };
      stroke.current = item;
      eraseStroke(canvas.current!.getContext("2d")!, source, crop, item);
    } else return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setError("");
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return;
    if (cropStart.current) setSelection(rectangle(cropStart.current, point(event, false)));
    if (!stroke.current || pointCount + stroke.current.points.length >= MAX_ERASER_POINTS) return;
    const last = stroke.current.points.at(-1)!;
    const next = point(event, true);
    if (Math.hypot((next.x - last.x) * source.width, (next.y - last.y) * source.height) < 1) return;
    stroke.current.points.push(next);
    eraseStroke(canvas.current!.getContext("2d")!, source, crop, { size: stroke.current.size, points: [last, next] });
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return;
    if (cropStart.current) {
      const next = rectangle(cropStart.current, point(event, false));
      cropStart.current = null;
      setSelection(null);
      if (event.type === "pointerup" && next.right - next.left >= minimumCrop && next.bottom - next.top >= minimumCrop) setCrop(next);
    }
    if (stroke.current) {
      move(event);
      record([...strokes, stroke.current]);
      stroke.current = null;
    }
  }

  async function apply() {
    setWorking(true);
    setError("");
    try {
      const drawing = await processDrawing(source, sensitivity, crop, strokes);
      if (active.current) onApply(drawing, { crop, strokes }, sensitivity);
      else URL.revokeObjectURL(drawing.url);
    } catch (failure) {
      if (active.current) setError((failure as Error).message);
    } finally {
      if (active.current) setWorking(false);
    }
  }

  const box = selection ?? crop;
  const area = cropPixels(tool === "crop" ? FULL_PHOTO : crop, source.width, source.height);
  const dirty = sensitivity !== initialSensitivity || JSON.stringify({ crop, strokes }) !== JSON.stringify(initial);
  useEffect(() => { onDraftChange(dirty); }, [dirty, onDraftChange]);

  return <fieldset className="mt-3 space-y-4" disabled={disabled || working}>
    <div className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={tool === "crop"} className={tool === "crop" ? "festival-button" : button} onClick={() => setTool("crop")}>Crop Photo</button>
      {!allowErasing && <button type="button" aria-pressed={tool === "preview"} className={tool === "preview" ? "festival-button" : button} onClick={() => setTool("preview")}>Engraving Artwork</button>}
      {allowErasing && <button type="button" aria-pressed={erasing} className={tool === "erase" ? "festival-button" : button} onClick={() => setTool("erase")}>Eraser</button>}
    </div>
    <p className="text-sm">{tool === "crop" ? "Drag a box around the part of the photo to keep, or adjust the crop edges below." :
      erasing ? "Brush over unwanted marks with your finger or mouse." : "The black marks shown here are the engraving artwork."}</p>
    <div role="group" aria-label={cropping ? "Crop area" : erasing ? "Engraving artwork eraser" : "Engraving artwork"}
      style={{ width: `min(100%, ${area.width}px, ${65 * area.width / area.height}vh)` }}
      className={`relative mx-auto overflow-hidden rounded-lg bg-white ring-1 ring-forest/30 ${erasing ? "touch-none cursor-crosshair" : cropping ? "touch-none cursor-cell" : ""}`}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      <canvas ref={canvas} className="block h-auto w-full" role="img" aria-label={tool === "crop" ? "Uploaded photo" : "Black-and-white engraving preview"}/>
      {tool === "crop" && <div aria-hidden="true" className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_100vmax_#21170566]"
        style={{ left: box.left * 100 + "%", top: box.top * 100 + "%", width: (box.right - box.left) * 100 + "%", height: (box.bottom - box.top) * 100 + "%" }}/>}
    </div>
    {tool === "crop" ? <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(["left", "top", "right", "bottom"] as const).map(edge => {
          const min = edge === "right" ? crop.left + minimumCrop : edge === "bottom" ? crop.top + minimumCrop : 0;
          const max = edge === "left" ? crop.right - minimumCrop : edge === "top" ? crop.bottom - minimumCrop : 1;
          return <label key={edge} className="text-sm capitalize">{edge} edge <span aria-hidden="true">{Math.round(crop[edge] * 100)}%</span>
            <input type="range" className="block h-10 w-full accent-forest" min={Math.ceil(min * 100)} max={Math.floor(max * 100)}
              value={Math.round(crop[edge] * 100)} onChange={event => setCrop({ ...crop, [edge]: event.target.valueAsNumber / 100 })}/>
          </label>;
        })}
      </div>
      <button type="button" className={button} onClick={() => setCrop(FULL_PHOTO)}>Reset Crop</button>
    </> : erasing && <>
      <label className="block text-sm font-bold">Eraser Size <span aria-hidden="true">{diameter}%</span>
        <input type="range" min=".5" max="12" step=".5" value={diameter} className="block h-10 w-full accent-forest" onChange={event => setDiameter(event.target.valueAsNumber)}/>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={index === 0} onClick={() => setIndex(index - 1)}>Undo</button>
        <button type="button" className={button} disabled={index === history.length - 1} onClick={() => setIndex(index + 1)}>Redo</button>
        <button type="button" className={button} disabled={!strokes.length} onClick={() => record([])}>Reset Erasing</button>
      </div>
    </>}
    <label className="block text-sm font-bold">Drawing Sensitivity <span aria-hidden="true">{sensitivity}%</span>
      <input type="range" min="0" max="100" value={sensitivity} className="block h-10 w-full accent-forest"
        onChange={event => { setSensitivity(event.target.valueAsNumber); setTool(allowErasing ? "erase" : "preview"); }}/>
    </label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="festival-button" disabled={!dirty} onClick={() => void apply()}>{working ? "Applying…" : "Apply Adjustments"}</button>
      {dirty && <button type="button" className={button} onClick={() => {
        setCrop(initial.crop); setSensitivity(initialSensitivity); setHistory([initial.strokes]); setIndex(0); setError("");
      }}>Discard Unapplied Changes</button>}
      <button type="button" className={button} onClick={() => { setCrop(FULL_PHOTO); setSensitivity(DEFAULT_DRAWING_CONTRAST); record([]); setError(""); }}>Reset All Adjustments</button>
    </div>
    {error && <p role="alert" className="text-red-800">{error}</p>}
  </fieldset>;
}
