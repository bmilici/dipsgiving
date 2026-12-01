import { randomUUID } from "node:crypto";
import { FieldValue, type DocumentSnapshot, type Firestore } from "firebase-admin/firestore";
import { XMLValidator } from "fast-xml-parser";
import { EVENT_YEAR } from "@/lib/eventSchedule";
import { adminBody, AdminError, adminReply, requireAdmin } from "@/lib/rsvp/admin-session";
import { getCurrentEventName } from "@/lib/rsvp/event";
import { normalizeGuestName, normalizeUsPhone } from "@/lib/rsvp/validation";
import { buildArtwork } from "@/lib/kids/production";
import { type DrawingAdjustments } from "@/lib/kids/cleanup";
import { LEGACY_NO_OUTLINE_REVIEW, ORNAMENT_QUANTITIES, STATUSES, UPLOAD_PART_BYTES, type Artwork } from "@/lib/kids/shapes";
import { kidsDb, readKidsSettings, settingsRef } from "@/lib/kids/config";
import { artworkForm, COLLECTION, deleteFiles, kidsBucket, kidsFailure, parseAdjustments, processedImage, storeFiles, textField, validId, validateDesign, validateSettings } from "@/lib/kids/server";

export const runtime = "nodejs";

function getEntry(db: Firestore, id: unknown) {
  if (!validId(id)) throw new AdminError(400, "The submission ID is invalid.");
  return db.collection(COLLECTION).doc(id);
}

function readEntry(snap: DocumentSnapshot) {
  const record = snap.data();
  if (!record) throw new AdminError(404, "This submission is no longer available.");
  return record;
}

async function clearRetiredFiles(ref: DocumentSnapshot["ref"], paths: string[]) {
  if (!paths.length) return;
  if (await deleteFiles(kidsBucket(), Object.fromEntries(paths.map((path, index) => [index, path])))) {
    // The update can race with deletion of the entire submission.
    await ref.update({ retiredFiles: FieldValue.arrayRemove(...paths) }).catch(() => undefined);
  }
}

