"use client";

import { useId, useMemo, useRef, type PointerEvent } from "react";
import { checkPlacement, fitDesign, outlineFor, precision, type Design } from "@/lib/kids/shapes";
import { type Drawing } from "@/lib/kids/browser";
import { labelPositions, personalization } from "@/lib/kids/svg";

export function drawingPlacement(drawing: Drawing, design: Design) {
  const { width, height, ink } = drawing;
  const path = outlineFor(ink, design, width, height);
  const context = document.createElement("canvas").getContext("2d")!;
  const boundary = new Path2D(path);
  return { path, ...checkPlacement(ink, design, width, height, path, (x, y) => context.isPointInPath(boundary, x, y)) };
}

export function fitArtwork(drawing: Drawing, design: Design) {
  const result = { ...design, ...fitDesign(design.shape, design.size) };
  if (result.shape === "none") return result;
  while (result.scale > 6 && drawingPlacement(drawing, result).review.some(message =>
    message.startsWith("Some artwork") || message.startsWith("The ornament hole") && design.shape !== "custom" && design.shape !== "none")) {
    result.scale--;
  }
  return result;
}

type Props = {
  drawing: Drawing;
  design: Design;
  labels: { child: string; title: string; year: number };
  side?: "front" | "back";
  onChange?: (design: Design) => void;
};

export default function KidsPreview({ drawing, design, labels, side = "front", onChange }: Props) {
  const id = useId();
  const drag = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
  const { path, review, holeFits, hx, hy, radius } = useMemo(() => drawingPlacement(drawing, design), [drawing, design]);
  const factor = design.scale / Math.max(drawing.width, drawing.height);
  const w = drawing.width * factor;
  const h = drawing.height * factor;
  const changePosition = (x: number, y: number) => onChange?.({ ...design,
    x: precision(Math.min(125, Math.max(-25, x))), y: precision(Math.min(125, Math.max(-25, y))) });

  function move(event: PointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const current = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    changePosition(drag.current.originX + current.x - drag.current.x, drag.current.originY + current.y - drag.current.y);
  }

  return <div>
    <svg viewBox="0 0 100 100" role={onChange ? "group" : "img"}
      aria-label={onChange ? "Artwork preview. Drag the drawing or use arrow keys to move it." : side === "front" ? "Front ornament preview" : "Back ornament preview"}
      tabIndex={onChange ? 0 : undefined}
      className={`mx-auto block aspect-square w-full max-w-md rounded-2xl border border-forest/15 p-1 shadow-inner bg-[#fff8eb] ${onChange ? "touch-none cursor-grab active:cursor-grabbing" : ""}`}
      onPointerDown={event => {
        if (!onChange || event.button !== 0) return;
        const matrix = event.currentTarget.getScreenCTM();
        if (!matrix) return;
        const origin = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: origin.x, y: origin.y, originX: design.x, originY: design.y };
      }}
      onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={event => {
        const offsets: Record<string, number[]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const offset = offsets[event.key];
        if (!onChange || !offset) return;
        event.preventDefault();
        changePosition(design.x + offset[0], design.y + offset[1]);
      }}>
      <defs>
        <clipPath id={id + "-shape"}><path d={path}/></clipPath>
        <linearGradient id={id + "-wood"} x2=".8" y2="1"><stop stopColor="#f9e9c8"/><stop offset=".55" stopColor="#edc895"/><stop offset="1" stopColor="#dca878"/></linearGradient>
        <pattern id={id + "-grain"} width="100" height="13" patternUnits="userSpaceOnUse">
          <path d="M-5 3C30 8 57 -1 106 4M-5 9C25 14 67 4 106 10" stroke="#885630" strokeOpacity=".15" strokeWidth=".35" fill="none"/>
        </pattern>
      </defs>
      {path && <>
        <path d={path} fill={`url(#${id}-wood)`} stroke="#965927" strokeWidth=".65"/>
        <path d={path} fill={`url(#${id}-grain)`}/>
      </>}
      {side === "front" && <g clipPath={path ? `url(#${id}-shape)` : undefined}>
        <image href={drawing.url} x={-w / 2} y={-h / 2} width={w} height={h}
          transform={`translate(${design.x} ${design.y}) rotate(${design.rotation})`} opacity=".84"/>
      </g>}
      {labelPositions(personalization(design, labels, side), side).map(({ line, x, y, fontSize }, index) =>
        <text key={index} x={x} y={y} className="font-display" textAnchor="middle" fontSize={fontSize} fill="#452c21">{line}</text>)}
      {design.hole && holeFits && <circle cx={hx} cy={hy} r={radius} fill="#fff8eb" stroke="#965927" strokeWidth=".65"/>}
    </svg>
    {onChange && side === "front" && personalization(design, labels, "back").length > 0 && <p className="mt-2 text-center text-sm">Back engraving: {personalization(design, labels, "back").join(" · ")}</p>}
    {side === "front" && review.length > 0 && <ul aria-live="polite" className="mt-3 space-y-1 rounded-xl bg-gold/20 p-3 text-sm text-espresso">
      {review.map(message => <li key={message}>{message}</li>)}
    </ul>}
  </div>;
}
