import { adminReply } from "@/lib/rsvp/admin-session";
import { kidsDb, readKidsSettings } from "@/lib/kids/config";
import { kidsFailure, submitArtwork } from "@/lib/kids/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const db = kidsDb();
    await submitArtwork(request, db, await readKidsSettings(db));
    return adminReply({ ok: true });
  } catch (error) { return kidsFailure(error); }
}
