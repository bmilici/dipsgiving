import { kidsDb, readKidsSettings } from "@/lib/kids/config";
import { publicPreviewPath } from "@/lib/kids/gallery";
import { COLLECTION, kidsBucket, validId } from "@/lib/kids/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const { id } = await params;
    if (!validId(id)) return new Response(null, { status: 404, headers });
    const db = kidsDb();
    const [settings, snapshot] = await Promise.all([readKidsSettings(db), db.collection(COLLECTION).doc(id).get()]);
    const path = publicPreviewPath(id, snapshot.data());
    if (!settings.enabled || !path) return new Response(null, { status: 404, headers });
    const [data] = await kidsBucket().file(path).download();
    return new Response(new Uint8Array(data), { headers: { ...headers, "Content-Type": "image/png" } });
  } catch {
    return new Response(null, { status: 404, headers });
  }
}
