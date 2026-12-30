import React from 'react';
import {
  Clock,
  Fuel,
  IndianRupee,
  Info,
  Route,
  TrendingDown,
  Waypoints,
} from 'lucide-react';
import {
  formatCurrency,
  formatDistance,
  formatDuration,
  formatFuelLiters,
  formatSigned,
} from '../../utils/formatMetrics';
import './ResultsPanel.css';

function priorityLabel(config, id) {
  return config?.priorities?.find((item) => item.id === id)?.label || id || '—';
}

function vehicleLabel(config, id) {
  return config?.vehicles?.find((item) => item.id === id)?.label || id || '—';
}

function SummaryCard({ icon: Icon, label, value }) {
  return (
    <div className="rw-result-card">
      <span className="rw-result-card__icon">
        <Icon size={15} aria-hidden="true" />
      </span>
      <span className="rw-result-card__label">{label}</span>
      <strong className="rw-result-card__value">{value}</strong>
    </div>
  );
}

/**
 * Displays only values returned by the backend. Fuel and cost are hidden for walking.
 */
export function ResultsPanel({ result, config, onRefreshTraffic }) {
  if (!result) {
    return null;
  }

  const summary = result.summary ?? {};
  const info = result.optimizationInfo ?? {};
  const baseline = result.baselineComparison ?? {};
  const walking = info.vehicleType === 'WALKING';
  const stops = result.orderedStops ?? [];

  const hasSavings =
    Number.isFinite(baseline.distanceSavedMeters) && baseline.distanceSavedMeters > 0.5;

  return (
    <div className="rw-results animate-enter">
      <div className="rw-results__status">
        <h2 className="rw-results__title">Route results</h2>
        <span className="rw-results__status-meta">
          {vehicleLabel(config, info.vehicleType)} · {priorityLabel(config, info.priority)}
          {info.priorityMode ? ` · ${info.priorityMode === 'STRICT' ? 'strict delivery priority' : 'balanced delivery priority'}` : ''}
          {info.roundTrip ? ' · returns to start' : ''}
        </span>
      </div>

      <div className="rw-results__cards">
        <SummaryCard
          icon={Route}
          label="Total distance"
          value={formatDistance(summary.totalDistanceMeters)}
        />
        <SummaryCard
          icon={Clock}
          label="Travel time"
          value={formatDuration(summary.totalDurationSeconds)}
        />
        {!walking && (
          <>
            <SummaryCard
              icon={Fuel}
              label="Fuel used"
              value={formatFuelLiters(summary.estimatedFuelLiters)}
            />
            <SummaryCard
              icon={IndianRupee}
              label="Fuel cost"
              value={formatCurrency(summary.estimatedCostInr)}
            />
          </>
        )}
      </div>

      {walking && (
        <p className="rw-results__inline-note">
          Walking mode does not use fuel, so fuel and cost are not shown.
        </p>
      )}


      <section className="rw-results__section">
        <h3 className="rw-results__heading">
          <Waypoints size={16} aria-hidden="true" />
          Optimized stop sequence
        </h3>
        <ol className="rw-sequence">
          {result.origin && (
            <li className="rw-sequence__item rw-sequence__item--origin">
              <span className="rw-sequence__marker">S</span>
              <div className="rw-sequence__body">
                <strong>{result.origin.label}</strong>
                <span className="rw-sequence__detail">Starting location</span>
              </div>
            </li>
          )}

          {stops.map((stop) => (
            <li
              className="rw-sequence__item"
              key={`${stop.visitOrder}-${stop.location?.placeId || stop.location?.label}`}
            >
              <span className="rw-sequence__marker rw-sequence__marker--stop">{stop.visitOrder}</span>
              <div className="rw-sequence__body">
                <strong>{stop.location?.label}</strong>
                {stop.deliveryPriority && (
                  <span className={`rw-delivery-priority rw-delivery-priority--${String(stop.deliveryPriority).toLowerCase()}`}>
                    {stop.deliveryPriority}
                  </span>
                )}
                {stop.location?.formattedAddress && (
                  <span className="rw-sequence__detail">{stop.location.formattedAddress}</span>
                )}
                <span className="rw-sequence__leg">
                  From previous stop: {formatDistance(stop.legFromPrevious?.distanceMeters)} ·{' '}
                  {formatDuration(stop.legFromPrevious?.durationSeconds)}
                  {!walking && Number.isFinite(stop.legFromPrevious?.estimatedFuelLiters)
                    ? ` · ${formatFuelLiters(stop.legFromPrevious.estimatedFuelLiters)}`
                    : ''}
                </span>
                {stop.legFromPrevious?.steps?.length > 0 && (
                  <details className="rw-steps">
                    <summary>
                      Directions from previous stop ({stop.legFromPrevious.steps.length} steps)
                    </summary>
                    <ol className="rw-steps__list">
                      {stop.legFromPrevious.steps.map((step, index) => (
                        <li key={`${index}-${step.instruction}`}>
                          <span className="rw-steps__text">
                            {step.instruction || 'Continue on the road'}
                          </span>
                          <span className="rw-steps__meta">
                            {formatDistance(step.distanceMeters)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </div>
            </li>
          ))}

          {result.returnLegToOrigin && (
            <li className="rw-sequence__item rw-sequence__item--return">
              <span className="rw-sequence__marker">S</span>
              <div className="rw-sequence__body">
                <strong>Return to start</strong>
                <span className="rw-sequence__leg">
                  {formatDistance(result.returnLegToOrigin.distanceMeters)} ·{' '}
                  {formatDuration(result.returnLegToOrigin.durationSeconds)}
                </span>
                {result.returnLegToOrigin.steps?.length > 0 && (
                  <details className="rw-steps">
                    <summary>
                      Directions back to start ({result.returnLegToOrigin.steps.length} steps)
                    </summary>
                    <ol className="rw-steps__list">
                      {result.returnLegToOrigin.steps.map((step, index) => (
                        <li key={`${index}-${step.instruction}`}>
                          <span className="rw-steps__text">
                            {step.instruction || 'Continue on the road'}
                          </span>
                          <span className="rw-steps__meta">
                            {formatDistance(step.distanceMeters)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </div>
            </li>
          )}
        </ol>
      </section>

      <section className="rw-results__section">
        <h3 className="rw-results__heading">
          Traffic status
        </h3>
        {(() => {
          const traffic = result.traffic ?? {};
          const providerInfo = result?.optimizationInfo?.providerInfo ?? {};
          const routingProvider = String(providerInfo.routingProvider || '').toLowerCase();
          const fallbackUsed = Boolean(providerInfo.fallbackUsed);
          const providerLabel =
            routingProvider === 'tomtom' && Boolean(traffic.available)
              ? 'TomTom Active'
              : fallbackUsed
                ? 'Fallback Active'
                : routingProvider === 'tomtom' && !Boolean(traffic.available)
                  ? 'Unavailable'
                  : 'Fallback Active';
          const available = Boolean(traffic.available);
          const color = String(traffic.color || 'GREY').toLowerCase();
          const colorStyle =
            color === 'green'
              ? '#16a34a'
              : color === 'yellow'
                ? '#ca8a04'
                : color === 'red'
                  ? '#dc2626'
                  : '#6b7280';
          return (
            <>
              <p className="rw-results__inline-note" style={{ fontWeight: 600 }}>
                Provider status: {providerLabel}
              </p>
              <p className="rw-results__inline-note" style={{ color: colorStyle, fontWeight: 600 }}>
                {available
                  ? `${traffic.status || 'NORMAL'} traffic · ${traffic.delayMinutes ?? 0} min delay`
                  : traffic.message || 'Live traffic unavailable – using standard routing.'}
              </p>
              {available && (
                <p className="rw-results__inline-note">
                  {traffic.message} Last updated: {traffic.lastUpdated ? new Date(traffic.lastUpdated).toLocaleTimeString() : 'n/a'}.
                </p>
              )}
              {!available && (
                <p className="rw-results__inline-note">
                  Live traffic unavailable – using standard routing.
                </p>
              )}
              <button type="button" className="btn btn-secondary" onClick={onRefreshTraffic} disabled={!onRefreshTraffic}>
                Refresh traffic
              </button>
            </>
          );
        })()}
      </section>

      {result.explanation && (
        <section className="rw-results__section">
          <h3 className="rw-results__heading">
            <Info size={16} aria-hidden="true" />
            Route explanation
          </h3>
          <div className="rw-explanation">
            {result.explanation.summaryText && <p>{result.explanation.summaryText}</p>}
            {result.explanation.whyFirstStop && <p>{result.explanation.whyFirstStop}</p>}
            {result.explanation.whySequence && <p>{result.explanation.whySequence}</p>}
            {result.explanation.priorityAlignment && <p>{result.explanation.priorityAlignment}</p>}
            {result.explanation.benefitVsBaseline && <p>{result.explanation.benefitVsBaseline}</p>}
            {result.explanation.limitations && (
              <p className="rw-explanation__note">{result.explanation.limitations}</p>
            )}
            <span className="rw-explanation__source">
              Built by the backend from the saved route facts above
            </span>
          </div>
        </section>
      )}

      {hasSavings && (
        <section className="rw-results__section">
          <h3 className="rw-results__heading">
            <TrendingDown size={16} aria-hidden="true" />
            Savings
          </h3>
          <div className="rw-savings">
            <span>
              Distance: <strong>{formatSigned(baseline.distanceSavedMeters, formatDistance)}</strong>
            </span>
            <span>
              Time: <strong>{formatSigned(baseline.durationSavedSeconds, formatDuration)}</strong>
            </span>
            {!walking && Number.isFinite(baseline.costSavedInr) && (
              <span>
                Cost:{' '}
                <strong>{formatSigned(baseline.costSavedInr, (value) => formatCurrency(value))}</strong>
              </span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
