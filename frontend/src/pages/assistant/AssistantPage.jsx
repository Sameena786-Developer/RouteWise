import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Loader2,
  MapPin,
  MessageCircle,
  RefreshCw,
  Route,
  Send,
  Sparkles,
} from 'lucide-react';
import { askAssistant } from '../../services/assistant/assistantService';
import './AssistantPage.css';

const SUGGESTIONS = [
  'What is my delivery progress?',
  'What is my next stop?',
  'Is Mysuru delivered?',
  'Give me a summary of my route',
  'Show my trip history',
];

const INTENT_LABELS = {
  ACTIVE_TRIP_PROGRESS: 'Delivery progress',
  NEXT_STOP: 'Next stop',
  STOP_STATUS: 'Stop status',
  TRIP_SUMMARY: 'Trip summary',
  TRIP_HISTORY: 'Trip history',
  UNKNOWN: 'General help',
};

const ACTIVE_TRIP_INTENTS = new Set([
  'ACTIVE_TRIP_PROGRESS',
  'NEXT_STOP',
  'STOP_STATUS',
  'TRIP_SUMMARY',
]);

const ERROR_TEXT = {
  UNAUTHORIZED: 'Your session expired. Sign in again to ask the assistant.',
  VALIDATION_ERROR: 'Type a question with 1 to 500 characters.',
  TIMEOUT: 'The assistant took too long to answer. Try again.',
  NETWORK_ERROR: 'Cannot reach the server. Check your connection and try again.',
};

function DeliverySnapshot({ data }) {
  if (!data || data.tripId == null) {
    return null;
  }
  const total = Number.isFinite(data.totalStopCount) ? data.totalStopCount : 0;
  const delivered = Number.isFinite(data.deliveredStopCount) ? data.deliveredStopCount : 0;
  const pending = Number.isFinite(data.pendingStopCount) ? data.pendingStopCount : 0;
  const percent = total > 0 ? Math.round((delivered / total) * 100) : 0;

  return (
    <div className="rw-assistant-snapshot">
      <div className="rw-assistant-snapshot__head">
        <strong>Trip #{data.tripId}</strong>
        <span
          className={`rw-assistant-chip ${data.tripStatus === 'ACTIVE' ? 'is-active' : ''}`}
        >
          {data.tripStatus}
        </span>
      </div>
      <div className="rw-assistant-stats">
        <div>
          <span>Total stops</span>
          <strong>{total}</strong>
        </div>
        <div>
          <span>Delivered</span>
          <strong>{delivered}</strong>
        </div>
        <div>
          <span>Pending</span>
          <strong>{pending}</strong>
        </div>
      </div>
      <div
        className="rw-assistant-progress"
        role="img"
        aria-label={`${delivered} of ${total} stops delivered`}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      {data.referencedStopId != null && (
        <p className="rw-assistant-snapshot__note">
          <MapPin size={13} aria-hidden="true" />
          Matched stop reference #{data.referencedStopId}
        </p>
      )}
    </div>
  );
}

function AssistantData({ data }) {
  if (!data) {
    return null;
  }
  const isEmptyTrip = ACTIVE_TRIP_INTENTS.has(data.intent) && data.tripId == null;
  if (isEmptyTrip) {
    return (
      <div className="rw-assistant-empty-trip">
        <strong>No active trip</strong>
        <p>{data.answer}</p>
        <Link to="/planner" className="btn btn-secondary">
          Open route planner
        </Link>
      </div>
    );
  }
  return (
    <>
      <p className="rw-assistant-bubble__text">{data.answer}</p>
      <DeliverySnapshot data={data} />
    </>
  );
}

