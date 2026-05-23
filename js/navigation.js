import { screenMap, screenLabels } from './config.js';
import { updateHomeGreeting } from './greeting.js';
import { resetVoice } from './voice.js';

/**
 * @param {keyof typeof screenMap} key
 * @param {HTMLElement | null} [btn]
 */
export function goScreen(key, btn) {
  Object.values(screenMap).forEach((id) => {
    document.getElementById(id)?.classList.remove('active');
  });
  document.getElementById(screenMap[key])?.classList.add('active');

  const labelEl = document.getElementById('screen-label');
  if (labelEl) labelEl.textContent = screenLabels[key];

  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
  if (btn) {
    btn.classList.add('active');
  } else {
    const idx = Object.keys(screenMap).indexOf(key);
    const navBtns = document.querySelectorAll('.nav-btn');
    navBtns[idx]?.classList.add('active');
  }

  if (key === 'home') updateHomeGreeting();
  if (key === 'voice') resetVoice();
}
