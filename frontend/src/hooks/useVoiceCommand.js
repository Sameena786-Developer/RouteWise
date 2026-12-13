import { useCallback, useEffect, useRef, useState } from 'react';

function getSpeechRecognition() {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * Browser speech-to-text for planner commands.
 * Listening continues with continuous recognition and restarts after silence.
 * When the speaker pauses, the final transcript is sent to `onFinal`, so the
 * command runs without typing or clicking Apply. The transcript is only text
 * input; the backend still calculates the route.
 */
export function useVoiceCommand({ language = 'en-IN', onFinal, silenceMs = 1800 } = {}) {
  const Recognition = getSpeechRecognition();
  const supported = Boolean(Recognition);

  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState(null);
  const recognitionRef = useRef(null);
  const finalTextRef = useRef('');
  const wantListeningRef = useRef(false);
  const restartTimerRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const onFinalRef = useRef(onFinal);

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  const stop = useCallback(() => {
    wantListeningRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    try {
      recognition?.stop?.();
    } catch {
      // The browser may already have closed the session.
    }
    setListening(false);
  }, []);

  const start = useCallback(() => {
    if (!Recognition) {
      setError('Voice input is not supported in this browser. Type the command instead.');
      return;
    }
    if (wantListeningRef.current) {
      return;
    }

    wantListeningRef.current = true;
    setError(null);
    setTranscript('');
    finalTextRef.current = '';
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    // One speech session. A new session starts automatically after silence,
    // so long commands with pauses are kept together.
    const launch = () => {
      if (!wantListeningRef.current) {
        return;
      }

      const recognition = new Recognition();
      recognition.lang = language;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        let finalText = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result.isFinal) {
            finalText += result[0].transcript;
          } else {
            interim += result[0].transcript;
          }
        }
        if (finalText) {
          finalTextRef.current = `${finalTextRef.current} ${finalText}`.trim();
        }
        setTranscript(`${finalTextRef.current} ${interim}`.trim());

        // Apply the command when the speaker pauses, so no extra click is needed.
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        if (finalTextRef.current) {
          silenceTimerRef.current = setTimeout(() => {
            silenceTimerRef.current = null;
            const spoken = finalTextRef.current.trim();
            if (!wantListeningRef.current || !spoken) {
              return;
            }
            stop();
            onFinalRef.current?.(spoken);
          }, silenceMs);
        }
      };

      recognition.onerror = (event) => {
        // 'no-speech' and 'aborted' are normal. The session restarts below.
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        const messages = {
          'not-allowed': 'Microphone access was blocked. Allow the microphone in your browser, then try again.',
          'service-not-allowed': 'Speech recognition is blocked by this browser or network.',
          'audio-capture': 'No microphone was found. Check your microphone, then try again.',
          network: 'Speech recognition needs a network connection.',
        };
        wantListeningRef.current = false;
        setListening(false);
        setError(messages[event.error] || 'Voice input failed. Type the command instead.');
      };

      recognition.onend = () => {
        if (!wantListeningRef.current) {
          setListening(false);
          return;
        }
        // Chrome ends a session after a pause. Start again to keep listening.
        restartTimerRef.current = setTimeout(() => {
          restartTimerRef.current = null;
          launch();
        }, 300);
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
        setListening(true);
      } catch {
        setListening(false);
      }
    };

    launch();
  }, [Recognition, language, silenceMs, stop]);

  useEffect(
    () => () => {
      wantListeningRef.current = false;
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
      }
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // Ignore teardown errors.
      }
    },
    []
  );

  const clear = useCallback(() => {
    finalTextRef.current = '';
    setTranscript('');
    setError(null);
  }, []);

  return { supported, listening, transcript, error, start, stop, clear };
}
