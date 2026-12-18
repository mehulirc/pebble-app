import { processTranscript } from './intake.js?v=4';

let isRecording = false;
let recordTimer = null;

let recognition = null;
let recognitionSupported = null; // null = not checked yet, true/false once known
let finalTranscript = '';
let noSpeechRetried = false;

const VOICE_PANELS = {
  idle: 'voice-idle',
  recording: 'voice-recording',
  processing: 'voice-processing',
};

function setActiveVoicePanel(panelId) {
  Object.values(VOICE_PANELS).forEach((id) => {
    const el = document.getElementById(id);
    el?.classList.toggle('is-active', id === panelId);
  });
}

/**
 * Status text shown in the top bar ("Ready", "Listening…", or a plain-English
 * explanation when something goes wrong) so the user always knows what
 * happened instead of the mic silently doing nothing.
 */
function setStatus(text) {
  const el = document.getElementById('voice-status-txt');
  if (el) el.textContent = text;
}

/**
 * Lazily create (or reuse) the browser's real speech-recognition engine.
 * Returns null when the browser has no support at all.
 */
function getSpeechRecognition() {
  if (recognitionSupported === false) return null;
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognitionCtor) {
    recognitionSupported = false;
    return null;
  }
  recognitionSupported = true;
  if (!recognition) {
    recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
  }
  return recognition;
}

/**
 * Explicitly ask for microphone access via getUserMedia before starting
 * SpeechRecognition. This surfaces a precise, plain-English reason when the
 * browser or OS blocks the mic, rather than SpeechRecognition failing later
 * with an opaque error.
 */
async function requestMicAccess() {
  if (!navigator.mediaDevices?.getUserMedia) {
    return { ok: true }; // can't pre-check in this browser — let SpeechRecognition try
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return { ok: true };
  } catch (err) {
    return { ok: false, name: err?.name };
  }
}

// Kept short on purpose — the status bar is a single narrow line and clips
// anything that wraps to a second line.
function micErrorMessage(name) {
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Mic blocked — check permissions';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No microphone found';
    case 'NotReadableError':
      return 'Mic busy — close other apps';
    case 'SecurityError':
      return 'Mic blocked on this page';
    default:
      return 'Mic error — please type instead';
  }
}

export function resetVoice() {
  isRecording = false;
  clearTimeout(recordTimer);
  finalTranscript = '';
  noSpeechRetried = false;

  if (recognition) {
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try { recognition.stop(); } catch (e) { /* already stopped */ }
  }

  setActiveVoicePanel(VOICE_PANELS.idle);
  setStatus('Ready');

  const screen = document.getElementById('screen-voice');
  screen?.classList.remove('bg-recording');
  screen?.classList.add('bg-main');

  document.getElementById('mic-btn-main')?.classList.remove('is-recording');
  document.getElementById('ring1')?.classList.remove('is-pulsing');
  document.getElementById('ring2')?.classList.remove('is-pulsing-delayed');

  const transcript = document.getElementById('transcript-display');
  if (transcript) {
    transcript.classList.remove('visible');
    transcript.textContent = '';
  }
}

export async function startRecording() {
  if (isRecording) return;
  isRecording = true;
  noSpeechRetried = false;

  const sr = getSpeechRecognition();
  if (!sr) {
    isRecording = false;
    setStatus('Voice unsupported — please type');
    return;
  }

  const micCheck = await requestMicAccess();
  if (!isRecording) return; // user navigated away or cancelled while awaiting permission
  if (!micCheck.ok) {
    isRecording = false;
    setStatus(micErrorMessage(micCheck.name));
    return;
  }

  setActiveVoicePanel(VOICE_PANELS.recording);
  setStatus('Listening…');

  const screen = document.getElementById('screen-voice');
  screen?.classList.remove('bg-main');
  screen?.classList.add('bg-recording');

  document.getElementById('mic-btn-main')?.classList.add('is-recording');
  document.getElementById('ring1')?.classList.add('is-pulsing');
  document.getElementById('ring2')?.classList.add('is-pulsing-delayed');

  const transcript = document.getElementById('transcript-display');
  if (transcript) {
    transcript.textContent = '';
    transcript.classList.remove('visible');
  }

  finalTranscript = '';

  sr.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const chunk = e.results[i][0].transcript.trim();
      if (e.results[i].isFinal) {
        if (!chunk) continue;
        // The recognizer finalizes a chunk roughly where the speaker paused —
        // treat that boundary as a sentence break so the parser can tell two
        // back-to-back statements apart ("wake up at 7am" / "maths class at
        // eight") even when the speaker never said "and" or "then" between them.
        const needsPeriod = !/[.!?,;]$/.test(chunk);
        finalTranscript += `${chunk}${needsPeriod ? '.' : ''} `;
      } else {
        interim += chunk;
      }
    }
    if (transcript) {
      const shown = `${finalTranscript}${interim}`.trim();
      transcript.textContent = shown;
      transcript.classList.toggle('visible', Boolean(shown));
    }
  };

  sr.onerror = (e) => {
    const code = e?.error;

    // Recoverable — a brief pause isn't a failure. Let the engine keep
    // listening (or let onend restart it below) instead of giving up.
    if (code === 'no-speech' || code === 'aborted') {
      return;
    }

    isRecording = false;
    const message = code === 'not-allowed' || code === 'service-not-allowed'
      ? micErrorMessage('NotAllowedError')
      : code === 'audio-capture'
        ? 'Mic not capturing audio'
        : code === 'network'
          ? 'No connection — try again'
          : 'Didn\'t catch that — retry';
    setStatus(message);
    doProcessing({ keepStatus: true });
  };

  sr.onend = () => {
    if (!isRecording) return;
    // Continuous mode can still end itself after a silence timeout. If we
    // haven't captured anything yet, give it one automatic retry before
    // giving up — real pauses while thinking shouldn't kill the session.
    if (!finalTranscript.trim() && !noSpeechRetried) {
      noSpeechRetried = true;
      try { sr.start(); return; } catch (e) { /* fall through to finish */ }
    }
    doProcessing();
  };

  try {
    sr.start();
  } catch (e) {
    // start() throws if a session is already active — safe to ignore.
  }
}

export function doProcessing(opts = {}) {
  isRecording = false;
  clearTimeout(recordTimer);

  if (recognition) {
    try { recognition.stop(); } catch (e) { /* already stopped */ }
  }

  const screen = document.getElementById('screen-voice');

  if (opts.keepStatus) {
    // An error message is already showing in the status bar — go straight
    // back to idle instead of a fake "thinking…" pause, and don't overwrite it.
    finalTranscript = '';
    screen?.classList.remove('bg-recording');
    screen?.classList.add('bg-main');
    setActiveVoicePanel(VOICE_PANELS.idle);
    return;
  }

  setActiveVoicePanel(VOICE_PANELS.processing);
  screen?.classList.remove('bg-recording');
  screen?.classList.add('bg-main');

  const captured = finalTranscript.trim();
  finalTranscript = '';

  setTimeout(() => {
    if (captured) {
      processTranscript(captured);
    } else {
      setStatus('Didn\'t catch anything — retry');
      setActiveVoicePanel(VOICE_PANELS.idle);
    }
  }, 900);
}
