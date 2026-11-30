import { connection } from "next/server";
import type { Firestore } from "firebase-admin/firestore";
import { EVENT_YEAR } from "@/lib/eventSchedule";
import { AdminError } from "@/lib/rsvp/admin-session";
import { getRsvpDb } from "@/lib/rsvp/db";
import { DEFAULT_COPY, MAX_UPLOAD, SHAPE_IDS, type KidsSettings } from "./shapes";

export function kidsRuntimeEnabled() {
  return (process.env.VERCEL_ENV === "production" && process.env.DIPSGIVING_KIDS_PRODUCTION === "true") ||
    (!process.env.VERCEL && !process.env.VERCEL_ENV && process.env.DIPSGIVING_RSVP_LOOKUP_LOCAL_TEST === "true" &&
      process.env.DIPSGIVING_KIDS_LOCAL === "true");
}

export function kidsDb() {
  if (!kidsRuntimeEnabled()) throw new AdminError(404, "The Kids! workshop is unavailable.");
  return getRsvpDb();
}

export function defaultKidsSettings(): KidsSettings {
  const local = process.env.DIPSGIVING_KIDS_LOCAL === "true" && !process.env.VERCEL_ENV;
  return { ...DEFAULT_COPY, enabled: local, open: local, deadline: "", year: EVENT_YEAR, maxPerChild: 3, shapes: SHAPE_IDS, size: 125, maxUpload: MAX_UPLOAD };
}

export const settingsRef = (db: Firestore) => db.collection("_kidsSettings").doc("current");

export async function readKidsSettings(db: Firestore) {
  const snap = await settingsRef(db).get();
  return { ...defaultKidsSettings(), ...snap.data() };
}

export async function navigationKidsEnabled() {
  if (!kidsRuntimeEnabled()) return false;
  await connection();
  try { return (await readKidsSettings(kidsDb())).enabled; }
  catch { return false; }
}
