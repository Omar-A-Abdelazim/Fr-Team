"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/firebase/auth-context";
import { ReleaseBar } from "./release-bar";
import { ViewTransition, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { Inbox, LibraryBig, ListChecks, UserCheck, BarChart3, Building2, CheckCheck, LogOut, Mail, Send, Sparkles, Star, Trophy, Users } from "lucide-react";
import { reviewerOf } from "@/lib/review";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { ProfileDialog } from "@/components/app/profile-dialog";
import { Ambient } from "@/components/fx/ambient";
import { canViewHr } from "@/lib/hr";
import { FxLayer } from "@/components/fx/fx-layer";

const MotionLink = motion.create(Link);

function NavIcon({ icon: Icon, active, reduce }: { icon: LucideIcon; active: boolean; reduce: boolean }) {
  return (
    <span className="relative grid size-[18px] place-items-center">
      <motion.span
        className="relative grid place-items-center"
        variants={reduce ? undefined : { hover: { rotate: [0, -14, 12, -6, 0], scale: [1, 1.2, 1.12, 1.05, 1], transition: { duration: 0.3 } } }}
      >
        <Icon className={cn("size-[18px]", active && "text-night")} aria-hidden />
      </motion.span>
    </span>
  );
}

function UserAvatar({ photoURL, color, name, missing, size }: { photoURL?: string | null; color?: string | null; name: string; missing: boolean; size: number }) {
  return (
    <span className="relative block shrink-0" style={{ width: size, height: size }}>
      {photoURL ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoURL} alt="" className="size-full rounded-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        <span
          className="grid size-full place-items-center rounded-full font-display font-bold text-[#071a33]"
          style={{ background: color ?? "var(--sky)" }}
        >
          {name[0]?.toUpperCase()}
        </span>
      )}
      {missing && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-raised bg-amber" />}
    </span>
  );
}

const MEMBER_NAV = [
  { href: "/app", label: "My sponsors", icon: Building2 },
  { href: "/app/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/app/emails", label: "Email composer", icon: Mail },
  { href: "/app/sent", label: "My emails", icon: Inbox },
];

const ADMIN_NAV = [
  { href: "/admin", label: "Overview", icon: BarChart3 },
  { href: "/admin/sponsors", label: "All sponsors", icon: Building2 },
  { href: "/admin/ratings", label: "Ratings", icon: Star },
  { href: "/admin/accounts", label: "Accounts", icon: UserCheck },
  { href: "/admin/approvals", label: "New entries", icon: CheckCheck },
  { href: "/admin/insights", label: "Refusal insights", icon: Sparkles },
  { href: "/admin/emails", label: "Email composer", icon: Mail },
  { href: "/admin/mails", label: "Team mails", icon: Send },
  { href: "/admin/templates", label: "Templates", icon: LibraryBig },
];

const HR_NAV = [
  { href: "/hr/overview", label: "Overview", icon: BarChart3 },
  { href: "/hr", label: "Team stats", icon: Users },
  { href: "/hr/ratings", label: "Weekly ratings", icon: Star },
  { href: "/hr/mails", label: "Team mails", icon: Send },
];

