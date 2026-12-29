import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';

export function PageHero({
  eyebrow,
  title,
  description,
  icon: Icon,
  actions,
  meta,
  size = 'default',
}: {
  eyebrow: string;
  title: React.ReactNode;
  description: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  size?: 'default' | 'compact';
}) {
  return (
    <section className="relative isolate overflow-hidden bg-ink-950 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="theme-glow-primary absolute -top-32 left-[-8%] h-[420px] w-[420px] animate-aurora rounded-full blur-[110px]" />
        <div className="theme-glow-secondary absolute top-0 right-[-6%] h-[380px] w-[380px] animate-aurora-slow rounded-full blur-[110px]" />
        <div className="bg-grid-mint mask-fade-b absolute inset-0 opacity-40" />
        <div className="theme-motif-overlay absolute inset-0" />
        <div className="theme-hero-fade absolute inset-x-0 bottom-0 h-24" />
      </div>

      <div
        className={`relative container-shell ${
          size === 'compact' ? 'py-9 sm:py-11' : 'py-11 sm:py-14'
        }`}
      >
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="max-w-4xl space-y-3.5">
            <p className="eyebrow text-mint-300">
              {Icon && <Icon className="h-3.5 w-3.5" />}
              <span aria-hidden="true" className="h-px w-6 bg-mint-400/60" />
              {eyebrow}
            </p>
            <h1 className="font-display text-[1.85rem] leading-[1.1] font-extrabold tracking-tight text-balance sm:text-4xl lg:text-[2.75rem]">
              {title}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-[15px] lg:text-base">
              {description}
            </p>
            {meta && <div className="pt-1">{meta}</div>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>}
        </motion.div>
      </div>
    </section>
  );
}
