type Point = [number, number];

export const SHAPES = {
  ball: { label: "Christmas Ball Ornament", path: "M39 5H61Q64 5 64 8V18C82 24 94 38 94 56C94 78 74 95 50 95S6 78 6 56C6 38 18 24 36 18V8Q36 5 39 5Z", hole: [50, 12], span: 90, fit: [50, 55, 49] },
  bell: { label: "Christmas Bell", path: "M43 14V11Q43 5 50 5T57 11V14C75 18 76 31 79 52Q82 68 92 76Q97 84 87 86H61Q60 95 50 95T39 86H13Q3 84 8 76Q18 68 21 52C24 31 25 18 43 14Z", hole: [50, 12], span: 90, fit: [50, 56, 49] },
  tree: { label: "Christmas Tree", path: "M47 7Q50 3 53 7L75 34Q78 38 73 38H67L84 58Q88 63 82 63H74L94 80Q97 85 91 85H61V92Q61 95 58 95H42Q39 95 39 92V85H9Q3 85 6 80L26 63H18Q12 63 16 58L33 38H27Q22 38 25 34Z", hole: [50, 19], span: 89.6, fit: [50, 63, 35] },
  star: { label: "Christmas Star", path: "M50 5Q52 5 54 10L64 33L90 35Q97 36 93 42L73 61L79 88Q80 94 74 91L50 78L26 91Q20 94 21 88L27 61L7 42Q3 36 10 35L36 33L46 10Q48 5 50 5Z", hole: [50, 23], span: 89.1, fit: [50, 55, 35] },
  stocking: { label: "Christmas Stocking", path: "M43 5H86Q92 5 92 11V21Q92 24 87 26L83 68C81 86 60 95 38 95C18 95 7 87 7 74C7 63 16 56 29 57L43 58L45 26Q39 25 39 20V10Q39 5 43 5Z", hole: [65, 14], span: 90, fit: [64, 49, 28] },
  gingerbread: { label: "Gingerbread Man", path: "M50 5C64 5 72 16 68 28L87 35Q97 40 92 49Q89 55 80 52L68 48L72 65L81 82Q86 92 76 95Q69 97 62 88L50 73L38 88Q31 97 24 95Q14 92 19 82L28 65L32 48L20 52Q11 55 8 49Q3 40 13 35L32 28C28 16 36 5 50 5Z", hole: [50, 14], span: 90.5, fit: [50, 43, 31] },
  snowman: { label: "Snowman", path: "M50 5C66 5 75 17 71 30Q69 35 65 38C84 45 91 60 86 74C82 88 69 95 50 95S18 88 14 74C9 60 16 45 35 38Q31 35 29 30C25 17 34 5 50 5Z", hole: [50, 14], span: 90, fit: [50, 65, 43] },
  cane: { label: "Candy Cane", path: "M39 95Q29 95 29 86V35C29 17 41 5 57 5C75 5 87 17 87 33Q87 42 77 42Q68 42 67 33Q66 24 57 24Q48 24 48 35V86Q48 95 39 95Z", hole: [57, 14], span: 90, fit: [38.5, 59, 14] },
  snowflake: { label: "Snowflake", path: "M44 5H56V22L65 16L71 24L60 33V40L67 37L71 25L81 28L77 39L91 31L97 41L81 50L97 59L91 69L77 61L81 72L71 75L67 63L60 60V67L71 76L65 84L56 78V95H44V78L35 84L29 76L40 67V60L33 63L29 75L19 72L23 61L9 69L3 59L19 50L3 41L9 31L23 39L19 28L29 25L33 37L40 40V33L29 24L35 16L44 22Z", hole: [50, 12], span: 94, fit: [50, 50, 27] },
  wreath: { label: "Wreath", path: "M50 5C56 5 60 10 65 10S77 9 81 13S83 24 87 28S95 35 95 41S91 47 91 52S95 62 93 67S84 72 81 76S79 87 74 90S63 89 58 91S54 95 50 95S42 92 37 91S26 92 22 88S20 78 16 74S7 70 6 64S9 56 9 51S5 42 6 37S13 31 16 27S18 17 23 14S33 14 38 11S44 5 50 5Z", hole: [50, 14], span: 90, fit: [50, 52, 53] },
  heart: { label: "Heart", path: "M50 94C43 94 5 62 5 32C5 11 29 1 44 16L50 22L56 16C71 1 95 11 95 32C95 62 57 94 50 94Z", hole: [50, 31], span: 90, fit: [50, 53, 40] },
  gift: { label: "Gift Box", path: "M32 23C16 7 34 -1 44 10L50 18L56 10C66 -1 84 7 68 23H88Q93 23 93 28V38Q93 43 88 43H85V89Q85 94 80 94H20Q15 94 15 89V43H12Q7 43 7 38V28Q7 23 12 23Z", hole: [50, 27], span: 88.7, fit: [50, 59, 55] },
  custom: { label: "Custom Outline", path: "M16 29Q22 8 42 13L72 21Q92 24 86 46L80 74Q76 91 59 87L30 83Q12 81 16 62L11 48Q8 37 16 29Z", hole: [50, 10], span: 90, fit: [50, 50, 72] },
  none: { label: "No Outline", path: "", hole: [50, 10], span: 90, fit: [50, 50, 80] },
} as const satisfies Record<string, { label: string; path: string; hole: readonly [number, number]; span: number; fit: readonly [number, number, number] }>;

