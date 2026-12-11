import React, { useEffect, useMemo } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './RouteMap.css';

// Esri World Street Map uses English place labels for most cities, towns and roads.
const TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
const TILE_ATTRIBUTION =
  'Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors';
const INDIA_CENTER = [21.2, 78.5];

function markerIcon(kind, label) {
  return L.divIcon({
    className: `rw-map-marker rw-map-marker--${kind}`,
    html: `<span>${label}</span>`,
    iconSize: kind === 'origin' ? [34, 34] : [32, 32],
    iconAnchor: kind === 'origin' ? [17, 17] : [16, 16],
    popupAnchor: [0, kind === 'origin' ? -18 : -17],
  });
}

function FitRoute({ positions, fitKey }) {
  const map = useMap();

  useEffect(() => {
    if (positions.length === 0) {
      return;
    }
    if (positions.length === 1) {
      map.setView(positions[0], 14);
      return;
    }
    map.fitBounds(L.latLngBounds(positions), { padding: [44, 44], maxZoom: 15 });
    // fitKey changes only when the real route changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);

  return null;
}

/**
 * Interactive map that draws only provider-returned road geometry.
 * Numbered markers follow orderedStops.visitOrder from the backend response.
 */
export function RouteMap({ result, walking }) {
  const positions = useMemo(() => {
    const polyline = Array.isArray(result?.fullPolyline) ? result.fullPolyline : [];
    return polyline.filter(
      (point) =>
        Array.isArray(point) &&
        point.length >= 2 &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1])
    );
  }, [result]);

  const orderedStops = result?.orderedStops ?? [];

  const markerPositions = useMemo(() => {
    const points = [];
    if (result?.origin && Number.isFinite(result.origin.latitude)) {
      points.push([result.origin.latitude, result.origin.longitude]);
    }
    orderedStops.forEach((stop) => {
      if (stop.location && Number.isFinite(stop.location.latitude)) {
        points.push([stop.location.latitude, stop.location.longitude]);
      }
    });
    return points;
  }, [result, orderedStops]);

  const fitPositions = useMemo(
    () => (positions.length > 0 ? positions : markerPositions),
    [positions, markerPositions]
  );

  const fitKey = useMemo(() => {
    if (fitPositions.length === 0) {
      return 'empty';
    }
    const first = fitPositions[0];
    const last = fitPositions[fitPositions.length - 1];
    const mid = fitPositions[Math.floor(fitPositions.length / 2)];
    return `${fitPositions.length}:${first[0].toFixed(4)},${first[1].toFixed(4)}:${mid[0].toFixed(
      4
    )},${mid[1].toFixed(4)}:${last[0].toFixed(4)},${last[1].toFixed(4)}`;
  }, [fitPositions]);

  return (
    <div className="rw-map">
      <div className="rw-map__legend" aria-hidden="true">
        <span className="rw-map__legend-item">
          <span className="rw-map__legend-dot rw-map__legend-dot--origin">S</span>
          Start
        </span>
        <span className="rw-map__legend-item">
          <span className="rw-map__legend-dot rw-map__legend-dot--stop">1</span>
          Stops in order
        </span>
        <span className="rw-map__legend-item">
          <span className={`rw-map__legend-line ${walking ? 'is-walking' : ''}`} />
          {walking ? 'Walking route' : 'Road route'}
        </span>
      </div>

      <MapContainer
        className="rw-map__canvas"
        center={INDIA_CENTER}
        zoom={5}
        minZoom={4}
        maxZoom={19}
        scrollWheelZoom
        aria-label="Interactive route map"
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />
        <FitRoute positions={fitPositions} fitKey={fitKey} />

        {positions.length > 1 && (
          <>
            <Polyline positions={positions} pathOptions={{ color: '#0B1426', weight: 9, opacity: 0.5 }} />
            <Polyline
              positions={positions}
              pathOptions={{
                color: '#F5A04B',
                weight: 5,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round',
                dashArray: walking ? '10 9' : undefined,
              }}
            />
          </>
        )}

        {result?.origin && Number.isFinite(result.origin.latitude) && (
          <Marker
            position={[result.origin.latitude, result.origin.longitude]}
            icon={markerIcon('origin', 'S')}
            zIndexOffset={600}
            riseOnHover
          >
            <Popup>
              <strong>Start: {result.origin.label}</strong>
              {result.origin.formattedAddress && (
                <span className="rw-map__popup-detail">{result.origin.formattedAddress}</span>
              )}
            </Popup>
          </Marker>
        )}

        {orderedStops.map((stop) =>
          stop.location && Number.isFinite(stop.location.latitude) ? (
            <Marker
              key={`${stop.visitOrder}-${stop.location.placeId || stop.location.label}`}
              position={[stop.location.latitude, stop.location.longitude]}
              icon={markerIcon('stop', String(stop.visitOrder))}
              zIndexOffset={400}
              riseOnHover
            >
              <Popup>
                <strong>
                  Stop {stop.visitOrder}: {stop.location.label}
                </strong>
                {stop.location.formattedAddress && (
                  <span className="rw-map__popup-detail">{stop.location.formattedAddress}</span>
                )}
              </Popup>
            </Marker>
          ) : null
        )}
      </MapContainer>

      {!result && (
        <div className="rw-map__empty">
          <div className="rw-map__empty-card">
            <p className="rw-map__empty-title">Your route appears here</p>
            <p className="rw-map__empty-text">Add a start and stops, then select Optimize route.</p>
          </div>
        </div>
      )}

      {result && positions.length === 0 && (
        <div className="rw-map__empty">
          <div className="rw-map__empty-card">
            <p className="rw-map__empty-title">No route line available</p>
            <p className="rw-map__empty-text">Try another nearby stop or optimize again.</p>
          </div>
        </div>
      )}
    </div>
  );
}
