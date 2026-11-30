"use client";

import Link from "next/link";
import { Camera, ImagePlus, UploadCloud } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ACCEPT_IMAGES, openDrawing, processDrawing, type Drawing } from "@/lib/kids/browser";
import { fitDesign, MAX_PROCESSED, settingsOpen, SHAPES, type Design, type KidsSettings, type ShapeId } from "@/lib/kids/shapes";
import { testingAssetPath } from "@/lib/testingMode";
import KidsPreview, { fitArtwork } from "./KidsPreview";

const initialDesign = (settings: KidsSettings): Design => ({
  ...fitDesign(settings.shapes[0] ?? "ball", settings.size),
  contrast: 55, woodPreview: true, hole: settings.shapes[0] !== "none", includeName: false, includeYear: false, includeTitle: false, back: false,
});
const blank = { parent: "", phone: "", child: "", title: "", notes: "", permission: false };
const panel = "festival-card space-y-4 p-4 sm:p-6";
const heading = "font-display text-2xl text-forest";

export default function KidsDesigner({ settings }: { settings: KidsSettings }) {
  const [design, setDesign] = useState<Design>(() => initialDesign(settings));
  const [fields, setFields] = useState(blank);
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<ImageData | null>(null);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const mode = design.woodPreview ? "wood" : "bw";
  const [error, setError] = useState("");
  const [imageError, setImageError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [opening, setOpening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const pending = useRef(false);
  const job = useRef(0);
  const fitNewDrawing = useRef(false);
  const submissionId = useRef("");
  const upload = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const successTitle = useRef<HTMLHeadingElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!source) return;
    let canceled = false;
    const timer = window.setTimeout(() => {
      processDrawing(source, design.contrast).then(next => {
        if (canceled) { URL.revokeObjectURL(next.url); return; }
        setDrawing(next);
        if (fitNewDrawing.current) {
          fitNewDrawing.current = false;
          setDesign(current => fitArtwork(next, current));
        }
        setImageError("");
      }).catch((failure: Error) => {
        if (!canceled) { setDrawing(null); setImageError(failure.message); }
      }).finally(() => { if (!canceled) setProcessing(false); });
    }, 100);
    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
  }, [source, design.contrast]);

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

  async function chooseFile(next?: File) {
    if (!next) return;
    if (next.size > settings.maxUpload) {
      setImageError(`Choose a file under ${(settings.maxUpload / 1_000_000).toFixed(2)} MB.`);
      return;
    }
    const attempt = ++job.current;
    setOpening(true);
    setImageError("");
    try {
      const ready = await openDrawing(next);
      if (job.current !== attempt) return;
      fitNewDrawing.current = true;
      setFile(next); setDrawing(null); setProcessing(true); setSource(ready);
      submissionId.current = "";
    } catch (failure) {
      if (job.current === attempt) setImageError((failure as Error).message);
    } finally {
      if (job.current === attempt) setOpening(false);
    }
  }

  function remove() {
    job.current++;
    setOpening(false); setProcessing(false); setSource(null); setFile(null); setDrawing(null); setImageError("");
    submissionId.current = "";
  }

  function chooseShape(shape: ShapeId) {
    const next = { ...design, ...fitDesign(shape, settings.size), hole: shape !== "none" && design.hole };
    setDesign(drawing ? fitArtwork(drawing, next) : next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !drawing || processing || opening || pending.current) return;
    if (!reviewing) { setError(""); setReviewing(true); return; }
    if (drawing.png.size > MAX_PROCESSED) { setError("This drawing is too detailed to upload. Try lowering the sensitivity."); return; }
    pending.current = true;
    setSubmitting(true); setError("");
    submissionId.current ||= crypto.randomUUID();
    const body = new FormData();
    Object.entries(fields).forEach(([key, value]) => body.set(key, String(value)));
    body.set("id", submissionId.current);
    body.set("design", JSON.stringify(design));
    body.set("original", file);
    body.set("processed", drawing.png, "drawing.png");
    try {
      const response = await fetch(testingAssetPath("/api/kids"), { method: "POST", body });
      if (response.status === 413) throw new Error("The upload was too large. Choose a smaller photo.");
      if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("The drawing could not be submitted. Please try again.");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The drawing could not be submitted.");
      setSuccess(true);
    } catch (failure) { setError((failure as Error).message); }
    finally { setSubmitting(false); pending.current = false; }
  }

  const labels = { ...fields, year: settings.year };
  const canReview = Boolean(drawing && !processing && !opening);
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
      </section> : !settingsOpen(settings) ? <p className={panel + " mx-auto max-w-xl text-center"}>{settings.closed}</p> :
        <form className="mx-auto grid max-w-5xl gap-5" onSubmit={submit}>
          <div hidden={reviewing} className="space-y-5">
            <section className={panel}>
              <h2 className={heading}>1. Upload a drawing</h2>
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
              {(opening || processing) && <p role="status">Preparing your drawing…</p>}
              {imageError && <p role="alert" className="text-red-800">{imageError}</p>}
              {source && <label className="block font-bold">Drawing sensitivity <output className="ml-2 font-normal">{design.contrast}%</output>
                <input type="range" className="block h-10 w-full accent-forest" min="0" max="100" value={design.contrast}
                  onChange={event => { setProcessing(true); setDesign({ ...design, contrast: Number(event.target.value) }); }}/>
              </label>}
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
                <div className="flex flex-wrap gap-2">
                  {(["wood", "bw"] as const).map(value => <button type="button" key={value} aria-pressed={value === mode}
                    className={value === mode ? "festival-button" : "festival-button-secondary"} onClick={() => setDesign({ ...design, woodPreview: value === "wood" })}>{value === "wood" ? "Wood Preview" : "Black-and-White Preview"}</button>)}
                </div>
                <KidsPreview drawing={drawing} design={design} wood={mode === "wood"} labels={labels} onChange={setDesign}/>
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
            {file && <section className={panel}>
              <h2 className={heading}>4. Submit your creation</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {([
                  ["parent", "Parent’s name", 100, "text", "name"],
                  ["phone", "Parent’s phone number", 40, "tel", "tel"],
                  ["child", "Child’s first name", 60, "text", "off"],
                  ["title", "Artwork title (optional)", 100, "text", "off"],
                ] as const).map(([key, label, max, type, autoComplete]) =>
                  <label key={key} className="grid gap-1 font-bold">{label}<input className="festival-input font-normal" required={key !== "title"} maxLength={max} type={type} autoComplete={autoComplete}
                    value={fields[key]} onChange={event => setFields({ ...fields, [key]: event.target.value })}/></label>)}
              </div>
              <fieldset className="grid gap-2 rounded-xl bg-cream/50 p-3 sm:grid-cols-2">
                <legend className="px-1 font-bold">Optional engraving</legend>
                {([
                  ["includeName", "Engrave the child’s first name"], ["includeTitle", "Engrave the artwork title"],
                  ["includeYear", `Engrave Dipsgiving ${settings.year}`], ["back", "Put the name and year on the back"],
                ] as const).map(([key, label]) =>
                  <label key={key} className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={design[key]} onChange={event => setDesign({ ...design, [key]: event.target.checked })}/>{label}</label>)}
              </fieldset>
              <label className="grid gap-1 font-bold">Notes or special requests (optional)<textarea className="festival-input font-normal" rows={3} maxLength={1000}
                value={fields.notes} onChange={event => setFields({ ...fields, notes: event.target.value })}/></label>
              <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" required checked={fields.permission}
                onChange={event => setFields({ ...fields, permission: event.target.checked })}/> I have permission to submit this artwork and agree to its use for creating the wooden keepsake.</label>
              <button ref={reviewButton} type="submit" disabled={!canReview} className="festival-button">Review My Creation</button>
            </section>}
          </div>
          {reviewing && drawing && <section className={panel + " mx-auto w-full max-w-xl"}>
            <h2 ref={reviewTitle} tabIndex={-1} className={heading}>Final preview</h2>
            <p>{fields.title || `${fields.child}’s drawing`} · {SHAPES[design.shape].label}</p>
            <KidsPreview drawing={drawing} design={design} wood={mode === "wood"} labels={labels}/>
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
    </div>
  </main>;
}
