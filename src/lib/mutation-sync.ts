// Lightweight in-memory mutation version tracker.
// Pages only refetch from Supabase on navigation when a mutation actually happened,
// keeping data instantly fresh across routes without wasting egress on read-only browsing.

let ledgerVersion = 0;
const pageSyncedVersion = new Map<string, number>();

export function markLedgerMutated(): void {
  ledgerVersion += 1;
}

export function needsLedgerSync(pageKey: string): boolean {
  const last = pageSyncedVersion.get(pageKey) ?? 0;
  return ledgerVersion > last;
}

export function markPageSynced(pageKey: string): void {
  pageSyncedVersion.set(pageKey, ledgerVersion);
}
