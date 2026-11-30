"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { engravingPixels, eraseStroke, photoCanvas, processDrawing, type Drawing } from "@/lib/kids/browser";
import { cropPixels, FULL_PHOTO, MAX_ERASER_POINTS, MAX_ERASER_STROKES, type DrawingAdjustments, type EraserStroke, type PhotoPoint } from "@/lib/kids/cleanup";
import CropEditor from "./CropEditor";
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
const round = (value: number) => Math.round(value * 10000) / 10000;
const clamp = (value: number) => round(Math.max(0, Math.min(1, value)));

export default function DrawingAdjustmentEditor({ source, initial, initialSensitivity, onApply, onDraftChange, allowErasing = false, disabled }: Props) {
  const [tool, setTool] = useState<"crop" | "preview" | "erase">(allowErasing ? "crop" : "preview");
  const [draftCrop, setCrop] = useState(initial.crop);
  const crop = allowErasing ? draftCrop : initial.crop;
  const [draftReducePaperMarks, setReducePaperMarks] = useState(Boolean(initial.reducePaperMarks));
  const reducePaperMarks = allowErasing ? draftReducePaperMarks : Boolean(initial.reducePaperMarks);
  const [sensitivity, setSensitivity] = useState(initialSensitivity);
  const [diameter, setDiameter] = useState(2.5);
  const [history, setHistory] = useState<EraserStroke[][]>([initial.strokes]);
  const [index, setIndex] = useState(0);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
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
    const image = photoCanvas(source, crop, sensitivity, reducePaperMarks);
    view.width = image.width;
    view.height = image.height;
    const ctx = view.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    if (strokes.length) {
      for (const item of strokes) eraseStroke(ctx, source, crop, item);
      ctx.putImageData(engravingPixels(ctx), 0, 0);
    }
  }, [source, crop, sensitivity, reducePaperMarks, strokes, tool]);

  function point(event: PointerEvent<HTMLElement>): PhotoPoint {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const x = clamp((event.clientX - left) / width);
    const y = clamp((event.clientY - top) / height);
    const area = cropPixels(crop, source.width, source.height);
    return { x: clamp((area.left + x * area.width) / source.width), y: clamp((area.top + y * area.height) / source.height) };
  }

  function record(next: EraserStroke[]) {
    setHistory([...history.slice(0, index + 1), next]);
    setIndex(index + 1);
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!erasing || event.button !== 0 || !event.isPrimary || disabled || working) return;
    if (pointCount >= MAX_ERASER_POINTS || strokes.length >= MAX_ERASER_STROKES) {
      setError("Eraser limit reached. Undo or reset a stroke to continue.");
      return;
    }
    const item = { size: diameter / 100, points: [point(event)] };
    stroke.current = item;
    eraseStroke(canvas.current!.getContext("2d")!, source, crop, item);
    event.currentTarget.setPointerCapture(event.pointerId);
    setError("");
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return;
    if (!stroke.current || pointCount + stroke.current.points.length >= MAX_ERASER_POINTS) return;
    const last = stroke.current.points.at(-1)!;
    const next = point(event);
    if (Math.hypot((next.x - last.x) * source.width, (next.y - last.y) * source.height) < 1) return;
    stroke.current.points.push(next);
    eraseStroke(canvas.current!.getContext("2d")!, source, crop, { size: stroke.current.size, points: [last, next] });
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return;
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
      const drawing = await processDrawing(source, sensitivity, crop, strokes, reducePaperMarks);
      if (active.current) onApply(drawing, recipe, sensitivity);
      else URL.revokeObjectURL(drawing.url);
    } catch (failure) {
      if (active.current) setError((failure as Error).message);
    } finally {
      if (active.current) setWorking(false);
    }
  }

  const area = cropPixels(crop, source.width, source.height);
  const recipe: DrawingAdjustments = { crop, strokes, ...(reducePaperMarks ? { reducePaperMarks: true } : {}) };
  const dirty = sensitivity !== initialSensitivity || JSON.stringify(recipe) !== JSON.stringify(initial);
  useEffect(() => { onDraftChange(dirty); }, [dirty, onDraftChange]);

  return <fieldset className="mt-3 space-y-4" disabled={disabled || working}>
    {allowErasing && <div className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={cropping} className={cropping ? "festival-button" : button} onClick={() => setTool("crop")}>Crop Photo</button>
      <button type="button" aria-pressed={erasing} className={erasing ? "festival-button" : button} onClick={() => setTool("erase")}>Eraser</button>
    </div>}
    <p className="text-sm">{cropping ? "Drag the edges or corners to crop. Drag inside the box to move it." :
      erasing ? "Brush over unwanted marks with your finger or mouse." : "The black marks shown here are the engraving artwork."}</p>
    {cropping ? <>
      <CropEditor source={source} crop={crop} onChange={setCrop} disabled={disabled || working}/>
      <button type="button" className={button} onClick={() => setCrop(FULL_PHOTO)}>Reset Crop</button>
    </> : <div role="group" aria-label={erasing ? "Engraving artwork eraser" : "Engraving artwork"}
      style={{ width: `min(100%, ${area.width}px, ${65 * area.width / area.height}vh)` }}
      className={`relative mx-auto overflow-hidden rounded-lg bg-white ring-1 ring-forest/30 ${erasing ? "touch-none cursor-crosshair" : ""}`}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      <canvas ref={canvas} className="block h-auto w-full" role="img" aria-label="Black-and-white engraving preview"/>
    </div>}
    {erasing && <>
      <label className="block text-sm font-bold">Eraser Size <span aria-hidden="true">{diameter}%</span>
        <input type="range" min=".5" max="12" step=".5" value={diameter} className="block h-10 w-full accent-forest" onChange={event => setDiameter(event.target.valueAsNumber)}/>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={index === 0} onClick={() => setIndex(index - 1)}>Undo</button>
        <button type="button" className={button} disabled={index === history.length - 1} onClick={() => setIndex(index + 1)}>Redo</button>
        <button type="button" className={button} disabled={!strokes.length} onClick={() => record([])}>Reset Erasing</button>
      </div>
    </>}
    {allowErasing && <label className="flex min-h-10 items-center gap-2 text-sm font-bold">
      <input type="checkbox" checked={reducePaperMarks} onChange={event => {
        setReducePaperMarks(event.target.checked); setTool(allowErasing ? "erase" : "preview");
      }}/> Reduce paper marks
    </label>}
    <label className="block text-sm font-bold">Drawing Sensitivity <span aria-hidden="true">{sensitivity}%</span>
      <input type="range" min="0" max="100" value={sensitivity} className="block h-10 w-full accent-forest"
        onChange={event => { setSensitivity(event.target.valueAsNumber); setTool(allowErasing ? "erase" : "preview"); }}/>
    </label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="festival-button" disabled={!dirty} onClick={() => void apply()}>{working ? "Applying…" : "Apply Adjustments"}</button>
      {dirty && <button type="button" className={button} onClick={() => {
        setCrop(initial.crop); setSensitivity(initialSensitivity); setReducePaperMarks(Boolean(initial.reducePaperMarks)); setHistory([initial.strokes]); setIndex(0); setError("");
      }}>Discard Unapplied Changes</button>}
      <button type="button" className={button} onClick={() => { setCrop(FULL_PHOTO); setSensitivity(DEFAULT_DRAWING_CONTRAST); setReducePaperMarks(false); record([]); setError(""); }}>Reset All Adjustments</button>
    </div>
    {error && <p role="alert" className="text-red-800">{error}</p>}
  </fieldset>;
}
