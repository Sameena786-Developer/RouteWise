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
        <rect width="32" height="32" rx="8" fill="#24334B" />
        <path
          d="M8.5 22.5C8.5 18.5 13 17.5 16 16C19 14.5 23.5 13.5 23.5 9.5"
          stroke="#F5A04B"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="8.5" cy="22.5" r="2.6" fill="#FFF2DF" />
        <circle cx="16" cy="16" r="2.1" fill="#F5A04B" />
        <circle cx="23.5" cy="9.5" r="2.8" fill="#D97724" stroke="#FFF2DF" strokeWidth="1.4" />
      </svg>
      <span
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 700,
          fontSize: '1.08rem',
          letterSpacing: '-0.02em',
          color: isLight ? '#FFF2DF' : 'var(--color-deep-navy)',
        }}
      >
        Route<span style={{ color: 'var(--color-deep-orange)' }}>Wise</span>
      </span>
    </span>
  );
}
