import React, { useEffect, useState } from 'react';
import { Mic, MicOff, Play, Sparkles } from 'lucide-react';

/**
 * Voice and typed command bar. It only fills planner fields.
 * Apply stops listening first, then runs the complete command.
 */
export function VoiceCommandBar({
  supported,
  listening,
  transcript,
  error,
  disabled,
  onStart,
  onStop,
  onApply,
  applyMessage,
  unresolved,
  ambiguous,
  onChooseOption,
}) {
  const [text, setText] = useState('');

  useEffect(() => {
    // Keep the box equal to the latest speech, including a new empty session.
    setText((transcript || '').trim());
  }, [transcript]);

  // Use the spoken transcript when the user did not type in the box.
  const spokenText = (transcript || '').trim();
  const value = text.trim() || spokenText;

  function handleApply() {
    if (!value) {
      return;
    }
    if (listening) {
      onStop();
    }
    onApply(value);
  }

  return (
    <div className="rw-voice">
      <div className="rw-voice__head">
        <span className="rw-voice__title">
          <Sparkles size={14} aria-hidden="true" />
          Command bar
        </span>
        <span className="rw-voice__hint">Speak, pause, and the route is applied</span>
      </div>

      <div className="rw-voice__row">
        <button
          type="button"
          className={`rw-voice__mic ${listening ? 'is-listening' : ''}`}
          onClick={listening ? onStop : onStart}
          disabled={disabled}
          aria-pressed={listening}
          aria-label={listening ? 'Stop listening' : 'Start listening'}
          title={supported ? 'Speak a command' : 'Voice input is not supported in this browser'}
        >
          {supported ? <Mic size={15} aria-hidden="true" /> : <MicOff size={15} aria-hidden="true" />}
        </button>
        <input
          className="rw-voice__input"
          type="text"
          value={text}
          placeholder='Try: "Start from Davangere, add Ranebennur bus stand, optimize"'
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              handleApply();
            }
          }}
          disabled={disabled}
          aria-label="Planner command text"
        />
        <button
          type="button"
          className="rw-voice__apply"
          onClick={handleApply}
          disabled={disabled || !value}
        >
          <Play size={13} aria-hidden="true" />
          Apply
        </button>
      </div>

      {listening && (
        <p className="rw-voice__status rw-voice__status--listening" role="status">
          <span className="rw-voice__pulse" aria-hidden="true" />
          Listening. Speak your command. It applies when you pause.
        </p>
      )}
      {!supported && (
        <p className="rw-voice__status">
          Voice input is not supported in this browser. You can type the command instead.
        </p>
      )}
      {error && <p className="rw-voice__status rw-voice__status--error">{error}</p>}
      {applyMessage && (
        <p
          className={`rw-voice__status ${
            ambiguous?.length > 0 ? 'rw-voice__status--notice' : 'rw-voice__status--ok'
          }`}
        >
          {applyMessage}
        </p>
      )}
      {unresolved?.length > 0 && (
        <p className="rw-voice__status rw-voice__status--error">
          Not found, please select manually: {unresolved.join(', ')}
        </p>
      )}
      {ambiguous?.length > 0 && (
        <div className="rw-voice__choices">
          <p className="rw-voice__status">More than one place matched. Pick the correct one:</p>
          {ambiguous.map((match) => (
            <div key={`${match.field}-${match.text}`} className="rw-voice__choice-group">
              <strong>{match.text}</strong>
              {match.options.map((option) => (
                <button
                  type="button"
                  key={`${option.placeId || option.label}-${option.latitude}`}
                  className="rw-voice__choice"
                  onClick={() => onChooseOption?.(match, option)}
                >
                  <span>{option.label}</span>
                  {option.formattedAddress && <small>{option.formattedAddress}</small>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
