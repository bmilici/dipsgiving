import sharp from "sharp";
import { productionLettering } from "./lettering";
import { checkPlacement, extentFor, inkGeometry, outlineFor, physicalScale, precision, transformPoint, type Design } from "./shapes";
import { engravingImage, labelPositions, personalization, textElements, WOOD_DEFS } from "./svg";

const NS = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';

export async function buildArtwork(png: Buffer, design: Design, labels: { child: string; title: string; year: number }) {
  const { data, info } = await sharp(png, { limitInputPixels: 800 * 800 }).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  // Derive geometry from the same normalized black strokes that are exported.
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] * (255 - Math.min(data[i], data[i + 1], data[i + 2])) / 255;
    data[i] = data[i + 1] = data[i + 2] = 0;
    data[i + 3] = alpha >= 64 ? 255 : 0;
  }
  const normalizedInk = inkGeometry(data, width, height);
  if (!normalizedInk.points.length) return null;
  const processed = await sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
  const path = outlineFor(normalizedInk, design, width, height);
  const bounds = path && design.shape === "custom" ? extentFor(path) : { left: 0, top: 0, right: 100, bottom: 100 };
  const maskLeft = Math.floor(Math.min(-1, bounds.left - 1));
  const maskTop = Math.floor(Math.min(-1, bounds.top - 1));
  const maskWidth = Math.ceil(Math.max(101, bounds.right + 1) - maskLeft);
  const maskHeight = Math.ceil(Math.max(101, bounds.bottom + 1) - maskTop);
  const resolution = 6;
  const mask = path ? await sharp(Buffer.from(`<svg ${NS} width="${maskWidth * resolution}" height="${maskHeight * resolution}" viewBox="${maskLeft} ${maskTop} ${maskWidth} ${maskHeight}"><path d="${path}" fill="white"/></svg>`))
    .toColourspace("srgb").ensureAlpha().raw().toBuffer() : null;
  const inside = (x: number, y: number) => {
    const col = Math.floor((x - maskLeft) * resolution);
    const row = Math.floor((y - maskTop) * resolution);
    return Boolean(mask && col >= 0 && col < maskWidth * resolution && row >= 0 && row < maskHeight * resolution &&
      mask[(row * maskWidth * resolution + col) * 4 + 3] >= 128);
  };
  const { review, holeFits, hx, hy, radius } = checkPlacement(normalizedInk, design, width, height, path, inside);
  const front = labelPositions(personalization(design, labels, "front"), "front");
  const rear = labelPositions(personalization(design, labels, "back"), "back", 50, 50);
  const movedInk = normalizedInk.points.map(point => transformPoint(point, design, width, height));
  if ([...front, ...rear].some(({ line, x, y, fontSize }) => {
    const half = Array.from(line).length * fontSize * 0.39;
    return path && [x - half, x, x + half].some(col => !inside(col, y) || !inside(col, y - fontSize));
  }) || front.some(({ line, x, y, fontSize }) => movedInk.some(([u, v]) =>
    Math.abs(u - x) <= Array.from(line).length * fontSize * 0.39 && v <= y && v >= y - fontSize))) {
    review.push("Personalization may overlap artwork or the cutting edge.");
  }
  const frontLettering = productionLettering(front);
  const backLettering = productionLettering(rear);
  if (frontLettering.usesText || backLettering.usesText) {
    review.push("Some lettering uses editable text. Check the font or convert the text to paths in LightBurn.");
  }
  const cut = path && !(design.shape === "custom" && review.length) ? `<path d="${path}" fill="none" stroke="#FF0000" stroke-width=".1"/>` : "";
  const circle = (color: string, fill = "none", strokeWidth = ".1") =>
    `<circle cx="${precision(hx)}" cy="${precision(hy)}" r="${precision(radius)}" fill="${fill}" stroke="${color}" stroke-width="${strokeWidth}"/>`;
  const hole = design.hole && holeFits && cut ? circle("#0000FF") : "";
  const art = engravingImage(`data:image/png;base64,${processed.toString("base64")}`, design, width, height);
  const corners = ([[0, 0], [width, 0], [width, height], [0, height]] as [number, number][]).map(point => transformPoint(point, design, width, height));
  const left = Math.floor(Math.min(bounds.left, ...corners.map(point => point[0])));
  const top = Math.floor(Math.min(bounds.top, ...corners.map(point => point[1])));
  const viewWidth = Math.ceil(Math.max(bounds.right, ...corners.map(point => point[0]))) - left;
  const viewHeight = Math.ceil(Math.max(bounds.bottom, ...corners.map(point => point[1]))) - top;
  const mm = physicalScale(design, path);
  const document = (content: string) => Buffer.from(`<svg ${NS} width="${precision(viewWidth * mm)}mm" height="${precision(viewHeight * mm)}mm" viewBox="${left} ${top} ${viewWidth} ${viewHeight}">${content}</svg>`);
  const production = document(art + frontLettering.elements + cut + hole);
  const back = rear.length ? document(backLettering.elements) : null;
  const stroke = design.woodPreview ? "#965927" : "#000";
  const wood = path ? `<path d="${path}" fill="${design.woodPreview ? "url(#doodleWood)" : "#fff"}" stroke="${stroke}" stroke-width=".65"/>${design.woodPreview ? `<path d="${path}" fill="url(#doodleGrain)"/>` : ""}` : "";
  const previewSource = `<svg ${NS} width="580" height="580" viewBox="0 0 100 100"><defs>${WOOD_DEFS}${path ? `<clipPath id="ornament"><path d="${path}"/></clipPath>` : ""}</defs>
    ${wood}<g opacity="${design.woodPreview ? ".84" : "1"}" ${path ? 'clip-path="url(#ornament)"' : ""}>${art}</g>${textElements(front, design.woodPreview ? "#452c21" : "#000")}${design.hole && holeFits ? circle(stroke, design.woodPreview ? "#fff8eb" : "#fff", ".65") : ""}</svg>`;
  const preview = await sharp(Buffer.from(previewSource)).png().toBuffer();
  return { processed, preview, production, back, review };
}
