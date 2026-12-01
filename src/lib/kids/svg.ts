import { type Design, precision } from "./shapes";

type Labels = { child: string; title: string; year: number };
const escape = (text: string) => text.replace(/[<>&"']/g, char => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char] || "");

export function personalization(design: Design, labels: Labels, side: "front" | "back") {
  if (side === "back") {
    const message = design.backMessage?.trim().replace(/\s+/g, " ").match(/.{1,24}(?:\s|$)|.{1,24}/gu) ?? [];
    return [
      design.back && design.includeName ? labels.child : "",
      design.backOnly && design.includeTitle ? labels.title : "",
      design.back && design.includeYear ? `Dipsgiving ${labels.year}` : "",
      design.includeChristmas ? "Christmas 2026" : "",
      ...message.map(line => line.trim()),
    ].filter(Boolean);
  }
  if (design.backOnly) return [];
  return [
    design.includeTitle ? labels.title : "",
    !design.back && design.includeName ? labels.child : "",
    !design.back && design.includeYear ? `Dipsgiving ${labels.year}` : "",
  ].filter(Boolean);
}

export function labelPositions(lines: string[], side: "front" | "back", x = 50, bottom = side === "back" ? 50 : 79, width = 52) {
  return lines.map((line, i) => {
    const fontSize = Math.min(4.3, width / Math.max(1, Array.from(line).length * 0.76));
    return { line, x, y: side === "front" ? bottom - (lines.length - i - 1) * 5.5 : bottom + (i - (lines.length - 1) / 2) * 5.5, fontSize };
  });
}

export function textElements(lines: ReturnType<typeof labelPositions>, color: string) {
  return lines.map(({ line, x, y, fontSize }) =>
    `<text x="${precision(x)}" y="${precision(y)}" text-anchor="middle" font-family="Bree Serif, serif" font-size="${precision(fontSize)}" fill="${color}">${escape(line)}</text>`).join("");
}

export function engravingImage(source: string, design: Design, width: number, height: number) {
  const factor = design.scale / Math.max(width, height);
  return `<image xlink:href="${source}" x="${precision(-width * factor / 2)}" y="${precision(-height * factor / 2)}" width="${precision(width * factor)}" height="${precision(height * factor)}" transform="translate(${design.x} ${design.y}) rotate(${design.rotation})"/>`;
}

export const WOOD_DEFS = `<linearGradient id="doodleWood" x2=".8" y2="1"><stop stop-color="#f9e9c8"/><stop offset=".55" stop-color="#edc895"/><stop offset="1" stop-color="#dca878"/></linearGradient>
<pattern id="doodleGrain" width="100" height="13" patternUnits="userSpaceOnUse"><path d="M-5 3C30 8 57 -1 106 4M-5 9C25 14 67 4 106 10" stroke="#885630" stroke-opacity=".15" stroke-width=".35" fill="none"/></pattern>`;
