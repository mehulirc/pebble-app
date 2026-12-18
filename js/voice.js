import { SAMPLE_WORDS, sampleTranscriptLines } from './config.js?v=4';
import { processTranscript } from './intake.js?v=4';

const sampleWords = SAMPLE_WORDS || sampleTranscriptLines || [];

let isRecording = false;
let recordTimer = null;
let wordIdx = 0;
let wordTimer = null;

let recognition = null;
let recognitionSupported = null; // null = not checked yet, true/false once known
let finalTranscript = '';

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
 * Lazily create (or reuse) the browser's real speech-recognition engine.
 * Returns null when the browser has no support at all — callers fall back
 * to the illustrative demo animation rather than fabricating a transcript.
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

export function resetVoice() {
  isRecording = false;
  clearTimeout(recordTimer);
  clearInterval(wordTimer);
  wordIdx = 0;
  finalTranscript = '';

  if (recognition) {
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try { recognition.stop(); } catch (e) { /* already stopped */ }
  }

  setActiveVoicePanel(VOICE_PANELS.idle);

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

export function startRecording() {
  if (isRecording) return;
  isRecording = true;

  setActiveVoicePanel(VOICE_PANELS.recording);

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

  const sr = getSpeechRecognition();

  if (!sr) {
    // No real speech recognition in this browser — keep the illustrative
    // demo animation so the screen still feels alive, but never fabricate
    // a plan from it: doProcessing() below only acts on real captured text.
    wordIdx = 0;
    wordTimer = setInterval(() => {
      if (!transcript || wordIdx >= sampleWords.length) return;
      transcript.textContent = sampleWords[wordIdx];
      transcript.classList.add('visible');
      wordIdx += 1;
    }, 1000);
    recordTimer = setTimeout(() => doProcessing(), 3500);
    return;
  }

  finalTranscript = '';

  sr.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const chunk = e.results[i][0].transcript;
      if (e.results[i].isFinal) {
        finalTranscript += `${chunk} `;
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

  // Any recognition error (permission denied, no speech detected, network
  // issue, …) just stops and processes whatever was captured so far — the
  // user can always fall back to typing.
  sr.onerror = () => doProcessing();
  sr.onend = () => {
    if (isRecording) doProcessing();
  };

  try {
    sr.start();
  } catch (e) {
    // start() throws if a session is already active — safe to ignore.
  }
}

export function doProcessing() {
  isRecording = false;
  clearTimeout(recordTimer);
  clearInterval(wordTimer);

  if (recognition) {
    try { recognition.stop(); } catch (e) { /* already stopped */ }
  }

  setActiveVoicePanel(VOICE_PANELS.processing);

  const screen = document.getElementById('screen-voice');
  screen?.classList.remove('bg-recording');
  screen?.classList.add('bg-main');

  const captured = finalTranscript.trim();
  finalTranscript = '';

  setTimeout(() => {
    if (captured) {
      processTranscript(captured);
    } else {
      resetVoice();
    }
  }, 900);
}
