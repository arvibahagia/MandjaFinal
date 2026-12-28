import React, { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';
import type { ThemeId } from '../lib/themeEngine';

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

interface FloatingParticleSpec {
  id: number;
  left: string;
  top?: string;
  size: number;
  height?: number;
  opacity: number;
  duration: string;
  delay: string;
  drift: string;
  rotate: string;
  variant: 'primary' | 'secondary' | 'accent';
  mobileVisible: boolean;
}

interface StarburstSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
  tint: 'gold' | 'silver' | 'blue';
  mobileVisible: boolean;
}

interface StaticSparkSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  variant: 'gold' | 'emerald' | 'silver';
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

function NatalAmbient() {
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

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer natal-snowfall pointer-events-none fixed inset-0 z-40 overflow-hidden"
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

/**
 * Ramadhan — bara lentera emas lembut yang naik perlahan + bintang 4-sudut berkelip tipis.
 */
function RamadhanAmbient() {
  const { motes, stars } = useMemo(() => {
    const rand = seededRandom(14470901);
    const moteList: FloatingParticleSpec[] = Array.from({ length: 20 }, (_, idx) => ({
      id: idx,
      left: `${(rand() * 100).toFixed(2)}%`,
      size: Number((idx % 3 === 0 ? 5.5 + rand() * 3 : 3 + rand() * 2.2).toFixed(1)),
      opacity: Number((0.28 + rand() * 0.3).toFixed(2)),
      duration: `${(13 + rand() * 11).toFixed(2)}s`,
      delay: `${(-rand() * 22).toFixed(2)}s`,
      drift: `${((rand() - 0.5) * 42).toFixed(1)}px`,
      rotate: `${Math.round((rand() - 0.5) * 20)}deg`,
      variant: idx % 4 === 0 ? 'secondary' : 'primary',
      mobileVisible: idx % 2 === 0,
    }));

    const starCoords: Array<[number, number]> = [
      [5, 16],
      [12, 34],
      [89, 18],
      [94, 38],
      [8, 62],
      [92, 68],
      [18, 12],
      [82, 13],
    ];
    const starList: StaticSparkSpec[] = starCoords.map(([lx, ty], idx) => ({
      id: idx,
      left: `${lx}%`,
      top: `${ty}%`,
      size: Number((7 + rand() * 5).toFixed(1)),
      duration: `${(3.6 + rand() * 3.4).toFixed(2)}s`,
      delay: `${(-rand() * 5).toFixed(2)}s`,
      opacity: Number((0.35 + rand() * 0.25).toFixed(2)),
      variant: idx % 3 === 0 ? 'emerald' : 'gold',
      mobileVisible: idx < 4,
    }));

    return { motes: moteList, stars: starList };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--ramadhan pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      {/* Aura cahaya hangat lembut di sudut kiri/kanan atas */}
      <span className="ramadhan-lantern-glow ramadhan-lantern-glow--left" />
      <span className="ramadhan-lantern-glow ramadhan-lantern-glow--right" />

      {stars.map((s) => (
        <span
          key={`star-${s.id}`}
          className={`ambient-twinkle-star ${s.variant === 'emerald' ? 'is-emerald' : 'is-gold'} ${
            s.mobileVisible ? '' : 'hidden sm:block'
          }`}
          style={
            {
              left: s.left,
              top: s.top,
              width: `${s.size}px`,
              height: `${s.size}px`,
              animationDuration: s.duration,
              animationDelay: s.delay,
              '--ambient-peak': s.opacity,
            } as React.CSSProperties
          }
        />
      ))}

      {motes.map((m) => (
        <span
          key={`mote-${m.id}`}
          className={`ramadhan-mote ${m.variant === 'secondary' ? 'is-teal' : ''} ${
            m.mobileVisible ? '' : 'hidden sm:block'
          }`}
          style={
            {
              left: m.left,
              width: `${m.size}px`,
              height: `${m.size}px`,
              animationDuration: m.duration,
              animationDelay: m.delay,
              '--ambient-drift': m.drift,
              '--ambient-peak': m.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Idul Fitri — kilau geometris ketupat emas & hijau zamrud melayang perlahan.
 */
function IdulFitriAmbient() {
  const { diamonds, glints } = useMemo(() => {
    const rand = seededRandom(14471001);
    const diamondList: FloatingParticleSpec[] = Array.from({ length: 18 }, (_, idx) => {
      const size = idx % 3 === 0 ? 8 + rand() * 4 : 5 + rand() * 3;
      return {
        id: idx,
        left: `${(rand() * 100).toFixed(2)}%`,
        size: Number(size.toFixed(1)),
        opacity: Number((0.28 + rand() * 0.26).toFixed(2)),
        duration: `${(14 + rand() * 12).toFixed(2)}s`,
        delay: `${(-rand() * 24).toFixed(2)}s`,
        drift: `${((rand() - 0.5) * 46).toFixed(1)}px`,
        rotate: `${Math.round(rand() > 0.5 ? 200 : -200)}deg`,
        variant: idx % 3 === 0 ? 'secondary' : idx % 5 === 0 ? 'accent' : 'primary',
        mobileVisible: idx % 2 === 0,
      };
    });

    const glintCoords: Array<[number, number]> = [
      [6, 22],
      [93, 20],
      [11, 56],
      [88, 52],
      [17, 14],
      [84, 15],
    ];
    const glintList: StaticSparkSpec[] = glintCoords.map(([lx, ty], idx) => ({
      id: idx,
      left: `${lx}%`,
      top: `${ty}%`,
      size: Number((8 + rand() * 4).toFixed(1)),
      duration: `${(3.8 + rand() * 3.2).toFixed(2)}s`,
      delay: `${(-rand() * 5).toFixed(2)}s`,
      opacity: Number((0.36 + rand() * 0.24).toFixed(2)),
      variant: idx % 2 === 0 ? 'gold' : 'emerald',
      mobileVisible: idx < 3,
    }));

    return { diamonds: diamondList, glints: glintList };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--idul-fitri pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      {glints.map((g) => (
        <span
          key={`glint-${g.id}`}
          className={`ambient-twinkle-star ${g.variant === 'emerald' ? 'is-emerald' : 'is-gold'} ${
            g.mobileVisible ? '' : 'hidden sm:block'
          }`}
          style={
            {
              left: g.left,
              top: g.top,
              width: `${g.size}px`,
              height: `${g.size}px`,
              animationDuration: g.duration,
              animationDelay: g.delay,
              '--ambient-peak': g.opacity,
            } as React.CSSProperties
          }
        />
      ))}

      {diamonds.map((d) => (
        <span
          key={`diamond-${d.id}`}
          className={`fitri-ketupat ${
            d.variant === 'secondary'
              ? 'is-emerald'
              : d.variant === 'accent'
                ? 'is-outline'
                : 'is-gold'
          } ${d.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: d.left,
              width: `${d.size}px`,
              height: `${d.size}px`,
              animationDuration: d.duration,
              animationDelay: d.delay,
              '--ambient-drift': d.drift,
              '--ambient-rotate': d.rotate,
              '--ambient-peak': d.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Kemerdekaan RI — konfeti pita tipis merah, putih & sentuhan emas berjatuhan halus.
 */
function KemerdekaanAmbient() {
  const ribbons = useMemo<FloatingParticleSpec[]>(() => {
    const rand = seededRandom(17081945);
    return Array.from({ length: 24 }, (_, idx) => {
      const isShort = idx % 4 === 0;
      const w = isShort ? 5 + rand() * 2 : 3.5 + rand() * 1.8;
      const h = isShort ? 5 + rand() * 2 : 10 + rand() * 6;
      const variant: FloatingParticleSpec['variant'] =
        idx % 7 === 0 ? 'accent' : idx % 2 === 0 ? 'primary' : 'secondary';
      return {
        id: idx,
        left: `${(rand() * 100).toFixed(2)}%`,
        size: Number(w.toFixed(1)),
        height: Number(h.toFixed(1)),
        opacity: Number((variant === 'secondary' ? 0.5 + rand() * 0.25 : 0.34 + rand() * 0.26).toFixed(2)),
        duration: `${(10 + rand() * 10).toFixed(2)}s`,
        delay: `${(-rand() * 18).toFixed(2)}s`,
        drift: `${((rand() - 0.5) * 60).toFixed(1)}px`,
        rotate: `${Math.round((rand() > 0.5 ? 1 : -1) * (240 + rand() * 180))}deg`,
        variant,
        mobileVisible: idx % 2 === 0,
      };
    });
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--kemerdekaan pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      {ribbons.map((r) => (
        <span
          key={r.id}
          className={`merdeka-ribbon ${
            r.variant === 'primary'
              ? 'is-red'
              : r.variant === 'secondary'
                ? 'is-white'
                : 'is-gold'
          } ${r.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: r.left,
              width: `${r.size}px`,
              height: `${r.height}px`,
              animationDuration: r.duration,
              animationDelay: r.delay,
              '--ambient-drift': r.drift,
              '--ambient-rotate': r.rotate,
              '--ambient-peak': r.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Tahun Baru — ledakan kembang api minimalis di tepi layar + percikan emas & perak naik lembut.
 */
function TahunBaruAmbient() {
  const { bursts, sparks } = useMemo(() => {
    const rand = seededRandom(1012027);
    const burstDefs: Array<{ left: string; top: string; size: number; tint: StarburstSpec['tint'] }> = [
      { left: '8%', top: '20%', size: 58, tint: 'gold' },
      { left: '91%', top: '18%', size: 64, tint: 'gold' },
      { left: '6%', top: '56%', size: 46, tint: 'silver' },
      { left: '93%', top: '52%', size: 52, tint: 'blue' },
      { left: '16%', top: '34%', size: 42, tint: 'silver' },
      { left: '83%', top: '36%', size: 44, tint: 'gold' },
    ];
    const burstList: StarburstSpec[] = burstDefs.map((b, idx) => ({
      id: idx,
      left: b.left,
      top: b.top,
      size: b.size,
      duration: `${(7.2 + rand() * 4.2).toFixed(2)}s`,
      delay: `${(-idx * 1.9 - rand()).toFixed(2)}s`,
      tint: b.tint,
      mobileVisible: idx < 2,
    }));

    const sparkList: FloatingParticleSpec[] = Array.from({ length: 18 }, (_, idx) => ({
      id: idx,
      left: `${(rand() * 100).toFixed(2)}%`,
      size: Number((idx % 3 === 0 ? 4.2 + rand() * 2 : 2.5 + rand() * 1.8).toFixed(1)),
      opacity: Number((0.32 + rand() * 0.34).toFixed(2)),
      duration: `${(10 + rand() * 10).toFixed(2)}s`,
      delay: `${(-rand() * 19).toFixed(2)}s`,
      drift: `${((rand() - 0.5) * 38).toFixed(1)}px`,
      rotate: '0deg',
      variant: idx % 3 === 0 ? 'secondary' : idx % 5 === 0 ? 'accent' : 'primary',
      mobileVisible: idx % 2 === 0,
    }));

    return { bursts: burstList, sparks: sparkList };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--tahun-baru pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      {bursts.map((b) => (
        <span
          key={`burst-${b.id}`}
          className={`newyear-firework is-${b.tint} ${b.mobileVisible ? '' : 'hidden sm:block'}`}
          style={{
            left: b.left,
            top: b.top,
            width: `${b.size}px`,
            height: `${b.size}px`,
            animationDuration: b.duration,
            animationDelay: b.delay,
          }}
        />
      ))}

      {sparks.map((s) => (
        <span
          key={`spark-${s.id}`}
          className={`newyear-spark ${
            s.variant === 'secondary'
              ? 'is-silver'
              : s.variant === 'accent'
                ? 'is-blue'
                : 'is-gold'
          } ${s.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: s.left,
              width: `${s.size}px`,
              height: `${s.size}px`,
              animationDuration: s.duration,
              animationDelay: s.delay,
              '--ambient-drift': s.drift,
              '--ambient-peak': s.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Imlek — kelopak bunga mei (plum blossom) merah-emas melayang lembut + bara emas pembawa hoki.
 */
function ImlekAmbient() {
  const { petals, embers } = useMemo(() => {
    const rand = seededRandom(17022026);
    const petalList: FloatingParticleSpec[] = Array.from({ length: 16 }, (_, idx) => {
      const size = 6.5 + rand() * 4.5;
      return {
        id: idx,
        left: `${(rand() * 100).toFixed(2)}%`,
        size: Number(size.toFixed(1)),
        opacity: Number((0.3 + rand() * 0.25).toFixed(2)),
        duration: `${(12 + rand() * 11).toFixed(2)}s`,
        delay: `${(-rand() * 22).toFixed(2)}s`,
        drift: `${(24 + rand() * 44).toFixed(1)}px`,
        rotate: `${Math.round(180 + rand() * 220)}deg`,
        variant: idx % 3 === 0 ? 'secondary' : idx % 5 === 0 ? 'accent' : 'primary',
        mobileVisible: idx % 2 === 0,
      };
    });

    const emberList: FloatingParticleSpec[] = Array.from({ length: 12 }, (_, idx) => ({
      id: idx,
      left: `${(rand() * 100).toFixed(2)}%`,
      size: Number((3 + rand() * 2.5).toFixed(1)),
      opacity: Number((0.3 + rand() * 0.28).toFixed(2)),
      duration: `${(11 + rand() * 10).toFixed(2)}s`,
      delay: `${(-rand() * 20).toFixed(2)}s`,
      drift: `${((rand() - 0.5) * 34).toFixed(1)}px`,
      rotate: '0deg',
      variant: 'primary',
      mobileVisible: idx % 2 === 0,
    }));

    return { petals: petalList, embers: emberList };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--imlek pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <span className="imlek-lantern-glow imlek-lantern-glow--left" />
      <span className="imlek-lantern-glow imlek-lantern-glow--right" />

      {petals.map((p) => (
        <span
          key={`petal-${p.id}`}
          className={`imlek-petal ${
            p.variant === 'secondary'
              ? 'is-rose'
              : p.variant === 'accent'
                ? 'is-gold'
                : 'is-crimson'
          } ${p.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: p.left,
              width: `${p.size}px`,
              height: `${(p.size * 0.68).toFixed(1)}px`,
              animationDuration: p.duration,
              animationDelay: p.delay,
              '--ambient-drift': p.drift,
              '--ambient-rotate': p.rotate,
              '--ambient-peak': p.opacity,
            } as React.CSSProperties
          }
        />
      ))}

      {embers.map((e) => (
        <span
          key={`ember-${e.id}`}
          className={`imlek-ember ${e.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: e.left,
              width: `${e.size}px`,
              height: `${e.size}px`,
              animationDuration: e.duration,
              animationDelay: e.delay,
              '--ambient-drift': e.drift,
              '--ambient-peak': e.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

const AMBIENT_MAP: Partial<Record<ThemeId, React.ComponentType>> = {
  ramadhan: RamadhanAmbient,
  'idul-fitri': IdulFitriAmbient,
  kemerdekaan: KemerdekaanAmbient,
  natal: NatalAmbient,
  'tahun-baru': TahunBaruAmbient,
  imlek: ImlekAmbient,
};

/**
 * Efek ambient tematik ringan berbasis CSS murni untuk setiap tema hari besar.
 * - GPU-accelerated (transform & opacity), tanpa canvas/loop JS
 * - Non-interaktif (pointer-events: none) sehingga tidak mengganggu klik
 * - Otomatis nonaktif saat print (@media print) dan prefers-reduced-motion
 */
export function ThemeAmbientEffects() {
  const { activeResolved } = useTheme();
  const AmbientComponent = AMBIENT_MAP[activeResolved.theme];

  if (!AmbientComponent) return null;
  return <AmbientComponent />;
}
