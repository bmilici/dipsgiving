import { createHash, randomUUID } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { getApp } from "firebase-admin/app";
import { getStorage } from "firebase-admin/storage";
import sharp from "sharp";
import { adminClientKey, AdminError, assertAdminOrigin, adminReply } from "@/lib/rsvp/admin-session";
import { RSVP_LOCAL_APP, RSVP_PRODUCTION_APP } from "@/lib/rsvp/db";
import { normalizeGuestName } from "@/lib/rsvp/validation";
import { buildArtwork } from "./production";
import { mergeKidsSettings, settingsRef } from "./config";
import { MAX_ADJUSTMENTS_BYTES, MAX_ERASER_POINTS, MAX_ERASER_STROKES, MIN_CROP_SIZE, type DrawingAdjustments } from "./cleanup";
import { MAX_BACK_MESSAGE, MAX_PROCESSED, MAX_UPLOAD, INLINE_UPLOAD_BYTES, UPLOAD_PART_BYTES, OFFERED_SHAPES, ORNAMENT_QUANTITIES, isShape, settingsOpen, type Artwork, type Design, type KidsSettings } from "./shapes";

export const COLLECTION = "kids_artwork";
export const validId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export function kidsBucket() {
  if (process.env.VERCEL_ENV === "production") {
    if (process.env.STORAGE_EMULATOR_HOST || process.env.FIREBASE_STORAGE_EMULATOR_HOST) throw new AdminError(503);
    const name = process.env.DIPSGIVING_KIDS_STORAGE_BUCKET;
    if (name !== "dipsgiving.firebasestorage.app" && name !== "dipsgiving.appspot.com") throw new AdminError(503);
    return getStorage(getApp(RSVP_PRODUCTION_APP)).bucket(name);
  }
  const host = process.env.STORAGE_EMULATOR_HOST;
  if (!host || !/^https?:\/\/(?:localhost|127\.0\.0\.1):\d+$/.test(host)) throw new AdminError(503);
  return getStorage(getApp(RSVP_LOCAL_APP)).bucket("demo-dipsgiving-rsvp-test.appspot.com");
}

export function kidsFailure(error: unknown) {
  return error instanceof AdminError
    ? adminReply({ ok: false, error: error.message }, error.status, undefined, error.retryAfter)
    : adminReply({ ok: false, error: "The artwork service is temporarily unavailable. Please try again." }, 503);
}

export function textField(value: unknown, max: number, required = false) {
  const clean = typeof value === "string" ? value.trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFE\uFFFF]/gu, "") : "";
  if (clean.length > max || (required && !clean)) throw new AdminError(400, "Please check the names, title, and notes.");
  return clean;
}

export function numberField(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new AdminError(400, "A customization setting is out of range.");
  return value;
}

export function validateSettings(input: Record<string, unknown>): KidsSettings {
  const shapes = Array.isArray(input.shapes) ? OFFERED_SHAPES.filter(shape => (input.shapes as unknown[]).includes(shape)) : [];
  const deadline = textField(input.deadline, 40);
  if ((input.enabled === true && !shapes.length) || (deadline && !Number.isFinite(Date.parse(deadline)))) throw new AdminError(400, "Choose available shapes and a valid deadline.");
  return {
    enabled: input.enabled === true, open: input.open === true,
    deadline: deadline ? new Date(deadline).toISOString() : "",
    year: Math.round(numberField(input.year, 2020, 2100)), maxPerChild: Math.round(numberField(input.maxPerChild, 1, 20)),
    size: numberField(input.size, 50, 250), maxUpload: Math.round(numberField(input.maxUpload, 100_000, MAX_UPLOAD)), shapes,
    heading: textField(input.heading, 100, true), subtitle: textField(input.subtitle, 160, true),
    description: textField(input.description, 1500, true), closed: textField(input.closed, 500, true),
  };
}

export function validateDesign(input: unknown): Design {
  const design = input as Partial<Design> | null;
  if (!design || !isShape(design.shape)) throw new AdminError(400, "Choose an ornament shape.");
  const backMessage = textField(design.backMessage, MAX_BACK_MESSAGE).replace(/\s+/g, " ");
  return {
    shape: design.shape, x: numberField(design.x, -25, 125), y: numberField(design.y, -25, 125),
    scale: numberField(design.scale, 5, 160), rotation: numberField(design.rotation, -180, 180),
    contrast: numberField(design.contrast, 0, 100), size: numberField(design.size, 50, 250),
    hole: design.hole === true, includeName: design.includeName === true, includeYear: design.includeYear === true,
    includeTitle: design.includeTitle === true, back: design.back === true, ...(design.backOnly === true ? { backOnly: true } : {}),
    ...(design.includeChristmas === true ? { includeChristmas: true } : {}), ...(backMessage ? { backMessage } : {}),
  };
}

