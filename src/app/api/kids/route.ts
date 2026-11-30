import { adminReply } from "@/lib/rsvp/admin-session";
import { kidsDb, readKidsSettings } from "@/lib/kids/config";
import { kidsFailure, stageArtworkPart, submitArtwork } from "@/lib/kids/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const db = kidsDb();
    const settings = await readKidsSettings(db);
    if (new URL(request.url).searchParams.get("upload") === "part") await stageArtworkPart(request, db, settings);
    else await submitArtwork(request, db, settings);
    return adminReply({ ok: true });
  } catch (error) { return kidsFailure(error); }
}
