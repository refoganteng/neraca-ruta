// Cross-route and cross-tab ledger mutation tracker.
// Any mutation (local form, global + FAB, or another tab on the same browser)
// increments ledgerVersion and notifies all mounted listeners immediately.

export type LedgerMutationSource = "local" | "tab" | "visibility";

export interface LedgerMutationEvent {
  version: number;
  source: LedgerMutationSource;
  at: number;
}

type Listener = (event: LedgerMutationEvent) => void;

const CHANNEL_NAME = "neruta-ledger-sync";
const STORAGE_KEY = "neruta:ledger-sync-ts";

let ledgerVersion = 0;
const pageSyncedVersion = new Map<string, number>();
const listeners = new Set<Listener>();
let crossTabInitialized = false;
let broadcastChannel: BroadcastChannel | null = null;

function notifyListeners(source: LedgerMutationSource) {
  const now = Date.now();
  ledgerVersion += 1;
  const evt: LedgerMutationEvent = {
    version: ledgerVersion,
    source,
    at: now,
  };
  listeners.forEach((fn) => {
    try {
      fn(evt);
    } catch {
      // keep other subscribers isolated
    }
  });
}

function ensureCrossTabListeners() {
  if (crossTabInitialized || typeof window === "undefined") return;
  crossTabInitialized = true;

  if (typeof BroadcastChannel !== "undefined") {
    try {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
      broadcastChannel.onmessage = () => {
        notifyListeners("tab");
      };
    } catch {
      broadcastChannel = null;
    }
  }

  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      notifyListeners("tab");
    }
  });
}

export function markLedgerMutated(options?: {
  source?: LedgerMutationSource;
  broadcast?: boolean;
}): void {
  const source = options?.source ?? "local";
  const shouldBroadcast = options?.broadcast ?? source === "local";

  ensureCrossTabListeners();
  notifyListeners(source);

  if (shouldBroadcast && typeof window !== "undefined") {
    try {
      broadcastChannel?.postMessage({ ts: Date.now() });
    } catch {
      // ignore broadcast errors
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage quota / private mode errors
    }
  }
}

export function subscribeLedgerMutations(listener: Listener): () => void {
  ensureCrossTabListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLedgerVersion(): number {
  return ledgerVersion;
}

export function needsLedgerSync(pageKey: string): boolean {
  const last = pageSyncedVersion.get(pageKey) ?? 0;
  return ledgerVersion > last;
}

export function markPageSynced(pageKey: string): void {
  pageSyncedVersion.set(pageKey, ledgerVersion);
}
