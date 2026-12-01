"use client";

import { useMemo } from "react";
import { AdminOverview } from "@/components/admin/overview";
import { useAuth } from "@/lib/firebase/auth-context";
import { useHrRecords, useMembers } from "@/lib/firebase/data";
import { isRanked } from "@/lib/scoring";
import { EmptyStats, useFreshHrStats } from "./common";

/** The admins' overview, for HR: same charts, built from records with the company details removed. */
export function HrOverviewPage() {
  const { profile } = useAuth();
  const { sponsors, loading } = useHrRecords();
  const { busy } = useFreshHrStats();
  const all = useMembers();
  const members = useMemo(() => all.filter(isRanked), [all]);

  if (loading || (sponsors.length === 0 && busy)) return <EmptyStats loading />;
  if (sponsors.length === 0 && members.length === 0) return <EmptyStats loading={false} />;
  return <AdminOverview greeting="Welcome back" name={profile?.name.split(" ")[0] ?? ""} sponsors={sponsors} members={members} viewOnly />;
}
