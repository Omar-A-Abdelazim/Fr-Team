"use client";

import { ApprovalQueue } from "@/components/admin/approvals";
import { useSponsors } from "@/lib/firebase/data";

export function ApprovalsPage() {
  const { sponsors, loading } = useSponsors();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold">New entries</h1>
        <p className="mt-1 text-muted">Review flagged possible duplicates, edit details, or delete entries that shouldn&apos;t count.</p>
      </header>
      {loading ? <div className="h-96 animate-pulse rounded-3xl bg-raised" /> : <ApprovalQueue sponsors={sponsors} limit={100} />}
    </div>
  );
}
