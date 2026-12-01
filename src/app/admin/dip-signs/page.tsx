"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import { adminRequest } from "@/lib/rsvp/admin-client";
import type { DipSign } from "@/lib/dip-signs/svg";

type SignIndex = {
  signs: DipSign[];
  sheets: { number: number; count: number; rotated: number }[];
  board: number;
  spacing: number;
  margin: number;
  capacity: number;
};

export default function DipSignsPage() {
  return <AdminGate><DipSigns/></AdminGate>;
}

function DipSigns() {
  const [data, setData] = useState<SignIndex | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    adminRequest("dip-signs").then(index => { if (active) setData(index); })
      .catch((failure: Error) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, []);

  return <main className="festival-page">
    <div className="festival-container max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl text-forest">Dip Signs</h1>
        <Link href="/admin" className="festival-button-secondary">Admin Dashboard</Link>
      </header>
      {error && <p role="alert" className="festival-card p-4 text-red-800">{error}</p>}
      {!data && !error && <p role="status">Loading the confirmed dips…</p>}
      {data && <>
        <section className="festival-card space-y-4 p-4 sm:p-6">
          <h2 className="font-display text-2xl text-forest">Board Layouts</h2>
          <p>{data.board} × {data.board} mm board · Up to {data.capacity} signs per board · {data.spacing} mm minimum cut spacing · {data.margin} mm minimum edge margin</p>
          {data.sheets.length ? <ul className="divide-y divide-forest/15">
            {data.sheets.map(sheet => <li key={sheet.number} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-bold">Sheet {sheet.number}</p>
                <p className="text-sm">{sheet.count} {sheet.count === 1 ? "sign" : "signs"} · {sheet.rotated} rotated</p>
              </div>
              <a className="festival-button-secondary" href={`/api/admin/dip-signs?sheet=${sheet.number}`}>Download Sheet {sheet.number} SVG</a>
            </li>)}
          </ul> : <p>No confirmed dips are registered for the current event.</p>}
        </section>
        {data.signs.length > 0 && <section className="festival-card space-y-3 p-4 sm:p-6">
          <h2 className="font-display text-2xl text-forest">Single Signs</h2>
          <p>100 × 75 mm each</p>
          <ul className="divide-y divide-forest/15">
            {data.signs.map(sign => <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={sign.id}>
              <p className="font-bold">{sign.dip_name}</p>
              <a className="festival-button-secondary" href={`/api/admin/dip-signs?dip=${encodeURIComponent(sign.id)}`}
                aria-label={`Download SVG for ${sign.dip_name}`}>Download SVG</a>
            </li>)}
          </ul>
        </section>}
      </>}
    </div>
  </main>;
}
