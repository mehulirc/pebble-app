// ── TIME-AWARE GREETING ──
function getGreeting() {
  const h = new Date().getHours();
  if (h < 5)  return "Still awake?<br>Let's plan tomorrow.";
  if (h < 12) return "What's your day<br>looking like today?";
  if (h < 17) return "How does tomorrow<br>look for you?";
  if (h < 21) return "What's on your<br>plate tomorrow?";
  return "Planning ahead<br>for tomorrow?";
}
function updateHomeGreeting() {
  const el = document.getElementById('home-greeting');
  if (el) el.innerHTML = getGreeting();
  const now = new Date();
  const t = now.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',hour12:false});
  const tel = document.getElementById('home-time');
  if (tel) tel.textContent = t;
}
updateHomeGreeting();

// ── SCREEN MAP ──
const screenMap = {
  onboarding: 'screen-onboarding',
  home:       'screen-home',
  voice:      'screen-voice',
  confirm:    'screen-confirm',
  alarms:     'screen-alarms',
  ringing:    'screen-ringing',
  memory:     'screen-memory',
  settings:   'screen-settings',
};
const labels = {
  onboarding: 'Screen 1 · Onboarding',
  home:       'Screen 2 · Home',
  voice:      'Screen 3 · Speak',
  confirm:    'Screen 4 · Confirm',
  alarms:     'Screen 5 · Alarms',
  ringing:    'Screen 6 · Ringing',
  memory:     'Screen 7 · Memory',
  settings:   'Screen 8 · Settings',
};

function goScreen(key, btn) {
  Object.values(screenMap).forEach(id => document.getElementById(id).classList.remove('active'));
  document.getElementById(screenMap[key]).classList.add('active');
  document.getElementById('screen-label').textContent = labels[key];
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  else {
    const idx = Object.keys(screenMap).indexOf(key);
    const btns = document.querySelectorAll('.nav-btn');
    if (btns[idx]) btns[idx].classList.add('active');
  }
  if (key === 'home') updateHomeGreeting();
  if (key === 'voice') resetVoice();
}

// ── VOICE / MIC ──
let isRecording = false;
let recordTimer = null;

// Simulated transcript words that appear while "recording"
const sampleWords = [
  "okay so tomorrow…",
  "okay so tomorrow I need to reach college by nine…",
  "…and I have a submission at twelve",
];
let wordIdx = 0;
let wordTimer = null;

function resetVoice() {
  isRecording = false;
  clearTimeout(recordTimer);
  clearInterval(wordTimer);
  wordIdx = 0;
  document.getElementById('voice-idle').style.display = 'flex';
  document.getElementById('voice-recording').style.display = 'none';
  document.getElementById('voice-processing').style.display = 'none';
  const s = document.getElementById('screen-voice');
  s.classList.remove('bg-recording');
  s.classList.add('bg-main');
  const btn = document.getElementById('mic-btn-main');
  if (btn) btn.style.background = 'rgba(30,20,15,0.85)';
  const r1 = document.getElementById('ring1');
  const r2 = document.getElementById('ring2');
  if (r1) r1.style.border = '1.5px solid rgba(245,166,138,0.0)';
  if (r2) r2.style.border = '1.5px solid rgba(232,160,180,0.0)';
  document.getElementById('transcript-display').classList.remove('visible');
  document.getElementById('transcript-display').textContent = '';
}

function startRecording() {
  if (isRecording) return;
  isRecording = true;

  // Switch to recording state
  document.getElementById('voice-idle').style.display = 'none';
  document.getElementById('voice-recording').style.display = 'flex';
  document.getElementById('voice-processing').style.display = 'none';

  // Animate gradient
  const s = document.getElementById('screen-voice');
  s.classList.remove('bg-main');
  s.classList.add('bg-recording');

  // Mic button goes coral
  const btn = document.getElementById('mic-btn-main');
  if (btn) btn.style.background = 'rgba(232,113,90,0.9)';

  // Pulse rings on orb
  const r1 = document.getElementById('ring1');
  const r2 = document.getElementById('ring2');
  if (r1) { r1.style.border = '1.5px solid rgba(245,166,138,0.4)'; r1.style.animation = 'pulse-ring 1.5s ease-out infinite'; }
  if (r2) { r2.style.border = '1.5px solid rgba(232,160,180,0.35)'; r2.style.animation = 'pulse-ring 1.5s ease-out 0.45s infinite'; }

  // Transcript appears word by word
  wordIdx = 0;
  const td = document.getElementById('transcript-display');
  td.textContent = '';
  td.classList.remove('visible');
  wordTimer = setInterval(() => {
    if (wordIdx < sampleWords.length) {
      td.textContent = sampleWords[wordIdx];
      td.classList.add('visible');
      wordIdx++;
    }
  }, 1000);

  // Auto-process after 3.5s
  recordTimer = setTimeout(() => doProcessing(), 3500);
}

function doProcessing() {
  isRecording = false;
  clearTimeout(recordTimer);
  clearInterval(wordTimer);

  document.getElementById('voice-recording').style.display = 'none';
  document.getElementById('voice-processing').style.display = 'flex';
  const s = document.getElementById('screen-voice');
  s.classList.remove('bg-recording');
  s.classList.add('bg-main');

  setTimeout(() => {
    goScreen('confirm', document.querySelectorAll('.nav-btn')[3]);
  }, 1200);
}