export function parseAdjustments(value: FormDataEntryValue | null): DrawingAdjustments {
  const invalid = () => new AdminError(400, "The drawing adjustments are invalid.");
  if (typeof value !== "string" || Buffer.byteLength(value) > MAX_ADJUSTMENTS_BYTES) throw invalid();
  let input: DrawingAdjustments | null;
  try { input = JSON.parse(value); } catch { throw invalid(); }
  if (!input?.crop || !Array.isArray(input.strokes) || input.strokes.length > MAX_ERASER_STROKES) throw invalid();
  const { left, top, right, bottom } = input.crop;
  const coordinate = (n: number) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
  if (![left, top, right, bottom].every(coordinate) || right - left < MIN_CROP_SIZE - .0001 || bottom - top < MIN_CROP_SIZE - .0001) throw invalid();
  let count = 0;
  const strokes = input.strokes.map(stroke => {
    if (!stroke || !coordinate(stroke.size) || stroke.size < .005 || stroke.size > .12 ||
      !Array.isArray(stroke.points) || !stroke.points.length) throw invalid();
    count += stroke.points.length;
    if (count > MAX_ERASER_POINTS) throw invalid();
    const points = stroke.points.map(point => {
      if (!point || !coordinate(point.x) || !coordinate(point.y)) throw invalid();
      return { x: point.x, y: point.y };
    });
    return { size: stroke.size, points };
  });
  return { crop: { left, top, right, bottom }, strokes, ...(input.reducePaperMarks === true ? { reducePaperMarks: true } : {}) };
}

export async function artworkForm(request: Request, maximum: number) {
  assertAdminOrigin(request);
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.startsWith("multipart/form-data;") || Number(request.headers.get("content-length")) > maximum) throw new AdminError(413, "The upload is too large or invalid.");
  const reader = request.body?.getReader();
  if (!reader) throw new AdminError(400);
  const parts: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    bytes += next.value.byteLength;
    if (bytes > maximum) {
      await reader.cancel();
      throw new AdminError(413, "The upload is too large.");
    }
    parts.push(next.value);
  }
  try { return await new Response(new Uint8Array(Buffer.concat(parts)), { headers: { "Content-Type": contentType } }).formData(); }
  catch { throw new AdminError(400, "The upload could not be read."); }
}

export async function originalImage(file: FormDataEntryValue | null, max: number) {
  if (!file || typeof file === "string" || file.size < 12 || file.size > max) throw new AdminError(400, "Choose an image within the upload limit.");
  return identifyOriginal(Buffer.from(await file.arrayBuffer()));
}

async function identifyOriginal(data: Buffer) {
  const brand = data.subarray(8, 12).toString("ascii");
  if (data.subarray(4, 8).toString("ascii") === "ftyp" && /^(heic|heix|hevc|hevx|mif1|msf1)$/.test(brand)) {
    return { data, type: "image/heic", extension: "heic" };
  }
  try {
    const meta = await sharp(data, { limitInputPixels: 70_000_000 }).metadata();
    if (meta.width && meta.height && meta.width * meta.height <= 70_000_000 && ["jpeg", "png", "webp"].includes(meta.format)) {
      return { data, type: "image/" + meta.format, extension: meta.format };
    }
  } catch { /* Respond with the same validation error below. */ }
  throw new AdminError(400, "Choose a valid JPG, PNG, WebP, or HEIC image.");
}

export async function processedImage(file: FormDataEntryValue | null) {
  if (!file || typeof file === "string" || file.size > MAX_PROCESSED) throw new AdminError(400, "The processed drawing is invalid or too large.");
  const png = Buffer.from(await file.arrayBuffer());
  try {
    const meta = await sharp(png, { limitInputPixels: 640_000 }).metadata();
    if (meta.format !== "png" || !meta.width || !meta.height || meta.width > 800 || meta.height > 800 || !meta.hasAlpha) throw new Error();
    await sharp(png, { limitInputPixels: 640_000 }).stats();
    return png;
  } catch { throw new AdminError(400, "The processed drawing is invalid."); }
}

