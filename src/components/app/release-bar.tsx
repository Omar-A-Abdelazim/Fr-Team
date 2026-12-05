"use client";

import { ArrowUpRight, ChevronDown, Sparkles } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/firebase/auth-context";
import { LIVE_HOST, LIVE_URL, STAGING_URL, isReleaseOwner } from "@/lib/release";
import { PENDING } from "@/lib/pending-changes";

const subscribe = () => () => {};
const host = () => window.location.hostname;

/**
 * Live site, Omar only: a small "Updated website" button. Updated site, everyone: a bar that says so and lists what is new.
 * Nothing shows for other people on the live site.
 */
export function ReleaseBar() {
  const { profile } = useAuth();
  const here = useSyncExternalStore(subscribe, host, () => "");
  const [open, setOpen] = useState(false);
  if (!here) return null;

  if (here === LIVE_HOST) {
    if (!isReleaseOwner(profile?.email)) return null;
    return (
      <div className="mb-3 flex justify-end">
        <a
          href={STAGING_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-sky/60 px-3.5 text-sm font-semibold text-sky hover:bg-sky/10"
        >
          <Sparkles className="size-4" aria-hidden />
          Updated website
          <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      </div>
    );
  }

  // localhost and the updated site
  return (
    <div className="mb-4 rounded-2xl border border-sky/50 bg-sky/10 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="inline-flex items-center gap-2 text-left font-semibold">
          <Sparkles className="size-4 text-sky" aria-hidden />
          Updated website: not live yet
          <span className="rounded-full bg-sky px-2 py-0.5 text-xs font-bold text-[#071a33]">{PENDING.length ? `${PENDING.length} new` : "nothing new"}</span>
          <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <a href={LIVE_URL} className="inline-flex items-center gap-1 font-semibold text-sky hover:underline">
          Back to the live site <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      </div>
      {open && (
        <div className="border-t border-sky/30 px-4 py-3">
          {PENDING.length === 0 ? (
            <p className="text-muted">Everything here is already on the live site.</p>
          ) : (
            <ul className="space-y-2">
              {PENDING.map((c) => (
                <li key={c.title}>
                  <b className="font-semibold">{c.title}</b>
                  {c.detail && <span className="text-muted"> · {c.detail}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
