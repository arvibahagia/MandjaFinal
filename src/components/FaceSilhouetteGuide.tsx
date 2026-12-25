import React from 'react';

interface FaceSilhouetteGuideProps {
  state: 'red' | 'yellow' | 'green';
}

/**
 * Clean head-and-ears contour guide drawn inside the circular face scanner,
 * inspired by modern e-KYC verification UIs. Color smoothly reflects scan state.
 */
export const FaceSilhouetteGuide: React.FC<FaceSilhouetteGuideProps> = ({ state }) => {
  const strokeColor =
    state === 'green' ? '#10b981' : state === 'yellow' ? '#f59e0b' : '#f43f5e';
  const glowStyle =
    state === 'green'
      ? 'drop-shadow(0 0 8px rgba(16,185,129,0.55))'
      : state === 'yellow'
        ? 'drop-shadow(0 0 6px rgba(245,158,11,0.45))'
        : 'drop-shadow(0 0 6px rgba(244,63,94,0.35))';

  return (
    <svg
      viewBox="0 0 240 240"
      className="pointer-events-none absolute inset-0 h-full w-full"
      fill="none"
      aria-hidden="true"
    >
      {/* Subtle bright ring inside the circular crop to separate the silhouette cleanly */}
      <circle cx="120" cy="120" r="118" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
      <path
        d="M120 22
           C154 22 174 52 174 96
           C181 98 184 114 177 128
           C175 132 172 134 170 135
           C167 166 156 196 140 210
           C133 216 127 219 120 219
           C113 219 107 216 100 210
           C84 196 73 166 70 135
           C68 134 65 132 63 128
           C56 114 59 98 66 96
           C66 52 86 22 120 22 Z"
        stroke={strokeColor}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          filter: glowStyle,
          transition: 'stroke 200ms ease, filter 200ms ease',
        }}
      />
    </svg>
  );
};
