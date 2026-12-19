import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, MapPin, Route, Truck } from 'lucide-react';
import { listTrips } from '../../services/trips/tripService';
import { formatDistance, formatDuration } from '../../utils/formatMetrics';
import './TripsPage.css';

export function TripsPage() {
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await listTrips();
        if (active) {
          setTrips(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (active) {
          setError(err?.message || 'Could not load trips.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="rw-trips-page">
      <div className="container rw-trips-page__inner">
        <header className="rw-trips-page__header animate-enter">
          <span className="rw-trips-page__kicker">
            <Route size={14} aria-hidden="true" />
            Saved trips
          </span>
          <h1>My trips</h1>
          <p>Open a saved trip to view its optimized route and update delivery status.</p>
        </header>

        {loading && (
          <div className="rw-planner-state" role="status">
            <Loader2 size={20} className="rw-spin" aria-hidden="true" />
            <span>Loading trips…</span>
          </div>
        )}

        {error && (
          <div className="rw-alert" role="alert">
            <strong>Could not load trips</strong>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && trips.length === 0 && (
          <div className="rw-trips-empty">
            <strong>No saved trips yet</strong>
            <p>Optimize a route in the planner, then click Save Trip.</p>
            <Link to="/planner" className="btn btn-secondary">
              Open route planner
            </Link>
          </div>
        )}

        {!loading && !error && trips.length > 0 && (
          <ul className="rw-trips-list">
            {trips.map((trip) => {
              const total = trip.stopCount ?? 0;
              const delivered = trip.deliveredStopCount ?? 0;
              const percent = total > 0 ? Math.round((delivered / total) * 100) : 0;
              return (
                <li key={trip.id} className="rw-trip-card">
                  <Link to={`/trips/${trip.id}`} className="rw-trip-card__link">
                    <div className="rw-trip-card__head">
                      <strong>Trip #{trip.id}</strong>
                      <span
                        className={`rw-trip-card__status ${trip.status === 'ACTIVE' ? 'is-active' : ''}`}
                      >
                        {trip.status}
                      </span>
                    </div>
                    <div className="rw-trip-card__meta">
                      <span>
                        <MapPin size={13} aria-hidden="true" /> {trip.origin?.label || 'Start'}
                      </span>
                      <span>{trip.stopCount ?? 0} stops</span>
                      <span>{formatDistance(trip.totalDistanceMeters)}</span>
                      <span>{formatDuration(trip.totalDurationSeconds)}</span>
                      <span>
                        <Truck size={13} aria-hidden="true" /> {trip.vehicleType}
                      </span>
                      <span>{new Date(trip.createdAt).toLocaleString()}</span>
                    </div>
                    <div className="rw-trip-card__progress">
                      <span style={{ width: `${percent}%` }} />
                    </div>
                    <span className="rw-trip-card__progress-label">
                      {delivered} of {total} delivered
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}