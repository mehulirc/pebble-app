/**
 * Pebble Data Store
 * Provides persistent storage using browser localStorage for:
 * - User profile (name, wake time, days with Pebble)
 * - Alarms (daily and today alarms with enabled states)
 * - Settings (defaults, tones, routine toggles)
 * - Memory entries (learned habits and fixed alarms)
 * - Conversation history (past sessions and extracted alarms)
 */

const STORAGE_KEY = 'pebble_app_data_v1';

// Date.now() alone collides when several items are created in the same
// millisecond (e.g. confirming a multi-event plan adds alarms in a tight
// loop) — a trailing counter guarantees every generated ID is unique.
let idCounter = 0;
function uniqueId(prefix) {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

/**
 * Parse a human wake-time string ("7:00 AM", "6:30 pm", "07:15", "19:30")
 * into minutes since midnight, or null if unrecognizable.
 */
export function parseTimeLabelToMinutes(label) {
  if (!label || typeof label !== 'string') return null;
  const m = label.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)?$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = m[3] ? m[3].replace(/\./g, '') : null;
  if (h > 23 || min > 59) return null;
  if (meridiem === 'am') {
    if (h === 12) h = 0;
  } else if (meridiem === 'pm') {
    if (h > 12) return null;
    if (h !== 12) h += 12;
  }
  if (h > 23) return null;
  return h * 60 + min;
}

