import React from 'react';

export function BrandLogo({ variant = 'dark' }) {
  const isLight = variant === 'light';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.6rem',
      }}
    >
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="rwLogoGold" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFC875" />
            <stop offset="1" stopColor="#E58420" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8" fill="url(#rwLogoGold)" />
        <path
          d="M8.5 22.5C8.5 18.5 13 17.5 16 16C19 14.5 23.5 13.5 23.5 9.5"
          stroke="#14203A"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="8.5" cy="22.5" r="2.6" fill="#14203A" />
        <circle cx="16" cy="16" r="2.1" fill="#14203A" />
        <circle cx="23.5" cy="9.5" r="2.8" fill="#FFF2DF" stroke="#14203A" strokeWidth="1.4" />
      </svg>
      <span
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 700,
          fontSize: '1.08rem',
          letterSpacing: '-0.02em',
          color: '#FFF2DF',
        }}
      >
        Route<span style={{ color: 'var(--color-primary-orange)' }}>Wise</span>
      </span>
    </span>
  );
}
