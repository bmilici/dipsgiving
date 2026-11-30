export type Crop = { left: number; top: number; right: number; bottom: number };
export type PhotoPoint = { x: number; y: number };
export type EraserStroke = { size: number; points: PhotoPoint[] };
export type DrawingAdjustments = { crop: Crop; strokes: EraserStroke[] };
export const FULL_PHOTO: Crop = { left: 0, top: 0, right: 1, bottom: 1 };
export const MAX_ERASER_POINTS = 2000;
export const MAX_ERASER_STROKES = 96;
export const MAX_ADJUSTMENTS_BYTES = 75_000;

export function cropPixels(crop: Crop, width: number, height: number) {
  const left = Math.round(crop.left * width);
  const top = Math.round(crop.top * height);
  return { left, top, width: Math.max(1, Math.round(crop.right * width) - left), height: Math.max(1, Math.round(crop.bottom * height) - top) };
}

/** Separable sliding extrema. Closing fills narrow ink valleys in the estimated paper tone. */
function sliding(input: Uint8Array, width: number, height: number, radius: number, vertical: boolean, max: boolean) {
  const output = new Uint8Array(input.length);
  const length = vertical ? height : width;
  const lines = vertical ? width : height;
  const step = vertical ? width : 1;
  const queue = new Int32Array(length);
  for (let line = 0; line < lines; line++) {
    const base = vertical ? line : line * width;
    let start = 0, end = 0, next = 0;
    for (let p = 0; p < length; p++) {
      while (start < end && queue[start] < p - radius) start++;
      while (next <= Math.min(length - 1, p + radius)) {
        const value = input[base + next * step];
        while (start < end && (max ? value >= input[base + queue[end - 1] * step] : value <= input[base + queue[end - 1] * step])) end--;
        queue[end++] = next++;
      }
      output[base + p * step] = input[base + queue[start] * step];
    }
  }
  return output;
}

function ruleTracks(tones: Uint8Array, mask: Uint8Array, width: number, height: number, vertical: boolean) {
  const lines = vertical ? width : height;
  const length = vertical ? height : width;
  const index = (line: number, position: number) => vertical ? position * width + line : line * width + position;
  const tracks = new Map<number, number>();
  for (let line = 2; line < lines - 2; line++) {
    let votes = 0, sum = 0;
    for (let p = 0; p < length; p++) {
      const i = index(line, p);
      if (mask[i] && tones[i] < 224 && tones[i] > 100) { votes++; sum += tones[i]; }
    }
    if (votes > length * 0.55) tracks.set(line, sum / votes);
  }
  const bands: number[][] = [];
  for (const line of tracks.keys()) {
    const band = bands.at(-1);
    if (!band || line > band.at(-1)! + 1) bands.push([line]);
    else band.push(line);
  }
  const ruled = bands.filter((band, i) => {
    if (i === 0 || i === bands.length - 1 || band.length > 5) return false;
    const before = band[0] - bands[i - 1][0];
    const after = bands[i + 1][0] - band[0];
    return before >= 5 && Math.abs(before - after) <= Math.max(2, before * 0.16);
  });
  if (!ruled.length) return;
  const repeated = new Set(ruled.flatMap(band => {
    const i = bands.indexOf(band);
    return [...bands[i - 1], ...band, ...bands[i + 1]];
  }));
  for (const line of repeated) {
    for (let p = 0; p < length; p++) {
      const i = index(line, p);
      if (Math.abs(tones[i] - tracks.get(line)!) <= 21) mask[i] = 0;
    }
  }
}

function retainSolidInk(tones: Uint8Array, mask: Uint8Array, width: number, height: number) {
  const limit = 80;
  const seen = new Uint8Array(tones.length);
  const queue = new Int32Array(tones.length);
  for (let start = 0; start < tones.length; start++) {
    if (seen[start] || tones[start] >= limit) continue;
    let count = 1, border = false, boundary = 0, sharpBoundary = 0;
    seen[start] = 1;
    queue[0] = start;
    for (let step = 0; step < count; step++) {
      const i = queue[step];
      const x = i % width, y = Math.floor(i / width);
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) border = true;
      for (const next of [x > 0 ? i - 1 : -1, x + 1 < width ? i + 1 : -1, i - width, i + width]) {
        if (next < 0 || next >= tones.length) continue;
        if (tones[next] >= limit) {
          boundary++;
          if (tones[next] - tones[i] >= 55) sharpBoundary++;
        } else if (!seen[next]) {
          seen[next] = 1;
          queue[count++] = next;
        }
      }
    }
    if (!border && count > 1 && count < tones.length * .32 && sharpBoundary > boundary * .5) {
      for (let i = 0; i < count; i++) mask[queue[i]] = 1;
    }
  }
}

/** Extract ink in place without tracing, inpainting or moving any strokes. */
export function cleanInk(data: Uint8ClampedArray, width: number, height: number, sensitivity: number) {
  const tones = new Uint8Array(width * height);
  for (let i = 0; i < tones.length; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    // Preserve colored ink without turning pale blue rules into dark lines.
    tones[i] = Math.round((r * .24 + g * .55 + b * .21) * .78 + Math.min(r, g, b) * .22);
  }
  const radius = Math.max(4, Math.round(Math.max(width, height) / 46));
  const upper = sliding(sliding(tones, width, height, radius, false, true), width, height, radius, true, true);
  const paper = sliding(sliding(upper, width, height, radius, false, false), width, height, radius, true, false);
  const threshold = 28 - sensitivity * .26;
  const mask = new Uint8Array(tones.length);
  const at = (x: number, y: number) => tones[Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const tone = tones[i];
      if (paper[i] - tone < threshold) continue;
      // Shadows and the outside edge of paper are one-sided. Thin ink strokes
      // have paper on both sides along at least one direction.
      const ridge = Math.max(
        Math.min(at(x - radius, y), at(x + radius, y)),
        Math.min(at(x, y - radius), at(x, y + radius)),
        Math.min(at(x - radius, y - radius), at(x + radius, y + radius)),
        Math.min(at(x - radius, y + radius), at(x + radius, y - radius)),
      ) - tone;
      if (ridge >= threshold * .72 || (tone < 78 && paper[i] - tone > 72)) mask[i] = 1;
    }
  }
  retainSolidInk(tones, mask, width, height);
  ruleTracks(tones, mask, width, height, false);
  ruleTracks(tones, mask, width, height, true);

  // Eliminate faint, isolated camera noise. Strong dots and connected fine
  // lines remain, regardless of component size.
  const alpha = new Uint8ClampedArray(tones.length * 4);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const x = i % width, y = Math.floor(i / width);
    const nearby = [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => (dx || dy) &&
      x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height && mask[i + dy * width + dx]));
    if (nearby || paper[i] - tones[i] >= Math.max(30, threshold * 1.9)) alpha[i * 4 + 3] = 255;
  }
  return alpha;
}
