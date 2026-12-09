import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { BackendStatusBadge } from '../common/BackendStatusBadge';
import './Footer.css';

export function Footer({ healthState }) {
  return (
    <footer className="rw-footer">
      <div className="container">
        <div className="rw-footer__grid">
          <div className="rw-footer__brand-col">
            <BrandLogo variant="light" showTagline />
            <p className="rw-footer__desc">
              One journey. Multiple destinations. One optimized route. RouteWise helps delivery
              teams sequence multi-stop trips around distance, travel time, estimated fuel cost,
              and documented safety context.
            </p>
            {healthState && (
              <div className="rw-footer__status">
                <BackendStatusBadge
                  status={healthState.status}
                  health={healthState.health}
                  error={healthState.error}
                  onRetry={healthState.retry}
                  compact
                />
              </div>
            )}
          </div>

          <div className="rw-footer__col">
            <h3 className="rw-footer__heading">Platform</h3>
            <ul className="rw-footer__list">
              <li><a href="/#features">Features</a></li>
              <li><a href="/#how-it-works">How RouteWise Works</a></li>
              <li><a href="/#objectives">Optimization Objectives</a></li>
              <li><a href="/#about">Problem &amp; Approach</a></li>
            </ul>
          </div>

          <div className="rw-footer__col">
            <h3 className="rw-footer__heading">Optimization Modes</h3>
            <ul className="rw-footer__list">
              <li><a href="/#objectives">Shortest Distance</a></li>
              <li><a href="/#objectives">Fastest Arrival Time</a></li>
              <li><a href="/#objectives">Fuel &amp; Cost Efficiency</a></li>
              <li><a href="/#objectives">Walking &amp; Safety Preferences</a></li>
            </ul>
          </div>

          <div className="rw-footer__col">
            <h3 className="rw-footer__heading">Access</h3>
            <ul className="rw-footer__list">
              <li><Link to="/get-started">Get Started</Link></li>
              <li><Link to="/login">Account Login</Link></li>
            </ul>
            <div className="rw-footer__trust-note">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Deterministic routing engine with transparent metric assumptions.</span>
            </div>
          </div>
        </div>

        <div className="rw-footer__bottom">
          <p className="rw-footer__copy">
            &copy; {new Date().getFullYear()} RouteWise. Built for structured multi-destination delivery planning.
          </p>
          <p className="rw-footer__meta">
            <Compass size={14} aria-hidden="true" />
            <span>Measured provider data &amp; clearly labelled estimates</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
