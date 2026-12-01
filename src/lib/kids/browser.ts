import { cleanInk, cropPixels, FULL_PHOTO, type Crop, type EraserStroke } from "./cleanup";
import { DEFAULT_DRAWING_CONTRAST, inkGeometry, type Ink } from "./shapes";

export const ACCEPT_IMAGES = "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";

export type Drawing = { url: string; png: Blob; width: number; height: number; ink: Ink };

export async function openDrawing(file: File) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  let heic: ImageBitmap | undefined;
  try {
    try {
      image.src = url;
      await image.decode();
    } catch {
      const decoder = await import("heic-to/next");
      if (!await decoder.isHeic(file)) throw new Error("Unsupported image.");
      heic = await decoder.heicTo({ blob: file, type: "bitmap" });
    }
    const width = heic?.width ?? image.naturalWidth;
    const height = heic?.height ?? image.naturalHeight;
    const scale = Math.min(1, 740 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(heic ?? image, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    if (/hei[cf]/i.test(file.type + file.name)) {
      throw new Error("We couldn’t convert this HEIC photo. Take a new photo here or choose a JPG, PNG, or WebP copy.");
    }
    throw new Error("We couldn’t open this drawing. Choose a JPG, PNG, WebP, or compatible HEIC photo.");
  } finally {
    heic?.close();
    URL.revokeObjectURL(url);
  }
}

export function photoCanvas(source: ImageData, crop: Crop, sensitivity?: number, reducePaperMarks = false) {
  const area = cropPixels(crop, source.width, source.height);
  const canvas = document.createElement("canvas");
  canvas.width = area.width;
  canvas.height = area.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.putImageData(source, -area.left, -area.top);
  if (sensitivity !== undefined) {
    const { width, height } = area;
    const pixels = ctx.getImageData(0, 0, width, height);
    ctx.putImageData(new ImageData(cleanInk(pixels.data, width, height, sensitivity, reducePaperMarks), width, height), 0, 0);
  }
  return canvas;
}

export function eraseStroke(ctx: CanvasRenderingContext2D, source: ImageData, crop: Crop, stroke: EraserStroke) {
  const area = cropPixels(crop, source.width, source.height);
  const diameter = stroke.size * Math.max(source.width, source.height);
  const [first, ...rest] = stroke.points;
  if (!first) return;
  const point = ({ x, y }: typeof first) => [x * source.width - area.left, y * source.height - area.top] as const;
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = diameter;
  ctx.beginPath();
  ctx.arc(...point(first), diameter / 2, 0, Math.PI * 2);
  ctx.fill();
  if (rest.length) {
    ctx.beginPath();
    ctx.moveTo(...point(first));
    for (const item of rest) ctx.lineTo(...point(item));
    ctx.stroke();
  }
  ctx.restore();
}

export function engravingPixels(ctx: CanvasRenderingContext2D) {
  const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = image.data[i] >= 64 ? 255 : 0;
  return image;
}

export async function processDrawing(
  source: ImageData, sensitivity = DEFAULT_DRAWING_CONTRAST, crop = FULL_PHOTO, strokes: EraserStroke[] = [], reducePaperMarks = false,
): Promise<Drawing> {
  const input = photoCanvas(source, crop, sensitivity, reducePaperMarks);
  const { width, height } = input;
  const ctx = input.getContext("2d")!;
  for (const stroke of strokes) eraseStroke(ctx, source, crop, stroke);
  const result = engravingPixels(ctx);
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4 + 3;
      if (!result.data[i]) continue;
      left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
    }
  }
  if (right < left) throw new Error("No lines detected. Adjust the crop or sensitivity, undo erasing, or choose a clearer photo.");
  const canvas = document.createElement("canvas");
  canvas.width = right - left + 1;
  canvas.height = bottom - top + 1;
  const output = canvas.getContext("2d")!;
  output.putImageData(result, -left, -top);
  const cropped = output.getImageData(0, 0, canvas.width, canvas.height);
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("The drawing could not be processed.")), "image/png"),
  );
  return { url: URL.createObjectURL(png), png, width: canvas.width, height: canvas.height, ink: inkGeometry(cropped.data, canvas.width, canvas.height) };
}
