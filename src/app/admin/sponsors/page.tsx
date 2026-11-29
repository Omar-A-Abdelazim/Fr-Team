import { Suspense } from "react";
import { AllSponsorsPage, AllSponsorsFallback } from "@/components/all-sponsors/all-sponsors-page";

export default function Page() {
  return (
    <Suspense fallback={<AllSponsorsFallback />}>
      <AllSponsorsPage />
    </Suspense>
  );
}
