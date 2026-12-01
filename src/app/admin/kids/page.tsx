"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import AdminGate from "@/components/AdminGate";
import KidsPreview, { fitArtwork } from "@/components/KidsPreview";
import DrawingAdjustmentEditor from "@/components/DrawingAdjustments";
import { FULL_PHOTO, type DrawingAdjustments } from "@/lib/kids/cleanup";
import { openDrawing, type Drawing } from "@/lib/kids/browser";
import { inkGeometry, LEGACY_NO_OUTLINE_REVIEW, MAX_UPLOAD, UPLOAD_PART_BYTES, SHAPES, OFFERED_SHAPES, STATUSES, type Artwork, type KidsSettings, type ShapeId, type Status } from "@/lib/kids/shapes";
import { adminRequest } from "@/lib/rsvp/admin-client";

type Row = Artwork & { deleting?: boolean; galleryPublished?: boolean };
const asset = (id: string, key: keyof Row["files"], view = false) =>
  `/api/admin/kids?id=${encodeURIComponent(id)}&asset=${key}${view ? "&view=1" : ""}`;
async function downloadOriginal(id: string, signal?: AbortSignal) {
  const url = asset(id, "original");
  const getPart = async (part: number) => {
    const response = await fetch(url + "&part=" + part, { signal });
    if (response.status === 401) window.dispatchEvent(new Event("dipsgiving-admin-expired"));
    if (!response.ok) throw new Error("The original drawing could not be downloaded.");
    return response;
  };
  const first = await getPart(0);
  const size = Number(first.headers.get("x-original-size"));
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_UPLOAD) throw new Error("The original drawing has an invalid file size.");
  const firstBlob = await first.blob();
  if (firstBlob.size === size) return firstBlob;
  const parts = [firstBlob];
  for (let i = 1; i < Math.ceil(size / UPLOAD_PART_BYTES); i++) parts.push(await (await getPart(i)).blob());
  const original = new Blob(parts, { type: firstBlob.type });
  if (original.size !== size) throw new Error("The original drawing download was incomplete.");
  return original;
}

const section = "festival-card space-y-4 p-4 sm:p-6";

function csvValue(value: unknown) {
  const raw = String(value ?? "");
  const escaped = /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + escaped.replaceAll('"', '""') + '"';
}

