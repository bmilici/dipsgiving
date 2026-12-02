import createQrCode from "qrcode-generator";
import { engravingLineWidth, productionLettering } from "../kids/lettering";
import { BASE_HEIGHT_MM, BASE_WIDTH_MM, BOARD_MM, DEFAULT_STOCK_MM, SIGN_GAP_MM, SIGN_WIDTH_MM, SIGN_HEIGHT_MM, SLOT_CLEARANCE_MM, TAB_WIDTH_MM, type planStandSheets } from "./layout";

export type DipSign = { id: string; dip_name: string };
export const VOTING_URL = "https://www.dipsgiving.com/vote";
const ENGRAVE = "#000000";
const CUT = "#FF0000";
const QR_BOX = 34;
const QUIET_MODULES = 4;

function document(width: number, height: number, content: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">${content}</svg>`;
}

// Put each row of adjacent QR modules into a single closed filled run.
function qrPath(dipId: string) {
  const code = createQrCode(0, "M");
  const url = new URL(VOTING_URL);
  url.searchParams.set("dip", dipId);
  code.addData(url.href);
  code.make();
  const size = code.getModuleCount();
  const paths: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size;) {
      if (!code.isDark(y, x)) { x++; continue; }
      const start = x;
      while (x < size && code.isDark(y, x)) x++;
      paths.push(`M${start} ${y}h${x - start}v1H${start}Z`);
    }
  }
  const moduleSize = QR_BOX / (size + QUIET_MODULES * 2);
  const x = (SIGN_WIDTH_MM - QR_BOX) / 2 + QUIET_MODULES * moduleSize;
  const y = 37 + QUIET_MODULES * moduleSize;
  return `<path fill="${ENGRAVE}" transform="translate(${x} ${y}) scale(${moduleSize})" d="${paths.join("")}"/>`;
}

function nameLines(name: string) {
  const text = name.trim().replace(/\s+/g, " ");
  const chars = Array.from(text);
  if (chars.length <= 25) return [text];
  const candidates = chars.flatMap((char, i) => char === " " ? [i] : []);
  const center = chars.length / 2;
  const split = candidates.sort((a, b) => Math.abs(a - center) - Math.abs(b - center))[0] ?? Math.ceil(center);
  return [chars.slice(0, split).join("").trim(), chars.slice(split).join("").trim()].filter(Boolean);
}

function signContent(dip: DipSign, stock: number) {
  const lines = nameLines(dip.dip_name);
  const fontSize = Math.min(7.2, 86 / Math.max(...lines.map(line => engravingLineWidth(line, 1)), 1));
  const lettering = productionLettering([
    { line: "Dipsgiving", x: 50, y: 15, fontSize: 9 },
    ...lines.map((line, i) => ({ line, x: 50, y: 25 + i * 7, fontSize })),
  ], ENGRAVE).elements;
  const tabLeft = (SIGN_WIDTH_MM - TAB_WIDTH_MM) / 2;
  const tabRight = tabLeft + TAB_WIDTH_MM;
  const outline = `<path d="M0 0H${SIGN_WIDTH_MM}V${SIGN_HEIGHT_MM}H${tabRight}v${stock}H${tabLeft}v-${stock}H0Z" fill="none" stroke="${CUT}" stroke-width=".1"/>`;
  return lettering + qrPath(dip.id) + outline;
}

function baseContent(stock: number) {
  const slotWidth = TAB_WIDTH_MM + SLOT_CLEARANCE_MM;
  const slotHeight = stock + SLOT_CLEARANCE_MM;
  const x = (BASE_WIDTH_MM - slotWidth) / 2;
  const y = (BASE_HEIGHT_MM - slotHeight) / 2;
  const cut = `fill="none" stroke="${CUT}" stroke-width=".1"`;
  return `<path d="M${x} ${y}h${slotWidth}v${slotHeight}H${x}Z" ${cut}/>` +
    `<path d="M0 0H${BASE_WIDTH_MM}V${BASE_HEIGHT_MM}H0Z" ${cut}/>`;
}

export function singleSignSvg(dip: DipSign, stock = DEFAULT_STOCK_MM) {
  const baseY = SIGN_HEIGHT_MM + stock + SIGN_GAP_MM;
  return document(SIGN_WIDTH_MM, baseY + BASE_HEIGHT_MM, signContent(dip, stock) +
    `<g transform="translate(${(SIGN_WIDTH_MM - BASE_WIDTH_MM) / 2} ${baseY})">${baseContent(stock)}</g>`);
}

export function sheetSvg(sheet: ReturnType<typeof planStandSheets<DipSign>>[number], stock = DEFAULT_STOCK_MM) {
  const signs = sheet.signs.map(slot => {
    const transform = slot.rotated ? `translate(${Number((slot.x + SIGN_HEIGHT_MM).toFixed(3))} ${slot.y}) rotate(90)` : `translate(${slot.x} ${slot.y})`;
    return `<g transform="${transform}">${signContent(slot.item, stock)}</g>`;
  });
  const bases = sheet.bases.map(base => {
    const transform = base.w === BASE_WIDTH_MM ? `translate(${base.x} ${base.y})` : `translate(${base.x + base.w} ${base.y}) rotate(90)`;
    return `<g transform="${transform}">${baseContent(stock)}</g>`;
  });
  return document(BOARD_MM, BOARD_MM, [...signs, ...bases].join(""));
}
