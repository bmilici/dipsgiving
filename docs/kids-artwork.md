# Dipsgiving Doodles

Run the Kids! workshop locally using the existing demo Firebase project. Use Node.js 22 and Java 17 or newer.

```sh
npm ci
npm run emulators:kids
```

In another terminal, run `npm run dev:kids`. Open `http://127.0.0.1:3031/kids` or `http://127.0.0.1:3031/admin/kids`. The local admin passcode is `local-demo-admin-passcode`. The demo starts with submissions open and uses the local Firestore, Authentication, and Storage emulators. Use synthetic names and drawings for testing. The emulator configuration uses the same localhost Firestore and Auth ports as the existing phone-sync demo.

## Artwork adjustments

The browser converts uploads to black engraving artwork using the drawing sensitivity setting and fits the image to the selected shape. The crop editor opens after upload. **Apply Crop** fits the cropped artwork to the ornament, **Skip** keeps the full photo on the first pass, and **Reset** restores the full photo in the editor. **Edit Crop** reopens the same photo. The collapsed **Adjust Drawing** section contains sensitivity and the black-and-white engraving preview. The admin editor also includes an **Eraser** for manual cleanup. The admin editor opens the private original with the saved crop, sensitivity, and eraser strokes. Apply changes there, then use **Save and Regenerate** to update the PNG, preview, and production SVG.

## Production setup after approval

- Verify the existing Firebase Storage bucket and the service account’s permission to create, read, list, and delete artwork objects. Keep the bucket private and deploy the Firestore and Storage rules from this branch. Firebase Cloud Storage requires the Blaze plan. Check the project’s current plan before provisioning or changing billing. [Firebase Storage requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024)
- Set `DIPSGIVING_KIDS_STORAGE_BUCKET` to the existing `dipsgiving.appspot.com` or `dipsgiving.firebasestorage.app` bucket, and set `DIPSGIVING_KIDS_PRODUCTION=true` in Vercel’s production environment when approved. The service uses the existing production RSVP Admin SDK configuration and admin session. Its Vercel Preview environment leaves submissions disabled.
- Open **Kids' Artwork** in the admin portal, set the event year and submission deadline, and choose which shapes to offer. The workshop and submissions start disabled in production. The deadline entry uses the admin browser’s time zone and is stored as a UTC timestamp.
- The default original image limit is 3.3 MB. The original and processed PNG share a single multipart request under Vercel’s standard request cap. HEIC conversion runs in the browser using native decoding when available or the on-demand [heic-to decoder](https://github.com/hoppergee/heic-to). The original bytes are saved separately. [Vercel request limits](https://vercel.com/docs/functions/limitations)
- A host can link a submission to a unique current-event RSVP by matching the parent’s name and normalized phone. The public artwork flow accepts unregistered families and returns only submission confirmation. The per-child drawing limit uses the event year, parent phone, and normalized first name. Admin deletion frees a slot.

## LightBurn handoff

Download the generated or corrected SVG from the admin detail. Check the imported physical dimensions and assign the black artwork to engraving, red to exterior cutting, blue to the 4 mm hole, and green to personalization. Green personalization is outlined using Noto Sans for supported Latin characters. Lines with other characters stay as editable SVG text and are flagged for review. Check the font and convert that text to paths at the workstation. Back engraving has its own SVG with matching document dimensions. [LightBurn artwork import](https://docs.lightburnsoftware.com/latest/GetStarted/CreatingAndImportingArtwork/)

The black artwork is embedded as a transparent PNG. If the installed LightBurn version drops it on SVG import, import the processed PNG as an image and use the design’s saved size, placement, and rotation to position it. Review edge clearances, ornament-hole clearance, artwork and text placement, and cutting geometry before marking a submission ready. Custom outlines use an approximately 3 mm padded exterior around the connected ink. Disconnected or unsuitable custom drawings and no-outline designs require a cutting boundary review. The feature preserves the full engraving artwork even when the preview clips it to show the selected shape.
