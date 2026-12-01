import assert from "node:assert/strict";
import test from "node:test";
import { boardLayout, BOARD_MM, BOARD_MIN_MARGIN_MM, layoutFits, planSheets, planStandSheets, MAX_STOCK_MM, SIGN_HEIGHT_MM, SIGN_WIDTH_MM, SIGN_GAP_MM } from "../src/lib/dip-signs/layout.ts";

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

test("stand sheets fit a base for every sign with room for the thickest tab", () => {
  const items = Array.from({ length: 14 }, (_, index) => index);
  const sheets = planStandSheets(items);
  assert.deepEqual(sheets.map(sheet => sheet.signs.length), [6, 6, 2]);
  assert.deepEqual(sheets.flatMap(sheet => sheet.signs.map(sign => sign.item)), items);
  for (const { signs, bases } of sheets) {
    assert.equal(bases.length, signs.length);
    const cuts = [...bases, ...signs.map(sign => ({
      x: sign.x - (sign.rotated ? MAX_STOCK_MM : 0),
      y: sign.y,
      w: sign.rotated ? SIGN_HEIGHT_MM + MAX_STOCK_MM : SIGN_WIDTH_MM,
      h: sign.rotated ? SIGN_WIDTH_MM : SIGN_HEIGHT_MM + MAX_STOCK_MM,
    }))];
    for (const [i, cut] of cuts.entries()) {
      assert(cut.x >= BOARD_MIN_MARGIN_MM && cut.y >= BOARD_MIN_MARGIN_MM);
      assert(cut.x + cut.w <= BOARD_MM - BOARD_MIN_MARGIN_MM);
      assert(cut.y + cut.h <= BOARD_MM - BOARD_MIN_MARGIN_MM);
      for (const other of cuts.slice(i + 1)) {
        assert(cut.x + cut.w + SIGN_GAP_MM <= other.x || other.x + other.w + SIGN_GAP_MM <= cut.x ||
          cut.y + cut.h + SIGN_GAP_MM <= other.y || other.y + other.h + SIGN_GAP_MM <= cut.y);
      }
    }
  }
});
