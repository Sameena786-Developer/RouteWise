import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bike, Car, Check, Footprints, Truck } from 'lucide-react';
import './HeroRouteIllustration.css';

const MODES = [
  { id: 'car', label: 'Car', icon: Car, vehicleIcon: Truck },
  { id: 'bike', label: 'Bike', icon: Bike, vehicleIcon: Bike },
  { id: 'walk', label: 'Walk', icon: Footprints, vehicleIcon: Footprints },
];

/*
 * Illustrative sample on a made-up street grid, not real geography or live data.
 * `visit` is the optimized position; `added` is the order the stop was entered in.
 */
const ORIGIN = { x: 64, y: 268 };
const STOPS = [
  { visit: 1, name: 'Delivery C', added: 'Added 3rd', x: 176, y: 196 },
  { visit: 2, name: 'Delivery B', added: 'Added 2nd', x: 176, y: 92 },
  { visit: 3, name: 'Delivery D', added: 'Added 4th', x: 300, y: 92 },
  { visit: 4, name: 'Delivery A', added: 'Added 1st', x: 410, y: 196 },
];
const POINTS = [ORIGIN, ...STOPS];

const ROUTE_PATH =
  'M64 268 L64 206 Q64 196 74 196 L166 196 Q176 196 176 186 L176 102 Q176 92 186 92 L290 92 ' +
  'Q300 92 300 102 L300 186 Q300 196 310 196 L410 196';

const VERTICAL_STREETS = [24, 64, 120, 176, 236, 300, 356, 410, 456];
const HORIZONTAL_STREETS = [48, 92, 150, 196, 268, 312];
const MAJOR_X = [64, 176, 300, 410];
const MAJOR_Y = [92, 196, 268];

// Every pair of locations: the connections the optimizer chooses between.
const CONNECTIONS = POINTS.flatMap((a, i) => POINTS.slice(i + 1).map((b) => [a, b]));

// Journey timing (seconds)
const SPEED = 80; // map units per second
const INTRO = 1.4;
const DWELL = 0.95;
const HOLD = 2.6;
const FADE = 0.8;

const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);