export async function rateLimit(db: Firestore, request: Request, chunks = false) {
  const now = Date.now();
  const ref = db.collection(chunks ? "_kidsUploadRateLimits" : "_kidsRateLimits").doc(hash(adminClientKey(request)));
  await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    const active = data && data.ends > now;
    if (active && data.count >= (chunks ? 90 : 15)) throw new AdminError(429, "Too many submissions from this connection. Please try again later.", 900);
    const ends = active ? data.ends : now + 900_000;
    tx.set(ref, { count: active ? data.count + 1 : 1, ends, delete_after: new Date(ends) });
  });
}

type Bucket = ReturnType<typeof kidsBucket>;

export async function deleteFiles(bucket: Bucket, files: Artwork["files"]) {
  const results = await Promise.allSettled(Object.values(files).map(path => bucket.file(path).delete({ ignoreNotFound: true })));
  return results.every(result => result.status === "fulfilled");
}

export async function storeFiles(bucket: Bucket, prefix: string, generated: NonNullable<Awaited<ReturnType<typeof buildArtwork>>>, original?: Awaited<ReturnType<typeof originalImage>>) {
  const asset = (filename: string, data: Buffer, type: string) => ({ path: prefix + filename, data, type });
  const inputs = {
    processed: asset("processed.png", generated.processed, "image/png"),
    preview: asset("preview.png", generated.preview, "image/png"),
    production: asset("production.svg", generated.production, "image/svg+xml"),
    ...(generated.back ? { back: asset("back.svg", generated.back, "image/svg+xml") } : {}),
    ...(original ? { original: asset("original." + original.extension, original.data, original.type) } : {}),
  };
  const paths: Artwork["files"] = Object.fromEntries(Object.entries(inputs).map(([key, { path }]) => [key, path]));
  const saved = await Promise.allSettled(Object.values(inputs).map(({ path, data, type }) =>
    bucket.file(path).save(data, { resumable: false, metadata: { contentType: type, cacheControl: "private, no-store" } })));
  if (saved.some(result => result.status === "rejected")) {
    await deleteFiles(bucket, paths);
    throw new AdminError(503, "The artwork could not be saved. Please try again.");
  }
  return paths;
}

const uploadPrefix = (id: string, browserId: string) => `kids_uploads/${hash(`${id}:${browserId}`)}/`;

function declaredUploadSize(form: FormData, max: number) {
  const size = Number(form.get("originalSize"));
  if (!Number.isSafeInteger(size) || size <= INLINE_UPLOAD_BYTES || size > max) {
    throw new AdminError(400, "Choose an image within the upload limit.");
  }
  return size;
}

export async function stageArtworkPart(request: Request, db: Firestore, settings: KidsSettings) {
  assertAdminOrigin(request);
  if (!settingsOpen(settings)) throw new AdminError(403, settings.closed);
  await rateLimit(db, request, true);
  const form = await artworkForm(request, UPLOAD_PART_BYTES + 20_000);
  const id = form.get("id");
  const browserId = form.get("browserId");
  const part = Number(form.get("part"));
  const size = declaredUploadSize(form, settings.maxUpload);
  const chunk = form.get("chunk");
  if (!validId(id) || !validId(browserId) || !form.has("part") || !Number.isInteger(part) || part < 0 ||
    part >= Math.ceil(size / UPLOAD_PART_BYTES) || !chunk || typeof chunk === "string" ||
    chunk.size !== Math.min(UPLOAD_PART_BYTES, size - part * UPLOAD_PART_BYTES)) {
    throw new AdminError(400, "The image upload part is invalid. Try uploading again.");
  }
  if ((await db.collection(COLLECTION).doc(id).get()).exists) return;
  await kidsBucket().file(uploadPrefix(id, browserId) + part).save(Buffer.from(await chunk.arrayBuffer()), {
    resumable: false, metadata: { contentType: "application/octet-stream", cacheControl: "private, no-store" },
  });
}

