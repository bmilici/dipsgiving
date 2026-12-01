type GalleryArtwork = {
  galleryPublishedAt?: unknown;
  deleting?: unknown;
  galleryUseCurrentPreview?: unknown;
  design?: { backOnly?: unknown };
  parentDesign?: { backOnly?: unknown };
  files?: { parentPreview?: unknown; preview?: unknown };
};

/** Expose an opted-in front preview or an admin-approved front preview. */
export function publicPreviewPath(id: string, row: GalleryArtwork | undefined) {
  const current = row?.galleryUseCurrentPreview === true;
  const path = current ? row?.files?.preview : row?.files?.parentPreview;
  const design = current ? row?.design : row?.parentDesign;
  return row?.galleryPublishedAt && !row.deleting && design?.backOnly === true &&
    typeof path === "string" && path.startsWith(`kids_artwork/${id}/`) && path.endsWith("/preview.png")
    ? path
    : null;
}
