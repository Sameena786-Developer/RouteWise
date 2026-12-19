import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Loader2,
  MapPin,
  Route,
  Truck,
} from 'lucide-react';
import { getTrip, markStopDelivered } from '../../services/trips/tripService';
import { formatDistance, formatDuration } from '../../utils/formatMetrics';
import { RouteMap } from '../../components/maps/RouteMap';
import './TripDetailPage.css';

function toMapResult(trip) {
  if (!trip) {
    return null;
  }
  return {
    origin: trip.origin,
    orderedStops: (trip.stops || []).map((stop) => ({
      visitOrder: stop.stopSequence,
      inputOrder: stop.inputOrder,
      location: stop.location,
      legFromPrevious: {
        distanceMeters: stop.legDistanceMeters,
        durationSeconds: stop.legDurationSeconds,
      },
    })),
    fullPolyline: [],
    optimizationInfo: {
      vehicleType: trip.vehicleType,
      roundTrip: trip.roundTrip,
    },
    summary: {
      totalDistanceMeters: trip.totalDistanceMeters,
      totalDurationSeconds: trip.totalDurationSeconds,
    },
  };
}

export function TripDetailPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [updatingStopId, setUpdatingStopId] = useState(null);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getTrip(tripId);
        if (active) {
          setTrip(data);
        }
      } catch (err) {
        if (active) {
          if (err?.status === 404) {
            setError('Trip not found.');
          } else {
            setError(err?.message || 'Could not load trip.');
          }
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
  }, [tripId]);

  async function handleMarkDelivered(stop) {
    if (!trip || trip.status !== 'ACTIVE' || updatingStopId) {
      return;
    }
    setUpdatingStopId(stop.id);
    setActionError(null);
    try {
      const updatedStop = await markStopDelivered(trip.id, stop.id);
      setTrip((prev) => {
        if (!prev) {
          return prev;
        }
        const stops = prev.stops.map((item) =>
          item.id === updatedStop.id ? { ...item, ...updatedStop, location: updatedStop.location } : item
        );
        const deliveredCount = stops.filter((s) => s.deliveryStatus === 'DELIVERED').length;
        return { ...prev, stops, deliveredStopCount: deliveredCount, updatedAt: prev.updatedAt };
      });
    } catch (err) {
      if (err?.status === 401) {
        navigate('/login', { replace: true, state: { from: `/trips/${tripId}` } });
        return;
      }
      setActionError(err?.message || 'Could not update delivery status.');
    } finally {
      setUpdatingStopId(null);
    }
  }

  if (loading) {
    return (
      <section className="rw-trip-detail-page">
        <div className="container rw-trip-detail-page__inner">
          <div className="rw-planner-state" role="status">
            <Loader2 size={20} className="rw-spin" aria-hidden="true" />
            <span>Loading trip…</span>
          </div>
        </div>
      </section>
    );
  }

  if (error || !trip) {
    return (
      <section className="rw-trip-detail-page">
        <div className="container rw-trip-detail-page__inner">
          <Link to="/trips" className="rw-trip-detail__back">
            <ArrowLeft size={14} aria-hidden="true" /> Back to my trips
          </Link>
          <div className="rw-alert" role="alert">
            <strong>{error || 'Trip not found'}</strong>
          </div>
        </div>
      </section>
    );
  }

  const total = trip.stopCount ?? trip.stops?.length ?? 0;
  const delivered = trip.deliveredStopCount ?? 0;
  const percent = total > 0 ? Math.round((delivered / total) * 100) : 0;
  const mapResult = toMapResult(trip);

  return (
    <section className="rw-trip-detail-page">
      <div className="container rw-trip-detail-page__inner">
        <Link to="/trips" className="rw-trip-detail__back">
          <ArrowLeft size={14} aria-hidden="true" /> Back to my trips
        </Link>

        <header className="rw-trip-detail__header">
          <div>
            <span className="rw-trip-detail__kicker">
              <Route size={14} aria-hidden="true" /> Saved trip
            </span>
            <h1>Trip #{trip.id}</h1>
            <p>
              {trip.vehicleType} · {trip.roundTrip ? 'round trip' : 'open route'} ·{' '}
              {new Date(trip.createdAt).toLocaleString()}
            </p>
          </div>
          <span className={`rw-trip-detail__status ${trip.status === 'ACTIVE' ? 'is-active' : ''}`}>
            {trip.status}
          </span>
        </header>

        <div className="rw-trip-detail__summary">
          <div>
            <span>Start</span>
            <strong>{trip.origin?.label}</strong>
          </div>
          <div>
            <span>Total distance</span>
            <strong>{formatDistance(trip.totalDistanceMeters)}</strong>
          </div>
          <div>
            <span>Travel time</span>
            <strong>{formatDuration(trip.totalDurationSeconds)}</strong>
          </div>
          <div>
            <span>Stops</span>
            <strong>
              {delivered} / {total} delivered
            </strong>
          </div>
        </div>

        <div className="rw-trip-detail__progress" aria-label={`${delivered} of ${total} stops delivered`}>
          <span style={{ width: `${percent}%` }} />
        </div>

        <div className="rw-trip-detail__map">
          <RouteMap
            result={mapResult}
            walking={trip.vehicleType === 'WALKING'}
            gpsPosition={null}
            gpsFocus={{ token: 0, latitude: null, longitude: null }}
            onLocateMe={() => {}}
            locating={false}
            showDraft={false}
          />
          <p className="rw-trip-detail__map-note">
            Markers show the saved optimized stop order. Road geometry is not stored with the trip.
          </p>
        </div>

        {actionError && (
          <div className="rw-alert" role="alert">
            <strong>Could not update delivery</strong>
            <p>{actionError}</p>
          </div>
        )}

        <section className="rw-trip-detail__stops">
          <h2>Optimized stops</h2>
          <ol className="rw-trip-detail__stop-list">
            {trip.stops.map((stop) => {
              const isDelivered = stop.deliveryStatus === 'DELIVERED';
              return (
                <li key={stop.id} className={`rw-trip-stop ${isDelivered ? 'is-delivered' : ''}`}>
                  <span className="rw-trip-stop__marker">{stop.stopSequence}</span>
                  <div className="rw-trip-stop__body">
                    <strong>{stop.location?.label}</strong>
                    {stop.location?.formattedAddress && (
                      <span className="rw-trip-stop__detail">{stop.location.formattedAddress}</span>
                    )}
                    <span className="rw-trip-stop__leg">
                      {formatDistance(stop.legDistanceMeters)} · {formatDuration(stop.legDurationSeconds)}
                    </span>
                    <span className="rw-trip-stop__status">
                      {isDelivered ? 'Delivered' : 'Pending'}
                      {stop.deliveredAt ? ` · ${new Date(stop.deliveredAt).toLocaleString()}` : ''}
                    </span>
                  </div>
                  {trip.status === 'ACTIVE' && !isDelivered && (
                    <button
                      type="button"
                      className="btn btn-secondary rw-trip-stop__action"
                      onClick={() => handleMarkDelivered(stop)}
                      disabled={updatingStopId === stop.id}
                    >
                      {updatingStopId === stop.id ? (
                        <Loader2 size={14} className="rw-spin" aria-hidden="true" />
                      ) : (
                        <Check size={14} aria-hidden="true" />
                      )}
                      Mark delivered
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </section>
  );
}