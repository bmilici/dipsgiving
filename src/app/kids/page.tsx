import type { Metadata } from "next";
import KidsDesigner from "@/components/KidsDesigner";
import { publicPreviewPath } from "@/lib/kids/gallery";
import { COLLECTION } from "@/lib/kids/server";
import { testingAssetPath } from "@/lib/testingMode";
import { defaultKidsSettings, kidsDb, readKidsSettings } from "@/lib/kids/config";

export const metadata: Metadata = { title: "Dipsgiving Doodles", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function KidsPage() {
  const settings = await Promise.resolve().then(() => readKidsSettings(kidsDb()))
    .catch(() => ({ ...defaultKidsSettings(), enabled: false, open: false }));
  const gallery = settings.enabled ? await Promise.resolve().then(async () => {
    const db = kidsDb();
    const entries = await db.collection(COLLECTION).orderBy("galleryPublishedAt", "desc").limit(24).get();
    return entries.docs.filter(doc => publicPreviewPath(doc.id, doc.data())).map(doc => doc.id);
  }).catch(() => null) : null;

  return <KidsDesigner settings={settings}>
    {gallery && <section className="festival-card mx-auto mt-8 max-w-5xl space-y-4 p-4 sm:p-6" aria-labelledby="kids-gallery">
      <h2 id="kids-gallery" className="font-display text-2xl text-forest">Ornament Gallery</h2>
      {gallery.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {gallery.map(id =>
          // These previews come from an on-demand, opt-in image route.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="aspect-square w-full rounded-xl bg-cream/50 object-contain" key={id} src={testingAssetPath(`/api/kids/gallery/${id}`)}
            width={580} height={580} loading="lazy" alt="Front of a submitted ornament"/>)}
      </div> : <p>No ornaments are currently shared.</p>}
    </section>}
  </KidsDesigner>;
}
