export type Crop = { left: number; top: number; right: number; bottom: number };
export type PhotoPoint = { x: number; y: number };
export type EraserStroke = { size: number; points: PhotoPoint[] };
export type DrawingAdjustments = { crop: Crop; strokes: EraserStroke[]; reducePaperMarks?: true };
export const FULL_PHOTO: Crop = { left: 0, top: 0, right: 1, bottom: 1 };
export const MAX_ERASER_POINTS = 2000;
export const MAX_ERASER_STROKES = 96;
export const MAX_ADJUSTMENTS_BYTES = 75_000;

export function cropPixels(crop: Crop, width: number, height: number) {
  const left = Math.round(crop.left * width);
  const top = Math.round(crop.top * height);
  return { left, top, width: Math.max(1, Math.round(crop.right * width) - left), height: Math.max(1, Math.round(crop.bottom * height) - top) };
}

/** Apply the original local-contrast threshold to the selected photo area. */
export function cleanInk(data: Uint8ClampedArray, width: number, height: number, sensitivity: number, reducePaperMarks = false) {
  const luminosity = new Uint8Array(width * height);
  const integral = new Float64Array((width + 1) * (height + 1));
  const stride = width + 1;
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      // The darkest channel retains saturated pencil and marker strokes.
      luminosity[y * width + x] = Math.min(data[i], data[i + 1], data[i + 2]);
      row += luminosity[y * width + x];
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + row;
    }
  }
  const result = new Uint8ClampedArray(width * height * 4);
  const radius = Math.max(8, Math.round(Math.max(width, height) / 32));
  const sample = (x: number, y: number) => luminosity[
    Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))
  ];
  const distance = Math.max(2, Math.round(radius / 2));
  for (let y = 0; y < height; y++) {
    const a = Math.max(0, y - radius);
    const b = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const l = Math.max(0, x - radius);
      const r = Math.min(width, x + radius + 1);
      const local = (integral[b * stride + r] - integral[a * stride + r] - integral[b * stride + l] + integral[a * stride + l]) / ((r - l) * (b - a));
      const tone = luminosity[y * width + x];
      if (tone > 110 + sensitivity * 1.42 || (tone > 65 && local - tone < 32 - sensitivity * 0.28)) continue;
      if (reducePaperMarks && tone > 95 && local - tone < 48) {
        // A pencil line has lighter paper on both sides. A fold often has
        // lighter paper on just one side.
        const ridge = Math.max(
          Math.min(sample(x - distance, y), sample(x + distance, y)),
          Math.min(sample(x, y - distance), sample(x, y + distance)),
          Math.min(sample(x - distance, y - distance), sample(x + distance, y + distance)),
          Math.min(sample(x - distance, y + distance), sample(x + distance, y - distance)),
        ) - tone;
        if (ridge < Math.max(9, 24 - sensitivity * .18)) continue;
      }
      result[(y * width + x) * 4 + 3] = 255;
    }
  }
  if (reducePaperMarks) {
    const specks: number[] = [];
    for (let i = 0; i < luminosity.length; i++) {
      if (luminosity[i] <= 95 || !result[i * 4 + 3]) continue;
      const x = i % width, y = Math.floor(i / width);
      let nearby = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height &&
            result[(i + dy * width + dx) * 4 + 3]) nearby++;
        }
      }
      if (nearby < 3) specks.push(i);
    }
    for (const i of specks) result[i * 4 + 3] = 0;
  }
  return result;
}

export const MIN_CROP_SIZE = .05;
export const CROP_HANDLES = ["top-left", "top", "top-right", "right", "bottom-right", "bottom", "bottom-left", "left"] as const;
export type CropHandle = typeof CROP_HANDLES[number];

const bound = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function moveCrop(crop: Crop, dx: number, dy: number): Crop {
  const x = bound(dx, -crop.left, 1 - crop.right);
  const y = bound(dy, -crop.top, 1 - crop.bottom);
  return { left: crop.left + x, top: crop.top + y, right: crop.right + x, bottom: crop.bottom + y };
}

export function resizeCrop(crop: Crop, handle: CropHandle, dx: number, dy: number): Crop {
  return {
    left: handle.includes("left") ? bound(crop.left + dx, 0, crop.right - MIN_CROP_SIZE) : crop.left,
    top: handle.includes("top") ? bound(crop.top + dy, 0, crop.bottom - MIN_CROP_SIZE) : crop.top,
    right: handle.includes("right") ? bound(crop.right + dx, crop.left + MIN_CROP_SIZE, 1) : crop.right,
    bottom: handle.includes("bottom") ? bound(crop.bottom + dy, crop.top + MIN_CROP_SIZE, 1) : crop.bottom,
  };
}
