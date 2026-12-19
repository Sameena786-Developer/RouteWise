import React, { useEffect, useMemo, useRef } from 'react';
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { Crosshair, LocateFixed, Minus, Plus, RotateCcw } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { hasValidCoordinates } from '../../utils/geoCoordinates';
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
    iconSize: kind === 'origin' ? [34, 34] : kind === 'gps' ? [22, 22] : [32, 32],
    iconAnchor: kind === 'origin' ? [17, 17] : kind === 'gps' ? [11, 11] : [16, 16],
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
 * Move the map to the exact GPS reading the user asked for.
 * The focus point is stored with the reading, so the map never moves to an older
 * position while the latest reading is still updating.
 */
function FocusGps({ gpsFocus }) {
  const map = useMap();
  const handledTokenRef = useRef(0);

  useEffect(() => {
    if (!gpsFocus || !gpsFocus.token || !hasValidCoordinates(gpsFocus)) {
      return;
    }
    // Tracking can send new positions often. Only a new user request moves the map.
    if (handledTokenRef.current === gpsFocus.token) {
      return;
    }
    handledTokenRef.current = gpsFocus.token;
    map.setView([gpsFocus.latitude, gpsFocus.longitude], 16, { animate: true });
  }, [gpsFocus, map]);

  return null;
}

/**
 * Compact map controls: zoom, current location and reset to the route.
 */
function MapToolbar({ fitPositions, onLocateMe, locating }) {
  const map = useMap();
  const hasRoute = fitPositions.length > 0;

  function resetView() {
    if (hasRoute) {
      if (fitPositions.length === 1) {
        map.setView(fitPositions[0], 14);
      } else {
        map.fitBounds(L.latLngBounds(fitPositions), { padding: [44, 44], maxZoom: 15 });
      }
      return;
    }
    map.setView(INDIA_CENTER, 5);
  }

  return (
    <div className="rw-map__tools" role="group" aria-label="Map controls">
      <button type="button" onClick={() => map.zoomIn()} aria-label="Zoom in" title="Zoom in">
        <Plus size={16} aria-hidden="true" />
      </button>
      <button type="button" onClick={() => map.zoomOut()} aria-label="Zoom out" title="Zoom out">
        <Minus size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onLocateMe}
        disabled={locating}
        aria-label="Show my current location"
        title="Show my current location"
      >
        {locating ? (
          <Crosshair size={16} className="rw-spin" aria-hidden="true" />
        ) : (
          <LocateFixed size={16} aria-hidden="true" />
        )}
      </button>
      <button type="button" onClick={resetView} aria-label="Reset map view" title="Reset map view">
        <RotateCcw size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Interactive map that draws only provider-returned road geometry.
 * Numbered markers follow orderedStops.visitOrder from the backend response.
 */
export function RouteMap({
  result,
  walking,
  gpsPosition,
  gpsAddress = '',
  gpsFocus,
  onLocateMe,
  locating,
  draftOrigin = null,
  draftDestinations = [],
  showDraft = false,
}) {
  // The map shows the current form stops until a fresh route is ready, so
  // adding, removing or reordering a stop changes the markers at once.
  const displayOrigin = showDraft ? draftOrigin : result?.origin;

  const positions = useMemo(() => {
    if (showDraft) {
      return [];
    }
    const polyline = Array.isArray(result?.fullPolyline) ? result.fullPolyline : [];
    return polyline.filter(
      (point) =>
        Array.isArray(point) &&
        point.length >= 2 &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1])
    );
  }, [result, showDraft]);

  const displayStops = useMemo(() => {
    if (showDraft) {
      return (draftDestinations ?? [])
        .filter((stop) => hasValidCoordinates(stop?.location))
        .map((stop, index) => ({
          key: `draft-${stop.id}`,
          visitOrder: index + 1,
          location: stop.location,
        }));
    }
    return result?.orderedStops ?? [];
  }, [showDraft, draftDestinations, result]);

  const markerPositions = useMemo(() => {
    const points = [];
    if (hasValidCoordinates(displayOrigin)) {
      points.push([displayOrigin.latitude, displayOrigin.longitude]);
    }
    displayStops.forEach((stop) => {
      if (hasValidCoordinates(stop.location)) {
        points.push([stop.location.latitude, stop.location.longitude]);
      }
    });
    return points;
  }, [displayOrigin, displayStops]);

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
      <MapContainer
        className="rw-map__canvas"
        center={INDIA_CENTER}
        zoom={5}
        minZoom={4}
        maxZoom={19}
        scrollWheelZoom
        zoomControl={false}
        aria-label="Interactive route map"
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />
        <FitRoute positions={fitPositions} fitKey={fitKey} />
        <FocusGps gpsFocus={gpsFocus} />
        <MapToolbar fitPositions={fitPositions} onLocateMe={onLocateMe} locating={locating} />

        {positions.length > 1 && !showDraft && (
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
                className: walking ? undefined : 'rw-route-line',
              }}
            />
          </>
        )}

        {hasValidCoordinates(displayOrigin) && (
          <Marker
            position={[displayOrigin.latitude, displayOrigin.longitude]}
            icon={markerIcon('origin', 'S')}
            zIndexOffset={600}
            riseOnHover
          >
            <Popup>
              <strong>Start: {displayOrigin.label}</strong>
              {displayOrigin.formattedAddress && (
                <span className="rw-map__popup-detail">{displayOrigin.formattedAddress}</span>
              )}
            </Popup>
          </Marker>
        )}

        {displayStops.map((stop) =>
          hasValidCoordinates(stop.location) ? (
            <Marker
              key={
                stop.key || `${stop.visitOrder}-${stop.location.placeId || stop.location.label}`
              }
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

        {hasValidCoordinates(gpsPosition) && (
          <>
            {Number.isFinite(gpsPosition.accuracy) && (
              <Circle
                center={[gpsPosition.latitude, gpsPosition.longitude]}
                radius={gpsPosition.accuracy}
                pathOptions={{
                  color: '#3C7DD9',
                  weight: 1,
                  fillColor: '#3C7DD9',
                  fillOpacity: 0.12,
                }}
              />
            )}
            <Marker
              position={[gpsPosition.latitude, gpsPosition.longitude]}
              icon={markerIcon('gps', '')}
              zIndexOffset={700}
              riseOnHover
            >
              <Popup>
                <strong>Your Current Location</strong>
                {gpsAddress && (
                  <span className="rw-map__popup-detail">{gpsAddress}</span>
                )}
              </Popup>
            </Marker>
          </>
        )}
      </MapContainer>

      <span className={`rw-map__state ${showDraft ? 'is-draft' : 'is-optimized'}`} role="status">
        {showDraft
          ? markerPositions.length > 0
            ? 'Draft stops — optimize to draw the road route'
            : 'Add a start and a stop to preview them here'
          : 'Optimized road route'}
      </span>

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
    </div>
  );
}
