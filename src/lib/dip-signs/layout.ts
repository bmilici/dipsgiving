export const BOARD_MM = 304.8;
export const SIGN_WIDTH_MM = 100;
export const SIGN_HEIGHT_MM = 75;
export const SIGN_GAP_MM = 3;
export const BOARD_MIN_MARGIN_MM = 3;

export type SignSlot = { x: number; y: number; rotated: boolean };
const width = (slot: SignSlot) => slot.rotated ? SIGN_HEIGHT_MM : SIGN_WIDTH_MM;
const height = (slot: SignSlot) => slot.rotated ? SIGN_WIDTH_MM : SIGN_HEIGHT_MM;
const round = (value: number) => Number(value.toFixed(3));

function grid(board: number, gap: number, rotated: boolean): SignSlot[] {
  const w = rotated ? SIGN_HEIGHT_MM : SIGN_WIDTH_MM;
  const h = rotated ? SIGN_WIDTH_MM : SIGN_HEIGHT_MM;
  const cols = Math.floor((board + gap) / (w + gap));
  const rows = Math.floor((board + gap) / (h + gap));
  return Array.from({ length: rows * cols }, (_, i) => ({ x: (i % cols) * (w + gap), y: Math.floor(i / cols) * (h + gap), rotated }));
}

function mixedRows(board: number, gap: number): SignSlot[][] {
  const layouts: SignSlot[][] = [];
  for (let regular = 0; regular * (SIGN_HEIGHT_MM + gap) <= board + gap; regular++) {
    for (let rotated = 0; regular * (SIGN_HEIGHT_MM + gap) + rotated * (SIGN_WIDTH_MM + gap) <= board + gap; rotated++) {
      const rows = [...Array<boolean>(regular).fill(false), ...Array<boolean>(rotated).fill(true)];
      let y = 0;
      const layout = rows.flatMap(turn => {
        const w = turn ? SIGN_HEIGHT_MM : SIGN_WIDTH_MM;
        const count = Math.floor((board + gap) / (w + gap));
        const row = Array.from({ length: count }, (_, col) => ({ x: col * (w + gap), y, rotated: turn }));
        y += (turn ? SIGN_WIDTH_MM : SIGN_HEIGHT_MM) + gap;
        return row;
      });
      layouts.push(layout);
    }
  }
  return layouts;
}

/** A compact staggered pattern for 4:3 blanks, expressed as sign pitches. */
function staggered(gap: number): SignSlot[] {
  const w = SIGN_WIDTH_MM + gap;
  const h = SIGN_HEIGHT_MM + gap;
  return [
    { x: 0, y: 0, rotated: false }, { x: w, y: 0, rotated: false }, { x: 2 * w, y: 0, rotated: true },
    { x: 0, y: h, rotated: false }, { x: w, y: h, rotated: false }, { x: 2 * w, y: w, rotated: true },
    { x: 0, y: 2 * h, rotated: false }, { x: w, y: 2 * h, rotated: true }, { x: w + h, y: 2 * w, rotated: false },
  ];
}

function layoutSize(slots: SignSlot[]) {
  return {
    width: Math.max(0, ...slots.map(slot => slot.x + width(slot))),
    height: Math.max(0, ...slots.map(slot => slot.y + height(slot))),
  };
}

export function layoutFits(slots: SignSlot[], board: number, gap: number, margin: number) {
  const epsilon = .00001;
  const close = (a: SignSlot, b: SignSlot) => !(
    a.x + width(a) + gap <= b.x + epsilon || b.x + width(b) + gap <= a.x + epsilon ||
    a.y + height(a) + gap <= b.y + epsilon || b.y + height(b) + gap <= a.y + epsilon
  );
  return slots.every((slot, i) => slot.x >= margin - epsilon && slot.y >= margin - epsilon &&
    slot.x + width(slot) <= board - margin + epsilon && slot.y + height(slot) <= board - margin + epsilon &&
    slots.slice(i + 1).every(other => !close(slot, other)));
}

export function boardLayout(gap = SIGN_GAP_MM, margin = BOARD_MIN_MARGIN_MM) {
  if (!Number.isFinite(gap) || !Number.isFinite(margin) || gap < 0 || margin < 0) return [];
  const usable = BOARD_MM - 2 * margin;
  if (usable < SIGN_WIDTH_MM) return [];
  const shelves = mixedRows(usable, gap);
  const candidates = [
    grid(usable, gap, false), grid(usable, gap, true),
    ...shelves,
    ...shelves.map(slots => slots.map(slot => ({ x: slot.y, y: slot.x, rotated: !slot.rotated }))),
    staggered(gap),
  ].filter(slots => slots.length && layoutFits(slots, usable, gap, 0));
  const turns = (slots: SignSlot[]) => slots.filter(slot => slot.rotated).length;
  candidates.sort((a, b) => b.length - a.length || turns(a) - turns(b));
  return candidates[0] ?? [];
}

