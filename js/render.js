/**
 * Pebble DOM Renderer
 * Keeps the UI synchronized with the central store.
 */

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/[&<>'"]/g, tag => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  }[tag] || tag));
}

function getIconSvg(iconType) {
  switch (iconType) {
    case 'pill':
      return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--soft-text)" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18"/></svg>`;
    case 'arrow':
      return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--soft-text)" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5l7 7-7 7"/></svg>`;
    case 'file':
      return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--soft-text)" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
    case 'clock':
    default:
      return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--soft-text)" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>`;
  }
}

export function renderOnboarding(profile) {
  const nameInput = document.getElementById('onboarding-name');
  if (nameInput && !nameInput.dataset.userEdited) {
    nameInput.value = profile.name || '';
  }
  const wakeInput = document.getElementById('onboarding-waketime');
  if (wakeInput && !wakeInput.dataset.userEdited) {
    wakeInput.value = profile.wakeTime || '7:00 AM';
  }
}

export function renderHome(profile, alarms) {
  const greetingEl = document.getElementById('home-greeting-user');
  if (greetingEl) {
    greetingEl.textContent = `Hey ${profile.name || 'there'},`;
  }

  const streakEl = document.getElementById('home-streak');
  if (streakEl) {
    streakEl.textContent = `It's your ${profile.daysWithPebble || 1}th day`;
  }

  // Find enabled alarms for next alarm and reminder cards
  const activeAlarms = (alarms || []).filter(a => a.enabled);
  const nextAlarm = activeAlarms[0];
  const nextReminder = activeAlarms.find(a => a.id !== nextAlarm?.id);

  const nextAlarmTime = document.getElementById('home-next-alarm-time');
  const nextAlarmLabel = document.getElementById('home-next-alarm-label');
  if (nextAlarmTime && nextAlarmLabel) {
    if (nextAlarm) {
      nextAlarmTime.textContent = nextAlarm.time;
      nextAlarmLabel.textContent = nextAlarm.label;
    } else {
      nextAlarmTime.textContent = '--:--';
      nextAlarmLabel.textContent = 'No alarms';
    }
  }

  const reminderTime = document.getElementById('home-next-reminder-time');
  const reminderLabel = document.getElementById('home-next-reminder-label');
  if (reminderTime && reminderLabel) {
    if (nextReminder) {
      reminderTime.textContent = nextReminder.time;
      reminderLabel.textContent = nextReminder.label;
    } else {
      reminderTime.textContent = '--:--';
      reminderLabel.textContent = 'None set';
    }
  }

  // Update calendar modal alarm list
  const calList = document.getElementById('calendar-alarms-list');
  if (calList) {
    if (activeAlarms.length === 0) {
      calList.innerHTML = `<div class="calendar-alarm-row"><span style="color:var(--soft-text);">No alarms scheduled</span></div>`;
    } else {
      calList.innerHTML = activeAlarms.map(a => `
        <div class="calendar-alarm-row">
          <span>${escapeHtml(a.label)}</span>
          <span class="text-accent-value">${escapeHtml(a.time)}</span>
        </div>
      `).join('');
    }
  }
}

export function renderAlarms(alarms) {
  const dailyContainer = document.getElementById('alarms-daily-list');
  const todayContainer = document.getElementById('alarms-today-list');

  const dailyAlarms = (alarms || []).filter(a => a.category === 'daily');
  const todayAlarms = (alarms || []).filter(a => a.category === 'today');

  function renderAlarmCard(alarm) {
    return `
      <div class="glass-card-dark glass-card-dark--flush" data-screen="ringing" data-nav-index="5" data-alarm-id="${alarm.id}" role="button" tabindex="0">
        <div class="alarm-row">
          <div class="alarm-row__leading">
            ${getIconSvg(alarm.icon)}
            <div>
              <div class="alarm-time">${escapeHtml(alarm.time)}</div>
              <div class="alarm-label">${escapeHtml(alarm.label)}</div>
            </div>
          </div>
          <div class="toggle ${alarm.enabled ? 'on' : 'off'}" data-action="toggle-alarm" data-alarm-id="${alarm.id}" role="switch" aria-checked="${Boolean(alarm.enabled)}"></div>
        </div>
      </div>
    `;
  }

  if (dailyContainer) {
    if (dailyAlarms.length === 0) {
      dailyContainer.innerHTML = `<p class="text-subtle" style="font-size:12px; padding:6px 0;">No daily alarms</p>`;
    } else {
      dailyContainer.innerHTML = dailyAlarms.map(renderAlarmCard).join('');
    }
  }

  if (todayContainer) {
    if (todayAlarms.length === 0) {
      todayContainer.innerHTML = `<p class="text-subtle" style="font-size:12px; padding:6px 0;">No chat alarms</p>`;
    } else {
      todayContainer.innerHTML = todayAlarms.map(renderAlarmCard).join('');
    }
  }
}