export function AssistantPage() {
  const navigate = useNavigate();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [failedQuestion, setFailedQuestion] = useState(null);
  const listRef = useRef(null);
  const nextIdRef = useRef(1);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

  async function requestAnswer(question, addUserMessage) {
    const text = question.trim();
    if (!text || loading) {
      return;
    }
    if (addUserMessage) {
      setMessages((prev) => [...prev, { id: nextIdRef.current++, role: 'user', text }]);
      setDraft('');
    }
    setLoading(true);
    setError(null);
    setFailedQuestion(null);
    try {
      const data = await askAssistant(text);
      if (!data || typeof data.answer !== 'string') {
        throw Object.assign(new Error('The assistant returned an empty reply.'), {
          code: 'EMPTY_RESPONSE',
        });
      }
      setMessages((prev) => [
        ...prev,
        { id: nextIdRef.current++, role: 'assistant', text: data.answer, data },
      ]);
    } catch (err) {
      if (err?.status === 401) {
        navigate('/login', { replace: true, state: { from: '/assistant' } });
        return;
      }
      setFailedQuestion(text);
      setError({
        message: err?.message || 'The assistant could not answer.',
        code: err?.code || 'ERROR',
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    requestAnswer(draft, true);
  }

  const guidance = error ? ERROR_TEXT[error.code] : null;
  const showEmptyState = messages.length === 0 && !loading && !error;

  return (
    <section className="rw-assistant-page">
      <div className="container rw-assistant-page__inner">
        <header className="rw-assistant-page__header animate-enter">
          <span className="rw-assistant-page__kicker">
            <Sparkles size={14} aria-hidden="true" />
            Delivery assistant
          </span>
          <h1>Ask about your deliveries</h1>
          <p>
            Check delivery progress, the next stop, stop status or trip history. Answers use only
            your saved trip data. The assistant never changes a stop.
          </p>
        </header>

        <div className="rw-assistant-card animate-enter">
          <div className="rw-assistant-card__body" ref={listRef} aria-live="polite">
            {showEmptyState && (
              <div className="rw-assistant-welcome">
                <span className="rw-assistant-welcome__icon">
                  <MessageCircle size={22} aria-hidden="true" />
                </span>
                <strong>No messages yet</strong>
                <p>
                  Type a question or pick a suggested question. If you have no active trip, save an
                  optimized route as a trip first.
                </p>
                <Link to="/planner" className="btn btn-ghost rw-assistant-welcome__link">
                  <Route size={14} aria-hidden="true" />
                  Go to the route planner
                </Link>
              </div>
            )}

            {messages.map((message) =>
              message.role === 'user' ? (
                <div key={message.id} className="rw-assistant-row rw-assistant-row--user">
                  <div className="rw-assistant-bubble rw-assistant-bubble--user">
                    <p className="rw-assistant-bubble__text">{message.text}</p>
                  </div>
                </div>
              ) : (
                <div key={message.id} className="rw-assistant-row rw-assistant-row--assistant">
                  <span className="rw-assistant-avatar" aria-hidden="true">
                    <Sparkles size={14} />
                  </span>
                  <div className="rw-assistant-bubble rw-assistant-bubble--assistant">
                    {message.data && (
                      <div className="rw-assistant-meta">
                        <span>{INTENT_LABELS[message.data.intent] || message.data.intent}</span>
                        <span className="rw-assistant-meta__source">
                          {message.data.answerSource === 'GEMINI'
                            ? 'Reworded by Gemini from saved trip data'
                            : 'Rule-based answer from saved trip data'}
                        </span>
                      </div>
                    )}
                    <AssistantData data={message.data} />
                  </div>
                </div>
              )
            )}

            {loading && (
              <div className="rw-assistant-row rw-assistant-row--assistant">
                <span className="rw-assistant-avatar" aria-hidden="true">
                  <Sparkles size={14} />
                </span>
                <div className="rw-assistant-bubble rw-assistant-bubble--assistant">
                  <div className="rw-assistant-loading" role="status">
                    <Loader2 size={15} className="rw-spin" aria-hidden="true" />
                    <span>Checking your saved trips…</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rw-assistant-error" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <div>
                <strong>The assistant could not answer</strong>
                <p>{error.message}</p>
                {guidance && <p className="rw-assistant-error__guidance">{guidance}</p>}
              </div>
              {failedQuestion && (
                <button
                  type="button"
                  className="btn btn-secondary rw-assistant-error__retry"
                  onClick={() => requestAnswer(failedQuestion, false)}
                  disabled={loading}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  Retry
                </button>
              )}
            </div>
          )}

          <div className="rw-assistant-suggestions" aria-label="Suggested questions">
            {SUGGESTIONS.map((question) => (
              <button
                key={question}
                type="button"
                className="rw-assistant-suggestion"
                onClick={() => requestAnswer(question, true)}
                disabled={loading}
              >
                {question}
              </button>
            ))}
          </div>

          <form className="rw-assistant-composer" onSubmit={handleSubmit}>
            <label htmlFor="rw-assistant-input" className="rw-sr-only">
              Ask the delivery assistant
            </label>
            <input
              id="rw-assistant-input"
              type="text"
              className="rw-assistant-composer__input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Ask about your active trip, next stop or history"
              maxLength={500}
              disabled={loading}
              autoComplete="off"
            />
            <button
              type="submit"
              className="btn btn-primary rw-assistant-composer__send"
              disabled={loading || !draft.trim()}
            >
              {loading ? (
                <Loader2 size={15} className="rw-spin" aria-hidden="true" />
              ) : (
                <Send size={15} aria-hidden="true" />
              )}
              Send
            </button>
          </form>
          <p className="rw-assistant-note">
            The assistant only reads saved trips. Mark stops as delivered from the active trip, not
            from chat.
          </p>
        </div>
      </div>
    </section>
  );
}
