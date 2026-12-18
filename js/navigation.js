import { SCREEN_MAP, SCREEN_LABELS, screenMap, screenLabels } from './config.js?v=4';
import { updateHomeGreeting } from './greeting.js?v=4';

const screens = SCREEN_MAP || screenMap;
const labels = SCREEN_LABELS || screenLabels;

/**
 * @param {string} key
 * @param {HTMLElement | number | null} [btnOrIndex]
 */
export function goScreen(key, btnOrIndex) {
  const targetId = screens[key];
  if (!targetId) return;

  Object.values(screens).forEach((id) => {
    document.getElementById(id)?.classList.remove('active');
  });
  document.getElementById(targetId)?.classList.add('active');

  const labelEl = document.getElementById('screen-label');
  if (labelEl && labels[key]) {
    labelEl.textContent = labels[key];
  }

  const navBtns = document.querySelectorAll('.nav-btn');
  navBtns.forEach((b) => b.classList.remove('active'));

  const keyIndex = Object.keys(screens).indexOf(key);
  let activeIndex = keyIndex;

  if (typeof btnOrIndex === 'number' && btnOrIndex >= 0) {
    activeIndex = btnOrIndex;
  } else if (btnOrIndex instanceof HTMLElement && btnOrIndex.classList.contains('nav-btn')) {
    activeIndex = Array.from(navBtns).indexOf(btnOrIndex);
  }

  if (activeIndex >= 0 && navBtns[activeIndex]) {
    navBtns[activeIndex].classList.add('active');
  }

  if (key === 'home') updateHomeGreeting();
  if (key === 'voice') {
    import('./voice.js?v=4').then((m) => m.resetVoice());
  }
}
