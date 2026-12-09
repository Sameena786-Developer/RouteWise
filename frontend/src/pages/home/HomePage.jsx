import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Compass, Footprints, Waypoints, X } from 'lucide-react';
import { HeroRouteIllustration } from '../../components/routes/HeroRouteIllustration';
import { useAuth } from '../../context/AuthContext';
import './HomePage.css';

const VALUE_PROPS = [
  {
    label: 'Visit Sequence',
    value: 'Ordered multi-stop paths',
  },
  {
    label: 'Travel Modes',
    value: 'Car, bike & walking',
  },
  {
    label: 'Priorities',
    value: 'Time, distance & cost',
  },
];

const FEATURE_ITEMS = [
  {
    icon: Waypoints,
    title: 'Multi-Destination Sequencing',
    detail: 'Orders multiple delivery stops from a single starting point to minimize backtracking.',
  },
  {
    icon: Clock,
    title: 'Time, Distance & Cost Focus',
    detail: 'Prioritize journeys around travel duration, total distance, or estimated fuel expenses.',
  },
  {
    icon: Footprints,
    title: 'Car, Bike & Walking Modes',
    detail: 'Tailored route planning across transport modes without showing fuel metrics when walking.',
  },
  {
    icon: Compass,
    title: 'Transparent Route Insights',
    detail: 'Clear stop-by-stop explanations separating measured road metrics from cost estimates.',
  },
];

export function HomePage({ activePanel, onOpenPanel, onClosePanel }) {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!activePanel) {
      return undefined;
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClosePanel?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePanel, onClosePanel]);

  return (
    <div className="rw-home">
      <div className="rw-home__ambient" aria-hidden="true" />

      <div className="container rw-home__inner">
        <div className="rw-home__grid">
          <div className="rw-home__copy animate-enter">
            <span className="rw-home__kicker">Multi-Stop Delivery Routing</span>

            <h1 className="rw-home__title">
              Plan Smarter.
              <br />
              <span className="rw-home__title-accent">Deliver Faster.</span>
            </h1>

            <p className="rw-home__desc">
              Optimize multi-stop delivery journeys with intelligent route planning that helps reduce
              travel time, distance and delivery costs.
            </p>

            <div className="rw-home__actions">
              <Link
                to={isAuthenticated ? '/profile' : '/planner-preview'}
                className="btn btn-primary"
              >
                Start Planning
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onOpenPanel?.('features')}
              >
                Explore RouteWise
              </button>
            </div>

            <dl className="rw-home__specs">
              {VALUE_PROPS.map((item) => (
                <div key={item.label} className="rw-home__spec">
                  <dt>{item.label}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="rw-home__visual animate-enter animate-enter-delay-1">
            <HeroRouteIllustration />
          </div>
        </div>
      </div>

      {activePanel && (
        <div
          className="rw-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activePanel === 'about' ? 'About RouteWise' : 'RouteWise Features'}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClosePanel?.();
            }
          }}
        >
          <div className="rw-sheet animate-enter">
            <div className="rw-sheet__header">
              <div className="rw-sheet__tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePanel === 'features'}
                  className={`rw-sheet__tab ${activePanel === 'features' ? 'is-active' : ''}`}
                  onClick={() => onOpenPanel?.('features')}
                >
                  Features
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePanel === 'about'}
                  className={`rw-sheet__tab ${activePanel === 'about' ? 'is-active' : ''}`}
                  onClick={() => onOpenPanel?.('about')}
                >
                  About
                </button>
              </div>
              <button
                type="button"
                className="rw-sheet__close"
                onClick={() => onClosePanel?.()}
                aria-label="Close overview"
              >
                <X size={17} />
              </button>
            </div>

            {activePanel === 'features' ? (
              <div className="rw-sheet__body">
                <h2 className="rw-sheet__title">Built for multi-destination delivery efficiency</h2>
                <div className="rw-sheet__grid">
                  {FEATURE_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="rw-sheet__cell">
                        <span className="rw-sheet__icon">
                          <Icon size={16} aria-hidden="true" />
                        </span>
                        <div>
                          <h3>{item.title}</h3>
                          <p>{item.detail}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rw-sheet__body">
                <h2 className="rw-sheet__title">Why RouteWise</h2>
                <p className="rw-sheet__lead">
                  Visiting stops in the order they are entered leads to cross-town backtracking and
                  higher fuel costs. RouteWise evaluates candidate visit sequences to recommend an
                  order tailored to your vehicle and priority.
                </p>
                <ul className="rw-sheet__list">
                  <li>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>Deterministic route ordering designed for daily delivery runs.</span>
                  </li>
                  <li>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>Supports car, bike, and walking journeys with tailored metrics.</span>
                  </li>
                  <li>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>Transparent separation between road-network data and fuel estimates.</span>
                  </li>
                </ul>
              </div>
            )}

            <div className="rw-sheet__footer">
              <div className="rw-sheet__actions">
                <Link to="/register" className="btn btn-primary" onClick={() => onClosePanel?.()}>
                  Get Started
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <Link to="/login" className="btn btn-secondary" onClick={() => onClosePanel?.()}>
                  Login
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
