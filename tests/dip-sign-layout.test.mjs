import assert from "node:assert/strict";
import test from "node:test";
import { boardLayout, BOARD_MM, BOARD_MIN_MARGIN_MM, layoutFits, planSheets, SIGN_GAP_MM } from "../src/lib/dip-signs/layout.ts";

test("the production pattern fits nine safe cuts with three rotations", () => {
  assert.equal(BOARD_MM, 304.8);
  assert.equal(boardLayout().length, 9);
  const [full, last] = planSheets(Array.from({ length: 14 }, (_, i) => i));
  assert.deepEqual([full.signs.length, last.signs.length], [9, 5]);
  assert.deepEqual([full.signs.filter(s => s.rotated).length, last.signs.filter(s => s.rotated).length], [3, 0]);
  for (const sheet of [full, last]) assert(layoutFits(sheet.signs, BOARD_MM, SIGN_GAP_MM, BOARD_MIN_MARGIN_MM));
  assert.deepEqual([full, last].flatMap(sheet => sheet.signs.map(sign => sign.item)), Array.from({ length: 14 }, (_, i) => i));
});

test("twelve signs are selected only when the requested geometry permits", () => {
  assert.equal(boardLayout(.75, 1).length, 12);
  const [sheet] = planSheets(Array.from({ length: 12 }), .75, 1);
  assert(layoutFits(sheet.signs, BOARD_MM, .75, 1));
  assert.equal(boardLayout(3, 153).length, 0);
});

test("spacing validation catches overlaps, insufficient clearance, and insufficient edge margin", () => {
  const first = { x: 3, y: 3, rotated: false };
  assert(layoutFits([first, { x: 106, y: 3, rotated: true }], BOARD_MM, SIGN_GAP_MM, BOARD_MIN_MARGIN_MM));
  assert(!layoutFits([first, { x: 105, y: 3, rotated: true }], BOARD_MM, SIGN_GAP_MM, BOARD_MIN_MARGIN_MM));
  assert(!layoutFits([{ ...first, x: 2 }], BOARD_MM, SIGN_GAP_MM, BOARD_MIN_MARGIN_MM));
});
