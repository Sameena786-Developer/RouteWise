import React, { useState } from 'react';
import { Bike, Car, Footprints, Truck } from 'lucide-react';
import './HeroRouteIllustration.css';

const MODES = [
  { id: 'car', label: 'Car', icon: Car, vehicleIcon: Truck },
  { id: 'bike', label: 'Bike', icon: Bike, vehicleIcon: Bike },
  { id: 'walk', label: 'Walk', icon: Footprints, vehicleIcon: Footprints },
];

const ROUTE_STOPS = [
  { id: 'O', name: 'Central Depot', detail: 'Origin', tone: 'origin', delay: '80ms' },
  { id: '1', name: 'North Market', detail: 'Stop 01', tone: 'stop', delay: '220ms' },
  { id: '2', name: 'Harbor Hub', detail: 'Stop 02', tone: 'stop', delay: '360ms' },
  { id: '3', name: 'Eastside Clinic', detail: 'Stop 03', tone: 'terracotta', delay: '500ms' },
  { id: '4', name: 'Oakridge Drop', detail: 'Stop 04', tone: 'sage', delay: '640ms' },
];

export function HeroRouteIllustration() {
  const [selectedMode, setSelectedMode] = useState('car');
  const activeMode = MODES.find((m) => m.id === selectedMode) || MODES[0];
  const VehicleIcon = activeMode.vehicleIcon;

  return (
    <div
      className="rw-workspace"
      aria-label="RouteWise route planning workspace showing an origin depot, four ordered destinations, a connected route, and a delivery vehicle"
    >
      <div className="rw-workspace__topbar">
        <div className="rw-workspace__title-row">
          <span className="rw-workspace__dot" aria-hidden="true" />
          <span className="rw-workspace__heading">Route Manifest</span>
          <span className="rw-workspace__sub">5 stops</span>
        </div>

        <div className="rw-mode-switch" role="group" aria-label="Travel mode selector">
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
              >
                <Icon size={13} aria-hidden="true" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rw-workspace__body">
        <aside className="rw-manifest" aria-label="Optimized visit sequence">
          <div className="rw-manifest__rail" aria-hidden="true" />
          <ol className="rw-manifest__list">
            {ROUTE_STOPS.map((stop) => (
              <li
                key={stop.id}
                className="rw-manifest__item"
                style={{ animationDelay: stop.delay }}
              >
                <span className={`rw-manifest__badge rw-manifest__badge--${stop.tone}`}>
                  {stop.id}
                </span>
                <div className="rw-manifest__copy">
                  <span className="rw-manifest__name">{stop.name}</span>
                  <span className="rw-manifest__meta">{stop.detail}</span>
                </div>
              </li>
            ))}
          </ol>
        </aside>

        <div className="rw-map-pane">
          <svg
            viewBox="0 0 420 340"
            className="rw-map-svg"
            role="img"
            aria-label="Vector map canvas illustrating an optimized multi-stop delivery path"
          >
            <defs>
              <linearGradient id="rwVectorRoute" x1="68" y1="268" x2="342" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#24334B" />
                <stop offset="48%" stopColor="#D97724" />
                <stop offset="100%" stopColor="#F5A04B" />
              </linearGradient>
            </defs>

            {/* Warm cartographic base */}
            <rect width="420" height="340" fill="#F5F0E6" />

            {/* Subtle land / park blocks */}
            <polygon points="22,22 148,18 164,96 24,104" fill="#EAE3D5" />
            <polygon points="236,24 396,20 398,128 248,118" fill="#E3E7DB" />
            <polygon points="26,184 156,178 168,312 22,318" fill="#EAE3D5" />
            <polygon points="212,202 392,192 396,314 218,318" fill="#EBE5D8" />

            {/* Secondary street network */}
            <g stroke="#E2DACB" strokeWidth="6" strokeLinecap="round" fill="none">
              <path d="M0 112 L420 96" />
              <path d="M0 226 L420 206" />
              <path d="M108 0 L122 340" />
              <path d="M266 0 L246 340" />
            </g>
            <g stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none">
              <path d="M0 112 L420 96" />
              <path d="M0 226 L420 206" />
              <path d="M108 0 L122 340" />
              <path d="M266 0 L246 340" />
            </g>

            {/* Fine cross streets */}
            <g stroke="#FFFFFF" strokeWidth="2.2" opacity="0.82" fill="none">
              <path d="M18 56 L402 48" />
              <path d="M18 166 L404 156" />
              <path d="M18 282 L404 274" />
              <path d="M186 12 L192 328" />
              <path d="M342 12 L334 328" />
            </g>

            {/* Unordered subtle baseline hint */}
            <path
              d="M74 268 L344 236 L124 98 L254 156 L336 66"
              fill="none"
              stroke="rgba(36, 51, 75, 0.14)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />

            {/* Route casing for map contrast */}
            <path
              d="M74 268 L116 222 L124 98 L188 96 L254 156 L344 236 L336 66"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="7.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              className="rw-route-reveal"
            />

            {/* Connected optimized route */}
            <path
              d="M74 268 L116 222 L124 98 L188 96 L254 156 L344 236 L336 66"
              fill="none"
              stroke="url(#rwVectorRoute)"
              strokeWidth="4"
              strokeLinejoin="round"
              strokeLinecap="round"
              className="rw-route-reveal"
            />

            {/* Origin Marker (O) */}
            <g transform="translate(74, 268)" className="rw-pin rw-pin--0">
              <rect x="-12" y="-12" width="24" height="24" rx="6" fill="#24334B" stroke="#FFFFFF" strokeWidth="2" />
              <text y="4" textAnchor="middle" fill="#FFF2DF" fontSize="10.5" fontWeight="700">
                O
              </text>
            </g>

            {/* Stop 1 */}
            <g transform="translate(124, 98)" className="rw-pin rw-pin--1">
              <circle r="11" fill="#D97724" stroke="#FFFFFF" strokeWidth="2.2" />
              <text y="3.8" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">
                1
              </text>
            </g>

            {/* Stop 2 */}
            <g transform="translate(254, 156)" className="rw-pin rw-pin--2">
              <circle r="11" fill="#F5A04B" stroke="#FFFFFF" strokeWidth="2.2" />
              <text y="3.8" textAnchor="middle" fill="#24334B" fontSize="10" fontWeight="800">
                2
              </text>
            </g>

            {/* Stop 3 */}
            <g transform="translate(344, 236)" className="rw-pin rw-pin--3">
              <circle r="11" fill="#D97757" stroke="#FFFFFF" strokeWidth="2.2" />
              <text y="3.8" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">
                3
              </text>
            </g>

            {/* Stop 4 */}
            <g transform="translate(336, 66)" className="rw-pin rw-pin--4">
              <circle r="11" fill="#46634A" stroke="#FFFFFF" strokeWidth="2.2" />
              <text y="3.8" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">
                4
              </text>
            </g>
          </svg>

          {/* Delivery vehicle indicator positioned along the active leg */}
          <div className="rw-vehicle-marker" aria-hidden="true">
            <VehicleIcon size={14} />
          </div>

          <div className="rw-map-caption">
            <span>Depot → 1 → 2 → 3 → 4</span>
            <span className="rw-map-caption__sep" aria-hidden="true">·</span>
            <span>Illustrative sequence</span>
          </div>
        </div>
      </div>
    </div>
  );
}