export function Shell({ children, variant }: { children: React.ReactNode; variant: "member" | "admin" | "hr" }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, signOut } = useAuth();
  const isAdmin = profile?.role === "admin";
  const name = profile?.name ?? "";
  const baseNav = variant === "admin" ? ADMIN_NAV : variant === "hr" ? HR_NAV : MEMBER_NAV;
  // the four data checkers get their page in whichever area they're in
  const nav = variant !== "hr" && reviewerOf(profile) ? [...baseNav, { href: variant === "admin" ? "/admin/review" : "/app/review", label: "Data check", icon: ListChecks }] : baseNav;
  const home = profile?.role === "hr" ? "/hr/overview" : "/app";
  const reduce = !!useReducedMotion();
  const exact = nav.findIndex((n) => n.href === pathname);
  const here = exact >= 0 ? exact : nav.findIndex((n) => n.href !== nav[0].href && pathname.startsWith(`${n.href}/`));
  /** Lower in the menu = content rises in; higher = it drops in. */
  const travel = (href: string) => {
    const to = nav.findIndex((n) => n.href === href);
    return [to >= here ? "nav-down" : "nav-up"];
  };
  const [profileOpen, setProfileOpen] = useState(false);
  const missing = !!profile && (!profile.position?.trim() || !profile.phone?.trim());
  const nudge = missing ? "Add your position and phone for email signatures" : undefined;

  return (
    <div className="relative min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <Ambient />
      <aside className="dark sticky top-0 z-40 flex items-center justify-between border-b border-line bg-side px-4 py-3 text-fg lg:h-dvh lg:flex-col lg:items-stretch lg:justify-start lg:border-b-0 lg:border-r lg:px-4 lg:py-6">
        <Link href={home} className="lg:px-2">
          <Logo />
        </Link>

        <nav className="hidden lg:-mx-2 lg:mt-10 lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:px-2 lg:pb-4">
          <ul className="space-y-1">
            {nav.map((item) => {
              const active = pathname === item.href || (item.href === "/hr" && pathname.startsWith("/hr/members"));
              return (
                <li key={item.href}>
                  <MotionLink
                    href={item.href}
                    transitionTypes={travel(item.href)}
                    whileHover="hover"
                    className={cn(
                      "fx-sweep relative isolate flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150",
                      active ? "font-semibold text-night" : "text-muted hover:text-fg",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId={`nav-${variant}`}
                        className="absolute inset-0 -z-10 rounded-xl bg-gold shadow-[0_6px_20px_-8px_var(--gold)]"
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      />
                    )}
                    <NavIcon icon={item.icon} active={active} reduce={reduce} />
                    {item.label}
                  </MotionLink>
                </li>
              );
            })}
          </ul>
          {isAdmin && (
            <div className="mt-6 space-y-1">
              {(variant === "admin"
                ? [["/app", "Switch to member view"], ...(canViewHr(profile) ? [["/hr/overview", "Open HR view"]] : [])]
                : [["/admin", "Switch to admin view"]]).map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  className="block rounded-xl border border-dashed border-line px-3 py-2.5 text-sm text-muted hover:text-fg"
                >
                  {label}
                </Link>
              ))}
            </div>
          )}
        </nav>

        <div className="flex items-center gap-2 lg:mt-3 lg:shrink-0 lg:justify-between lg:rounded-2xl lg:border lg:border-line lg:p-3">
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Edit your profile"
            title={nudge ?? "Edit your profile"}
            className="flex min-w-0 items-center gap-2.5 rounded-full text-left lg:flex-1 lg:rounded-xl lg:hover:bg-fg/5"
          >
            <span className="lg:hidden">
              <UserAvatar photoURL={profile?.photoURL} color={profile?.color} name={name} missing={missing} size={32} />
            </span>
            <span className="hidden lg:block">
              <UserAvatar photoURL={profile?.photoURL} color={profile?.color} name={name} missing={missing} size={36} />
            </span>
            <span className="hidden min-w-0 text-sm leading-tight lg:block">
              <span className="block truncate font-semibold">{name}</span>
              <span className="block truncate text-muted">{profile?.position?.trim() || (isAdmin ? "Admin" : profile?.role === "hr" ? "HR" : "FR member")}</span>
            </span>
          </button>
          <div className="flex shrink-0 items-center lg:-mr-1">
            <ThemeToggle />
            <button
              type="button"
              onClick={async () => {
                await signOut();
                router.replace("/");
              }}
              aria-label="Sign out"
              title="Sign out"
              className="grid size-9 place-items-center rounded-full text-muted hover:bg-fg/5 hover:text-fg"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* mobile bottom nav */}
      <nav
        aria-label="Main"
        className={cn(
          "dark fixed inset-x-3 bottom-3 z-40 flex gap-0.5 overflow-x-auto overscroll-x-contain rounded-2xl border border-line bg-side/95 p-1.5 text-fg shadow-[0_8px_30px_rgb(0_0_0/0.25)] backdrop-blur [scrollbar-width:none] lg:hidden",
          nav.length > 5 ? "justify-start" : "justify-around",
        )}
      >
        {nav.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              transitionTypes={travel(item.href)}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] transition-colors duration-150",
                nav.length > 5 ? "w-[4.75rem] flex-none" : "min-w-0 flex-1",
                active ? "bg-gold font-semibold text-night" : "text-muted active:bg-fg/5",
              )}
            >
              <item.icon className="size-5 shrink-0" aria-hidden />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />

      <FxLayer />
      <main
        className="relative min-w-0 px-4 pb-28 pt-6 sm:px-8 lg:pb-12 lg:pt-10"
      >
        <ReleaseBar />
        {/* The browser crossfades the old page into the new one; the menu order sets the direction. */}
        <ViewTransition
          key={pathname}
          enter={{ "nav-down": "nav-down", "nav-up": "nav-up", default: "page-in" }}
          exit={{ "nav-down": "nav-down", "nav-up": "nav-up", default: "page-out" }}
          default="none"
        >
          <div>{children}</div>
        </ViewTransition>
      </main>
    </div>
  );
}

export function StatusBadge({ label, color, ink }: { label: string; color: string; ink: string }) {
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ background: color, color: ink }}>
      {label}
    </span>
  );
}
