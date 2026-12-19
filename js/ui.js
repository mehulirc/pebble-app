import { goScreen } from './navigation.js?v=4';
import { store } from './store.js?v=4';
import { processTranscript, appendMissedItem } from './intake.js?v=4';
import { setPreviewRingingAlarm, snoozeCurrentAlarm, dismissCurrentAlarm } from './alarm-clock.js?v=4';

export function initUI() {
  document.addEventListener('click', handleClick);
  document.addEventListener('keydown', handleKeydown);
  document.addEventListener('input', handleInput);
}

export function submitTextInput() {
  const input = document.getElementById('voice-input-field');
  if (!input) return;
  const rawText = input.value;
  if (!rawText || !rawText.trim()) {
    return; // Gracefully ignore empty or whitespace-only input
  }

  processTranscript(rawText);

  // ── Clear input ──
  input.value = '';
  input.style.height = 'auto';
}

/**
 * Turn confirmed pending events into real alarms. Events that are still
 * missing a resolvable time are left in pendingEvents so the user can revisit
 * the Confirm screen and fix them later, rather than being silently dropped.
 */
function confirmAlarms() {
  const pending = store.getPendingEvents();
  const remaining = [];

  pending.forEach((ev) => {
    const alarmTime = ev.reminderTime || ev.time;
    if (!alarmTime) {
      remaining.push(ev);
      return;
    }
    const icon = ev.category === 'deadline' ? 'file' : ev.category === 'presence' ? 'arrow' : 'clock';
    store.addAlarm({
      time: alarmTime,
      label: ev.name,
      category: 'today',
      icon,
      enabled: true,
      date: ev.date || null,
    });
  });

  store.setPendingEvents(remaining);
  goScreen('alarms', 4);
}

/** Remove one card from the Confirm list — "this doesn't need a reminder". */
function removePendingEvent(index) {
  const current = store.getPendingEvents();
  store.setPendingEvents(current.filter((_, i) => i !== index));
}

/** Parse the "add something I missed" box and append it to the Confirm list. */
function submitMissedItem() {
  const input = document.getElementById('confirm-add-input');
  if (!input) return;
  appendMissedItem(input.value);
  input.value = '';
}

function handleInput(e) {
  const target = e.target;
  if (target?.id === 'onboarding-name' || target?.id === 'onboarding-waketime') {
    target.dataset.userEdited = 'true';
  }
  if (target?.id === 'voice-input-field') {
    // scrollHeight-based auto-expand: works for both typed wrapping and Shift+Enter newlines
    target.style.height = 'auto';
    target.style.height = target.scrollHeight + 'px';
  }
}

function handleClick(e) {
  const target = e.target;
  if (!(target instanceof Element)) return;

  // ── data-action handlers (checked first so child actions like toggles work within cards) ──
  const actionEl = target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.dataset.action;

    if (action === 'submit-text') {
      submitTextInput();
      return;
    }

    if (action === 'save-onboarding') {
      const nameInput = document.getElementById('onboarding-name');
      const wakeInput = document.getElementById('onboarding-waketime');
      const nameVal = nameInput?.value.trim();
      const wakeVal = wakeInput?.value.trim();
      store.updateProfile({
        name: nameVal || 'Mehuli',
        wakeTime: wakeVal || '7:00 AM',
      });
      if (wakeVal) {
        store.updateSettings({ defaultWakeTime: wakeVal });
      }
      // Continue to let data-screen navigate to home
    }

    if (action === 'confirm-alarms') {
      confirmAlarms();
      return;
    }

    if (action === 'remove-pending-event') {
      const idx = parseInt(actionEl.dataset.index, 10);
      if (!isNaN(idx)) removePendingEvent(idx);
      return;
    }

    if (action === 'confirm-add-item') {
      submitMissedItem();
      return;
    }

    if (action === 'snooze-alarm') {
      snoozeCurrentAlarm(15);
      return;
    }

    if (action === 'dismiss-alarm') {
      dismissCurrentAlarm();
      return;
    }

    if (action === 'toggle-alarm') {
      const alarmId = actionEl.dataset.alarmId;
      if (alarmId) {
        store.toggleAlarm(alarmId);
      }
      return;
    }

    if (action === 'toggle-setting') {
      const settingKey = actionEl.dataset.settingKey;
      if (settingKey) {
        const current = Boolean(store.getSettings()[settingKey]);
        store.updateSettings({ [settingKey]: !current });
      }
      return;
    }

    if (action === 'clear-memory') {
      store.clearMemory();
      return;
    }

    if (action === 'reset-everything') {
      store.resetAll();
      return;
    }

    if (action === 'calendar-open') {
      document.getElementById('cal-modal')?.classList.add('open');
      return;
    }
    if (action === 'calendar-close') {
      document.getElementById('cal-modal')?.classList.remove('open');
      return;
    }
    if (action === 'calendar-sheet') {
      // clicks inside the sheet — do nothing (stop propagation handled by overlay)
      return;
    }
    if (action === 'toggle') {
      const isOn = actionEl.classList.contains('on');
      actionEl.classList.toggle('on', !isOn);
      actionEl.classList.toggle('off', isOn);
      actionEl.setAttribute('aria-checked', String(!isOn));
      return;
    }
    if (action === 'start-recording') {
      import('./voice.js?v=4').then(m => m.startRecording());
      return;
    }
    if (action === 'finish-recording') {
      import('./voice.js?v=4').then(m => m.doProcessing());
      return;
    }
    if (action === 'history-expand') {
      const session = actionEl.closest('[data-action="history-expand"]') ?? actionEl;
      const expanded = session.getAttribute('aria-expanded') === 'true';
      session.setAttribute('aria-expanded', String(!expanded));
      return;
    }
  }

  // ── data-screen navigation (buttons, cards, rows) ──
  const screenEl = target.closest('[data-screen]');
  if (screenEl) {
    const key = screenEl.dataset.screen;
    const navIndex = screenEl.dataset.navIndex;
    const idx = navIndex != null ? parseInt(navIndex, 10) : null;

    // If opening ringing screen from an alarm card, customize ringing label &
    // time, and make Snooze/Dismiss act on this specific alarm even though
    // it isn't actually firing — this is just a preview.
    if (key === 'ringing' && screenEl.dataset.alarmId) {
      const alarm = store.getAlarms().find(a => a.id === screenEl.dataset.alarmId);
      if (alarm) {
        const rTime = document.getElementById('ringing-time');
        const rLabel = document.getElementById('ringing-task-title');
        if (rTime) rTime.textContent = alarm.time;
        if (rLabel) rLabel.textContent = alarm.label;
        setPreviewRingingAlarm(alarm.id);
      }
    }

    goScreen(key, screenEl.classList.contains('nav-btn') ? screenEl : idx);
    return;
  }
}

function handleKeydown(e) {
  const active = document.activeElement;

  // Text input submission via Enter (allowing Shift+Enter for newline)
  if (active?.id === 'voice-input-field') {
    if (e.key === 'Enter') {
      if (e.shiftKey) {
        // Allow Shift+Enter to create a new line in textarea
        return;
      }
      e.preventDefault();
      submitTextInput();
      return;
    }
    return;
  }

  if (active?.id === 'confirm-add-input') {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitMissedItem();
    }
    return;
  }

  if (e.key === 'Enter' || e.key === ' ') {
    if (active?.dataset?.screen || active?.dataset?.action) {
      e.preventDefault();
      active.click();
    }
  }
}
