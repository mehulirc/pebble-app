import { sampleTranscriptLines } from './config.js';
import { goScreen } from './navigation.js';

let isRecording = false;
let recordTimer = null;
let wordIdx = 0;
let wordTimer = null;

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

export function resetVoice() {
  isRecording = false;
  clearTimeout(recordTimer);
  clearInterval(wordTimer);
  wordIdx = 0;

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

  wordIdx = 0;
  const transcript = document.getElementById('transcript-display');
  if (transcript) {
    transcript.textContent = '';
    transcript.classList.remove('visible');
  }

  wordTimer = setInterval(() => {
    if (!transcript || wordIdx >= sampleTranscriptLines.length) return;
    transcript.textContent = sampleTranscriptLines[wordIdx];
    transcript.classList.add('visible');
    wordIdx += 1;
  }, 1000);

  recordTimer = setTimeout(() => doProcessing(), 3500);
}

export function doProcessing() {
  isRecording = false;
  clearTimeout(recordTimer);
  clearInterval(wordTimer);

  setActiveVoicePanel(VOICE_PANELS.processing);

  const screen = document.getElementById('screen-voice');
  screen?.classList.remove('bg-recording');
  screen?.classList.add('bg-main');

  setTimeout(() => {
    const confirmNav = document.querySelectorAll('.nav-btn')[3];
    goScreen('confirm', confirmNav);
  }, 1200);
}
