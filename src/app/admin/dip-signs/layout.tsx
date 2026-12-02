import type { ReactNode } from "react";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default function DipSignsLayout({ children }: { children: ReactNode }) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return children;
}
