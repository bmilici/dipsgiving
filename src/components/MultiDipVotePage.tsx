"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import DipVotePrompt from "@/components/DipVotePrompt";
import { signInAnonymously } from "firebase/auth";
import { getClientAuth } from "@/lib/firebase";
import { siteRoutes } from "@/lib/siteNavigation";
import { isTestingMode, testingAssetPath } from "@/lib/testingMode";
import { watchPublicDips, type PublicDip, type PublicDipFeed } from "@/lib/rsvp/public-dips";

type Ballot = { year: number; voting_open: boolean; dip_ids: string[]; opens_at?: number };

function ballotResponse(value: unknown): Ballot {
  if (!value || typeof value !== "object") throw new Error("Could not load your ballot. Please try again.");
  const data = value as Record<string, unknown>;
  if (!Number.isInteger(data.year) || typeof data.voting_open !== "boolean" || !Array.isArray(data.dip_ids) ||
      data.dip_ids.length > 3 || data.dip_ids.some((id) => typeof id !== "string") ||
      new Set(data.dip_ids).size !== data.dip_ids.length) {
    throw new Error("Could not load your ballot. Please try again.");
  }
  const opensAt = data.opens_at;
  return { year: data.year as number, voting_open: data.voting_open, dip_ids: data.dip_ids as string[],
    ...(typeof opensAt === "number" && Number.isSafeInteger(opensAt) && opensAt > 0 && opensAt <= 8.64e15
      ? { opens_at: opensAt } : {}) };
}

const easternStartTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", dateStyle: "long", timeStyle: "short",
});