async function stagedOriginal(form: FormData, max: number, prefix: string) {
  const size = declaredUploadSize(form, max);
  const paths = Array.from({ length: Math.ceil(size / UPLOAD_PART_BYTES) }, (_, i) => prefix + i);
  const bucket = kidsBucket();
  const chunks = await Promise.all(paths.map(async (path, i) => {
    const file = bucket.file(path);
    const expected = Math.min(UPLOAD_PART_BYTES, size - i * UPLOAD_PART_BYTES);
    try {
      const [meta] = await file.getMetadata();
      if (Number(meta.size) !== expected) throw new Error();
      const [data] = await file.download();
      if (data.length !== expected) throw new Error();
      return data;
    } catch { throw new AdminError(400, "The image upload is incomplete. Try uploading again."); }
  }));
  return identifyOriginal(Buffer.concat(chunks, size));
}

export async function submitArtwork(request: Request, db: Firestore, settings: KidsSettings) {
  assertAdminOrigin(request);
  if (!settingsOpen(settings)) throw new AdminError(403, settings.closed);
  await rateLimit(db, request);
  const form = await artworkForm(request, Math.min(settings.maxUpload + MAX_PROCESSED, UPLOAD_PART_BYTES) + MAX_ADJUSTMENTS_BYTES + 20_000);
  const id = form.get("id");
  const browserId = form.get("browserId");
  if (!validId(id) || !validId(browserId)) throw new AdminError(400, "Refresh the page and try submitting again.");
  const child = textField(form.get("child"), 60, true);
  const title = textField(form.get("title"), 100);
  const quantity = ORNAMENT_QUANTITIES.find(option => String(option) === (form.get("quantity") ?? "1"));
  if (!quantity) throw new AdminError(400, "Choose a quantity from 1 to 4.");
  let input: unknown;
  try { input = JSON.parse(String(form.get("design"))); } catch { throw new AdminError(400, "Check the customization settings."); }
  const design = { ...validateDesign(input), size: settings.size, back: true, backOnly: true as const };
  const adjustments = form.has("adjustments") ? parseAdjustments(form.get("adjustments")) : null;
  if (!settings.shapes.includes(design.shape)) throw new AdminError(400, "This shape is no longer available.");
  const ref = db.collection(COLLECTION).doc(id);
  if ((await ref.get()).exists) return;
  const staged = form.has("originalSize") ? uploadPrefix(id, browserId) : null;
  const [original, png] = await Promise.all([
    staged ? stagedOriginal(form, settings.maxUpload, staged) : originalImage(form.get("original"), settings.maxUpload),
    processedImage(form.get("processed")),
  ]);
  const generated = await buildArtwork(png, design, { child, title, year: settings.year });
  if (!generated) throw new AdminError(400, "The processed image contains no drawing.");
  const bucket = kidsBucket();
  const files = await storeFiles(bucket, `${COLLECTION}/${id}/${randomUUID()}/`, generated, original);
  const childKey = hash(`${settings.year}:browser:${browserId}:${normalizeGuestName(child)}`);
  const countRef = db.collection("_kidsChildCounts").doc(childKey);
  try {
    const created = await db.runTransaction(async tx => {
      const [entry, config, counter] = await tx.getAll(ref, settingsRef(db), countRef);
      if (entry.exists) return false;
      const latest = mergeKidsSettings(config.data());
      if (!settingsOpen(latest)) throw new AdminError(403, latest.closed);
      if (latest.year !== settings.year || latest.size !== settings.size || !latest.shapes.includes(design.shape) || original.data.length > latest.maxUpload) {
        throw new AdminError(409, "The workshop settings changed. Refresh the page and try again.");
      }
      const count = Number(counter.data()?.count || 0);
      if (count >= latest.maxPerChild) throw new AdminError(409, "This child has reached the drawing limit for this browser.");
      tx.set(countRef, { count: count + 1 });
      tx.create(ref, {
        id, year: settings.year, registrationId: null, child, title, quantity, design,
        status: generated.review.length ? "Needs Review" : "Submitted", review: generated.review,
        adminNotes: "", adjustments, files: { ...files, parentPreview: files.preview }, parentDesign: design, childKey,
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    });
    if (!created) await deleteFiles(bucket, files);
    if (staged) await Promise.allSettled(Array.from({ length: Math.ceil(original.data.length / UPLOAD_PART_BYTES) }, (_, i) =>
      bucket.file(staged + i).delete({ ignoreNotFound: true })));
  } catch (error) {
    await deleteFiles(bucket, files);
    throw error;
  }
}
