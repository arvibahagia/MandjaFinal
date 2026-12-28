import React, { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';

interface SnowflakeSpec {
  id: number;
  left: string;
  size: number;
  opacity: number;
  duration: string;
  delay: string;
  drift: string;
  swayDuration: string;
  blur: number;
  tint: 'white' | 'gold';
  mobileVisible: boolean;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Efek salju lembut & elegan khusus tema Natal.
 * Menggunakan animasi CSS murni berbasis transform3d (GPU-accelerated),
 * non-interaktif (pointer-events: none), otomatis tersembunyi saat print
 * maupun saat pengguna mengaktifkan prefers-reduced-motion.
 */
export function ThemeSnowfall() {
  const { activeResolved } = useTheme();
  const isNatal = activeResolved.theme === 'natal';

  const flakes = useMemo<SnowflakeSpec[]>(() => {
    const rand = seededRandom(25122026);
    return Array.from({ length: 34 }, (_, idx) => {
      const size = idx < 10 ? 2.5 + rand() * 1.5 : idx < 24 ? 3.5 + rand() * 2.2 : 5 + rand() * 2.5;
      const isLarge = size >= 5;
      return {
        id: idx,
        left: `${(rand() * 100).toFixed(2)}%`,
        size: Number(size.toFixed(1)),
        opacity: Number((isLarge ? 0.35 + rand() * 0.28 : 0.42 + rand() * 0.38).toFixed(2)),
        duration: `${(11 + rand() * 13).toFixed(2)}s`,
        delay: `${(-rand() * 22).toFixed(2)}s`,
        drift: `${((rand() - 0.5) * 44).toFixed(1)}px`,
        swayDuration: `${(3.8 + rand() * 3.6).toFixed(2)}s`,
        blur: isLarge ? 1 : 0,
        tint: idx % 6 === 0 ? 'gold' : 'white',
        mobileVisible: idx % 2 === 0,
      };
    });
  }, []);

  if (!isNatal) return null;

  return (
    <div
      aria-hidden="true"
      className="no-print natal-snowfall pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      {flakes.map((f) => (
        <span
          key={f.id}
          className={`natal-snowflake ${f.tint === 'gold' ? 'is-gold' : ''} ${
            f.mobileVisible ? '' : 'hidden sm:block'
          }`}
          style={
            {
              left: f.left,
              width: `${f.size}px`,
              height: `${f.size}px`,
              opacity: f.opacity,
              filter: f.blur ? `blur(${f.blur}px)` : undefined,
              animationDuration: `${f.duration}, ${f.swayDuration}`,
              animationDelay: `${f.delay}, ${(f.id * -0.45).toFixed(2)}s`,
              '--snow-drift': f.drift,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
