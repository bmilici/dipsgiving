"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";

type Props = {
  dips: readonly { id: string; dip_name: string }[];
  loading: boolean;
  busy: boolean;
  blocked: string | null;
  votes: readonly string[];
  status: string | null;
  onVote: (id: string) => Promise<boolean>;
};

export default function DipVotePrompt(props: Props) {
  return <Suspense fallback={null}><DipVoteDialog {...props}/></Suspense>;
}

function DipVoteDialog({ dips, loading, busy, blocked, votes, status, onVote }: Props) {
  const id = useSearchParams().get("dip");
  const dialog = useRef<HTMLDialogElement>(null);
  const dip = dips.find(dip => dip.id === id);
  const show = Boolean(id && (dip || !loading));

  useEffect(() => {
    const element = dialog.current;
    if (show && element && !element.open) element.showModal();
  }, [show]);

  if (!show) return null;

  function dismiss() {
    const url = new URL(window.location.href);
    url.searchParams.delete("dip");
    window.history.replaceState(null, "", url);
  }

  const reason = !dip ? "This dip is no longer available to vote for."
    : votes.includes(dip.id) ? "You’ve already voted for this dip."
    : blocked ?? (votes.length >= 3 ? "You’ve already used all 3 votes." : null);

  return <dialog ref={dialog} aria-labelledby="dip-vote-title" aria-describedby="dip-vote-message"
    className="festival-card fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md p-6 text-foreground backdrop:bg-black/50"
    onCancel={event => { event.preventDefault(); if (!busy) dismiss(); }}>
    <h2 id="dip-vote-title" className="break-words font-display text-2xl">{dip ? `Vote for ${dip.dip_name}?` : "Dip unavailable"}</h2>
    <p id="dip-vote-message" className="mt-3 text-sm" aria-live="polite">{reason ?? status ?? "Submit to cast one of your three votes."}</p>
    <div className="mt-5 flex flex-wrap justify-end gap-3">
      <button type="button" className="festival-button-secondary" onClick={dismiss} disabled={busy}>Cancel</button>
      {dip && <button type="button" className="festival-button disabled:opacity-50" disabled={busy || Boolean(reason)}
        onClick={async () => { if (await onVote(dip.id)) dismiss(); }}>{busy ? "Submitting…" : "Submit"}</button>}
    </div>
  </dialog>;
}
