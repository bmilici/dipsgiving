import { GET as dipFeed } from "@/app/api/dips/route";
import { BOARD_MIN_MARGIN_MM, BOARD_MM, DEFAULT_STOCK_MM, MAX_STOCK_MM, planStandSheets, SIGN_GAP_MM, STAND_SHEET_CAPACITY } from "@/lib/dip-signs/layout";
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
  if (process.env.VERCEL_ENV === "production") return adminReply({ error: "Not found." }, 404);
  try {
    await requireAdmin(getRsvpDb(), request);
    const url = new URL(request.url);
    const feed = await dipFeed(new Request(new URL("/api/dips?event=current", url)));
    if (!feed.ok) throw new AdminError(503, "The confirmed dip list is temporarily unavailable.");
    const { dips } = await feed.json() as { dips: DipSign[] };
    const signs = [...dips].sort((a, b) => a.dip_name.localeCompare(b.dip_name) || a.id.localeCompare(b.id));
    const sheets = planStandSheets(signs);
    const stock = Number(url.searchParams.get("stock") ?? DEFAULT_STOCK_MM);
    if (!Number.isFinite(stock) || stock < 2 || stock > MAX_STOCK_MM) {
      throw new AdminError(400, "Wood thickness must be between 2 and 6 mm.");
    }
    const selectedIds = url.searchParams.getAll("selected");
    if (selectedIds.length) {
      const ids = new Set(selectedIds);
      if (selectedIds.length > STAND_SHEET_CAPACITY || ids.size !== selectedIds.length) {
        throw new AdminError(400, `Choose up to ${STAND_SHEET_CAPACITY} distinct dips for a custom sheet.`);
      }
      const selected = signs.filter(sign => ids.has(sign.id));
      if (selected.length !== ids.size) throw new AdminError(404, "One or more selected dips are no longer eligible.");
      const [layout] = planStandSheets(selected);
      return download(sheetSvg(layout, stock), "dip-signs-custom-sheet.svg");
    }
    const dip = url.searchParams.get("dip");
    const sheet = url.searchParams.get("sheet");
    if (dip !== null) {
      const sign = signs.find(dipSign => dipSign.id === dip);
      if (!sign) throw new AdminError(404, "This dip is no longer eligible.");
      const safeName = sign.dip_name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
      return download(singleSignSvg(sign, stock), `dip-sign-${safeName || "artwork"}.svg`);
    }
    if (sheet !== null) {
      const layout = /^\d+$/.test(sheet) ? sheets.find(entry => entry.number === Number(sheet)) : undefined;
      if (!layout) throw new AdminError(404, "This sheet is unavailable.");
      return download(sheetSvg(layout, stock), `dip-signs-sheet-${layout.number}.svg`);
    }
    return adminReply({
      signs: signs.map(({ id, dip_name }) => ({ id, dip_name })),
      board: BOARD_MM, spacing: SIGN_GAP_MM, margin: BOARD_MIN_MARGIN_MM, capacity: STAND_SHEET_CAPACITY,
      sheets: sheets.map(({ number, signs }) => ({ number, count: signs.length, rotated: signs.filter(sign => sign.rotated).length })),
    });
  } catch (error) {
    return adminFailure(error);
  }
}
