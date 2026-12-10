import React from 'react';

/* Decorative echo of the homepage route. Hidden from assistive technology. */
export function RouteTrace() {
  return (
    <svg className="rw-trace" viewBox="0 0 320 150" fill="none" aria-hidden="true" focusable="false">
      <path
        className="rw-trace__line"
        d="M24 126 L24 84 Q24 74 34 74 L108 74 Q118 74 118 64 L118 36 Q118 26 128 26 L204 26 Q214 26 214 36 L214 74 Q214 84 224 84 L296 84"
        pathLength="1"
      />
      <circle cx="24" cy="126" r="7" className="rw-trace__origin" />
      <circle cx="118" cy="74" r="6" className="rw-trace__stop" style={{ '--at': '0.9s' }} />
      <circle cx="118" cy="26" r="6" className="rw-trace__stop" style={{ '--at': '1.2s' }} />
      <circle cx="214" cy="26" r="6" className="rw-trace__stop" style={{ '--at': '1.6s' }} />
      <circle cx="296" cy="84" r="6" className="rw-trace__stop" style={{ '--at': '2.1s' }} />
    </svg>
  );
}
