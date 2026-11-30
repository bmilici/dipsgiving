import assert from "node:assert/strict";
import test from "node:test";
import { cleanInk, cropPixels } from "../src/lib/kids/cleanup.ts";

const width = 240;
const height = 200;
const inside = (x, y, left, top, right, bottom) => x >= left && x < right && y >= top && y < bottom;

function extract(photo, sensitivity = 55) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tone = photo(x, y);
      pixels.set(typeof tone === "number" ? [tone, tone, tone, 255] : [...tone, 255], (y * width + x) * 4);
    }
  }
  const ink = cleanInk(pixels, width, height, sensitivity);
  return (x, y) => ink[(y * width + x) * 4 + 3];
}

test("uneven lighting, a cast shadow and a visible paper edge are cleared", () => {
  const ink = extract((x, y) => {
    if (x < 17 || y < 13 || x >= 226) return 54;
    const paper = 247 - Math.floor(x / 7) - (x < 118 ? 54 : 0) + (x * 17 + y * 23) % 7 - 3;
    if (inside(x, y, 55, 76, 58, 133) || inside(x, y, 162, 76, 166, 133)) return 46;
    return paper;
  });
  for (const [x, y] of [[10, 80], [16, 80], [17, 80], [50, 80], [117, 85], [118, 85], [177, 160], [225, 150], [226, 150]]) {
    assert.equal(ink(x, y), 0, `unwanted mark at ${x},${y}`);
  }
  assert.equal(ink(56, 100), 255);
  assert.equal(ink(163, 100), 255);
});

test("long repeat rules are suppressed while ink crossings, dots and fine lashes survive", () => {
  const ink = extract((x, y) => {
    if (inside(x, y, 65, 35, 68, 165) || (x === 94 && y === 94) || (x === 124 && y >= 88 && y < 95)) return 35;
    if (x === 193 && y === 186) return 226;
    if (y >= 20 && y <= 180 && y % 20 === 0) return [175, 193, 211];
    return 247 + (x * 13 + y * 17) % 6;
  });
  for (const y of [20, 40, 60, 80, 100, 120, 140, 160, 180]) assert.equal(ink(110, y), 0);
  assert.equal(ink(66, 80), 255);
  assert.equal(ink(94, 94), 255);
  assert.equal(ink(124, 91), 255);
  assert.equal(ink(193, 186), 0);
});

test("faint pencil is detected at default sensitivity and sensitivity can recover lighter pencil", () => {
  const photo = (x, y) => x > 50 && x < 190 ? (y === 90 ? 221 : y === 104 ? 237 : 248) : 248;
  assert.equal(extract(photo)(105, 90), 255);
  assert.equal(extract(photo)(105, 104), 0);
  assert.equal(extract(photo, 85)(105, 104), 255);
});

test("the saved crop uses original-photo coordinates", () => {
  assert.deepEqual(cropPixels({ left: .125, top: .2, right: .875, bottom: .9 }, 240, 200),
    { left: 30, top: 40, width: 180, height: 140 });
});


test("solid marker fill remains intact", () => {
  const ink = extract((x, y) => (x - 100) ** 2 + (y - 90) ** 2 < 26 ** 2 ? 35 : 249);
  assert.equal(ink(100, 90), 255);
  assert.equal(ink(100, 75), 255);
  assert.equal(ink(100, 115), 255);
  assert.equal(ink(100, 117), 0);
});