export type ShapeId = keyof typeof SHAPES;
export const SHAPE_IDS = Object.keys(SHAPES) as ShapeId[];
export const OFFERED_SHAPES: ShapeId[] = ["ball", "bell", "tree", "star", "wreath", "heart", "gift", "none"];
export const isShape = (value: unknown): value is ShapeId => typeof value === "string" && Object.hasOwn(SHAPES, value);

export type Design = {
  shape: ShapeId;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  contrast: number;
  hole: boolean;
  includeName: boolean;
  includeYear: boolean;
  includeTitle: boolean;
  back: boolean;
  backOnly?: true;
  includeChristmas?: true;
  backMessage?: string;
  size: number;
};

export const LEGACY_NO_OUTLINE_REVIEW = "A cutting boundary needs to be chosen by the host.";
export const STATUSES = ["Submitted", "Needs Review", "Ready to Engrave", "Engraved", "Ready for Dipsgiving", "Picked Up"] as const;
export type Status = typeof STATUSES[number];
export const DEFAULT_DRAWING_CONTRAST = 0;
export const MAX_UPLOAD = 20_000_000;
export const INLINE_UPLOAD_BYTES = 3_000_000;
export const UPLOAD_PART_BYTES = 4_000_000;
export const ORNAMENT_QUANTITIES = [1, 2, 3, 4] as const;
export type OrnamentQuantity = typeof ORNAMENT_QUANTITIES[number];
export const MAX_BACK_MESSAGE = 72;
export const MAX_PROCESSED = 950_000;
export const DEFAULT_COPY = {
  heading: "Dipsgiving Doodles",
  subtitle: "You draw it. We engrave it. You color it!",
  description: "Turn your child's imagination into a personalized wooden keepsake! Upload their drawing, choose a design, and we'll turn it into a wooden creation that they can color and decorate at Dipsgiving.",
  closed: "Artwork submissions are closed. We look forward to coloring together at Dipsgiving!",
};

export type KidsSettings = typeof DEFAULT_COPY & {
  enabled: boolean;
  open: boolean;
  deadline: string;
  year: number;
  maxPerChild: number;
  shapes: ShapeId[];
  size: number;
  maxUpload: number;
};

export type Artwork = {
  id: string;
  year: number;
  registrationId: string | null;
  parent?: string;
  phone?: string;
  child: string;
  title: string;
  quantity: OrnamentQuantity;
  notes?: string;
  design: Design;
  parentDesign: Design;
  status: Status;
  review: string[];
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
  files: Partial<Record<"original" | "processed" | "preview" | "parentPreview" | "production" | "back" | "replacement", string>>;
};

export function fitDesign(shape: ShapeId, size: number) {
  const [x, y, scale] = SHAPES[shape].fit;
  return { shape, size, x, y, scale, rotation: 0 };
}

export function settingsOpen(settings: KidsSettings) {
  return settings.enabled && settings.open && settings.shapes.length > 0 && (!settings.deadline || Date.parse(settings.deadline) > Date.now());
}

export function transformPoint([x, y]: Point, design: Design, width: number, height: number): Point {
  const factor = design.scale / Math.max(width, height);
  const cos = Math.cos(design.rotation * Math.PI / 180);
  const sin = Math.sin(design.rotation * Math.PI / 180);
  const u = (x - width / 2) * factor;
  const v = (y - height / 2) * factor;
  return [design.x + u * cos - v * sin, design.y + u * sin + v * cos];
}

function convexHull(points: Point[]) {
  const sorted = [...points].sort(([ax, ay], [bx, by]) => ax - bx || ay - by);
  function half(points: Point[]) {
    const result: Point[] = [];
    for (const point of points) {
      while (result.length >= 2) {
        const [a, b] = result.slice(-2);
        if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) > 0) break;
        result.pop();
      }
      result.push(point);
    }
    return result.slice(0, -1);
  }
  return [...half(sorted), ...half(sorted.reverse())];
}

