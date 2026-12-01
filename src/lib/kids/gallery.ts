type GalleryArtwork = {
  galleryPublishedAt?: unknown;
  deleting?: unknown;
  parentDesign?: { backOnly?: unknown };
  files?: { parentPreview?: unknown };
};

/** Only the exact front preview generated at opt-in can be shared. */
export function publicPreviewPath(id: string, row: GalleryArtwork | undefined) {
  const path = row?.files?.parentPreview;
  return row?.galleryPublishedAt && !row.deleting && row.parentDesign?.backOnly === true &&
    typeof path === "string" && path.startsWith(`kids_artwork/${id}/`) && path.endsWith("/preview.png")
    ? path
    : null;
}