export function renderMemory(memory) {
  const habitsContainer = document.getElementById('memory-habits-list');
  const fixedContainer = document.getElementById('memory-fixed-list');

  if (habitsContainer) {
    const habits = memory?.habits || [];
    if (habits.length === 0) {
      habitsContainer.innerHTML = `<p class="text-subtle" style="font-size:12px; padding:12px 0;">No habits recorded yet.</p>`;
    } else {
      habitsContainer.innerHTML = habits.map(h => `
        <div class="memory-tag">
          <div>
            <div class="memory-tag__title">${escapeHtml(h.title)}</div>
            <div class="memory-tag__meta">${escapeHtml(h.meta)}</div>
          </div>
          <div class="memory-tag-pill ${h.isSnooze ? 'memory-tag-pill--snooze' : ''}">${escapeHtml(h.duration)}</div>
        </div>
      `).join('');
    }
  }

  if (fixedContainer) {
    const fixed = memory?.fixed || [];
    if (fixed.length === 0) {
      fixedContainer.innerHTML = `<p class="text-subtle" style="font-size:12px; padding:12px 0;">No fixed alarms.</p>`;
    } else {
      fixedContainer.innerHTML = fixed.map(f => `
        <div class="memory-tag">
          <div>
            <div class="memory-tag__title">${escapeHtml(f.title)}</div>
            <div class="memory-tag__meta">${escapeHtml(f.meta)}</div>
          </div>
          <div class="memory-tag-pill memory-tag-pill--alarm">${escapeHtml(f.time)}</div>
        </div>
      `).join('');
    }
  }
}

export function renderHistory(history) {
  const container = document.getElementById('history-sessions-list');
  if (!container) return;

  const sessions = history || [];
  if (sessions.length === 0) {
    container.innerHTML = `<p class="text-subtle" style="font-size:12px; padding:12px 0;">No past conversation sessions.</p>`;
    return;
  }

  container.innerHTML = sessions.map(s => `
    <div class="history-session" data-action="history-expand" aria-expanded="false">
      <div class="history-session__header">
        <div class="history-session__meta">
          <span class="history-session__date">${escapeHtml(s.date)}</span>
          <span class="history-dot">·</span>
          <span class="history-session__count">${escapeHtml(s.countText)}</span>
        </div>
        <svg class="history-chevron" width="14" height="14" fill="none" stroke="var(--soft-text)" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><polyline points="3 5 7 9 11 5"/></svg>
      </div>
      <p class="history-session__transcript">"${escapeHtml(s.transcript)}"</p>
      <div class="history-session__alarms">
        ${(s.alarms || []).length > 0 ? (s.alarms || []).map(a => `
          <div class="history-alarm-row">
            <span>${escapeHtml(a.time)}</span>
            <span>${escapeHtml(a.label)}</span>
            <span class="confirm-badge ${a.isHabit ? 'habit' : ''}">${escapeHtml(a.badge)}</span>
          </div>
        `).join('') : '<p class="text-subtle" style="font-size:11px; padding:4px 0; font-style:italic;">Plan captured · alarm extraction in future phase</p>'}
      </div>
    </div>
  `).join('');
}

export function renderSpeak(_lastSubmittedText) {
  const card = document.getElementById('voice-captured-card');
  const textEl = document.getElementById('voice-captured-text');
  if (card && textEl) {
    // Keep the captured-text bubble hidden so opening Speak always shows a clean interface
    card.style.display = 'none';
    textEl.textContent = '';
  }
}