/** Sample every ink-containing cell, then find connected components in that grid. */
export function inkGeometry(data: Uint8Array | Uint8ClampedArray, width: number, height: number) {
  const cell = Math.max(1, Math.ceil(Math.max(width, height) / 180));
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const mask = new Uint8Array(cols * rows);
  const points: Point[] = [];
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4 + 3] < 64) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    mask[Math.floor(y / cell) * cols + Math.floor(x / cell)] = 1;
  }
  let components = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    points.push([(i % cols + 0.5) * cell, (Math.floor(i / cols) + 0.5) * cell]);
    if (mask[i] !== 1) continue;
    mask[i] = 2;
    const queue = [i];
    for (let n = 0; n < queue.length; n++) {
      const current = queue[n];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = current % cols + dx;
          const y = Math.floor(current / cols) + dy;
          const next = y * cols + x;
          if (x >= 0 && x < cols && y >= 0 && y < rows && mask[next] === 1) {
            mask[next] = 2;
            queue.push(next);
          }
        }
      }
    }
    if (queue.length >= 3) components++;
  }
  return { points, components, cell };
}

type Edge = { end: number; direction: number };

function paddedExterior(points: Point[], cell: number, radius: number, fillInterior = false): Point[] {
  const pad = Math.ceil(radius) + 1;
  const cols = Math.max(...points.map(([x]) => Math.floor(x / cell))) + 1 + 2 * pad;
  const rows = Math.max(...points.map(([, y]) => Math.floor(y / cell))) + 1 + 2 * pad;
  const mask = new Uint8Array(cols * rows);
  const vertex = (x: number, y: number) => y * (cols + 1) + x;
  for (const point of points) {
    const x = Math.floor(point[0] / cell) + pad;
    const y = Math.floor(point[1] / cell) + pad;
    for (let dy = -pad + 1; dy < pad; dy++) {
      if (Math.abs(dy) > radius) continue;
      const dx = Math.floor(Math.sqrt(radius * radius - dy * dy));
      mask.fill(1, (y + dy) * cols + x - dx, (y + dy) * cols + x + dx + 1);
    }
  }
  if (fillInterior) {
    // Mark the background reachable from the photo edges; ink details enclosed
    // by the outer silhouette should not become separate pieces.
    const outside = [0];
    mask[0] = 2;
    for (let i = 0; i < outside.length; i++) {
      const p = outside[i];
      const x = p % cols;
      for (const next of [x > 0 ? p - 1 : -1, x + 1 < cols ? p + 1 : -1, p - cols, p + cols]) {
        if (next >= 0 && next < mask.length && mask[next] === 0) {
          mask[next] = 2;
          outside.push(next);
        }
      }
    }
    for (let i = 0; i < mask.length; i++) mask[i] = mask[i] === 2 ? 0 : 1;
  }
  const edges = new Map<number, Edge[]>();
  function edge(start: number, end: number, direction: number) {
    const list = edges.get(start) || [];
    list.push({ end, direction });
    edges.set(start, list);
  }
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const i = y * cols + x;
      if (!mask[i]) continue;
      const nw = vertex(x, y), ne = vertex(x + 1, y), sw = vertex(x, y + 1), se = vertex(x + 1, y + 1);
      if (!mask[i - cols]) edge(nw, ne, 0);
      if (!mask[i + 1]) edge(ne, se, 1);
      if (!mask[i + cols]) edge(se, sw, 2);
      if (!mask[i - 1]) edge(sw, nw, 3);
    }
  }
  const coordinate = (value: number): Point => [value % (cols + 1) - pad, Math.floor(value / (cols + 1)) - pad];
  let largest: Point[] = [];
  let largestArea = 0;
  let exteriors = 0;
  while (edges.size) {
    const start = edges.keys().next().value!;
    let current = start;
    let direction = 0;
    const loop: Point[] = [];
    const visited = new Set<number>();
    do {
      const choices = edges.get(current);
      if (!choices?.length || visited.has(current)) return [];
      visited.add(current);
      // Follow the right-hand edge when two boundary walks share a corner.
      const next = [1, 0, 3, 2].flatMap(turn => choices.filter(choice => choice.direction === (direction + turn) % 4))[0];
      choices.splice(choices.indexOf(next), 1);
      if (!choices.length) edges.delete(current);
      loop.push(coordinate(current));
      direction = next.direction;
      current = next.end;
    } while (current !== start);
    const area = loop.reduce((sum, point, i) => {
      const next = loop[(i + 1) % loop.length];
      return sum + point[0] * next[1] - point[1] * next[0];
    }, 0);
    if (area > 0) exteriors++;
    if (area > largestArea) { largestArea = area; largest = loop; }
  }
  if (exteriors !== 1) return [];
  // Remove straight-run vertices while preserving the original boundary.
  return largest.filter(([x, y], i) => {
    const before = largest[(i + largest.length - 1) % largest.length];
    const after = largest[(i + 1) % largest.length];
    return !(before[0] === x && after[0] === x) && !(before[1] === y && after[1] === y);
  }).map(([x, y]) => [x * cell, y * cell]);
}