function exportRows(rows: Row[]) {
  const keys = ["id", "year", "registrationId", "parent", "phone", "child", "title", "quantity", "notes", "shape", "size", "x", "y", "scale", "rotation", "contrast", "hole", "includeName", "includeYear", "includeTitle", "includeChristmas", "backMessage", "back", "status", "review", "adminNotes", "createdAt", "updatedAt"] as const;
  const lines = rows.map(row => {
    const data = { ...row, ...row.design, review: row.review.join(" | ") };
    return keys.map(key => csvValue(data[key])).join(",");
  });
  const url = URL.createObjectURL(new Blob([[keys.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "dipsgiving-kids-artwork.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function KidsAdminPage() {
  return <AdminGate><KidsAdmin/></AdminGate>;
}

function KidsAdmin() {
  const [rows, setRows] = useState<Row[]>([]);
  const [settings, setSettings] = useState<KidsSettings | null>(null);
  const [year, setYear] = useState("");
  const [status, setStatus] = useState("");
  const [parent, setParent] = useState("");
  const [child, setChild] = useState("");
  const [view, setView] = useState<"gallery" | "table">("gallery");
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const detail = useRef<HTMLDivElement>(null);

  async function reload() {
    const result = await adminRequest("kids");
    setRows(result.rows); setSettings(result.settings);
  }

  useEffect(() => {
    let active = true;
    adminRequest("kids").then(result => {
      if (active) { setRows(result.rows); setSettings(result.settings); }
    }).catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (selected) detail.current?.focus();
  }, [selected]);

  async function action(input: Record<string, unknown> | FormData, feedback: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setMessage(""); setError("");
    try {
      if (input instanceof FormData) {
        const response = await fetch("/api/admin/kids", { method: "POST", body: input });
        if (response.status === 401) window.dispatchEvent(new Event("dipsgiving-admin-expired"));
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "The artwork changes could not be saved.");
      } else await adminRequest("kids", input);
      await reload();
      if (!(input instanceof FormData) && input.action === "delete") setSelected("");
      setMessage(feedback);
    } catch (failure) {
      setError((failure as Error).message);
      try { await reload(); } catch { /* Keep the original action error visible. */ }
    } finally { inFlight.current = false; setBusy(false); }
  }

  const matches = rows.filter(row => (!year || String(row.year) === year) && (!status || row.status === status) &&
    (row.parent ?? "").toLowerCase().includes(parent.trim().toLowerCase()) && row.child.toLowerCase().includes(child.trim().toLowerCase()));
  const entry = rows.find(row => row.id === selected);

  return <main className="festival-page">
    <div className="festival-container max-w-7xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl text-forest">Kids&apos; Artwork</h1>
        <Link href="/admin" className="festival-button-secondary">Admin Dashboard</Link>
      </header>
      {error && <p role="alert" className="rounded-xl bg-red-100 p-3 text-red-900">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-forest/10 p-3">{message}</p>}
      {!settings && !error && <p role="status">Loading submissions…</p>}
      {settings && <>
        <section aria-label="Production counts" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {["Total submissions", ...STATUSES].map(item => <div key={item} className="festival-card p-3">
            <p className="text-sm font-bold">{item}</p>
            <p className="font-display text-2xl text-forest">{item === "Total submissions" ? rows.length : rows.filter(row => row.status === item).length}</p>
          </div>)}
        </section>
        <details className={section}>
          <summary className="cursor-pointer font-display text-xl text-forest">Workshop settings</summary>
          <Settings key={JSON.stringify(settings)} settings={settings} busy={busy} save={value => void action({ ...value, action: "settings" }, "Settings saved.")}/>
        </details>
        <section className={section} aria-label="Artwork submissions">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label>Year<select className="festival-input" value={year} onChange={e => setYear(e.target.value)}>
              <option value="">All years</option>{Array.from(new Set(rows.map(row => row.year))).sort().reverse().map(value => <option key={value}>{value}</option>)}
            </select></label>
            <label>Status<select className="festival-input" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">All statuses</option>{STATUSES.map(value => <option key={value}>{value}</option>)}
            </select></label>
            <label>Child<input className="festival-input" value={child} onChange={e => setChild(e.target.value)}/></label>
            <label>Parent<input className="festival-input" value={parent} onChange={e => setParent(e.target.value)}/></label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={view === "gallery"} className={view === "gallery" ? "festival-button" : "festival-button-secondary"} onClick={() => setView("gallery")}>Gallery</button>
            <button type="button" aria-pressed={view === "table"} className={view === "table" ? "festival-button" : "festival-button-secondary"} onClick={() => setView("table")}>Table</button>
            <button type="button" disabled={!matches.length} className="festival-button-secondary" onClick={() => exportRows(matches)}>Export CSV</button>
            <span className="ml-auto">{matches.length} shown</span>
          </div>
          {!matches.length ? <p>No matching artwork.</p> : view === "gallery" ?
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {matches.map(row => <button key={row.id} type="button" onClick={() => setSelected(row.id)} className="festival-card overflow-hidden text-left hover:border-forest">
                {/* Private images use the same-origin authenticated file route. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {!row.deleting && <img className="aspect-square w-full bg-cream/60 object-contain" src={asset(row.id, "preview", true) + "&v=" + encodeURIComponent(row.updatedAt)} alt="" loading="lazy"/>}
                <span className="block px-3 pt-2 font-bold">{row.title || row.child}</span>
                <span className="block px-3 pb-3 text-sm">{row.deleting ? "Deleting" : row.status}</span>
              </button>)}
            </div> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead><tr>{["Artwork", "Child", "Quantity", "Parent", "Year", "Shape", "Status"].map(label => <th key={label} scope="col" className="border-b border-forest/30 p-2">{label}</th>)}</tr></thead>
              <tbody>{matches.map(row => <tr key={row.id} className="border-b border-forest/15">
                <td className="p-2"><button type="button" className="min-h-11 font-bold text-forest underline" onClick={() => setSelected(row.id)}>{row.title || "View drawing"}</button></td>
                <td className="p-2">{row.child}</td><td className="p-2">{row.quantity}</td><td className="p-2">{row.parent || "—"}</td><td className="p-2">{row.year}</td><td className="p-2">{SHAPES[row.design.shape].label}</td><td className="p-2">{row.deleting ? "Deleting" : row.status}</td>
              </tr>)}</tbody>
            </table></div>}
        </section>
        {entry && <div ref={detail} tabIndex={-1}><ArtworkDetail key={entry.id + entry.updatedAt} row={entry} busy={busy} action={action} close={() => setSelected("")}/></div>}
      </>}
    </div>
  </main>;
}

function Settings({ settings, busy, save }: { settings: KidsSettings; busy: boolean; save: (settings: KidsSettings) => void }) {
  const [draft, setDraft] = useState(settings);
  const initialDeadline = draft.deadline ? new Date(Date.parse(draft.deadline) - new Date(draft.deadline).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "";
  const change = <K extends keyof KidsSettings>(key: K, value: KidsSettings[K]) => setDraft(current => ({ ...current, [key]: value }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("deadline") || "");
    save({ ...draft, deadline: value ? new Date(value).toISOString() : "" });
  }
  return <form onSubmit={submit} className="mt-4 grid gap-3">
    <fieldset disabled={busy} className="space-y-4">
      <div className="flex flex-wrap gap-5">
        <label className="flex gap-2"><input type="checkbox" checked={draft.enabled} onChange={e => change("enabled", e.target.checked)}/> Enable Kids!</label>
        <label className="flex gap-2"><input type="checkbox" checked={draft.open} onChange={e => change("open", e.target.checked)}/> Open submissions</label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label>Deadline (local time)<input type="datetime-local" name="deadline" className="festival-input" defaultValue={initialDeadline}/></label>
        {([
          ["year", "Event year", 2020, 2100], ["maxPerChild", "Maximum per child", 1, 20],
          ["size", "Default size (mm)", 50, 250], ["maxUpload", "Maximum upload (bytes)", 100000, MAX_UPLOAD],
        ] as const).map(([key, label, min, max]) => <label key={key}>{label}<input required type="number" min={min} max={max} className="festival-input"
          value={Number.isNaN(draft[key]) ? "" : draft[key]} onChange={e => change(key, e.target.valueAsNumber)}/></label>)}
      </div>
      <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="mb-2 font-bold">Available shapes</legend>
        {OFFERED_SHAPES.map(key => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={draft.shapes.includes(key)}
          onChange={e => change("shapes", e.target.checked ? [...draft.shapes, key] : draft.shapes.filter(value => value !== key))}/>{SHAPES[key].label}</label>)}
      </fieldset>
      {([
        ["heading", "Page heading", 100], ["subtitle", "Subtitle", 160],
        ["description", "Page description", 1500], ["closed", "Closed message", 500],
      ] as const).map(([key, label, max]) => <label className="block" key={key}>{label}<textarea required maxLength={max} className="festival-input" rows={key === "description" ? 3 : 1}
        value={draft[key]} onChange={e => change(key, e.target.value)}/></label>)}
      <button type="submit" className="festival-button">Save Settings</button>
    </fieldset>
  </form>;
}

function ArtworkDetail({ row, busy, action, close }: {
  row: Row; busy: boolean; action: (input: Record<string, unknown> | FormData, feedback: string) => Promise<void>; close: () => void;
}) {
  const [design, setDesign] = useState(row.design);
  const [note, setNote] = useState(row.adminNotes);
  const [editingPhoto, setEditingPhoto] = useState(false);
  const [adjustmentsPending, setAdjustmentsPending] = useState(false);
  const [edited, setEdited] = useState<{ drawing: Drawing; adjustments: DrawingAdjustments; sensitivity: number } | null>(null);
  const [status, setStatus] = useState<Status>(row.status);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [replacement, setReplacement] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState("");
  const [originalError, setOriginalError] = useState(false);
  const [original, setOriginal] = useState<Blob | null>(null);
  const version = "&v=" + encodeURIComponent(row.updatedAt);

  useEffect(() => {
    if (row.deleting) return;
    let active = true;
    let url = "";
    const controller = new AbortController();
    fetch(asset(row.id, "processed", true) + version, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const png = await response.blob();
      const blobUrl = URL.createObjectURL(png);
      try {
        const image = new Image();
        image.src = blobUrl;
        await image.decode();
        if (!active) return;
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        const ink = inkGeometry(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        url = blobUrl;
        setDrawing({ url, png, width: canvas.width, height: canvas.height, ink });
      } finally { if (url !== blobUrl) URL.revokeObjectURL(blobUrl); }
    }).catch(() => { if (active) setPreviewError("The editable preview could not be loaded."); });
    return () => { active = false; controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [row.id, row.deleting, version]);

  useEffect(() => {
    if (!row.files.original || row.deleting) return;
    let url = "";
    const controller = new AbortController();
    downloadOriginal(row.id, controller.signal).then(async blob => {
      if (controller.signal.aborted) return;
      setOriginal(blob);
      if (blob.type === "image/heic") {
        const image = await openDrawing(new File([blob], "original.heic", { type: blob.type }));
        if (controller.signal.aborted) return;
        const canvas = document.createElement("canvas");
        canvas.width = image.width; canvas.height = image.height;
        canvas.getContext("2d")!.putImageData(image, 0, 0);
        setOriginalUrl(canvas.toDataURL("image/png"));
      } else {
        url = URL.createObjectURL(blob);
        setOriginalUrl(url);
      }
    }).catch(() => { if (!controller.signal.aborted) setOriginalError(true); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [row.id, row.deleting, row.files.original]);

  function saveOriginal() {
    if (!original) return;
    const url = URL.createObjectURL(original);
    const link = document.createElement("a");
    link.href = url;
    link.download = `original-${row.id}.${row.files.original?.split(".").at(-1) || "image"}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const editedUrl = edited?.drawing.url;
  useEffect(() => () => { if (editedUrl) URL.revokeObjectURL(editedUrl); }, [editedUrl]);

  const changed = Boolean(edited) || (design.shape === "none" && row.review.includes(LEGACY_NO_OUTLINE_REVIEW)) || Object.keys(design).some(key => design[key as keyof typeof design] !== row.design[key as keyof typeof design]);

  return <section className={section}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-display text-2xl text-forest">{row.title || `${row.child}’s drawing`}</h2>
      <button type="button" className="festival-button-secondary" onClick={close}>Close Details</button>
    </header>
    <dl className="grid gap-3 sm:grid-cols-2">
      {(row.parent || row.phone) && <div><dt className="font-bold">Parent</dt><dd>{[row.parent, row.phone].filter(Boolean).join(" · ")}</dd></div>}
      <div><dt className="font-bold">Child</dt><dd>{row.child} · {row.year}</dd></div>
      <div><dt className="font-bold">Quantity requested</dt><dd>{row.quantity}</dd></div>
      {row.notes && <div><dt className="font-bold">Parent notes</dt><dd className="whitespace-pre-wrap">{row.notes}</dd></div>}
      <div><dt className="font-bold">Parent’s chosen shape</dt><dd>{SHAPES[(row.parentDesign || row.design).shape].label}</dd></div>
      {(row.registrationId || (row.parent && row.phone)) && <div><dt className="font-bold">RSVP</dt><dd>{row.registrationId || "Unlinked"}</dd></div>}
    </dl>
    {!row.deleting && <>
      {!row.galleryPublished && row.design.backOnly && <button type="button" disabled={busy} className="festival-button-secondary" onClick={() => {
        if (window.confirm("The front preview will be public. Has the parent given permission to share it?")) {
          void action({ action: "showGallery", id: row.id, parentPermission: true }, "Ornament shown in the public gallery.");
        }
      }}>Show in Kids! Gallery</button>}
      {row.galleryPublished && <button type="button" disabled={busy} className="festival-button-secondary"
        onClick={() => void action({ action: "hideGallery", id: row.id }, "Ornament removed from the public gallery.")}>Hide from Kids! Gallery</button>}
      {!row.registrationId && row.parent && row.phone && <button type="button" disabled={busy} className="festival-button-secondary" onClick={() => void action({ action: "link", id: row.id }, "Matching RSVP linked.")}>Link Matching RSVP</button>}
      <div className="grid gap-3 sm:grid-cols-3">
        {(["original", "processed", "parentPreview"] as const).map((key, index) => <figure key={key} className="overflow-hidden rounded-xl border border-forest/20">
          {/* Private images use the same-origin authenticated file route. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {index !== 0 || originalUrl ? <img className="aspect-square w-full bg-cream/60 object-contain" src={index === 0 ? originalUrl : asset(row.id, key, true) + version} alt={["Original artwork", "Processed drawing", "Final wood preview"][index]}/> :
            <p className="flex aspect-square items-center justify-center p-4 text-center">{originalError ? "The original photo could not be displayed." : "Loading original photo…"}</p>}
          <figcaption className="p-2 font-bold">{["Original", "Processed", "Parent’s saved preview"][index]}</figcaption>
        </figure>)}
      </div>
      <div className="flex flex-wrap gap-2">
        {row.files.original && <button type="button" className="festival-button-secondary" disabled={!original} onClick={saveOriginal}>Download Original</button>}
        {(["processed", "production", "back", "replacement"] as const).filter(key => row.files[key]).map(key =>
          <a key={key} className="festival-button-secondary" href={asset(row.id, key)}>Download {{ processed: "Processed", production: "Generated SVG", back: "Back SVG", replacement: "Corrected SVG" }[key]}</a>)}
      </div>
      {row.review.length > 0 && <ul className="rounded-xl bg-gold/20 p-3">{row.review.map(item => <li key={item}>{item}</li>)}</ul>}
      <details className="rounded-xl border border-forest/20 p-3" onToggle={event => {
        if (event.currentTarget.open) setEditingPhoto(true);
      }}>
        <summary className="min-h-8 cursor-pointer font-bold text-forest">Adjust Drawing</summary>
        {editingPhoto && (original ? <AdminDrawingEditor row={row} original={original} edited={edited} busy={busy} onDraftChange={setAdjustmentsPending} onApply={(drawing, adjustments, sensitivity) => {
          setEdited({ drawing, adjustments, sensitivity });
          setDesign(current => fitArtwork(drawing, { ...current, contrast: sensitivity }));
        }}/> : <p role={originalError ? "alert" : "status"} className="mt-2">{originalError ? "The original drawing could not be loaded." : "Loading the original drawing…"}</p>)}
      </details>
      <form onSubmit={event => {
        event.preventDefault();
        if (adjustmentsPending) return;
        const input = { action: "edit", id: row.id, updatedAt: row.updatedAt, design, status, adminNotes: note };
        if (edited) {
          const body = new FormData();
          body.set("id", row.id);
          body.set("action", "editDrawing");
          body.set("edit", JSON.stringify(input));
          body.set("adjustments", JSON.stringify(edited.adjustments));
          body.set("processed", edited.drawing.png, "drawing.png");
          void action(body, "Design regenerated.");
        } else void action(input, changed ? "Design regenerated." : "Changes saved.");
      }}>
        <fieldset disabled={busy} className="space-y-4">
          <legend className="font-display text-xl text-forest">Production details</legend>
          <div className="grid items-start gap-4 md:grid-cols-2">
            {(edited?.drawing || drawing) ? <KidsPreview drawing={(edited?.drawing || drawing)!} design={design} labels={row} onChange={setDesign}/> : <p role="status">{previewError || "Loading editable preview…"}</p>}
            <div className="grid grid-cols-2 gap-3">
              <label>Shape<select className="festival-input" value={design.shape} onChange={e => setDesign({ ...design, shape: e.target.value as ShapeId })}>{[...new Set([...OFFERED_SHAPES, row.design.shape])].map(key => <option value={key} key={key}>{SHAPES[key].label}</option>)}</select></label>
              <label>Production status<select className="festival-input" disabled={changed} value={status} onChange={e => setStatus(e.target.value as Status)}>{STATUSES.map(value => <option key={value}>{value}</option>)}</select></label>
              {([
                ["size", "Longest side (mm)", 50, 250], ["scale", "Drawing scale (%)", 5, 160],
                ["x", "X position", -25, 125], ["y", "Y position", -25, 125], ["rotation", "Rotation (°)", -180, 180],
              ] as const).map(([key, label, min, max]) => <label key={key}>{label}<input required type="number" step="any" min={min} max={max} className="festival-input"
                value={Number.isFinite(design[key]) ? design[key] : ""} onChange={e => setDesign({ ...design, [key]: e.target.valueAsNumber })}/></label>)}
              <label className="flex items-center gap-2"><input type="checkbox" checked={design.hole} onChange={e => setDesign({ ...design, hole: e.target.checked })}/> Ornament hole</label>
              <label className="col-span-2">Internal notes<textarea rows={3} maxLength={2000} className="festival-input" value={note} onChange={e => setNote(e.target.value)}/></label>
              {changed && <p className="col-span-2 text-sm">Saving these changes regenerates the production files.</p>}
              {adjustmentsPending && <p role="status" className="col-span-2 text-sm">Apply or discard your changes under Adjust Drawing before saving.</p>}
              <button type="submit" disabled={adjustmentsPending} className="festival-button col-span-2 justify-self-start">{changed ? "Save and Regenerate" : "Save Changes"}</button>
            </div>
          </div>
        </fieldset>
      </form>
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        if (!replacement) return;
        const body = new FormData();
        body.set("id", row.id); body.set("svg", replacement);
        void action(body, "Corrected SVG uploaded for review.");
      }}>
        <label>Corrected SVG<input type="file" className="festival-input block" accept=".svg,image/svg+xml" onChange={e => setReplacement(e.target.files?.[0] || null)} required/></label>
        <button type="submit" className="festival-button-secondary" disabled={busy || !replacement}>Upload Corrected SVG</button>
      </form>
    </>}
    {confirm || row.deleting ? <div className="rounded-xl border border-red-200 bg-red-50 p-3">
      <p className="mb-3" role="alert">Permanently delete this submission and all its artwork files?</p>
      <div className="flex gap-2"><button type="button" disabled={busy} className="festival-button" onClick={() => void action({ action: "delete", id: row.id }, "Artwork deleted.")}>Confirm Deletion</button>
        {!row.deleting && <button type="button" disabled={busy} className="festival-button-secondary" onClick={() => setConfirm(false)}>Cancel</button>}</div>
    </div> : <button type="button" className="min-h-11 font-bold text-red-800 underline" disabled={busy} onClick={() => setConfirm(true)}>Delete Submission</button>}
  </section>;
}

const fullPhoto: DrawingAdjustments = { crop: FULL_PHOTO, strokes: [] };

function AdminDrawingEditor({ row, original, edited, busy, onApply, onDraftChange }: {
  row: Row;
  original: Blob;
  edited: { adjustments: DrawingAdjustments; sensitivity: number } | null;
  busy: boolean;
  onApply: (drawing: Drawing, adjustments: DrawingAdjustments, sensitivity: number) => void;
  onDraftChange: (dirty: boolean) => void;
}) {
  const [source, setSource] = useState<{ image: ImageData; adjustments: DrawingAdjustments } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/admin/kids?id=${encodeURIComponent(row.id)}&adjustments=1`, { signal: controller.signal }).then(async recipe => {
      if (recipe.status === 401) window.dispatchEvent(new Event("dipsgiving-admin-expired"));
      if (!recipe.ok) throw new Error("The drawing adjustments could not be loaded.");
      const extension = row.files.original?.split(".").at(-1) ?? "png";
      const [image, data] = await Promise.all([
        openDrawing(new File([original], `drawing.${extension}`, { type: original.type })),
        recipe.json(),
      ]);
      if (!controller.signal.aborted) setSource({ image, adjustments: data.adjustments ?? fullPhoto });
    }).catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [row.id, row.files.original, original]);

  if (error) return <p role="alert" className="mt-2 text-red-800">{error}</p>;
  if (!source) return <p role="status" className="mt-2">Loading the original drawing…</p>;
  return <>
    <DrawingAdjustmentEditor source={source.image} initial={edited?.adjustments ?? source.adjustments}
      initialSensitivity={edited?.sensitivity ?? row.design.contrast} allowErasing disabled={busy} onApply={onApply} onDraftChange={onDraftChange}/>
    {edited && <p className="mt-3 text-sm">Select Save and Regenerate to save these adjustments and update the SVG.</p>}
  </>;
}
