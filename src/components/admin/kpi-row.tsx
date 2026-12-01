"use client";

import { motion } from "framer-motion";
import { Coins, Handshake, Percent, Send, Building2, type LucideIcon } from "lucide-react";
import { CountUp } from "@/components/motion/count-up";
import { formatScoreBreakdown } from "@/lib/scoring";
import type { computeKpis } from "./stats";

type Kpis = ReturnType<typeof computeKpis>;

export function KpiRow({ kpis, rangeKey }: { kpis: Kpis; rangeKey: string }) {
  const items: { label: string; value: number; suffix?: string; icon: LucideIcon; tone: string; hero?: boolean; hint?: string }[] = [
    { label: "Sponsors logged", value: kpis.logged, icon: Building2, tone: "text-sky" },
    { label: "Contacted", value: kpis.contacted, icon: Send, tone: "text-sky" },
    { label: "Response rate", value: kpis.responseRate, suffix: "%", icon: Percent, tone: "text-amber" },
    { label: "Deals won", value: kpis.won, icon: Handshake, tone: "text-mint" },
    {
      label: "Points awarded",
      value: kpis.points,
      icon: Coins,
      tone: "text-gold",
      hero: true,
      hint: kpis.points > 0 ? formatScoreBreakdown(kpis.score) : undefined,
    },
  ];
  return (
    <div data-tilt="soft" className="dark relative grid grid-cols-2 gap-x-6 gap-y-7 overflow-hidden rounded-[24px] bg-field p-6 text-fg shadow-[0_24px_60px_-30px_rgb(0_98_155/0.8)] sm:grid-cols-3 sm:p-8 lg:grid-cols-5">
      {items.map((it, i) => (
        <motion.div
          key={it.label}
          title={it.hint}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.07, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          whileHover={{ y: -3 }}
          className={`group ${it.hero ? "col-span-2 sm:col-span-1" : ""}`}
        >
          <div className="flex items-center gap-2 text-sm text-white/80">
            <it.icon className={`size-4 transition-transform duration-300 group-hover:scale-125 group-hover:-rotate-6 ${it.hero ? "text-gold" : "text-white"}`} />
            {it.label}
          </div>
          <div className={`mt-1.5 font-display text-[56px] font-bold leading-none ${it.hero ? "text-gold" : "text-fg"}`}>
            <CountUp key={`${rangeKey}-${it.value}`} to={it.value} />
            {it.suffix && <span className="text-3xl text-white/70">{it.suffix}</span>}
          </div>
          {it.hint && <p className="mt-1 truncate text-xs text-white/75">{it.hint}</p>}
          <motion.div
            className={`mt-3 h-0.5 origin-left rounded-full ${it.hero ? "bg-gold" : "bg-white/20"}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: 0.3 + i * 0.07, duration: 0.7, ease: "easeOut" }}
          />
        </motion.div>
      ))}
    </div>
  );
}
