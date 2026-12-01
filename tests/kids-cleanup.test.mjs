import { DEFAULT_DRAWING_CONTRAST } from "../src/lib/kids/shapes.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { cleanInk, cropPixels, moveCrop, resizeCrop, FULL_PHOTO } from "../src/lib/kids/cleanup.ts";

function extract(width, height, pixel, sensitivity = 55, reducePaperMarks = false) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tone = pixel(x, y);
      rgba.set(typeof tone === "number" ? [tone, tone, tone, 255] : [...tone, 255], (y * width + x) * 4);
    }
  }
  return cleanInk(rgba, width, height, sensitivity, reducePaperMarks);
}

test("original threshold preserves dark dots, colored ink and fine lines as black pixels", () => {
  const marks = new Map([[2, 55], [6, 184], [10, [230, 35, 220]], [11, 80], [12, 140], [20, 196]]);
  const pixels = extract(24, 3, (x, y) => y === 1 ? marks.get(x) ?? 247 : 247);
  const expected = new Uint8ClampedArray(pixels.length);
  for (const x of [2, 6, 10, 11, 12]) expected[(24 + x) * 4 + 3] = 255;
  assert.deepEqual(pixels, expected);
});

test("drawing sensitivity reuses the historical local-contrast and brightness limits", () => {
  const photo = (x, y) => y === 10 ? (x < 20 ? 197 : 182) : 251;
  const alpha = (sensitivity, x) => extract(40, 21, photo, sensitivity)[(10 * 40 + x) * 4 + 3];
  assert.equal(alpha(55, 10), 0);
  assert.equal(alpha(55, 30), 255);
  assert.equal(alpha(85, 10), 255);
  assert.equal(alpha(0, 30), 0);
});

test("original low-light and background behavior stays available for manual cropping", () => {
  const pixels = extract(32, 20, (x, y) => x < 8 ? 61 : y < 10 ? 155 : 247);
  const at = (x, y) => pixels[(y * 32 + x) * 4 + 3];
  assert.equal(at(0, 0), 255);
  assert.equal(at(28, 1), 0);
  assert.equal(at(28, 8), 255);
  assert.equal(at(28, 16), 0);
});

test("the saved crop uses original-photo coordinates", () => {
  assert.deepEqual(cropPixels({ left: .125, top: .2, right: .875, bottom: .9 }, 240, 200),
    { left: 30, top: 40, width: 180, height: 140 });
});


test("crop corners and edges resize independently without a fixed aspect ratio", () => {
  const crop = resizeCrop(FULL_PHOTO, "top-left", .18, .29);
  assert.deepEqual(crop, { left: .18, top: .29, right: 1, bottom: 1 });
  assert.deepEqual(resizeCrop(crop, "right", -.25, -.2), { ...crop, right: .75 });
  assert.equal(resizeCrop(crop, "left", 2, 0).left, .95);
  assert.equal(resizeCrop(crop, "top", 0, -2).top, 0);
});

test("moving the crop preserves its size and keeps every edge on the photo", () => {
  const crop = { left: .25, top: .25, right: .75, bottom: .875 };
  assert.deepEqual(moveCrop(crop, .75, -1), { left: .5, top: 0, right: 1, bottom: .625 });
});


test("optional paper cleanup removes fold and faint specks while keeping dark details", () => {
  const photo = (x, y) => {
    if (x === 20 && y === 29) return 176;
    if (x === 26 && y === 29) return 65;
    if (x === 33 && y >= 26 && y < 33) return 175;
    return y < 20 ? 181 : 227;
  };
  const original = extract(48, 40, photo);
  const cleaned = extract(48, 40, photo, 55, true);
  const at = (rgba, x, y) => rgba[(y * 48 + x) * 4 + 3];
  assert.equal(at(original, 11, 19), 255);
  assert.equal(at(cleaned, 11, 19), 0);
  assert.equal(at(original, 20, 29), 255);
  assert.equal(at(cleaned, 20, 29), 0);
  assert.equal(at(cleaned, 26, 29), 255);
  assert.equal(at(cleaned, 33, 29), 255);
});

test("zero-sensitivity default retains dark marker and omits faint paper marks", () => {
  assert.equal(DEFAULT_DRAWING_CONTRAST, 0);
  const pixels = extract(40, 21, (x, y) => {
    if (y === 10 && x > 7 && x < 20) return 76;
    if (y === 12 && x > 24 && x < 33) return 181;
    return 245;
  }, DEFAULT_DRAWING_CONTRAST);
  assert.equal(pixels[(10 * 40 + 12) * 4 + 3], 255);
  assert.equal(pixels[(12 * 40 + 28) * 4 + 3], 0);
});
