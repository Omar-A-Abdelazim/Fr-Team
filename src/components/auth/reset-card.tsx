"use client";

import { confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { auth } from "@/lib/firebase/client";
import { authErrorMessage, useAuth } from "@/lib/firebase/auth-context";

type Stage = { s: "checking" } | { s: "bad"; msg: string } | { s: "form"; email: string } | { s: "done" };

export function ResetCard() {
  const code = useSearchParams().get("oobCode") ?? "";
  const [stage, setStage] = useState<Stage>(() =>
    code ? { s: "checking" } : { s: "bad", msg: "This link is missing its code. Ask for a new one from the sign-in page." },
  );
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const { signInEmail } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!code) return;
    verifyPasswordResetCode(auth, code)
      .then((email) => setStage({ s: "form", email }))
      .catch((e) => setStage({ s: "bad", msg: authErrorMessage(e) }));
  }, [code]);

  const pwErr = pw.length < 6 ? "Use at least 6 characters." : "";
  const matchErr = pw2 !== pw ? "The two passwords don't match." : "";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (pwErr || matchErr || stage.s !== "form") return;
    setBusy(true);
    try {
      await confirmPasswordReset(auth, code, pw);
      setStage({ s: "done" });
      try {
        await signInEmail(stage.email, pw);
        router.replace("/");
      } catch {
        /* the sign-in button below still works */
      }
    } catch (err) {
      toast.error(authErrorMessage(err));
      setBusy(false);
    }
  }

  const field = "h-11 w-full rounded-xl border bg-bg px-3.5 outline-none transition-colors duration-150 focus:border-sky";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="relative w-full max-w-[400px] rounded-[28px] border border-line bg-raised/85 p-7 shadow-[0_30px_80px_-30px_var(--glow)] backdrop-blur-xl sm:p-8"
    >
      <Logo />

      {stage.s === "checking" && <p className="mt-6 text-sm text-muted">Checking your link…</p>}

      {stage.s === "bad" && (
        <>
          <h2 className="mt-6 font-display text-2xl font-bold">Link not working</h2>
          <p className="mt-2 text-sm text-muted">{stage.msg}</p>
          <Link href="/" className="mt-6 grid h-11 place-items-center rounded-xl bg-blue font-semibold text-white">
            Back to sign in
          </Link>
        </>
      )}

      {stage.s === "form" && (
        <form onSubmit={save} noValidate>
          <h2 className="mt-6 font-display text-2xl font-bold">Set a new password</h2>
          <p className="mt-1 text-sm text-muted">
            For <span dir="ltr" className="font-medium text-fg">{stage.email}</span>
          </p>
          <label className="mt-5 block">
            <span className="mb-1.5 block text-sm font-medium">New password</span>
            <input
              type="password"
              autoComplete="new-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              onBlur={() => setTouched(true)}
              aria-invalid={touched && !!pwErr}
              className={`${field} ${touched && pwErr ? "border-coral" : "border-line"}`}
            />
            {touched && pwErr && <span className="mt-1 block text-xs text-coral">{pwErr}</span>}
          </label>
          <label className="mt-4 block">
            <span className="mb-1.5 block text-sm font-medium">Type it again</span>
            <input
              type="password"
              autoComplete="new-password"
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              aria-invalid={touched && !!matchErr}
              className={`${field} ${touched && matchErr ? "border-coral" : "border-line"}`}
            />
            {touched && matchErr && <span className="mt-1 block text-xs text-coral">{matchErr}</span>}
          </label>
          <button type="submit" disabled={busy} className="mt-6 h-11 w-full rounded-xl bg-gold font-semibold text-[#071a33] disabled:opacity-60">
            {busy ? "Saving…" : "Save new password"}
          </button>
        </form>
      )}

      {stage.s === "done" && (
        <>
          <h2 className="mt-6 font-display text-2xl font-bold">Password changed</h2>
          <p className="mt-2 text-sm text-muted">Signing you in… If nothing happens, use the button below.</p>
          <Link href="/" className="mt-6 grid h-11 place-items-center rounded-xl bg-blue font-semibold text-white">
            Go to sign in
          </Link>
        </>
      )}
    </motion.div>
  );
}
