import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

type RevealProps = {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  once?: boolean;
};

export function Reveal({ children, className, delay = 0, y = 26, once = true }: RevealProps) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, margin: '-70px' }}
      transition={{ duration: 0.75, delay, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

export function CountUp({
  value,
  duration = 1.5,
  className,
  suffix = '',
}: {
  value: number;
  duration?: number;
  className?: string;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, margin: '-30px' });
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (reduceMotion) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / (duration * 1000));
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, duration, reduceMotion]);

  return (
    <span ref={ref} className={className}>
      {display.toLocaleString('id-ID')}
      {suffix}
    </span>
  );
}

export function SpotlightCard({
  children,
  className = '',
  onMouseMove,
}: {
  children: React.ReactNode;
  className?: string;
  onMouseMove?: React.MouseEventHandler<HTMLDivElement>;
}) {
  return (
    <div
      className={`spotlight ${className}`}
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
        event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
        onMouseMove?.(event);
      }}
    >
      {children}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  tone = 'light',
  action,
}: {
  eyebrow: string;
  title: React.ReactNode;
  description?: string;
  align?: 'left' | 'center';
  tone?: 'light' | 'dark';
  action?: React.ReactNode;
}) {
  const isDark = tone === 'dark';
  return (
    <div
      className={`flex flex-col gap-4 ${
        align === 'center'
          ? 'items-center text-center'
          : 'md:flex-row md:items-end md:justify-between'
      }`}
    >
      <div className={`space-y-2.5 ${align === 'center' ? 'max-w-2xl' : 'max-w-2xl'}`}>
        <p className={`eyebrow ${isDark ? 'text-mint-300' : 'text-emerald-700'}`}>
          <span
            aria-hidden="true"
            className={`h-px w-6 ${isDark ? 'bg-mint-400/70' : 'bg-emerald-500/70'}`}
          />
          {eyebrow}
        </p>
        <h2
          className={`font-display text-[1.65rem] leading-[1.15] font-extrabold tracking-tight text-balance sm:text-4xl ${
            isDark ? 'text-white' : 'text-ink-950'
          }`}
        >
          {title}
        </h2>
        {description && (
          <p className={`text-sm leading-relaxed sm:text-[15px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
