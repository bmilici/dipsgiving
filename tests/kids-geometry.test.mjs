import assert from "node:assert/strict";
import test from "node:test";
import { inkGeometry, outlineFor, extentFor, physicalScale, fitDesign, SHAPE_IDS, OFFERED_SHAPES, SHAPES } from "../src/lib/kids/shapes.ts";

function ink(width, height, filled) {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (filled(x, y)) rgba[(y * width + x) * 4 + 3] = 255;
    }
  }
  return inkGeometry(rgba, width, height);
}

test("predefined cutting shapes each have one closed exterior", () => {
  for (const shape of SHAPE_IDS.filter(shape => shape !== "none" && shape !== "custom")) {
    const path = SHAPES[shape].path;
    assert.match(path, /^M[^MZ]+Z$/, shape);
  }
});

test("custom contour follows a connected concavity and adds material around the ink", () => {
  const design = fitDesign("custom", 125);
  const drawing = ink(100, 100, (x, y) => x >= 10 && x < 90 && y >= 10 && y < 90 &&
    (x < 20 || x >= 80 || y >= 80));
  assert.equal(drawing.components, 1);
  const path = outlineFor(drawing, design, 100, 100);
  assert.match(path, /^M[^MZ]+Z$/);
  const { left, right, top, bottom } = extentFor(path);
  const mm = physicalScale(design, path);
  assert.equal(Math.round(Math.max(right - left, bottom - top) * mm), 125);
  const border = (50 - 40 * design.scale / 100 - left) * mm;
  assert.ok(border >= 2 && border <= 5, `physical border was ${border} mm`);
  const vertices = path.slice(1, -1).split("L").map(pair => pair.split(" ").map(Number));
  assert.ok(vertices.some(([x, y]) => x > 25 && x < 75 && y > 65), "exterior path follows the inside of the U");
});

test("disconnected outer marks prevent an automatic silhouette cut", () => {
  const drawing = ink(100, 100, (x, y) => (x < 7 || x > 92) && y > 15 && y < 85);
  assert.equal(drawing.components, 2);
  assert.equal(outlineFor(drawing, fitDesign("none", 125), 100, 100), "");
});


test("only the selected ornament shapes appear in new submissions", () => {
  assert.deepEqual(OFFERED_SHAPES, ["ball", "bell", "tree", "star", "wreath", "heart", "gift", "none"]);
  for (const id of ["stocking", "gingerbread", "snowman", "cane", "snowflake", "custom"]) {
    assert.ok(SHAPES[id], "previous submissions must still resolve their shape");
    assert.ok(!OFFERED_SHAPES.includes(id));
  }
});


test("No Outline follows one closed drawing and keeps disconnected interior details", () => {
  const width = 100;
  const drawing = ink(width, width, (x, y) => ((x >= 10 && x < 90) && (y >= 12 && y < 88) &&
    (x < 13 || x >= 87 || y < 15 || y >= 85)) || (x >= 39 && x < 43 && y >= 39 && y < 43));
  assert.equal(drawing.components, 2);
  const design = fitDesign("none", 125);
  const path = outlineFor(drawing, design, width, width);
  assert.match(path, /^M[^MZ]+Z$/);
  const { left, right, top, bottom } = extentFor(path);
  const mm = physicalScale(design, path);
  assert.equal(Math.round(Math.max(right - left, bottom - top) * mm), 125);
  const margin = (50 - 40 * design.scale / width - left) * mm;
  assert.ok(margin > 0 && margin < 3, `expected a narrow cut allowance, got ${margin} mm`);
});
