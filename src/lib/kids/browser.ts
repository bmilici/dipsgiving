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

export async function processDrawing(source: ImageData): Promise<Drawing> {
  const { width, height, data } = source;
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
  const result = new ImageData(width, height);
  const radius = Math.max(8, Math.round(Math.max(width, height) / 32));
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    const a = Math.max(0, y - radius);
    const b = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const l = Math.max(0, x - radius);
      const r = Math.min(width, x + radius + 1);
      const local = (integral[b * stride + r] - integral[a * stride + r] - integral[b * stride + l] + integral[a * stride + l]) / ((r - l) * (b - a));
      const tone = luminosity[y * width + x];
      if (tone > 110 + DEFAULT_DRAWING_CONTRAST * 1.42 || (tone > 65 && local - tone < 32 - DEFAULT_DRAWING_CONTRAST * 0.28)) continue;
      result.data[(y * width + x) * 4 + 3] = 255;
      left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
    }
  }
  if (right < left) throw new Error("No lines detected. Choose a well-lit photo with darker lines.");
  const canvas = document.createElement("canvas");
  canvas.width = right - left + 1;
  canvas.height = bottom - top + 1;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(result, -left, -top);
  const cropped = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("The drawing could not be processed.")), "image/png"),
  );
  return { url: URL.createObjectURL(png), png, width: canvas.width, height: canvas.height, ink: inkGeometry(cropped.data, canvas.width, canvas.height) };
}
