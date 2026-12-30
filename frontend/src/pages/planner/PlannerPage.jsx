import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Loader2,
  LocateFixed,
  PlayCircle,
  Radio,
  RefreshCw,
  Route,
  TriangleAlert,
} from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import { VoiceCommandBar } from '../../components/planner/VoiceCommandBar';
import { PlannerForm } from '../../components/planner/PlannerForm';
import { ResultsPanel } from '../../components/planner/ResultsPanel';
import { RouteMap } from '../../components/maps/RouteMap';
import { LiveNavigationPanel } from '../../components/planner/LiveNavigationPanel';
import '../planner/PlannerPage.css';

export function PlannerPage() {
  const p = usePlanner();

  const {
    config,
    configStatus,
    configError,
    retryConfig,
    voice,
    geo,
    origin,
    destinations,
    vehicleType,
    priority,
    priorityMode,
    roundTrip,
    result,
    resultStale,
    savingTrip,
    savedTrip,
    saveTripError,
    status,
    error,
    errors,
    voiceMessage,
    unresolved,
    ambiguous,
    gpsNote,
    gpsAddress,
    gpsFocus,
    navigationActive,
    navigationPaused,
    navigationMuted,
    demo,
    demoTyping,
    guidance,
    limits,
    handleOriginSelect,
    handleOriginClear,
    handleDestinationSelect,
    handleDestinationClear,
    handleAddDestination,
    handleRemoveDestination,
    handleMoveDestination,
    handleVehicleChange,
    handlePriorityChange,
    handlePriorityModeChange,
    handleDeliveryPriorityChange,
    handleRoundTripChange,
    handleOptimize,
    handleSaveTrip,
    handleShowMyLocation,
    handleUseCurrentLocation,
    handleToggleTracking,
    handleStartNavigation,
    handlePauseNavigation,
    handleResumeNavigation,
    handleStopNavigation,
    handleVoiceApply,
    handleChooseVoiceOption,
    runDemo,
    stopDemo,
    setNavigationMuted,
    formatDistance,
    formatDuration,
  } = p;

  return (
    <section className="rw-planner-page">
      <div className="container rw-planner-page__inner">
        <header className="rw-planner-page__header animate-enter">
          <span className="rw-planner-page__kicker">
            <Route size={14} aria-hidden="true" />
            Delivery route planner
          </span>
          <h1>Plan the best order for your stops</h1>
          <p>Add your start and delivery stops, choose a vehicle, then optimize the route.</p>
          <button
            type="button"
            className="rw-demo-button"
            onClick={runDemo}
            disabled={!config || demo.status === 'running' || status === 'loading'}
          >
            <PlayCircle size={16} aria-hidden="true" />
            {demo.status === 'running' ? 'Demo running…' : 'Watch demo'}
          </button>
        </header>

        {configStatus === 'loading' && (
          <div className="rw-planner-state" role="status">
            <Loader2 size={20} className="rw-spin" aria-hidden="true" />
            <span>Loading planner…</span>
          </div>
        )}

        {configStatus === 'error' && (
          <div className="rw-planner-state rw-planner-state--error" role="alert">
            <AlertTriangle size={20} aria-hidden="true" />
            <div>
              <strong>The planner is unavailable.</strong>
              <p>{configError}</p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={retryConfig}>
              <RefreshCw size={14} aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {config && (
          <>
          <div className="rw-planner-page__grid">
            <aside className="rw-planner-page__panel">
              <VoiceCommandBar
                supported={voice.supported}
                listening={voice.listening}
                transcript={voice.transcript}
                error={voice.error}
                disabled={status === 'loading'}
                onStart={voice.start}
                onStop={voice.stop}
                onApply={handleVoiceApply}
                applyMessage={voiceMessage}
                unresolved={unresolved}
                ambiguous={ambiguous}
                onChooseOption={handleChooseVoiceOption}
              />

              <PlannerForm
                config={config}
                origin={origin}
                onOriginSelect={handleOriginSelect}
                onOriginClear={handleOriginClear}
                destinations={destinations}
                onDestinationSelect={handleDestinationSelect}
                onDestinationClear={handleDestinationClear}
                onAddDestination={handleAddDestination}
                onRemoveDestination={handleRemoveDestination}
                onMoveDestination={handleMoveDestination}
                vehicleType={vehicleType}
                onVehicleChange={handleVehicleChange}
                priority={priority}
                onPriorityChange={handlePriorityChange}
                priorityMode={priorityMode}
                onPriorityModeChange={handlePriorityModeChange}
                onDeliveryPriorityChange={handleDeliveryPriorityChange}
                roundTrip={roundTrip}
                onRoundTripChange={handleRoundTripChange}
                errors={errors}
                disabled={status === 'loading'}
                loading={status === 'loading'}
                onSubmit={handleOptimize}
                onUseCurrentLocation={handleUseCurrentLocation}
                locating={geo.locating}
                gpsSupported={geo.supported}
                typing={demoTyping}
              />
            </aside>

            <div className="rw-planner-page__map-card">
              <div className="rw-planner-page__map-bar">
                <span className="rw-planner-page__map-title">Route map</span>
                <div className="rw-planner-page__gps">
                  <button
                    type="button"
                    className={`rw-planner-page__track ${geo.tracking ? 'is-active' : ''}`}
                    onClick={handleToggleTracking}
                    disabled={!geo.supported}
                    aria-pressed={geo.tracking}
                    title={geo.supported ? 'Track your location during the journey' : 'Location is not available in this browser'}
                  >
                    {geo.tracking ? <Radio size={14} aria-hidden="true" /> : <LocateFixed size={14} aria-hidden="true" />}
                    {geo.tracking ? 'Stop tracking' : 'Track me'}
                  </button>
                </div>
              </div>
              {geo.error && (
                <p
                  className="rw-planner-page__map-note is-error"
                  role="status"
                >
                  {geo.error}
                </p>
              )}
              <RouteMap
                result={result}
                walking={result?.optimizationInfo?.vehicleType === 'WALKING'}
                gpsPosition={geo.position}
                gpsAddress={gpsAddress}
                gpsFocus={gpsFocus}
                onLocateMe={handleShowMyLocation}
                locating={geo.locating}
                draftOrigin={origin}
                draftDestinations={destinations}
                showDraft={!result || resultStale}
              />
              {demo.status !== 'idle' && (
                <div
                  className={`rw-demo-card ${demo.status === 'done' ? 'is-done' : ''} ${
                    demo.status === 'error' ? 'is-error' : ''
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  <div className="rw-demo-card__head">
                    <span className="rw-demo-card__badge">
                      {demo.status === 'done' ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <PlayCircle size={13} aria-hidden="true" />
                      )}
                      {demo.status === 'done'
                        ? 'Demo complete'
                        : demo.status === 'error'
                          ? 'Demo stopped'
                          : `Demo step ${demo.step} of ${demo.total}`}
                    </span>
                    <button
                      type="button"
                      className="rw-demo-card__close"
                      onClick={stopDemo}
                      aria-label={demo.status === 'running' ? 'Stop the demo' : 'Close the demo'}
                    >
                      {demo.status === 'running' ? 'Stop' : 'Close'}
                    </button>
                  </div>
                  <p className="rw-demo-card__caption">{demo.caption}</p>
                  {demo.summary && <p className="rw-demo-card__summary">{demo.summary}</p>}
                  <div className="rw-demo-card__bar" aria-hidden="true">
                    <span
                      style={{ width: `${Math.round((demo.step / demo.total) * 100)}%` }}
                    />
                  </div>
                  {demo.status !== 'running' && (
                    <button type="button" className="rw-demo-card__replay" onClick={runDemo}>
                      <PlayCircle size={14} aria-hidden="true" />
                      Play again
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="rw-planner-page__results-area">
              {status === 'error' && error && (
                <div className="rw-alert" role="alert">
                  <TriangleAlert size={18} aria-hidden="true" />
                  <div className="rw-alert__body">
                    <strong>Route optimization failed</strong>
                    <p>{error.message}</p>
                    {guidance && <p className="rw-alert__guidance">{guidance}</p>}
                    {error.details.length > 0 && (
                      <ul className="rw-alert__details">
                        {error.details.map((detail) => (
                          <li key={typeof detail === 'string' ? detail : JSON.stringify(detail)}>
                            {typeof detail === 'string' ? detail : detail.message || JSON.stringify(detail)}
                          </li>
                        ))}
                      </ul>
                    )}
                    <button type="button" className="btn btn-secondary" onClick={() => handleOptimize()}>
                      <RefreshCw size={14} aria-hidden="true" />
                      Try again
                    </button>
                  </div>
                </div>
              )}

              {resultStale && result && (
                <div className="rw-alert rw-alert--stale">
                  <TriangleAlert size={18} aria-hidden="true" />
                  <div className="rw-alert__body">
                    <strong>This result is out of date</strong>
                    <p>
                      You changed the route inputs. The map and metrics below belong to the earlier
                      inputs.
                    </p>
                    <button type="button" className="btn btn-secondary" onClick={() => handleOptimize()}>
                      Optimize again
                    </button>
                  </div>
                </div>
              )}

              {status === 'loading' && (
                <div className="rw-planner-state" role="status">
                  <Loader2 size={20} className="rw-spin" aria-hidden="true" />
                  <span>Fetching road distances and optimizing the order…</span>
                </div>
              )}

              <ResultsPanel result={result} config={config} onRefreshTraffic={() => handleOptimize()} />

              {result && !resultStale && (
                <LiveNavigationPanel
                  result={result}
                  geo={geo}
                  active={navigationActive}
                  paused={navigationPaused}
                  muted={navigationMuted}
                  onToggleMute={() => setNavigationMuted((value) => !value)}
                  onStart={handleStartNavigation}
                  onPause={handlePauseNavigation}
                  onResume={handleResumeNavigation}
                  onStop={handleStopNavigation}
                  onRecalculate={() => handleOptimize()}
                />
              )}

              {result && !resultStale && (
                <div className="rw-save-trip">
                  <button
                    type="button"
                    className="btn btn-primary rw-save-trip__button"
                    onClick={handleSaveTrip}
                    disabled={savingTrip || Boolean(savedTrip)}
                  >
                    {savingTrip ? (
                      <>
                        <Loader2 size={14} className="rw-spin" aria-hidden="true" />
                        Saving trip…
                      </>
                    ) : savedTrip ? (
                      <>
                        <Check size={14} aria-hidden="true" />
                        Trip saved
                      </>
                    ) : (
                      'Save Trip'
                    )}
                  </button>
                  {savedTrip && (
                    <p className="rw-save-trip__success" role="status">
                      Saved as trip #{savedTrip.id}.{' '}
                      <Link to={`/trips/${savedTrip.id}`}>Open saved trip</Link>
                      {' · '}
                      <Link to="/trips">My trips</Link>
                    </p>
                  )}
                  {saveTripError && (
                    <p className="rw-save-trip__error" role="alert">
                      {saveTripError}
                    </p>
                  )}
                  {!savedTrip && (
                    <p className="rw-save-trip__hint">
                      Saves the optimized route above to your account.
                    </p>
                  )}
                </div>
              )}
          </div>
          </>
        )}

        <p className="rw-planner-page__back">
          <Link to="/">Back to home</Link>
        </p>
      </div>
    </section>
  );
}
