"use client";

import Link from "next/link";
import { Camera, ImagePlus, UploadCloud } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ACCEPT_IMAGES, openDrawing, processDrawing, type Drawing } from "@/lib/kids/browser";
import { DEFAULT_DRAWING_CONTRAST, fitDesign, INLINE_UPLOAD_BYTES, MAX_PROCESSED, MAX_BACK_MESSAGE, ORNAMENT_QUANTITIES, UPLOAD_PART_BYTES, settingsOpen, SHAPES, type Design, type KidsSettings, type OrnamentQuantity, type ShapeId } from "@/lib/kids/shapes";
import { testingAssetPath } from "@/lib/testingMode";
import { FULL_PHOTO, type Crop, type DrawingAdjustments } from "@/lib/kids/cleanup";
import CropEditor from "./CropEditor";
import DrawingAdjustmentEditor from "./DrawingAdjustments";
import KidsPreview, { fitArtwork } from "./KidsPreview";

const initialDesign = (settings: KidsSettings): Design => ({
  ...fitDesign(settings.shapes[0] ?? "ball", settings.size),
  contrast: DEFAULT_DRAWING_CONTRAST, hole: settings.shapes[0] !== "none", includeName: false, includeYear: false, includeTitle: false, back: true, backOnly: true,
});
const initialAdjustments: DrawingAdjustments = { crop: FULL_PHOTO, strokes: [] };
const blank = { child: "", title: "", quantity: 1 as OrnamentQuantity };
const panel = "festival-card space-y-4 p-4 sm:p-6";
const heading = "font-display text-2xl text-forest";

function SubmissionPreviews({ drawing, design, labels }: {
  drawing: Drawing;
  design: Design;
  labels: { child: string; title: string; year: number };
}) {
  return <div className="grid gap-4 sm:grid-cols-2">
    {(["front", "back"] as const).map(side => <figure key={side} className="min-w-0 space-y-2">
      <figcaption className="text-center font-bold capitalize text-forest">{side}</figcaption>
      <KidsPreview drawing={drawing} design={design} labels={labels} side={side}/>
    </figure>)}
  </div>;
}