export function renderSettings(profile, settings) {
  const avatarEl = document.getElementById('settings-avatar');
  if (avatarEl) {
    avatarEl.textContent = (profile.name || 'M').charAt(0).toUpperCase();
  }

  const nameEl = document.getElementById('settings-name');
  if (nameEl) {
    nameEl.textContent = profile.name || 'User';
  }

  const metaEl = document.getElementById('settings-meta');
  if (metaEl) {
    metaEl.textContent = `${profile.daysWithPebble || 1} days with Pebble`;
  }

  const wakeTimeEl = document.getElementById('settings-waketime');
  if (wakeTimeEl) {
    wakeTimeEl.textContent = settings.defaultWakeTime || '7:00 AM';
  }

  const snoozeEl = document.getElementById('settings-snooze');
  if (snoozeEl) {
    snoozeEl.textContent = settings.snoozeBuffer || '15 min';
  }

  const toneEl = document.getElementById('settings-tone');
  if (toneEl) {
    toneEl.textContent = settings.alarmTone || 'Soft chime';
  }

  const skipToggle = document.getElementById('setting-toggle-skip');
  if (skipToggle) {
    const isOn = Boolean(settings.skipRoutineReminders);
    skipToggle.classList.toggle('on', isOn);
    skipToggle.classList.toggle('off', !isOn);
    skipToggle.setAttribute('aria-checked', String(isOn));
  }

  const checkinsToggle = document.getElementById('setting-toggle-checkins');
  if (checkinsToggle) {
    const isOn = Boolean(settings.eveningCheckIns);
    checkinsToggle.classList.toggle('on', isOn);
    checkinsToggle.classList.toggle('off', !isOn);
    checkinsToggle.setAttribute('aria-checked', String(isOn));
  }
}

/**
 * Format an ISO date string "YYYY-MM-DD" into a short human label, e.g. "Mon 23 Nov".
 * Returns null if the input is not a valid date string.
 * @param {string|null} isoDate
 * @returns {string|null}
 */
