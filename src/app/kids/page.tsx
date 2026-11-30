import type { Metadata } from "next";
import KidsDesigner from "@/components/KidsDesigner";
import { defaultKidsSettings, kidsDb, readKidsSettings } from "@/lib/kids/config";

export const metadata: Metadata = { title: "Dipsgiving Doodles", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function KidsPage() {
  const settings = await Promise.resolve().then(() => readKidsSettings(kidsDb()))
    .catch(() => ({ ...defaultKidsSettings(), enabled: false, open: false }));
  return <KidsDesigner settings={settings} />;
}
