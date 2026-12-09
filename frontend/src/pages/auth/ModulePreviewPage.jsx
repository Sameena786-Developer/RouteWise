import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Route } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './ModulePreviewPage.css';

export function ModulePreviewPage() {
  const { isAuthenticated } = useAuth();

  return (
    <section className="rw-preview-page">
      <div className="container">
        <div className="rw-preview-card animate-enter">
          <span className="rw-preview-kicker">Upcoming Workspace</span>

          <div className="rw-preview-card__icon">
            <Route size={24} aria-hidden="true" />
          </div>

          <h1 className="rw-preview-card__title">
            Interactive Multi-Stop Route Planner
          </h1>

          <p className="rw-preview-card__desc">
            The RouteWise destination planner, interactive road map, and route optimization engine
            are scheduled next so every journey sequence is backed by real road-network routing.
          </p>

          <div className="rw-preview-card__actions">
            <Link to="/" className="btn btn-secondary">
              <ArrowLeft size={15} aria-hidden="true" />
              Back to Home
            </Link>
            {isAuthenticated ? (
              <Link to="/profile" className="btn btn-primary">
                View Profile
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ) : (
              <Link to="/register" className="btn btn-primary">
                Get Started
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