function formatEventDate(isoDate) {
  if (!isoDate) return null;
  const d = new Date(isoDate + 'T00:00:00'); // force local midnight
  if (isNaN(d)) return null;
  return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * Format a 24-h "HH:MM" time string into a display label, e.g. "9:00 AM".
 * @param {string|null} hhmm
 * @returns {string|null}
 */
function formatEventTime(hhmm) {
  if (!hhmm) return null;
  const [hStr, mStr] = hhmm.split(':');
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  const meridiem = h >= 12 ? 'PM' : 'AM';
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  return `${h}:${String(m).padStart(2, '0')} ${meridiem}`;
}

/**
 * Render the confirmation screen from an array of parsed EventObjects.
 * Targets #confirm-events-list in the DOM.
 *
 * @param {Array<{name:string, date:string|null, time:string|null, ambiguous:boolean, missingInfo:string[]}>} pendingEvents
 */
export function renderConfirm(pendingEvents) {
  const container = document.getElementById('confirm-events-list');
  const eyebrow   = document.getElementById('confirm-eyebrow');

  if (!container) return;

  const events = Array.isArray(pendingEvents) ? pendingEvents : [];

  // ── Empty state: no events parsed yet ──────────────────────────────────────
  if (events.length === 0) {
    container.innerHTML = `
      <div style="padding: 16px 4px; text-align: center;">
        <p style="font-size: 13px; color: var(--soft-text); font-style: italic;">
          No events found yet. Type your plan on the previous screen.
        </p>
      </div>`;
    if (eyebrow) eyebrow.textContent = 'Your plan';
    return;
  }

  // ── Build eyebrow date label from the first event that has a date ──────────
  if (eyebrow) {
    const firstDated = events.find(e => e.date);
    eyebrow.textContent = firstDated
      ? formatEventDate(firstDated.date) || 'Your plan'
      : 'Your plan';
  }

  // ── Render each event row ──────────────────────────────────────────────────
  container.innerHTML = events.map((event, index) => {
    const timeLabel = formatEventTime(event.time);
    const hasTime   = Boolean(timeLabel);
    const hasDate   = Boolean(event.date);
    const hasCategory = Boolean(event.category);
    // Note: reminderOffsetMinutes can legitimately be 0 (wake-up events fire
    // at the stated time, not some buffer before it), so check for null/undefined
    // rather than truthiness.
    const hasReminder = Boolean(event.reminderTime) && event.reminderOffsetMinutes != null;

    // Time column:
    // - When a reminder exists, display the reminder time prominently as the main time.
    // - Otherwise, display the actual event time (or "No time" when missing).
    const reminderLabel = hasReminder ? formatEventTime(event.reminderTime) : null;
    const eventTimeDisplay = hasTime
      ? escapeHtml(timeLabel)
      : `<span class="confirm-time--missing">No time</span>`;
    const mainTimeDisplay = hasReminder
      ? escapeHtml(reminderLabel)
      : eventTimeDisplay;

    // Sub-label under the main time column
    let timeSubLabelHtml = '';
    if (hasReminder) {
      const reminderTitle = event.reminderOffsetMinutes > 0
        ? `Reminder set ${event.reminderOffsetMinutes} minutes before event`
        : 'Reminder set for this exact time';
      timeSubLabelHtml = `<span class="confirm-time-sub" title="${reminderTitle}">Reminder</span>`;
    } else if (hasTime && !event.ambiguous && !hasCategory) {
      timeSubLabelHtml = `<span class="confirm-time-sub confirm-time-sub--muted">no reminder</span>`;
    }

    // Badge logic: missing info > ambiguous time > unclassified > advance reminder category
    let badgeText  = 'from you';
    let badgeClass = '';
    if (!hasTime && !hasDate) {
      badgeText  = 'needs info';
      badgeClass = 'confirm-badge--warn';
    } else if (!hasTime || !hasDate) {
      badgeText  = !hasTime ? 'no time' : 'no date';
      badgeClass = 'confirm-badge--warn';
    } else if (event.ambiguous) {
      badgeText  = 'check time';
      badgeClass = 'confirm-badge--warn';
    } else if (!hasCategory) {
      badgeText  = 'reminder?';
      badgeClass = 'confirm-badge--warn';
    } else if (event.category === 'presence') {
      badgeText  = '30m before';
    } else if (event.category === 'deadline') {
      badgeText  = '15m before';
    } else if (event.category === 'wake') {
      badgeText  = 'wake time';
    }

    // Inline clarification note shown below the event name
    const clarificationLines = [];
    if (!hasDate) clarificationLines.push('Date not found — please clarify');
    if (!hasTime) clarificationLines.push('Time not found — please clarify');
    if (event.ambiguous && hasTime) clarificationLines.push('Time could be AM or PM — please confirm');
    if (hasTime && !event.ambiguous && !hasCategory) {
      clarificationLines.push('Reminder timing unclassified — specify when to remind you');
    }
    // Informational, not a warning — the date was assumed rather than stated,
    // so it's worth a quiet note without blocking confirmation on it.
    if (event.dateInferred && hasDate) {
      clarificationLines.push(`Date assumed — ${formatEventDate(event.date)}`);
    }

    const clarificationHtml = clarificationLines.length > 0
      ? `<p class="confirm-meta confirm-meta--clarify">${clarificationLines.map(escapeHtml).join('<br>')}</p>`
      : '';

    return `
      <div class="confirm-row">
        <div class="confirm-time-col">
          <span class="confirm-time">${mainTimeDisplay}</span>
          ${timeSubLabelHtml}
        </div>
        <div class="confirm-task-row">
          <div class="confirm-task">${escapeHtml(event.name)}</div>
          <span class="confirm-badge ${escapeHtml(badgeClass)}">${escapeHtml(badgeText)}</span>${clarificationHtml ? `\n          ${clarificationHtml}` : ''}
        </div>
        <button type="button" class="confirm-remove-btn" data-action="remove-pending-event" data-index="${index}" aria-label="Don't remind me about this" title="Don't remind me about this">&minus;</button>
      </div>`;
  }).join('');
}

export function renderRinging(settings) {
  const snoozeBtn = document.getElementById('ringing-snooze-btn');
  if (snoozeBtn) {
    const mins = parseInt(settings?.snoozeBuffer, 10);
    const validMins = !isNaN(mins) && mins > 0 ? mins : 15;
    snoozeBtn.textContent = `Snooze ${validMins} min`;
  }
}

/**
 * Master render function that updates all screens according to the state
 */
export function renderAll(state) {
  if (!state) return;
  renderOnboarding(state.profile);
  renderHome(state.profile, state.alarms);
  renderSpeak(state.lastSubmittedText);
  renderAlarms(state.alarms);
  renderMemory(state.memory);
  renderHistory(state.history);
  renderSettings(state.profile, state.settings);
  renderRinging(state.settings);
  renderConfirm(state.pendingEvents);
}