export function planSheets<T>(items: readonly T[], gap = SIGN_GAP_MM, margin = BOARD_MIN_MARGIN_MM) {
  const pattern = boardLayout(gap, margin);
  if (!pattern.length) return [];
  return Array.from({ length: Math.ceil(items.length / pattern.length) }, (_, i) => {
    const batch = items.slice(i * pattern.length, (i + 1) * pattern.length);
    // Repack the last board so small batches can stay entirely upright.
    const usable = BOARD_MM - 2 * margin;
    const upright = grid(usable, gap, false);
    const slots = (batch.length <= upright.length ? upright : pattern).slice(0, batch.length);
    const size = layoutSize(slots);
    const left = (BOARD_MM - size.width) / 2;
    const top = (BOARD_MM - size.height) / 2;
    return {
      number: i + 1,
      signs: slots.map((slot, index) => ({ ...slot, x: round(slot.x + left), y: round(slot.y + top), item: batch[index] })),
    };
  });
}

export const BASE_WIDTH_MM = 65;
export const BASE_HEIGHT_MM = 30;
export const TAB_WIDTH_MM = 24;
export const DEFAULT_STOCK_MM = 3;
export const MAX_STOCK_MM = 6;
export const SLOT_CLEARANCE_MM = 0.15;

type CutBounds = { x: number; y: number; w: number; h: number };

function packBases(signs: SignSlot[], count: number): CutBounds[] {
  const gap = SIGN_GAP_MM;
  const margin = BOARD_MIN_MARGIN_MM;
  const cuts: CutBounds[] = signs.map(sign => ({
    x: sign.x, y: sign.y,
    w: sign.rotated ? SIGN_HEIGHT_MM + MAX_STOCK_MM : SIGN_WIDTH_MM,
    h: sign.rotated ? SIGN_WIDTH_MM : SIGN_HEIGHT_MM + MAX_STOCK_MM,
  }));
  const bases: CutBounds[] = [];
  while (bases.length < count) {
    const xs = [margin, ...cuts.map(cut => round(cut.x + cut.w + gap))].sort((a, b) => a - b);
    const ys = [margin, ...cuts.map(cut => round(cut.y + cut.h + gap))].sort((a, b) => a - b);
    let next: CutBounds | undefined;
    for (const y of ys) {
      for (const x of xs) {
        for (const [w, h] of [[BASE_WIDTH_MM, BASE_HEIGHT_MM], [BASE_HEIGHT_MM, BASE_WIDTH_MM]]) {
          if (x + w > BOARD_MM - margin || y + h > BOARD_MM - margin) continue;
          if (cuts.every(cut => x + w + gap <= cut.x + 1e-6 || cut.x + cut.w + gap <= x + 1e-6 ||
            y + h + gap <= cut.y + 1e-6 || cut.y + cut.h + gap <= y + 1e-6)) {
            next = { x, y, w, h };
            break;
          }
        }
        if (next) break;
      }
      if (next) break;
    }
    if (!next) break;
    cuts.push(next);
    bases.push(next);
  }
  return bases;
}

function standPatterns() {
  const gap = SIGN_GAP_MM;
  const margin = BOARD_MIN_MARGIN_MM;
  const usable = BOARD_MM - 2 * margin;
  const patterns = [grid(usable, gap + MAX_STOCK_MM, false), grid(usable, gap + MAX_STOCK_MM, true), staggered(gap + MAX_STOCK_MM)];
  return patterns.flatMap(pattern => Array.from({ length: pattern.length }, (_, i) => {
    // The rotated tab extends left of its sign face.
    const signs = pattern.slice(0, i + 1).map(slot => ({
      ...slot, x: round(slot.x + margin + (slot.rotated ? MAX_STOCK_MM : 0)), y: round(slot.y + margin),
    }));
    const cuts = signs.map(sign => ({
      x: sign.x - (sign.rotated ? MAX_STOCK_MM : 0), y: sign.y, rotated: sign.rotated,
    }));
    const bases = packBases(cuts, signs.length);
    return { signs, bases };
  })).filter(({ signs, bases }) => signs.length === bases.length && signs.every(sign =>
    sign.x + width(sign) <= BOARD_MM - margin && sign.y + height(sign) + (sign.rotated ? 0 : MAX_STOCK_MM) <= BOARD_MM - margin
  )).sort((a, b) => b.signs.length - a.signs.length || a.signs.filter(sign => sign.rotated).length - b.signs.filter(sign => sign.rotated).length);
}

const standLayouts = standPatterns();
export const STAND_SHEET_CAPACITY = standLayouts[0].signs.length;

export function planStandSheets<T>(items: readonly T[]) {
  return Array.from({ length: Math.ceil(items.length / STAND_SHEET_CAPACITY) }, (_, index) => {
    const batch = items.slice(index * STAND_SHEET_CAPACITY, (index + 1) * STAND_SHEET_CAPACITY);
    const layout = standLayouts.find(entry => entry.signs.length === batch.length)!;
    return {
      number: index + 1,
      signs: layout.signs.map((slot, i) => ({ ...slot, item: batch[i] })),
      bases: layout.bases,
    };
  });
}