async function saveArtworkEdit(
  snap: DocumentSnapshot,
  input: Record<string, unknown>,
  edited?: { png: Buffer; adjustments: DrawingAdjustments },
) {
  const ref = snap.ref;
  const row = readEntry(snap);
  if (row.deleting || row.updatedAt?.toDate().toISOString() !== input.updatedAt) {
    throw new AdminError(409, "The submission changed. Refresh and try again.");
  }
  const status = STATUSES.find(option => option === input.status);
  if (!status) throw new AdminError(400, "Choose a production status.");
  const adminNotes = textField(input.adminNotes, 2000);
  const design = validateDesign(input.design);
  const before = row.design as Artwork["design"];
  const changed = (Object.keys(design) as (keyof Artwork["design"])[]).some(key => design[key] !== before[key]);
  const needsSilhouette = design.shape === "none" && row.review?.includes(LEGACY_NO_OUTLINE_REVIEW);
  if (!changed && !edited && !needsSilhouette) {
    await ref.update({ status, adminNotes, updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: snap.updateTime! });
    return;
  }
  const bucket = kidsBucket();
  const png = edited?.png ?? (await bucket.file(row.files.processed).download())[0];
  const generated = await buildArtwork(png, design, row as Artwork);
  if (!generated) throw new AdminError(400, "The drawing contains no visible lines.");
  const files = await storeFiles(bucket, `${COLLECTION}/${ref.id}/${randomUUID()}/`, generated);
  const preserved = new Set([row.files.original, row.files.parentPreview || row.files.preview, row.files.replacement]);
  const retired = Object.values(row.files).filter((value): value is string => typeof value === "string" && !preserved.has(value));

  try {
    await ref.firestore.runTransaction(async tx => {
      if (!(await tx.get(ref)).updateTime?.isEqual(snap.updateTime!)) throw new AdminError(409, "The submission changed. Refresh and try again.");
      tx.update(ref, {
        design, adminNotes, ...(edited ? { adjustments: edited.adjustments } : {}),
        files: { ...files, original: row.files.original, parentPreview: row.files.parentPreview || row.files.preview,
          ...(row.files.replacement ? { replacement: row.files.replacement } : {}) },
        ...(retired.length ? { retiredFiles: FieldValue.arrayUnion(...retired) } : {}),
        review: generated.review, status: generated.review.length || row.files.replacement ? "Needs Review" : "Submitted",
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (error) {
    await deleteFiles(bucket, files);
    throw error;
  }
  await clearRetiredFiles(ref, retired);
}

export async function GET(request: Request) {
  try {
    const db = kidsDb();
    await requireAdmin(db, request);
    const url = new URL(request.url);
    if (url.searchParams.get("adjustments") === "1") {
      const row = readEntry(await getEntry(db, url.searchParams.get("id")).get());
      if (row.deleting) throw new AdminError(404);
      return adminReply({ adjustments: row.adjustments ?? null });
    }
    const asset = url.searchParams.get("asset");
    if (asset) {
      if (!["original", "processed", "preview", "parentPreview", "production", "back", "replacement"].includes(asset)) throw new AdminError(404);
      const row = readEntry(await getEntry(db, url.searchParams.get("id")).get());
      const path = row.files?.[asset];
      if (row.deleting || typeof path !== "string" || !path.startsWith(`${COLLECTION}/${row.id}/`)) throw new AdminError(404);
      const file = kidsBucket().file(path);
      const part = url.searchParams.get("part");
      let originalSize: number | undefined;
      let range: { start: number; end: number; validation: false } | undefined;
      if (asset === "original") {
        originalSize = Number((await file.getMetadata())[0].size);
        if (part !== null) {
          const index = Number(part);
          const start = index * UPLOAD_PART_BYTES;
          if (!/^\d+$/.test(part) || !Number.isSafeInteger(index) || start >= originalSize) throw new AdminError(416);
          range = { start, end: Math.min(start + UPLOAD_PART_BYTES, originalSize) - 1, validation: false };
        } else if (originalSize > UPLOAD_PART_BYTES) {
          throw new AdminError(413, "Download this photo from Kids’ Artwork Admin.");
        }
      }
      const [data] = await file.download(range);
      const extension = path.split(".").pop() || "";
      const types: Record<string, string> = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp", heic: "image/heic", svg: "image/svg+xml" };
      const inline = url.searchParams.get("view") === "1" && ["png", "jpeg", "webp"].includes(extension);
      if (range && data.length !== range.end - range.start + 1) throw new AdminError(503, "The original photo could not be downloaded.");
      return new Response(new Uint8Array(data), { headers: {
        ...(originalSize !== undefined ? { "X-Original-Size": String(originalSize) } : {}),
        "Content-Type": types[extension] || "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${asset}-${row.id}.${extension}"`,
        "Cache-Control": "private, no-store",
        "Vary": "Cookie",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none'",
      } });
    }
    const [settings, entries] = await Promise.all([readKidsSettings(db), db.collection(COLLECTION).orderBy("createdAt", "desc").get()]);
    const rows = entries.docs.map(doc => {
      const { id, year, registrationId, parent, phone, child, title, notes, quantity, design, parentDesign, status, review, adminNotes, createdAt, updatedAt, files, deleting } = doc.data();
      return { id, year, registrationId, parent, phone, child, title, notes, design, parentDesign, status, review, adminNotes, deleting,
        quantity: ORNAMENT_QUANTITIES.find(option => option === quantity) ?? 1,
        createdAt: createdAt?.toDate().toISOString(), updatedAt: updatedAt?.toDate().toISOString(), galleryPublished: Boolean(doc.get("galleryPublishedAt")), files };
    });
    return adminReply({ settings, rows });
  } catch (error) { return kidsFailure(error); }
}

export async function POST(request: Request) {
  try {
    const db = kidsDb();
    await requireAdmin(db, request);
    if (request.headers.get("content-type")?.startsWith("multipart/form-data;")) {
      const form = await artworkForm(request, 2_010_000);
      const ref = getEntry(db, form.get("id"));
      const snap = await ref.get();
      const row = readEntry(snap);
      if (row.deleting) throw new AdminError(409, "This submission is being deleted.");
      if (form.get("action") === "editDrawing") {
        let input: Record<string, unknown>;
        try {
          const data = form.get("edit");
          if (typeof data !== "string" || data.length > 8_000) throw new Error();
          input = JSON.parse(data);
          if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error();
        } catch { throw new AdminError(400, "The artwork changes are invalid."); }
        const adjustments = parseAdjustments(form.get("adjustments"));
        const png = await processedImage(form.get("processed"));
        await saveArtworkEdit(snap, input, { png, adjustments });
        return adminReply({ ok: true });
      }
      const file = form.get("svg");
      if (!file || typeof file === "string" || file.size > 2_000_000) throw new AdminError(400, "Choose an SVG under 2 MB.");
      const svg = await file.text();
      if (!/^\s*(?:<\?xml[^?]*\?>\s*)?<svg[\s>]/.test(svg) || /<!DOCTYPE|<!ENTITY|<script\b|<foreignObject\b|\son[a-z]+\s*=/i.test(svg) ||
        XMLValidator.validate(svg) !== true) throw new AdminError(400, "Choose a valid SVG without executable content.");
      const bucket = kidsBucket();
      const path = `${COLLECTION}/${ref.id}/${randomUUID()}/replacement.svg`;
      await bucket.file(path).save(Buffer.from(svg), { resumable: false, metadata: { contentType: "image/svg+xml", cacheControl: "private, no-store" } });
      try {
        await db.runTransaction(async tx => {
          if (!(await tx.get(ref)).updateTime?.isEqual(snap.updateTime!)) throw new AdminError(409, "The submission changed. Refresh and try again.");
          tx.update(ref, {
            "files.replacement": path, status: "Needs Review", updatedAt: FieldValue.serverTimestamp(),
            ...(row.files.replacement ? { retiredFiles: FieldValue.arrayUnion(row.files.replacement) } : {}),
          });
        });
      } catch (error) {
        await deleteFiles(bucket, { replacement: path });
        throw error;
      }
      if (row.files.replacement) await clearRetiredFiles(ref, [row.files.replacement]);
      return adminReply({ ok: true });
    }
    const input = await adminBody(request);
    if (input.action === "settings") {
      await settingsRef(db).set(validateSettings(input));
      return adminReply({ ok: true });
    }
    const ref = getEntry(db, input.id);
    if (input.action === "delete") {
      const row = await db.runTransaction(async tx => {
        const current = readEntry(await tx.get(ref));
        if (!current.deleting) tx.update(ref, { deleting: true, galleryPublishedAt: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
        return current;
      });
      const bucket = kidsBucket();
      const paths = [...new Set([...Object.values(row.files), ...(row.retiredFiles || [])])];
      if (!paths.every((path): path is string => typeof path === "string" && path.startsWith(`${COLLECTION}/${ref.id}/`)) ||
        !await deleteFiles(bucket, Object.fromEntries(paths.map((path, index) => [index, path])))) {
        throw new AdminError(503, "Some files could not be removed. Retry deletion.");
      }
      await db.runTransaction(async tx => {
        if (!(await tx.get(ref)).exists) return;
        const counterRef = db.collection("_kidsChildCounts").doc(row.childKey);
        const counter = await tx.get(counterRef);
        tx.set(counterRef, { count: Math.max(0, Number(counter.data()?.count || 0) - 1) });
        tx.delete(ref);
      });
      return adminReply({ ok: true });
    }
    const snap = await ref.get();
    const row = readEntry(snap);
    if (row.deleting) throw new AdminError(409, "This submission is being deleted.");
    if (input.action === "showGallery") {
      if (input.parentPermission !== true || row.design?.backOnly !== true || !row.files?.preview) {
        throw new AdminError(400, "Confirm the parent agreed to share the front preview.");
      }
      await ref.update({ galleryPublishedAt: FieldValue.serverTimestamp(), galleryUseCurrentPreview: true, updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: snap.updateTime! });
      return adminReply({ ok: true });
    }
    if (input.action === "hideGallery") {
      await ref.update({ galleryPublishedAt: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: snap.updateTime! });
      return adminReply({ ok: true });
    }
    if (input.action === "link") {
      await db.runTransaction(async tx => {
        const current = readEntry(await tx.get(ref));
        if (current.deleting) throw new AdminError(409, "This submission is being deleted.");
        if (!current.parent || !current.phone) throw new AdminError(409, "This submission has no parent contact details to match.");
        const event = (await tx.get(db.doc("eventSettings/current"))).data();
        if (current.year !== EVENT_YEAR) throw new AdminError(409, "Matching is only available for the current RSVP event year.");
        const registrations = await tx.get(db.collection("registrations").where("event", "==", getCurrentEventName(event)));
        const matches = registrations.docs.filter(reg => {
          const data = reg.data();
          return (data.type == null || data.type === "full_rsvp") && normalizeUsPhone(data.phone) === current.phone &&
            normalizeGuestName(data.name) === normalizeGuestName(current.parent);
        });
        if (matches.length !== 1) throw new AdminError(409, "There is no unique current RSVP matching the parent’s name and phone.");
        tx.update(ref, { registrationId: matches[0].id, updatedAt: FieldValue.serverTimestamp() });
      });
      return adminReply({ ok: true });
    }
    if (input.action !== "edit") throw new AdminError(400);
    await saveArtworkEdit(snap, input);
    return adminReply({ ok: true });
  } catch (error) { return kidsFailure(error); }
}
