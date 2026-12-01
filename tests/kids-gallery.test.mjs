import assert from "node:assert/strict";
import test from "node:test";
import { publicPreviewPath } from "../src/lib/kids/gallery.ts";

test("the gallery exposes only the opted-in front preview for the requested record", () => {
  const id = "drawing";
  const path = "kids_artwork/drawing/version/preview.png";
  const shared = { galleryPublishedAt: new Date(), parentDesign: { backOnly: true }, files: { parentPreview: path } };
  assert.equal(publicPreviewPath(id, shared), path);
  assert.equal(publicPreviewPath(id, { ...shared, galleryPublishedAt: undefined }), null);
  assert.equal(publicPreviewPath(id, { ...shared, deleting: true }), null);
  assert.equal(publicPreviewPath(id, { ...shared, parentDesign: { backOnly: false } }), null);
  assert.equal(publicPreviewPath("other", shared), null);
  for (const filename of ["original.png", "back.svg", "processed.png"]) {
    assert.equal(publicPreviewPath(id, { ...shared, files: { parentPreview: "kids_artwork/drawing/version/" + filename } }), null);
  }
});


test("an approved current preview can be shared without exposing front personalization", () => {
  const path = "kids_artwork/drawing/edited/preview.png";
  const shared = { galleryPublishedAt: new Date(), galleryUseCurrentPreview: true, design: { backOnly: true }, files: { preview: path } };
  assert.equal(publicPreviewPath("drawing", shared), path);
  assert.equal(publicPreviewPath("drawing", { ...shared, design: { backOnly: false } }), null);
  assert.equal(publicPreviewPath("drawing", { ...shared, galleryPublishedAt: undefined }), null);
});
