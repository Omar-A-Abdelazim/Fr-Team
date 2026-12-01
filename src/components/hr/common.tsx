"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { refreshHrStats, useHrStats } from "@/lib/firebase/data";
import { cn } from "@/lib/utils";

export function ago(iso: string, now: number) {
  const t = Date.parse(iso);
  if (!t) return "Never";
  const min = Math.max(0, Math.round((now - t) / 60_000));
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "Yesterday" : `${d} days ago`;
}

export function MemberDot({ name, color, photoURL, size = 32 }: { name: string; color: string; photoURL?: string; size?: number }) {
  if (photoURL)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photoURL} alt="" width={size} height={size} className="shrink-0 rounded-full" referrerPolicy="no-referrer" />;
  return (
    <span
      aria-hidden
      className="fx-ring inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold text-[#071a33]"
      style={{ width: size, height: size, background: color || "var(--sky)", fontSize: size * 0.42, ["--ring" as string]: color || "var(--sky)" }}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** Loads the summary and rebuilds it when it's missing or older than 10 minutes. */
export function useFreshHrStats() {
  const { stats, loading } = useHrStats();
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);

  async function refresh(quiet = false) {
    setBusy(true);
    try {
      await refreshHrStats();
      if (!quiet) toast.success("Numbers updated");
    } catch (e) {
      if (!quiet) toast.error("Couldn't update the numbers", { description: e instanceof Error ? e.message : "Try again in a moment." });
    } finally {
      setBusy(false);
      setNow(Date.now());
    }
  }

  useEffect(() => {
    if (loading || asked.current) return;
    const age = stats ? Date.now() - Date.parse(stats.updatedAt) : Infinity;
    if (age > 10 * 60_000) {
      asked.current = true;
      void refresh(true);
    }
  }, [loading, stats]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  return { stats, loading, now, busy, refresh };
}

export function RefreshButton({ busy, onClick, updatedAt, now }: { busy: boolean; onClick: () => void; updatedAt?: string; now: number }) {
  return (
    <div className="flex items-center gap-3">
      {updatedAt && <span className="text-sm text-muted">Updated {ago(updatedAt, now).toLowerCase()}</span>}
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-raised px-4 text-sm font-semibold transition-colors hover:bg-fg/5 disabled:opacity-50"
      >
        <RefreshCw className={cn("size-4", busy && "animate-spin")} aria-hidden />
        {busy ? "Updating" : "Update now"}
      </button>
    </div>
  );
}

export function EmptyStats({ loading }: { loading: boolean }) {
  return (
    <div className="rounded-3xl border border-line bg-raised p-8 text-center">
      <p className="font-display text-lg font-semibold">{loading ? "Loading team numbers" : "No numbers yet"}</p>
      <p className="mt-1 text-sm text-muted">
        {loading ? "One moment." : "Press Update now to build them. After that they refresh by themselves every few minutes."}
      </p>
    </div>
  );
}