export function HeroRouteIllustration() {
  const [selectedMode, setSelectedMode] = useState('car');
  const [activeVisit, setActiveVisit] = useState(null);
  const VehicleIcon = (MODES.find((m) => m.id === selectedMode) || MODES[0]).vehicleIcon;

  const svgRef = useRef(null);
  const pathRef = useRef(null);
  const vehicleRef = useRef(null);
  const statusRef = useRef(null);
  const pinRefs = useRef([]);
  const rowRefs = useRef([]);

  // One clock drives trail, vehicle, markers, sidebar and status so they never drift apart.
  useEffect(() => {
    const path = pathRef.current;
    if (!path) return undefined;
    const total = path.getTotalLength();
    const trails = svgRef.current.querySelectorAll('.rw-trail');

    // Distance along the route at which each location sits.
    const stopAt = POINTS.map((pt) => {
      let best = 0;
      let bestDist = Infinity;
      for (let s = 0; s <= total; s += 2) {
        const p = path.getPointAtLength(s);
        const d = (p.x - pt.x) ** 2 + (p.y - pt.y) ** 2;
        if (d < bestDist) {
          bestDist = d;
          best = s;
        }
      }
      return best;
    });
    stopAt[0] = 0;
    stopAt[stopAt.length - 1] = total;

    // Timeline: intro, then travel + dwell for each destination, then hold.
    const legs = [];
    let cursor = INTRO;
    for (let i = 1; i < POINTS.length; i += 1) {
      const travel = (stopAt[i] - stopAt[i - 1]) / SPEED;
      legs.push({ i, from: cursor, to: cursor + travel, dwellEnd: cursor + travel + DWELL });
      cursor += travel + DWELL;
    }
    const journeyEnd = cursor;
    const cycle = journeyEnd + HOLD;

    let lastKey = '';
    const render = (t) => {
      let s = 0;
      let visited = 0;
      let heading = 1;
      let phase = 'ready';
      if (t >= journeyEnd) {
        s = total;
        visited = STOPS.length;
        heading = STOPS.length;
        phase = 'complete';
      } else {
        for (const leg of legs) {
          if (t >= leg.from && t < leg.to) {
            const k = ease((t - leg.from) / (leg.to - leg.from));
            s = stopAt[leg.i - 1] + (stopAt[leg.i] - stopAt[leg.i - 1]) * k;
            visited = leg.i - 1;
            heading = leg.i;
            phase = 'travel';
          } else if (t >= leg.to && t < leg.dwellEnd) {
            s = stopAt[leg.i];
            visited = leg.i;
            heading = leg.i;
            phase = 'dwell';
          }
        }
      }

      const p = path.getPointAtLength(s);
      trails.forEach((el) => { el.style.strokeDashoffset = String(1 - s / total); });
      vehicleRef.current.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      svgRef.current.dataset.fading = t > cycle - FADE ? 'true' : 'false';

      const key = `${phase}-${heading}-${visited}`;
      if (key === lastKey) return;
      lastKey = key;

      STOPS.forEach((stop, idx) => {
        const n = idx + 1;
        let state = 'pending';
        if (n <= visited && !(phase === 'dwell' && n === heading)) state = 'done';
        else if (phase === 'dwell' && n === heading) state = 'current';
        else if (phase === 'travel' && n === heading) state = 'next';
        if (pinRefs.current[idx]) pinRefs.current[idx].dataset.state = state;
        if (rowRefs.current[idx + 1]) rowRefs.current[idx + 1].dataset.state = state;
      });
      if (rowRefs.current[0]) rowRefs.current[0].dataset.state = phase === 'ready' ? 'current' : 'done';

      const name = STOPS[heading - 1].name;
      const text = {
        ready: 'Ready at depot',
        travel: `Heading to ${name}`,
        dwell: `Arrived at ${name}`,
        complete: 'Journey complete',
      }[phase];
      if (statusRef.current) statusRef.current.textContent = text;
    };

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      render(journeyEnd);
      return undefined;
    }

    let frame;
    const start = performance.now();
    const tick = (now) => {
      render(((now - start) / 1000) % cycle);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const vehicle = useMemo(
    () => <VehicleIcon x={-8.5} y={-8.5} width={17} height={17} color="#14203A" strokeWidth={2.3} />,
    [VehicleIcon]
  );

  return (
    <figure
      className="rw-console"
      aria-label="Illustration of a RouteWise journey: a delivery vehicle leaves one origin and visits four destinations in an optimized order"
    >
      <div className="rw-console__bar">
        <div className="rw-console__title">
          <span className="rw-console__name">Journey</span>
          <span className="rw-console__sub" ref={statusRef} aria-hidden="true">Ready at depot</span>
        </div>

        <div className="rw-mode-switch" role="group" aria-label="Travel mode">
          {MODES.map((mode) => {
            const Icon = mode.icon;
            const active = mode.id === selectedMode;
            return (
              <button
                key={mode.id}
                type="button"
                className={`rw-mode-switch__btn ${active ? 'is-active' : ''}`}
                onClick={() => setSelectedMode(mode.id)}
                aria-pressed={active}
                aria-label={mode.label}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rw-console__body">
        <aside className="rw-order" aria-label="Optimized visiting order">
          <h3 className="rw-order__heading">Visiting order</h3>
          <ol className="rw-order__list">
            <li className="rw-order__item" data-state="current" ref={(el) => { rowRefs.current[0] = el; }}>
              <span className="rw-order__badge rw-order__badge--origin" aria-hidden="true" />
              <span className="rw-order__text">
                <span className="rw-order__name">Depot</span>
                <span className="rw-order__meta">Start</span>
              </span>
            </li>
            {STOPS.map((stop, idx) => (
              <li
                key={stop.visit}
                className={`rw-order__item ${activeVisit === stop.visit ? 'is-active' : ''}`}
                data-state="pending"
                ref={(el) => { rowRefs.current[idx + 1] = el; }}
                onMouseEnter={() => setActiveVisit(stop.visit)}
                onMouseLeave={() => setActiveVisit(null)}
              >
                <span className="rw-order__badge">{stop.visit}</span>
                <span className="rw-order__text">
                  <span className="rw-order__name">{stop.name}</span>
                  <span className="rw-order__meta">{stop.added}</span>
                </span>
                <Check size={14} className="rw-order__check" aria-hidden="true" />
              </li>
            ))}
          </ol>
          <p className="rw-order__note">Illustrative route, not live map data.</p>
        </aside>

        <div className="rw-map">
          <svg
            ref={svgRef}
            viewBox="0 0 480 340"
            preserveAspectRatio="xMidYMid slice"
            className="rw-map__svg"
            data-fading="false"
            role="img"
            aria-label="Stylised street map: every location is connected, and the optimized route is traced from the origin through four numbered destinations"
          >
            <defs>
              <linearGradient id="rwGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#FFD08A" />
                <stop offset="0.5" stopColor="#F5A04B" />
                <stop offset="1" stopColor="#E58420" />
              </linearGradient>
              <linearGradient id="rwTrail" x1="64" y1="268" x2="410" y2="196" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#FFE2B8" />
                <stop offset="0.55" stopColor="#F5A04B" />
                <stop offset="1" stopColor="#FFB45E" />
              </linearGradient>
            </defs>

            <rect width="480" height="340" fill="#0B1426" />
            <rect x="308" y="206" width="94" height="52" rx="3" fill="#A8B99A" opacity="0.1" />
            <rect x="28" y="100" width="88" height="42" rx="3" fill="#A8B99A" opacity="0.08" />
            <rect x="240" y="154" width="52" height="34" rx="3" fill="#D97757" opacity="0.08" />

            <g fill="none" strokeLinecap="round">
              <g stroke="#17243D" strokeWidth="3">
                {VERTICAL_STREETS.filter((x) => !MAJOR_X.includes(x)).map((x) => (
                  <path key={`v${x}`} d={`M${x} 0 V340`} />
                ))}
                {HORIZONTAL_STREETS.filter((y) => !MAJOR_Y.includes(y)).map((y) => (
                  <path key={`h${y}`} d={`M0 ${y} H480`} />
                ))}
              </g>
              <g stroke="#22345A" strokeWidth="6">
                {MAJOR_X.map((x) => (<path key={`mv${x}`} d={`M${x} 0 V340`} />))}
                {MAJOR_Y.map((y) => (<path key={`mh${y}`} d={`M0 ${y} H480`} />))}
              </g>
            </g>

            {/* Every possible connection between locations */}
            <g className="rw-web" stroke="#FFF2DF" strokeWidth="1" strokeDasharray="2 5" strokeLinecap="round">
              {CONNECTIONS.map(([a, b], i) => (
                <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              ))}
            </g>

            {/* The optimized route: planned path, then the travelled trail */}
            <path ref={pathRef} d={ROUTE_PATH} className="rw-plan" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path d={ROUTE_PATH} className="rw-trail rw-trail--casing" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
            <path d={ROUTE_PATH} className="rw-trail rw-trail--line" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />

            {/* Origin sits under the vehicle */}
            <g transform={`translate(${ORIGIN.x} ${ORIGIN.y})`}>
              <g className="rw-origin">
                <circle r="13" className="rw-origin__ring" />
                <circle r="4.2" fill="#14203A" />
              </g>
            </g>

            {/* Vehicle */}
            <g ref={vehicleRef} transform={`translate(${ORIGIN.x} ${ORIGIN.y})`}>
              <g className="rw-vehicle">
                <circle r="15" fill="url(#rwGold)" stroke="#FFE2B8" strokeWidth="1.5" />
                {vehicle}
              </g>
            </g>

            {/* Numbered destinations sit above the vehicle, so it parks under each pin as it delivers */}
            {STOPS.map((stop, idx) => (
              <g key={stop.visit} transform={`translate(${stop.x} ${stop.y})`}>
                <g
                  className={`rw-pin ${activeVisit === stop.visit ? 'is-active' : ''}`}
                  data-state="pending"
                  style={{ '--i': idx }}
                  ref={(el) => { pinRefs.current[idx] = el; }}
                >
                  <circle r="13" className="rw-pin__pulse" />
                  <circle r="13" className="rw-pin__body" />
                  <text y="4.3" textAnchor="middle" className="rw-pin__num">{stop.visit}</text>
                </g>
              </g>
            ))}
          </svg>

          <ul className="rw-map__key" aria-label="Map key">
            <li><span className="rw-map__swatch rw-map__swatch--web" aria-hidden="true" />All connections</li>
            <li><span className="rw-map__swatch rw-map__swatch--route" aria-hidden="true" />Optimized route</li>
          </ul>
        </div>
      </div>
    </figure>
  );
}
