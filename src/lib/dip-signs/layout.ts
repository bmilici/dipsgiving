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
