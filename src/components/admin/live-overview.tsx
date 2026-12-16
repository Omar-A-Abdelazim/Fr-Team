"use client";

import { AdminOverview } from "./overview";
import { useAuth } from "@/lib/firebase/auth-context";
import { useMembers, useSponsors } from "@/lib/firebase/data";
import { isRanked } from "@/lib/scoring";
import { useMemo } from "react";

export function LiveAdminOverview() {
  const { profile } = useAuth();
  const { sponsors, scored, loading } = useSponsors();
  const allMembers = useMembers();
  // The overview tracks the members' work only: admins and their own entries are left out.
  const members = useMemo(() => allMembers.filter(isRanked), [allMembers]);
  const memberSponsors = useMemo(() => {
    const ids = new Set(members.map((m) => m.id));
    return { list: sponsors.filter((s) => ids.has(s.ownerId)), scored: scored.filter((s) => ids.has(s.ownerId)) };
  }, [sponsors, scored, members]);
  if (loading || (sponsors.length > 0 && allMembers.length === 0))
    return (
      <div className="mx-auto grid max-w-6xl gap-6" aria-label="Loading dashboard">
        <div className="h-24 animate-pulse rounded-3xl bg-raised" />
        <div className="h-72 animate-pulse rounded-3xl bg-raised" />
        <div className="h-72 animate-pulse rounded-3xl bg-raised" />
      </div>
    );
  return <AdminOverview greeting="Welcome back" name={profile?.name.split(" ")[0] ?? ""} sponsors={memberSponsors.list} scored={memberSponsors.scored} members={members} />;
}
