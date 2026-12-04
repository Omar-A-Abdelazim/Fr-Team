import { Suspense } from "react";
import { AuthScene } from "@/components/auth/scene";
import { ResetCard } from "@/components/auth/reset-card";

export default function ResetPasswordPage() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <AuthScene />
      <div className="relative z-10 flex w-full flex-col items-center">
        <h1 className="sr-only">Set a new FR Hub password</h1>
        <Suspense fallback={null}>
          <ResetCard />
        </Suspense>
      </div>
    </main>
  );
}
