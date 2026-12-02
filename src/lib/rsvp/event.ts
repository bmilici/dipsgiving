/** Match the existing RSVP event fallback without rewriting legacy records. */
export function getCurrentEventName(data: Record<string, unknown> | undefined): string {
  return typeof data?.eventName === "string" && data.eventName.trim()
    ? data.eventName.trim()
    : "5th Annual Dipsgiving";
}

export function votingStartAt(data: Record<string, unknown> | undefined) {
  const start = data?.votingOpensAt;
  return typeof start === "number" && Number.isSafeInteger(start) && start > 0 && start <= 8.64e15 ? start : null;
}

export function isVotingOpen(data: Record<string, unknown> | undefined, now = Date.now()) {
  if (data?.votingOpen !== true) return false;
  if (data.votingOpensAt === undefined) return true;
  const start = votingStartAt(data);
  return start !== null && now >= start;
}
