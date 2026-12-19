import React from 'react';

interface LogoProps {
  /** Pixel size of the square logo */
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Springboard-diving logo: a diver in pike position leaving the board over the water.
 * (Not scuba diving – "Diving" here means Wasserspringen / Kunstspringen.)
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
    {/* springboard with tower */}
    <rect x="6" y="18" width="24" height="3.5" rx="1.5" fill="#ffffff" />
    <rect x="6" y="21" width="4" height="22" rx="1" fill="#ffffff" opacity="0.85" />
    {/* diver – pike position, hands to feet, head down */}
    <g fill="#ffffff" stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="37.5" cy="33.5" r="3.6" stroke="none" />
      {/* torso */}
      <path d="M40 22 L36 31" strokeWidth="4" fill="none" />
      {/* legs, piked up and back */}
      <path d="M40 22 L48 14" strokeWidth="4" fill="none" />
      <path d="M48 14 L52 20" strokeWidth="3.4" fill="none" />
      {/* arms reaching to the feet */}
      <path d="M36 31 L46 17" strokeWidth="3.2" fill="none" />
    </g>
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
