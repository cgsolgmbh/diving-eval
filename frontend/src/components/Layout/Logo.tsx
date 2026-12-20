import React from 'react';

interface LogoProps {
  /** Pixel size of the square logo */
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Springboard-diving logo: a diver in a straight head-first entry position
 * (arms extended overhead towards the water, legs together pointing up) next to the tower.
 * "Diving" here means Wasserspringen / Kunstspringen – not scuba.
 */
export const Logo: React.FC<LogoProps> = ({ size = 32, className = '', title = 'Diving Evaluation' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    role="img"
    aria-label={title}
    className={className}
    xmlns="http://www.w3.org/2000/svg"
  >
    <title>{title}</title>
    {/* background */}
    <rect width="64" height="64" rx="14" fill="#1d4ed8" />
    {/* tower + board */}
    <rect x="6" y="18" width="22" height="3.5" rx="1.5" fill="#ffffff" />
    <rect x="6" y="21" width="4" height="22" rx="1" fill="#ffffff" opacity="0.85" />
    {/* diver: straight line from toes (top right) to fingertips (just above the water) */}
    <g stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round" fill="none">
      {/* legs (feet together, toes pointed) */}
      <path d="M52 9 L45.5 22.5" strokeWidth="4.2" />
      {/* torso */}
      <path d="M45.5 22.5 L41 31.5" strokeWidth="4.8" />
      {/* arms extended overhead, hands together */}
      <path d="M41 31.5 L35 44.5" strokeWidth="3.4" />
    </g>
    {/* head, between shoulders and hands, slightly beside the arm line */}
    <circle cx="42.6" cy="36.2" r="3.4" fill="#ffffff" />
    {/* water */}
    <path
      d="M6 50 q5 -4 10 0 t10 0 t10 0 t10 0 t10 0"
      fill="none"
      stroke="#93c5fd"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <path
      d="M6 56 q5 -4 10 0 t10 0 t10 0 t10 0 t10 0"
      fill="none"
      stroke="#bfdbfe"
      strokeWidth="2.5"
      strokeLinecap="round"
      opacity="0.9"
    />
  </svg>
);