/** The opt-in local review uses the same individual dip IDs for cards and ballots. */
export default function MultiDipVotePage() {
  const [dips, setDips] = useState<PublicDip[]>([]);
  const [ballot, setBallot] = useState<Ballot | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const busy = useRef(false);
  const feed = useRef<PublicDipFeed | null>(null);
  const ballotVersion = useRef(0);

  useEffect(() => {
    const subscription = watchPublicDips((rows) => {
      setDips([...rows].sort((a, b) => b.votes - a.votes || a.dip_name.localeCompare(b.dip_name)));
      setLoading(false);
    }, () => {
      setStatus("Could not load dips. Please refresh and try again.");
      setLoading(false);
    }, "current");
    feed.current = subscription;
    return () => { subscription.close(); feed.current = null; };
  }, []);

  useEffect(() => {
    if (isTestingMode) return;
    let active = true;
    const controller = new AbortController();
    let refreshing = false;
    let openingTimer: number | undefined;
    const refresh = async () => {
      if (busy.current || refreshing) return;
      refreshing = true;
      const version = ballotVersion.current;
      try {
        const url = testingAssetPath("/api/vote");
        const options = { credentials: "same-origin", cache: "no-store", signal: controller.signal } as const;
        let response = await fetch(url, options);
        if (response.status === 401) {
          const auth = getClientAuth();
          if (!auth) throw new Error();
          await auth.authStateReady();
          if (!active) return;
          const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
          const token = await user.getIdToken();
          response = await fetch(url, { ...options, headers: { Authorization: `Bearer ${token}` } });
        }
        if (!response.ok) throw new Error();
        const next = ballotResponse(await response.json());
        if (active && !busy.current && version === ballotVersion.current) {
          setBallot(next);
          if (openingTimer !== undefined) window.clearTimeout(openingTimer);
          if (next.opens_at !== undefined) {
            const delay = Math.max(1000, next.opens_at - Date.now());
            openingTimer = window.setTimeout(refresh, Math.min(delay, 2_147_483_647));
          }
        }
      } catch {
        if (active) setStatus("Could not load your ballot. Please refresh and try again.");
      } finally {
        refreshing = false;
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      active = false;
      controller.abort();
      if (openingTimer !== undefined) window.clearTimeout(openingTimer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  async function voteFor(dipId: string, addOnly = false) {
    if (isTestingMode || !ballot?.voting_open || busy.current) return false;
    const selected = addOnly || !ballot.dip_ids.includes(dipId);
    if (selected && ballot.dip_ids.length >= 3 && !ballot.dip_ids.includes(dipId)) return false;
    busy.current = true;
    ballotVersion.current++;
    setBusyId(dipId);
    setStatus(null);
    try {
      const response = await fetch(testingAssetPath("/api/vote"), {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dip_id: dipId, selected }),
      });
      if (response.status === 401) throw new Error("Please allow cookies for Dipsgiving, then refresh and try again.");
      const data: unknown = await response.json();
      if (!response.ok) {
        const error = data && typeof data === "object" ? (data as { error?: unknown }).error : null;
        throw new Error(typeof error === "string" ? error : "Could not record your vote. Please try again.");
      }
      setBallot(ballotResponse(data));
      setStatus(selected ? "Vote recorded 🎉" : "Vote removed.");
      void feed.current?.refresh();
      return true;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not record your vote. Please try again.");
      return false;
    } finally {
      busy.current = false;
      setBusyId(null);
    }
  }

  const votes = ballot?.dip_ids ?? [];
  const top = dips.slice(0, 3);
  return (
    <main className="festival-page">
      <DipVotePrompt dips={dips} loading={loading} busy={busyId !== null} votes={votes} status={status}
        blocked={isTestingMode ? "Voting is disabled in this preview." : !ballot ? status ?? "Preparing your ballot…"
          : !ballot.voting_open ? "Voting isn’t open yet." : null}
        onVote={id => voteFor(id, true)}/>
      <div className="festival-container space-y-6">
        <header className="festival-page-heading mx-auto mb-10 max-w-2xl">
          <p className="festival-kicker mb-3">A taste of glory</p>
          <h1 className="font-display text-4xl leading-tight text-foreground sm:text-5xl md:text-6xl">Vote for Best Dip</h1>
          <Link href={siteRoutes.home.href} className="mt-4 inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-orange-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">Back to Home</Link>
        </header>
        {isTestingMode && <p className="festival-card p-5">This is a design preview. Voting is disabled and no votes will be submitted.</p>}
        {ballot && !ballot.voting_open && <p className="rounded-2xl border border-gold/60 bg-gold/15 px-5 py-4 text-sm text-foreground">{ballot.opens_at === undefined
          ? "Voting isn’t open yet."
          : `Voting opens ${easternStartTime.format(ballot.opens_at)} Eastern Time.`}</p>}
        {dips.some((dip) => dip.votes > 0) && (
          <section className="festival-card p-4 sm:p-7">
            <h2 className="mb-6 text-center font-display text-2xl text-foreground sm:text-3xl">Current Top 3 Dips</h2>
            <div className="grid gap-3 sm:grid-cols-3">{top.map((dip, index) => <div key={dip.id} className="min-w-0 rounded-xl bg-background px-3 py-5 text-center">
              <div className="text-3xl">{["🥇", "🥈", "🥉"][index]}</div>
              <div className="mt-2 break-words font-display text-xl">{dip.dip_name}</div>
              <div className="mt-1 break-words text-xs text-muted-foreground">by {dip.name || "guest"}</div>
              <div className="mt-3 text-sm font-bold text-orange-700">{dip.votes} votes</div>
            </div>)}</div>
          </section>
        )}
        <div className="festival-card px-5 py-5 sm:px-7">
          <div className="font-display text-2xl text-foreground">Your votes used: {ballot ? `${votes.length} / 3` : "—"}</div>
          {ballot && <p className="mt-1 text-sm font-semibold" aria-live="polite">{3 - votes.length} votes remaining</p>}
          <div className="mt-1 text-sm text-muted-foreground">You can vote for up to three different dips. Each dip competes individually.</div>
        </div>
        {status && <div className="festival-card px-5 py-4 text-sm text-foreground" role="status" aria-live="polite">{status}</div>}
        {loading && <p role="status" className="py-6 text-center text-muted-foreground">Loading the dip ballot…</p>}
        <div className="grid gap-5 sm:grid-cols-2">{dips.map((dip) => {
          const selected = votes.includes(dip.id);
          const disabled = isTestingMode || !ballot?.voting_open || busyId !== null || (!selected && votes.length >= 3);
          return <div key={dip.id} className="festival-card min-w-0 p-5 sm:p-7">
            <h2 className="break-words font-display text-2xl leading-snug text-foreground">{dip.dip_name}</h2>
            <div className="mt-2 text-sm text-muted-foreground">by {dip.name || "RSVP’d guest"}</div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <span className="rounded-full bg-background px-3 py-2 text-sm font-semibold text-orange-700">{dip.votes} vote{dip.votes === 1 ? "" : "s"}</span>
              <button type="button" disabled={disabled} aria-pressed={selected} onClick={() => voteFor(dip.id)} className={`min-h-12 min-w-24 rounded-xl px-5 py-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold disabled:cursor-not-allowed ${disabled ? "bg-primary/15 text-espresso/60" : selected ? "bg-forest text-white hover:bg-forest/90" : "bg-primary text-white hover:bg-orange-700"}`}>
                {busyId === dip.id ? selected ? "Removing…" : "Voting…" : selected ? "Voted" : "Vote"}
              </button>
            </div>
          </div>;
        })}</div>
        {!loading && !dips.length && <div className="festival-card px-6 py-12 text-center text-muted-foreground">No confirmed dips are registered for the next Dipsgiving yet.</div>}
      </div>
    </main>
  );
}