export type Ink = ReturnType<typeof inkGeometry>;
export const precision = (value: number) => Number(value.toFixed(3));

export function outlineFor(ink: Ink, design: Design, width: number, height: number) {
  if (design.shape !== "custom" && design.shape !== "none") return SHAPES[design.shape].path;
  if (!ink.points.length) return "";
  if (design.shape === "none") {
    if (ink.points.length < 3) return "";
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const point of ink.points) {
      const [x, y] = transformPoint(point, design, width, height);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const cellScale = ink.cell * design.scale / Math.max(width, height);
    const clearance = Math.max(maxX - minX, maxY - minY) / (design.size - 2);
    const exterior = paddedExterior(ink.points, ink.cell, clearance / cellScale + .71, true);
    return exterior.length >= 3 ? polygonPath(exterior.map(point => transformPoint(point, design, width, height))) : "";
  }
  const points = convexHull(ink.points.map(point => transformPoint(point, design, width, height)));
  if (points.length < 3) return "";
  const span = Math.max(...[0, 1].map(axis => Math.max(...points.map(p => p[axis])) - Math.min(...points.map(p => p[axis]))));
  const cell = ink.cell * design.scale / Math.max(width, height);
  const border = 3 * span / (design.size - 6);
  if (ink.components === 1) {
    const exterior = paddedExterior(ink.points, ink.cell, border / cell + 0.5);
    if (exterior.length < 3) return "";
    return polygonPath(exterior.map(point => transformPoint(point, design, width, height)));
  }
  // For disconnected ink the envelope only illustrates the design in preview.
  const expanded = convexHull(points.flatMap(([x, y]) => Array.from({ length: 16 }, (_, index): Point => {
    const angle = index * Math.PI / 8;
    const padding = border + cell * 0.71;
    return [x + padding * Math.cos(angle), y + padding * Math.sin(angle)];
  })));
  return polygonPath(expanded);
}

function polygonPath(points: Point[]) {
  return "M" + points.map(point => point.map(precision).join(" ")).join("L") + "Z";
}

export function extentFor(path: string) {
  const values = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) || [];
  const x = values.filter((_, index) => index % 2 === 0);
  const y = values.filter((_, index) => index % 2 === 1);
  return { left: Math.min(...x), right: Math.max(...x), top: Math.min(...y), bottom: Math.max(...y) };
}

export function physicalScale(design: Design, path: string) {
  if ((design.shape === "custom" || design.shape === "none") && path) {
    const { left, top, right, bottom } = extentFor(path);
    return design.size / Math.max(right - left, bottom - top);
  }
  return design.size / (design.shape === "none" ? design.scale : SHAPES[design.shape].span);
}

export function holeFor(design: Design, path: string): readonly [number, number] {
  if (design.shape === "custom" && path) {
    const { left, top, right } = extentFor(path);
    return [(left + right) / 2, top + 4.5 / physicalScale(design, path)];
  }
  return SHAPES[design.shape].hole;
}

export function checkPlacement(
  ink: Ink, design: Design, width: number, height: number, path: string,
  inside: (x: number, y: number) => boolean,
) {
  const review: string[] = [];
  if (design.shape === "none" && !path) review.push("This drawing has separate marks or no continuous silhouette. Review the cut path before engraving.");
  if (design.shape === "custom" && (!path || ink.components !== 1)) review.push("The custom outline needs review for disconnected marks or an unsuitable boundary.");
  const mm = physicalScale(design, path);
  const [hx, hy] = holeFor(design, path);
  const radius = 2 / mm;
  const holeFits = Boolean(path) && Array.from({ length: 24 }, (_, i) => {
    const angle = i * Math.PI / 12;
    const clearance = 4 / mm;
    return inside(hx + Math.cos(angle) * clearance, hy + Math.sin(angle) * clearance);
  }).every(Boolean);
  const edgeClearance = (design.shape === "none" ? .5 : 1.5) / mm + ink.cell * design.scale / Math.max(width, height) * 0.71;
  const art = ink.points.map(point => transformPoint(point, design, width, height));
  if (path && art.some(([x, y]) => !inside(x, y) || !inside(x + edgeClearance, y) ||
    !inside(x - edgeClearance, y) || !inside(x, y + edgeClearance) || !inside(x, y - edgeClearance))) {
    review.push("Some artwork is outside the shape or too close to the cutting edge.");
  }
  if (design.hole && (!holeFits || art.some(([x, y]) => Math.hypot(x - hx, y - hy) < radius + edgeClearance))) {
    review.push("The ornament hole overlaps artwork or needs more wood around it.");
  }
  return { review, holeFits, hx, hy, radius };
}
