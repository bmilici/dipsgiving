import { GET as dipFeed } from "@/app/api/dips/route";
import { boardLayout, BOARD_MIN_MARGIN_MM, BOARD_MM, planSheets, SIGN_GAP_MM } from "@/lib/dip-signs/layout";
import { sheetSvg, singleSignSvg, type DipSign } from "@/lib/dip-signs/svg";
import { adminFailure, AdminError, adminReply, requireAdmin } from "@/lib/rsvp/admin-session";
import { getRsvpDb } from "@/lib/rsvp/db";

export const runtime = "nodejs";

function download(svg: string, filename: string) {
  return new Response(svg, { headers: {
    "Content-Type": "image/svg+xml",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store, private",
    "X-Content-Type-Options": "nosniff",
  } });
}

export async function GET(request: Request) {
  try {
    await requireAdmin(getRsvpDb(), request);
    const url = new URL(request.url);
    const feed = await dipFeed(new Request(new URL("/api/dips?event=current", url)));
    if (!feed.ok) throw new AdminError(503, "The confirmed dip list is temporarily unavailable.");
    const { dips } = await feed.json() as { dips: DipSign[] };
    const signs = [...dips].sort((a, b) => a.dip_name.localeCompare(b.dip_name) || a.id.localeCompare(b.id));
    const sheets = planSheets(signs);
    const dip = url.searchParams.get("dip");
    const sheet = url.searchParams.get("sheet");
    if (dip !== null) {
      const sign = signs.find(dipSign => dipSign.id === dip);
      if (!sign) throw new AdminError(404, "This dip is no longer eligible.");
      const safeName = sign.dip_name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
      return download(singleSignSvg(sign), `dip-sign-${safeName || "artwork"}.svg`);
    }
    if (sheet !== null) {
      const layout = /^\d+$/.test(sheet) ? sheets.find(entry => entry.number === Number(sheet)) : undefined;
      if (!layout) throw new AdminError(404, "This sheet is unavailable.");
      return download(sheetSvg(layout), `dip-signs-sheet-${layout.number}.svg`);
    }
    return adminReply({
      signs: signs.map(({ id, dip_name }) => ({ id, dip_name })),
      board: BOARD_MM, spacing: SIGN_GAP_MM, margin: BOARD_MIN_MARGIN_MM, capacity: boardLayout().length,
      sheets: sheets.map(({ number, signs }) => ({ number, count: signs.length, rotated: signs.filter(sign => sign.rotated).length })),
    });
  } catch (error) {
    return adminFailure(error);
  }
}
