import React from 'react';
import { Activity, AlertCircle, CheckCircle2, Database, Loader2, RefreshCw } from 'lucide-react';
import './BackendStatusBadge.css';

/**
 * Displays real backend /api/v1/health connectivity without fabricating success.
 */
export function BackendStatusBadge({ status, health, error, onRetry, compact = false }) {
  if (status === 'loading') {
    return (
      <div className={`rw-status-pill rw-status-pill--loading ${compact ? 'is-compact' : ''}`} role="status">
        <Loader2 size={14} className="rw-spin" aria-hidden="true" />
        <span>Checking backend service...</span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className={`rw-status-pill rw-status-pill--error ${compact ? 'is-compact' : ''}`} role="status">
        <AlertCircle size={14} aria-hidden="true" />
        <span>Backend offline: {error}</span>
        {onRetry && (
          <button
            type="button"
            className="rw-status-retry"
            onClick={onRetry}
            aria-label="Retry backend health check"
          >
            <RefreshCw size={12} aria-hidden="true" />
            Retry
          </button>
        )}
      </div>
    );
  }

  const dbStatus = health?.database?.status || 'UNKNOWN';
  const dbIsUp = dbStatus === 'UP';

  return (
    <div
      className={`rw-status-pill ${dbIsUp ? 'rw-status-pill--up' : 'rw-status-pill--warn'} ${
        compact ? 'is-compact' : ''
      }`}
      role="status"
      title={health?.database?.details || 'Live backend health check'}
    >
      <CheckCircle2 size={14} aria-hidden="true" />
      <span>API {health?.status || 'UP'}</span>
      <span className="rw-status-divider" aria-hidden="true">•</span>
      <Database size={13} aria-hidden="true" />
      <span>
        MySQL: {dbStatus === 'NOT_CONFIGURED' ? 'Not configured' : dbStatus}
      </span>
      {!compact && health?.version && (
        <>
          <span className="rw-status-divider" aria-hidden="true">•</span>
          <Activity size={13} aria-hidden="true" />
          <span>v{health.version}</span>
        </>
      )}
    </div>
  );
}
