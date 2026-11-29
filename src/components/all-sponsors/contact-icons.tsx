"use client";

import { Globe, Mail, Phone } from "lucide-react";
import { toast } from "sonner";
import { Facebook, Instagram, Linkedin, type IconType } from "@/components/all-sponsors/icons";
import type { Sponsor } from "@/types";
import { cn } from "@/lib/utils";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky";
const BTN = cn("grid size-8 place-items-center rounded-full text-muted transition-colors duration-150 hover:bg-fg/10 hover:text-fg", FOCUS);

function url(v: string, ig = false) {
  const u = v.trim();
  if (/^https?:\/\//i.test(u)) return u;
  if (ig && (u.startsWith("@") || (!u.includes(".") && !u.includes("/")))) return `https://instagram.com/${u.replace(/^@/, "")}`;
  return `https://${u}`;
}

async function copy(value: string, what: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`Copied ${what}`);
  } catch {
    toast.error(`Couldn't copy the ${what}. Select it and copy by hand.`);
  }
}

export function ContactIcons({ s }: { s: Sponsor }) {
  const links: { key: string; icon: IconType; label: string; value: string; href: string }[] = [
    s.website && { key: "web", icon: Globe, label: "Open website", value: s.website, href: url(s.website) },
    s.facebook && { key: "fb", icon: Facebook, label: "Open Facebook", value: s.facebook, href: url(s.facebook) },
    s.instagram && { key: "ig", icon: Instagram, label: "Open Instagram", value: s.instagram, href: url(s.instagram, true) },
    s.linkedin && { key: "in", icon: Linkedin, label: "Open LinkedIn", value: s.linkedin, href: url(s.linkedin) },
  ].filter(Boolean) as never;
  if (!s.email && !s.phone && links.length === 0) return <span className="text-muted">—</span>;
  return (
    <div className="flex items-center">
      {s.email && (
        <button type="button" onClick={() => void copy(s.email, "email")} aria-label={`Copy email ${s.email}`} title={`Copy ${s.email}`} className={BTN}>
          <Mail aria-hidden className="size-4" />
        </button>
      )}
      {s.phone && (
        <button type="button" onClick={() => void copy(s.phone, "phone number")} aria-label={`Copy phone ${s.phone}`} title={`Copy ${s.phone}`} className={BTN}>
          <Phone aria-hidden className="size-4" />
        </button>
      )}
      {links.map((l) => (
        <a key={l.key} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={`${l.label} for ${s.name}`} title={l.value} className={BTN}>
          <l.icon aria-hidden className="size-4" />
        </a>
      ))}
    </div>
  );
}
