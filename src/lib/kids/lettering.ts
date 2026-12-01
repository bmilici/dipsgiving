import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse, type Font } from "opentype.js";
import { type labelPositions, textElements } from "./svg";

type Line = ReturnType<typeof labelPositions>[number];
let fonts: Font[] | undefined;

function engravingFonts() {
  if (!fonts) {
    const directory = join(process.cwd(), "node_modules/@fontsource/bree-serif/files");
    const latin = readFileSync(join(directory, "bree-serif-latin-400-normal.woff"));
    const extendedLatin = readFileSync(join(directory, "bree-serif-latin-ext-400-normal.woff"));
    fonts = [latin, extendedLatin].map(buffer => parse(Uint8Array.from(buffer).buffer));
  }
  return fonts;
}

export function productionLettering(lines: Line[], color = "#00FF00") {
  let usesText = false;
  let elements = "";
  for (const line of lines) {
    const fonts = engravingFonts();
    const characters = Array.from(line.line.normalize("NFC"));
    const glyphs = characters.map(char => {
      const font = fonts.find(candidate => candidate.charToGlyphIndex(char) !== 0);
      return font ? { font, glyph: font.charToGlyph(char) } : null;
    });
    if (glyphs.some(glyph => glyph === null)) {
      usesText = true;
      elements += textElements([line], color);
      continue;
    }
    const letters = glyphs.filter(glyph => glyph !== null);
    const advances = letters.map(({ font, glyph }, i) => {
      const following = letters[i + 1];
      const kerning = following?.font === font ? font.getKerningValue(glyph, following.glyph) : 0;
      return ((glyph.advanceWidth ?? 0) + kerning) * line.fontSize / font.unitsPerEm;
    });
    let x = line.x - advances.reduce((total, advance) => total + advance, 0) / 2;
    const paths = letters.map(({ glyph }, i) => {
      const path = glyph.getPath(x, line.y, line.fontSize).toPathData(3);
      x += advances[i];
      return path;
    }).join("");
    elements += `<path fill="${color}" d="${paths}"/>`;
  }
  return { elements, usesText };
}
