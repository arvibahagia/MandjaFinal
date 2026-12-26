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
        <div className="absolute -top-28 left-[-8%] h-[320px] w-[320px] animate-aurora rounded-full bg-emerald-500/20 blur-[100px]" />
        <div className="absolute top-0 right-[-6%] h-[280px] w-[280px] animate-aurora-slow rounded-full bg-mint-400/15 blur-[100px]" />
        <div className="bg-grid-mint mask-fade-b absolute inset-0 opacity-30" />
        <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#f3f6f3] to-transparent" />
      </div>

      <div
        className={`relative container-shell ${
          size === 'compact' ? 'py-4 sm:py-5' : 'py-5 sm:py-7 lg:py-8'
        }`}
      >
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="max-w-3xl space-y-1.5 sm:space-y-2">
            <p className="eyebrow text-mint-300">
              {Icon && <Icon className="h-3.5 w-3.5" />}
              <span aria-hidden="true" className="h-px w-5 bg-mint-400/60" />
              {eyebrow}
            </p>
            <h1 className="font-display text-xl leading-[1.15] font-extrabold tracking-tight text-balance sm:text-3xl lg:text-[2.1rem]">
              {title}
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              {description}
            </p>
            {meta && <div className="pt-0.5">{meta}</div>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
        </motion.div>
      </div>
    </section>
  );
}