export default function KidsDesigner({ settings, children }: { settings: KidsSettings; children?: ReactNode }) {
  const [design, setDesign] = useState<Design>(() => initialDesign(settings));
  const [fields, setFields] = useState(blank);
  const [photo, setPhoto] = useState<{ image: ImageData; id: number } | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [draftCrop, setDraftCrop] = useState(FULL_PHOTO);
  const [adjustments, setAdjustments] = useState(initialAdjustments);
  const [adjusting, setAdjusting] = useState(false);
  const [adjustmentsPending, setAdjustmentsPending] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const [error, setError] = useState("");
  const [imageError, setImageError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const pending = useRef(false);
  const job = useRef(0);
  const submissionId = useRef("");
  const browserId = useRef("");
  const upload = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const cropTitle = useRef<HTMLHeadingElement>(null);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const successTitle = useRef<HTMLHeadingElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);

  useEffect(() => () => { job.current++; }, []);

  const drawingUrl = drawing?.url;
  useEffect(() => () => { if (drawingUrl) URL.revokeObjectURL(drawingUrl); }, [drawingUrl]);

  useEffect(() => {
    const target = success ? successTitle.current : reviewing ? reviewTitle.current : null;
    if (!target) return;
    const frame = window.requestAnimationFrame(() => {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [reviewing, success]);

  useEffect(() => {
    if (!cropOpen) return;
    const title = cropTitle.current;
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [cropOpen, photo?.id]);

  async function chooseFile(next?: File) {
    if (!next) return;
    if (next.size > settings.maxUpload) {
      setImageError(`Choose a file under ${(settings.maxUpload / 1_000_000).toFixed(2)} MB.`);
      return;
    }
    const attempt = ++job.current;
    setProcessing(true);
    setImageError("");
    try {
      const image = await openDrawing(next);
      if (job.current !== attempt) return;
      setFile(next);
      setPhoto({ image, id: attempt });
      setDraftCrop(FULL_PHOTO);
      setCropOpen(true);
      setDrawing(null);
      setAdjustments(initialAdjustments);
      setAdjusting(false);
      setAdjustmentsPending(false);
      setDesign(current => ({ ...current, contrast: DEFAULT_DRAWING_CONTRAST }));
      submissionId.current = "";
    } catch (failure) {
      if (job.current === attempt) setImageError((failure as Error).message);
    } finally {
      if (job.current === attempt) setProcessing(false);
    }
  }

  async function applyCrop(crop: Crop) {
    if (!photo || processing) return;
    const attempt = ++job.current;
    setProcessing(true);
    setImageError("");
    try {
      const processed = await processDrawing(photo.image, design.contrast, crop, adjustments.strokes);
      if (job.current !== attempt) {
        URL.revokeObjectURL(processed.url);
        return;
      }
      setDrawing(processed);
      setAdjustments({ ...adjustments, crop });
      setDesign(current => fitArtwork(processed, current));
      setCropOpen(false);
      submissionId.current = "";
    } catch (failure) {
      if (job.current === attempt) setImageError((failure as Error).message);
    } finally {
      if (job.current === attempt) setProcessing(false);
    }
  }

  function remove() {
    job.current++;
    setProcessing(false); setPhoto(null); setCropOpen(false); setAdjustments(initialAdjustments); setAdjusting(false); setAdjustmentsPending(false); setFile(null); setDrawing(null); setImageError("");
    submissionId.current = "";
  }

  function chooseShape(shape: ShapeId) {
    const next = { ...design, ...fitDesign(shape, settings.size), hole: shape !== "none" && design.hole };
    setDesign(drawing ? fitArtwork(drawing, next) : next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !drawing || processing || cropOpen || adjustmentsPending || pending.current) return;
    if (!reviewing) { setError(""); setReviewing(true); return; }
    if (drawing.png.size > MAX_PROCESSED) { setError("The processed drawing is too large. Try a simpler photo of the drawing."); return; }
    pending.current = true;
    setSubmitting(true); setError("");
    submissionId.current ||= crypto.randomUUID();
    const body = new FormData();
    Object.entries(fields).forEach(([key, value]) => body.set(key, String(value)));
    if (!browserId.current) {
      try {
        const key = "dipsgiving-kids-browser";
        browserId.current = localStorage.getItem(key) || crypto.randomUUID();
        localStorage.setItem(key, browserId.current);
      } catch {
        browserId.current ||= crypto.randomUUID();
      }
    }
    body.set("id", submissionId.current);
    body.set("browserId", browserId.current);
    body.set("design", JSON.stringify(design));
    body.set("adjustments", JSON.stringify(adjustments));

    body.set("processed", drawing.png, "drawing.png");
    try {
      const endpoint = testingAssetPath("/api/kids");
      const send = async (url: string, payload: FormData) => {
        const response = await fetch(url, { method: "POST", body: payload });
        if (response.status === 413) throw new Error("The upload was too large. Choose a smaller photo.");
        if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("The drawing could not be submitted. Please try again.");
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "The drawing could not be submitted.");
      };
      if (file.size <= INLINE_UPLOAD_BYTES) body.set("original", file);
      else {
        body.set("originalSize", String(file.size));
        for (let offset = 0; offset < file.size; offset += UPLOAD_PART_BYTES) {
          const part = new FormData();
          part.set("id", submissionId.current);
          part.set("browserId", browserId.current);
          part.set("originalSize", String(file.size));
          part.set("part", String(offset / UPLOAD_PART_BYTES));
          part.set("chunk", file.slice(offset, offset + UPLOAD_PART_BYTES));
          await send(endpoint + "?upload=part", part);
        }
      }
      await send(endpoint, body);
      setSuccess(true);
    } catch (failure) { setError((failure as Error).message); }
    finally { setSubmitting(false); pending.current = false; }
  }

  const labels = { ...fields, year: settings.year };
  const canReview = Boolean(drawing && !processing && !cropOpen && !adjustmentsPending);
  const needsSensitivity = cropOpen && !drawing && Boolean(imageError);
  return <main className="festival-page">
    <div className="festival-container">
      <header className="festival-page-heading">
        <h1 className="text-forest">{settings.heading}</h1>
        <p className="mt-3 font-display text-xl text-burnt-orange">{settings.subtitle}</p>
        <p className="mx-auto mt-3 max-w-xl leading-relaxed">{settings.description}</p>
      </header>
      {success ? <section role="status" className={panel + " mx-auto max-w-2xl text-center"}>
        <h2 ref={successTitle} tabIndex={-1} className={heading}>Your masterpiece has been submitted!</h2>
        <p>We&apos;ll turn your drawing into a wooden creation that you can color and decorate at Dipsgiving.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" className="festival-button" onClick={() => {
            remove(); setSuccess(false); setReviewing(false); setDesign(initialDesign(settings)); setFields(blank);
          }}>Submit Another Drawing</button>
          <Link className="festival-button-secondary" href="/">Return to Home</Link>
          <Link className="festival-button-secondary" href="/register">RSVP</Link>
        </div>
        <p><strong>Quantity requested</strong> {fields.quantity}</p>
        {drawing && <SubmissionPreviews drawing={drawing} design={design} labels={labels}/>}
      </section> : !settingsOpen(settings) ? <p className={panel + " mx-auto max-w-xl text-center"}>{settings.closed}</p> :
        <form className="mx-auto grid max-w-5xl gap-5" onSubmit={submit}>
          <div hidden={reviewing} className="space-y-5">
            <section className={panel}>
              <h2 className={heading}>1. Upload a drawing</h2>
              <aside className="space-y-3 rounded-xl bg-cream/60 p-4">
                <h3 className="font-display text-lg text-forest">Let&apos;s Make an Ornament!</h3>
                <p>Help us turn your child&apos;s artwork into a wooden Christmas ornament they can color at Dipsgiving!</p>
                <div>
                  <p className="font-bold">For the best results:</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm sm:grid sm:grid-cols-2 sm:gap-x-6">
                    <li>Use plain white, unlined paper.</li>
                    <li>Draw with a black marker or dark pen.</li>
                    <li>Keep the drawing in the center of the page.</li>
                    <li>Leave plenty of white space around the drawing.</li>
                    <li>Take a picture directly above the artwork.</li>
                    <li>Avoid shadows, paper edges and background objects.</li>
                  </ul>
                </div>
                <p>Don&apos;t worry about making it perfect. We&apos;ll remove any extra lines before engraving. We love seeing your child&apos;s creativity!</p>
              </aside>
              <div className={`space-y-3 rounded-xl border-2 border-dashed p-4 text-center sm:p-6 ${dragOver ? "border-burnt-orange bg-gold/20" : "border-forest/25 bg-cream/50"}`}
                onDragOver={event => { event.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={event => { event.preventDefault(); setDragOver(false); void chooseFile(event.dataTransfer.files[0]); }}>
                <UploadCloud aria-hidden="true" className="mx-auto text-forest" size={30}/>
                <p>{file ? file.name : "Drop a drawing here or take a photo in good light."}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" className="festival-button gap-2" onClick={() => upload.current?.click()}><ImagePlus size={17}/>{file ? "Replace Drawing" : "Choose Image"}</button>
                  <button type="button" className="festival-button-secondary gap-2" onClick={() => camera.current?.click()}><Camera size={17}/>Take Photo</button>
                  {file && <button type="button" className="festival-button-secondary" onClick={remove}>Remove</button>}
                </div>
                <p className="text-sm">JPG, PNG, WebP or compatible HEIC · Up to {(settings.maxUpload / 1_000_000).toFixed(2)} MB</p>
                <input hidden type="file" ref={upload} accept={ACCEPT_IMAGES} onChange={event => { void chooseFile(event.target.files?.[0]); event.target.value = ""; }}/>
                <input hidden type="file" ref={camera} accept="image/*" capture="environment" onChange={event => { void chooseFile(event.target.files?.[0]); event.target.value = ""; }}/>
              </div>
              {processing && <p role="status">Preparing your drawing…</p>}
              {photo && cropOpen && <section aria-labelledby="kids-crop-title" className="space-y-4 rounded-xl border border-forest/20 p-3 sm:p-5">
                <h3 ref={cropTitle} id="kids-crop-title" tabIndex={-1} className="scroll-mt-24 font-display text-xl text-forest">Crop your photo</h3>
                <p className="text-sm">Drag the edges or corners to crop. Drag inside the box to move it.</p>
                <CropEditor source={photo.image} crop={draftCrop} onChange={setDraftCrop} disabled={processing}/>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="festival-button" disabled={processing} onClick={() => void applyCrop(draftCrop)}>Apply Crop</button>
                  <button type="button" className="festival-button-secondary" disabled={processing} onClick={() => {
                    if (drawing) { setCropOpen(false); setImageError(""); }
                    else void applyCrop(FULL_PHOTO);
                  }}>Skip</button>
                  <button type="button" className="festival-button-secondary" disabled={processing} onClick={() => setDraftCrop(FULL_PHOTO)}>Reset</button>
                </div>
              </section>}
              {imageError && <p role="alert" className="text-red-800">{imageError}</p>}
              {photo && !cropOpen && <button type="button" className="festival-button-secondary" disabled={processing} onClick={() => {
                setDraftCrop(adjustments.crop); setImageError(""); setCropOpen(true);
              }}>Edit Crop</button>}
              {photo && <details key={photo.id} hidden={cropOpen && !needsSensitivity} className="rounded-xl border border-forest/20 p-3" onToggle={event => {
                if (event.currentTarget.open) setAdjusting(true);
              }}>
                <summary className="min-h-8 cursor-pointer font-bold text-forest">Adjust Drawing</summary>
                {adjusting && <DrawingAdjustmentEditor source={photo.image} initial={needsSensitivity ? { ...adjustments, crop: draftCrop } : adjustments} initialSensitivity={design.contrast} disabled={processing} onDraftChange={setAdjustmentsPending}
                  onApply={(next, changes, sensitivity) => {
                    setDrawing(next); setAdjustments(changes); setImageError(""); setCropOpen(false);
                    setDesign(current => fitArtwork(next, { ...current, contrast: sensitivity }));
                    submissionId.current = "";
                  }}/>}
              </details>}
            </section>
            {drawing && <div className="grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
              <section className={panel}>
                <h2 className={heading}>2. Pick a shape</h2>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {settings.shapes.map(key => <button type="button" key={key} aria-pressed={design.shape === key}
                    onClick={() => chooseShape(key)} className={`min-h-22 rounded-xl border px-2 py-2 text-sm font-bold ${design.shape === key ? "border-forest bg-gold/30 ring-1 ring-forest" : "border-forest/20 hover:bg-cream"}`}>
                    <svg viewBox="0 0 100 100" className="mx-auto mb-1 size-9 text-forest" aria-hidden="true">
                      {SHAPES[key].path ? <path d={SHAPES[key].path} fill="currentColor"/> :
                        <image href={drawing.url} x="5" y="5" width="90" height="90"/>}
                    </svg>
                    {SHAPES[key].label}
                  </button>)}
                </div>
              </section>
              <section className={panel}>
                <h2 className={heading}>3. Make it yours</h2>
                {design.shape === "none" && <p className="text-sm">The cut follows your drawing’s shape. Separate marks may need a manual cut path.</p>}
                <KidsPreview drawing={drawing} design={design} labels={labels} onChange={setDesign}/>
                <p className="text-sm">Drag the artwork to move it. On a keyboard, focus the preview and use the arrow keys.</p>
                <div className="grid grid-cols-2 gap-3">
                  <label>Size <output>{Math.round(design.scale)}%</output><input className="block h-10 w-full accent-forest" type="range" min="5" max="160" value={design.scale} onChange={e => setDesign({ ...design, scale: Number(e.target.value) })}/></label>
                  <label>Rotation <output>{design.rotation}°</output><input className="block h-10 w-full accent-forest" type="range" min="-180" max="180" value={design.rotation} onChange={e => setDesign({ ...design, rotation: Number(e.target.value) })}/></label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="festival-button-secondary" onClick={() => {
                    const { x, y } = fitDesign(design.shape, design.size);
                    setDesign({ ...design, x, y });
                  }}>Center</button>
                  <button type="button" className="festival-button-secondary" onClick={() => setDesign(fitArtwork(drawing, design))}>Auto Fit</button>
                  <button type="button" className="festival-button-secondary" onClick={() => setDesign({ ...design, ...fitDesign(design.shape, settings.size) })}>Reset Position</button>
                </div>
                <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={design.hole} disabled={design.shape === "none"} onChange={event => setDesign({ ...design, hole: event.target.checked })}/> Add an ornament hole</label>
              </section>
            </div>}
            {drawing && <section className={panel}>
              <h2 className={heading}>4. Submit your creation</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1 font-bold">Child’s Name<input className="festival-input font-normal" required maxLength={60}
                  value={fields.child} onChange={event => setFields({ ...fields, child: event.target.value })}/></label>
                <label className="grid gap-1 font-bold">Artwork Title (optional)<input className="festival-input font-normal" maxLength={100}
                  value={fields.title} onChange={event => setFields({ ...fields, title: event.target.value })}/></label>
                <label className="grid gap-1 font-bold">Quantity
                  <select className="festival-input font-normal" value={fields.quantity}
                    onChange={event => setFields({ ...fields, quantity: Number(event.target.value) as OrnamentQuantity })}>
                    {ORNAMENT_QUANTITIES.map(quantity => <option key={quantity} value={quantity}>{quantity}</option>)}
                  </select>
                </label>
              </div>
              <fieldset className="grid gap-2 rounded-xl bg-cream/50 p-3 sm:grid-cols-2">
                <legend className="px-1 font-bold">Optional back engraving</legend>
                {([
                  ["includeName", "Engrave the child’s name"], ["includeTitle", "Engrave the artwork title"],
                  ["includeYear", `Engrave Dipsgiving ${settings.year}`], ["includeChristmas", "Christmas 2026"],
                ] as const).map(([key, label]) =>
                  <label key={key} className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={Boolean(design[key])} onChange={event => setDesign({ ...design, [key]: event.target.checked })}/>{label}</label>)}
                <label className="grid gap-1 font-bold sm:col-span-2">Custom back message (optional)
                  <input className="festival-input font-normal" maxLength={MAX_BACK_MESSAGE} value={design.backMessage ?? ""}
                    onChange={event => setDesign({ ...design, backMessage: event.target.value })}/>
                </label>
              </fieldset>
              {adjustmentsPending && <p role="status" className="text-sm">Apply or discard your changes under Adjust Drawing before reviewing your creation.</p>}
              <button ref={reviewButton} type="submit" disabled={!canReview} className="festival-button">Review My Creation</button>
            </section>}
          </div>
          {reviewing && drawing && <section className={panel + " mx-auto w-full max-w-3xl"}>
            <h2 ref={reviewTitle} tabIndex={-1} className={heading}>Final preview</h2>
            <p>{fields.title || `${fields.child}’s drawing`} · {SHAPES[design.shape].label}</p>
            <p><strong>Quantity</strong> {fields.quantity}</p>
            <SubmissionPreviews drawing={drawing} design={design} labels={labels}/>
            {error && <p role="alert" className="text-red-800">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="button" className="festival-button-secondary" disabled={submitting} onClick={() => {
                setReviewing(false);
                window.requestAnimationFrame(() => reviewButton.current?.focus());
              }}>Back to Editing</button>
              <button type="submit" className="festival-button" disabled={submitting}>{submitting ? "Submitting…" : "Submit Creation"}</button>
            </div>
          </section>}
        </form>}
      {children}
    </div>
  </main>;
}
