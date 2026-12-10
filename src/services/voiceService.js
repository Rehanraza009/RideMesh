// ==============================================================================
// RIDEMESH VOICE RECOGNITION & TEXT-TO-SPEECH SERVICE (STAGE 4)
// Uses standard Web Speech APIs supported on modern Android WebView & browsers.
// Gracefully handles missing APIs, denied mic permissions, and missing voices.
// ==============================================================================
import { SUPPORTED_LANGUAGES } from '../i18n';

export const getSpeechLocale = (langCode = 'en') => {
  const found = SUPPORTED_LANGUAGES.find((l) => l.code === langCode);
  return found?.speechLocale || 'en-IN';
};

/**
 * Clean common spoken Indian/English travel phrases to extract place search text.
 */
export const extractSpokenPlaceQuery = (transcript = '') => {
  const cleaned = String(transcript || '').trim();
  if (!cleaned) return '';

  return cleaned
    .replace(/^(मुझे|मुझको|हमको|मैं)\s+/i, '')
    .replace(/\s+(जाना है|जाना था|जाना चाहता हूँ|ले चलो|जाये के बा)$/i, '')
    .replace(/^(take me to|go to|i want to go to|navigate to|drive to)\s+/i, '')
    .trim();
};

/**
 * Start one-shot speech recognition in the user's selected locale.
 * Returns a cancel handle `{ stop }`.
 */
export const startVoiceRecognition = ({
  langCode = 'en',
  onResult,
  onError
}) => {
  const SpeechRecognition =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  if (!SpeechRecognition) {
    onError?.({
      code: 'UNSUPPORTED',
      message: 'Voice input is not supported on this device or browser. Please type to search.'
    });
    return { stop: () => {} };
  }

  try {
    const recognition = new SpeechRecognition();
    recognition.lang = getSpeechLocale(langCode);
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    let finished = false;

    recognition.onresult = (event) => {
      finished = true;
      const raw = event?.results?.[0]?.[0]?.transcript || '';
      const query = extractSpokenPlaceQuery(raw);
      if (!query) {
        onError?.({
          code: 'NO_SPEECH',
          message: 'No destination was detected. Please try speaking again.'
        });
        return;
      }
      onResult?.({ rawTranscript: raw, extractedQuery: query });
    };

    recognition.onerror = (event) => {
      finished = true;
      const errType = event?.error || 'unknown';
      if (errType === 'not-allowed' || errType === 'service-not-allowed') {
        onError?.({
          code: 'PERMISSION_DENIED',
          message: 'Microphone permission was denied. Allow microphone access or type your location.'
        });
      } else if (errType === 'no-speech') {
        onError?.({
          code: 'NO_SPEECH',
          message: 'No speech detected. Tap the microphone and speak clearly.'
        });
      } else if (errType === 'language-not-supported') {
        onError?.({
          code: 'UNSUPPORTED_LANGUAGE',
          message: 'Speech recognition is unavailable for the selected language on this device.'
        });
      } else if (errType === 'network') {
        onError?.({
          code: 'NETWORK_ERROR',
          message: 'Speech recognition requires an active internet connection. Use manual search instead.'
        });
      } else if (errType !== 'aborted') {
        onError?.({
          code: 'ERROR',
          message: 'Could not capture voice input. Please try again or search manually.'
        });
      }
    };

    recognition.onend = () => {
      if (!finished) {
        onError?.({
          code: 'NO_SPEECH',
          message: 'Listening stopped without hearing a location. Try again.'
        });
      }
    };

    recognition.start();
    return {
      stop: () => {
        finished = true;
        try { recognition.abort(); } catch { /* ignore */ }
      }
    };
  } catch {
    onError?.({
      code: 'INIT_FAILED',
      message: 'Unable to start voice recognition right now. Please type to search.'
    });
    return { stop: () => {} };
  }
};

/**
 * Speak user-requested instructions or calculated ride estimates via Web Speech API.
 */
export const speakText = (
  text,
  { langCode = 'en', enabled = true, onUnsupported = null } = {}
) => {
  if (!enabled || !text) return false;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onUnsupported?.('Text-to-speech playback is not supported on this device.');
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const targetLocale = getSpeechLocale(langCode);
    const voices = synth.getVoices ? synth.getVoices() : [];
    const exactVoice = voices.find((v) => v.lang?.toLowerCase() === targetLocale.toLowerCase());
    const prefixVoice = voices.find((v) => v.lang?.toLowerCase().startsWith(langCode.toLowerCase()));

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = targetLocale;
    if (exactVoice || prefixVoice) {
      utterance.voice = exactVoice || prefixVoice;
    } else if (voices.length > 0 && langCode !== 'en') {
      onUnsupported?.('The selected language voice pack is not installed on this device.');
    }
    utterance.rate = 0.96;
    synth.speak(utterance);
    return true;
  } catch {
    onUnsupported?.('Unable to play spoken audio right now.');
    return false;
  }
};

export const stopSpeaking = () => {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
};