function formatMinutes24(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

function formatMinutes12(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const meridiem = h24 >= 12 ? 'PM' : 'AM';
  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;
  return `${h12}:${String(m).padStart(2, '0')} ${meridiem}`;
}

function parseSnoozeMinutes(snoozeBuffer) {
  const parsed = parseInt(snoozeBuffer, 10);
  return !isNaN(parsed) && parsed > 0 ? parsed : 15;
}

// Default initial data matching the Pebble design
const DEFAULT_STATE = {
  lastSubmittedText: null,
  pendingEvents: [],       // events parsed from the latest typed/spoken input, awaiting confirmation
  profile: {
    name: 'Mehuli',
    wakeTime: '7:00 AM',
    daysWithPebble: 12,
  },
  settings: {
    defaultWakeTime: '7:00 AM',
    snoozeBuffer: '15 min',
    alarmTone: 'Soft chime',
    skipRoutineReminders: true,
    eveningCheckIns: true,
  },
  alarms: [
    {
      id: 'alarm-daily-1',
      time: '7:00',
      label: 'Wake up',
      category: 'daily',
      icon: 'clock',
      enabled: true,
    },
    {
      id: 'alarm-daily-2',
      time: '7:15',
      label: 'Wake up again · you snooze',
      category: 'daily',
      icon: 'clock',
      enabled: true,
    },
    {
      id: 'alarm-daily-3',
      time: '8:30',
      label: 'Medicine',
      category: 'daily',
      icon: 'pill',
      enabled: true,
    },
    // No seeded "today" alarms — that section should only ever contain
    // things the user actually said, never placeholder/demo data.
  ],
  memory: {
    habits: [
      { id: 'm-1', title: 'Morning bath', meta: 'avg · 8 sessions', duration: '18 min' },
      { id: 'm-2', title: 'Cook breakfast', meta: 'avg · 12 sessions', duration: '22 min' },
      { id: 'm-3', title: 'Commute to college', meta: 'avg · 6 sessions', duration: '34 min' },
      { id: 'm-4', title: 'You usually snooze once', meta: 'noticed · 10 of 14 days', duration: '+15 min', isSnooze: true },
    ],
    fixed: [
      { id: 'f-1', title: 'Wake up', meta: 'static · daily', time: '7:00 AM' },
      { id: 'f-2', title: 'Medicine', meta: 'static · daily', time: '8:30 AM' },
    ],
  },
  // No seeded conversation history — like alarms, this should only ever
  // reflect sessions the user actually had, never placeholder/demo data.
  history: [],
};

class Store {
  constructor() {
    this.listeners = new Set();
    this.state = this._loadInitialState();
  }

  /**
   * Safely loads state from localStorage with fallback to default state
   */
  _loadInitialState() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return JSON.parse(JSON.stringify(DEFAULT_STATE));
      }
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = JSON.parse(JSON.stringify(DEFAULT_STATE));
        this._persist(initial);
        return initial;
      }
      const parsed = JSON.parse(raw);
      // One-time cleanup: earlier versions of the app seeded a few
      // placeholder "today" alarms and fake past conversations (for the
      // original static mockup) that are indistinguishable from real
      // results once the app actually started parsing input. Strip out
      // exactly those known IDs — never anything the user actually
      // added — so existing installs catch up without losing real data.
      const STALE_SEED_ALARM_IDS = new Set(['alarm-today-1', 'alarm-today-2']);
      const STALE_SEED_HISTORY_IDS = new Set(['hist-1', 'hist-2', 'hist-3', 'hist-4']);

      const cleanedAlarms = Array.isArray(parsed.alarms)
        ? parsed.alarms.filter((a) => !STALE_SEED_ALARM_IDS.has(a.id))
        : DEFAULT_STATE.alarms;
      const cleanedHistory = Array.isArray(parsed.history)
        ? parsed.history.filter((h) => !STALE_SEED_HISTORY_IDS.has(h.id))
        : DEFAULT_STATE.history;

      // Validate and merge with defaults to handle any missing keys safely
      return {
        // Session-only UI fields: intentionally NOT restored from localStorage so
        // old experimental/previous-session text and pending events never reappear
        // when opening the app fresh.
        lastSubmittedText: null,
        pendingEvents: [],
        profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
        settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
        alarms: cleanedAlarms,
        memory: {
          habits: Array.isArray(parsed.memory?.habits) ? parsed.memory.habits : DEFAULT_STATE.memory.habits,
          fixed: Array.isArray(parsed.memory?.fixed) ? parsed.memory.fixed : DEFAULT_STATE.memory.fixed,
        },
        history: cleanedHistory,
      };
    } catch (e) {
      console.warn('Pebble store: Failed to load from localStorage, using default state', e);
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
  }

  /**
   * Persists current state to localStorage
   */
  _persist(stateToSave = this.state) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
      }
    } catch (e) {
      console.warn('Pebble store: Failed to persist to localStorage', e);
    }
  }

  /**
   * Notify all registered listeners when state updates
   */
  _notify() {
    this._persist();
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch (err) {
        console.error('Pebble store: Error in subscriber callback', err);
      }
    }
  }

  /**
   * Subscribe to state changes
   * @param {Function} callback
   * @returns {Function} unsubscribe
   */
  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  // ── Accessors ──

  getState() {
    return this.state;
  }

  getProfile() {
    return this.state.profile;
  }

  getSettings() {
    return this.state.settings;
  }

  getAlarms() {
    return this.state.alarms;
  }

  getMemory() {
    return this.state.memory;
  }

  getHistory() {
    return this.state.history;
  }

  getPendingEvents() {
    return this.state.pendingEvents;
  }

  // ── Mutators ──

  updateProfile(patch) {
    this.state.profile = { ...this.state.profile, ...patch };
    this._notify();
    return this.state.profile;
  }

  setPendingEvents(events) {
    this.state.pendingEvents = Array.isArray(events) ? events : [];
    this._notify();
    return this.state.pendingEvents;
  }

  updateSettings(patch) {
    this.state.settings = { ...this.state.settings, ...patch };
    if (patch.defaultWakeTime !== undefined || patch.snoozeBuffer !== undefined) {
      this._syncWakeAndSnooze();
    }
    this._notify();
    return this.state.settings;
  }

  /**
   * Keep daily wake alarms, profile wake time, and existing memory entries
   * in sync when defaultWakeTime or snoozeBuffer changes.
   */
  _syncWakeAndSnooze() {
    const wakeMins = parseTimeLabelToMinutes(this.state.settings.defaultWakeTime);
    const snoozeMins = parseSnoozeMinutes(this.state.settings.snoozeBuffer);

    if (wakeMins !== null) {
      const formatted12 = formatMinutes12(wakeMins);
      this.state.settings.defaultWakeTime = formatted12;
      this.state.profile.wakeTime = formatted12;

      const wakeAlarm = this.state.alarms.find((a) => a.id === 'alarm-daily-1');
      if (wakeAlarm) {
        wakeAlarm.time = formatMinutes24(wakeMins);
        wakeAlarm.lastFiredOn = null;
      }

      const fixedWake = this.state.memory?.fixed?.find((f) => f.id === 'f-1');
      if (fixedWake) {
        fixedWake.time = formatted12;
      }
    }

    const baseWake = wakeMins !== null ? wakeMins : 7 * 60;
    const snoozeAlarm = this.state.alarms.find((a) => a.id === 'alarm-daily-2');
    if (snoozeAlarm) {
      snoozeAlarm.time = formatMinutes24(baseWake + snoozeMins);
      snoozeAlarm.lastFiredOn = null;
    }

    const snoozeHabit = this.state.memory?.habits?.find((h) => h.id === 'm-4');
    if (snoozeHabit) {
      snoozeHabit.duration = `+${snoozeMins} min`;
    }
  }

  toggleAlarm(alarmId) {
    const alarm = this.state.alarms.find((a) => a.id === alarmId);
    if (alarm) {
      alarm.enabled = !alarm.enabled;
      this._notify();
    }
    return alarm;
  }

  setAlarmEnabled(alarmId, isEnabled) {
    const alarm = this.state.alarms.find((a) => a.id === alarmId);
    if (alarm) {
      alarm.enabled = Boolean(isEnabled);
      this._notify();
    }
    return alarm;
  }

  addAlarm(alarmData) {
    const newAlarm = {
      id: alarmData.id || uniqueId('alarm'),
      time: alarmData.time || '7:00',
      label: alarmData.label || 'Alarm',
      category: alarmData.category || 'today',
      icon: alarmData.icon || 'clock',
      enabled: alarmData.enabled !== false,
      // ISO "YYYY-MM-DD" the alarm is actually for — only meaningful for
      // one-time "today" alarms (daily ones recur regardless of date).
      // Lets the clock watcher avoid firing/expiring a future-dated plan
      // early, and clean up past ones instead of leaving them forever.
      date: alarmData.date || null,
    };
    this.state.alarms.push(newAlarm);
    this._notify();
    return newAlarm;
  }

  removeAlarm(alarmId) {
    const idx = this.state.alarms.findIndex((a) => a.id === alarmId);
    if (idx === -1) return false;
    this.state.alarms.splice(idx, 1);
    this._notify();
    return true;
  }

  /**
   * Record that an alarm went off today, so the clock watcher doesn't fire
   * it again within the same day. "today" (one-time, from chat) alarms also
   * get disabled — they were for a specific day in the user's plan, which has
   * now passed. "daily" alarms stay enabled and simply fire again tomorrow.
   */
  markAlarmFired(alarmId, dateKey) {
    const alarm = this.state.alarms.find((a) => a.id === alarmId);
    if (alarm) {
      alarm.lastFiredOn = dateKey;
      if (alarm.category === 'today') {
        alarm.enabled = false;
      }
      this._notify();
    }
    return alarm;
  }

  /** Push an alarm's time forward by N minutes from right now, and let it fire again. */
  snoozeAlarm(alarmId, minutes = parseSnoozeMinutes(this.state.settings?.snoozeBuffer)) {
    const alarm = this.state.alarms.find((a) => a.id === alarmId);
    if (alarm) {
      const t = new Date(Date.now() + minutes * 60000);
      alarm.time = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
      // Recompute the date too — a snooze across midnight should still land
      // on the right day, not get pruned as "yesterday" a moment later.
      alarm.date = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
      alarm.lastFiredOn = null;
      alarm.enabled = true;
      this._notify();
    }
    return alarm;
  }

  addHistorySession(sessionData) {
    const session = {
      id: sessionData.id || uniqueId('hist'),
      date: sessionData.date || 'Today',
      countText: sessionData.countText || 'Plan noted',
      transcript: sessionData.transcript || '',
      alarms: Array.isArray(sessionData.alarms) ? sessionData.alarms : [],
    };
    this.state.lastSubmittedText = session.transcript;
    this.state.history.unshift(session);
    this._notify();
    return session;
  }

  clearMemory() {
    this.state.memory = { habits: [], fixed: [] };
    this._notify();
  }

  resetAll() {
    this.state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    this._notify();
    return this.state;
  }
}

// Singleton store instance
export const store = new Store();
