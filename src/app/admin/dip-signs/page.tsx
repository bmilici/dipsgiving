"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import { adminRequest } from "@/lib/rsvp/admin-client";
import { DEFAULT_STOCK_MM, MAX_STOCK_MM } from "@/lib/dip-signs/layout";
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
  const [stock, setStock] = useState(String(DEFAULT_STOCK_MM));
  const [selected, setSelected] = useState<string[]>([]);
  const atCapacity = selected.length >= (data?.capacity ?? 0);
  const customQuery = new URLSearchParams({ stock });
  selected.forEach(id => customQuery.append("selected", id));
  const validStock = Number(stock) >= 2 && Number(stock) <= MAX_STOCK_MM;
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
        <div className="festival-card space-y-2 p-4 sm:p-6">
          <label htmlFor="dip-sign-stock" className="block font-bold">Wood thickness (mm)</label>
          <input id="dip-sign-stock" className="w-24 rounded border p-2" type="number" min={2} max={MAX_STOCK_MM}
            step="0.01" value={stock} onChange={event => setStock(event.target.value)}/>
          <p className="text-sm">Enter the measured thickness for the tab and slot. Test the fit on scrap before cutting a full sheet.</p>
          {!validStock && <p role="alert">Enter a wood thickness from 2 to 6 mm.</p>}
        </div>
        <section className="festival-card space-y-4 p-4 sm:p-6">
          <h2 className="font-display text-2xl text-forest">Board Layouts</h2>
          <p>{data.board} × {data.board} mm board · Up to {data.capacity} signs with stands per board · {data.spacing} mm minimum cut spacing · {data.margin} mm minimum edge margin</p>
          {data.sheets.length ? <ul className="divide-y divide-forest/15">
            {data.sheets.map(sheet => <li key={sheet.number} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-bold">Sheet {sheet.number}</p>
                <p className="text-sm">{sheet.count} {sheet.count === 1 ? "sign" : "signs"} · {sheet.count} bases · {sheet.rotated} rotated</p>
              </div>
              {validStock && <a className="festival-button-secondary" href={`/api/admin/dip-signs?sheet=${sheet.number}&stock=${stock}`}>Download Sheet {sheet.number} SVG</a>}
            </li>)}
          </ul> : <p>No confirmed dips are registered for the current event.</p>}
        </section>
        {data.signs.length > 0 && <section className="festival-card space-y-3 p-4 sm:p-6">
          <h2 className="font-display text-2xl text-forest">Custom Sheet and Single Signs</h2>
          <p>Select up to {data.capacity} dips for one board. Each sign includes a slotted base.</p>
          <div className="flex flex-wrap items-center gap-3">
            <p role="status">{selected.length} of {data.capacity} selected</p>
            {validStock && selected.length > 0 && <a className="festival-button-secondary"
              href={`/api/admin/dip-signs?${customQuery}`}>Download Custom Sheet SVG</a>}
            {selected.length > 0 && <button type="button" className="festival-button-secondary"
              onClick={() => setSelected([])}>Clear Selection</button>}
          </div>
          <ul className="divide-y divide-forest/15">
            {data.signs.map(sign => <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={sign.id}>
              <label className="flex min-h-11 items-center gap-3 font-bold">
                <input type="checkbox" checked={selected.includes(sign.id)} disabled={atCapacity && !selected.includes(sign.id)}
                  onChange={event => {
                    const checked = event.target.checked;
                    setSelected(current => {
                      if (!checked) return current.filter(id => id !== sign.id);
                      return current.length < data.capacity ? [...current, sign.id] : current;
                    });
                  }}/>
                {sign.dip_name}
              </label>
              {validStock && <a className="festival-button-secondary" href={`/api/admin/dip-signs?dip=${encodeURIComponent(sign.id)}&stock=${stock}`}
                aria-label={`Download SVG for ${sign.dip_name}`}>Download SVG</a>}
            </li>)}
          </ul>
        </section>}
      </>}
    </div>
  </main>;
}
