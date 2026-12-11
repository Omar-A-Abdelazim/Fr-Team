import { cn } from "@/lib/utils";
import { FrMark } from "./fr-mark";

/** FR Hub logo: the FR mark next to the name. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <FrMark className="size-9" />
      <span className="font-display text-lg font-bold tracking-tight">
        FR Hub
        <span className="ml-2 rounded-full border border-line px-2 py-0.5 align-middle font-sans text-[11px] font-medium text-muted">
          IEEE MET
        </span>
      </span>
    </span>
  );
}
