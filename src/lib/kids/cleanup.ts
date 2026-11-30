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

/** Apply the original local-contrast threshold to the selected photo area. */
export function cleanInk(data: Uint8ClampedArray, width: number, height: number, sensitivity: number) {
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
  for (let y = 0; y < height; y++) {
    const a = Math.max(0, y - radius);
    const b = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const l = Math.max(0, x - radius);
      const r = Math.min(width, x + radius + 1);
      const local = (integral[b * stride + r] - integral[a * stride + r] - integral[b * stride + l] + integral[a * stride + l]) / ((r - l) * (b - a));
      const tone = luminosity[y * width + x];
      if (tone > 110 + sensitivity * 1.42 || (tone > 65 && local - tone < 32 - sensitivity * 0.28)) continue;
      result[(y * width + x) * 4 + 3] = 255;
    }
  }
  return result;
}
