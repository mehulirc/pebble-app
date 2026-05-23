import { goScreen } from './navigation.js';
import { startRecording, doProcessing } from './voice.js';

const calModal = () => document.getElementById('cal-modal');

export function initUI() {
  document.addEventListener('click', handleDocumentClick);
}

function handleDocumentClick(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const actionEl = target.closest('[data-action]');
  if (actionEl instanceof HTMLElement) {
    switch (actionEl.dataset.action) {
      case 'calendar-open':
        calModal()?.classList.add('open');
        return;
      case 'calendar-close':
        calModal()?.classList.remove('open');
        return;
      case 'calendar-sheet':
        event.stopPropagation();
        return;
      case 'toggle':
        event.stopPropagation();
        actionEl.classList.toggle('on');
        actionEl.classList.toggle('off');
        return;
      case 'start-recording':
        startRecording();
        return;
      case 'finish-recording':
        doProcessing();
        return;
      default:
        break;
    }
  }

  const screenTrigger = target.closest('[data-screen]');
  if (!(screenTrigger instanceof HTMLElement)) return;

  const screenKey = screenTrigger.dataset.screen;
  if (!screenKey) return;

  if (screenTrigger.classList.contains('nav-btn')) {
    goScreen(screenKey, screenTrigger);
  } else {
    const navIndex = screenTrigger.dataset.navIndex;
    const navBtn =
      navIndex != null
        ? document.querySelectorAll('.nav-btn')[Number(navIndex)]
        : null;
    goScreen(screenKey, navBtn ?? null);
  }
}
