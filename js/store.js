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
    {
      id: 'alarm-today-1',
      time: '8:20',
      label: 'Leave for college',
      category: 'today',
      icon: 'arrow',
      enabled: true,
    },
    {
      id: 'alarm-today-2',
      time: '11:45',
      label: 'Submission reminder',
      category: 'today',
      icon: 'file',
      enabled: true,
    },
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
  history: [
    {
      id: 'hist-1',
      date: 'Today, 22 May',
      countText: '5 alarms set',
      transcript: 'okay tomorrow I need to reach college by 9 and I have a submission at 12',
      alarms: [
        { time: '7:00', label: 'Wake up', badge: 'daily', isHabit: true },
        { time: '7:15', label: 'Wake up again', badge: 'learned' },
        { time: '8:20', label: 'Leave for college', badge: 'from you' },
        { time: '11:45', label: 'Submission reminder', badge: 'from you' },
        { time: '8:30', label: 'Medicine', badge: 'daily', isHabit: true },
      ],
    },
    {
      id: 'hist-2',
      date: 'Yesterday, 21 May',
      countText: '3 alarms set',
      transcript: 'I have a dentist at 11 and need to leave by 10:30',
      alarms: [
        { time: '7:00', label: 'Wake up', badge: 'daily', isHabit: true },
        { time: '10:15', label: 'Leave for dentist', badge: 'from you' },
        { time: '8:30', label: 'Medicine', badge: 'daily', isHabit: true },
      ],
    },
    {
      id: 'hist-3',
      date: '20 May',
      countText: '4 alarms set',
      transcript: 'morning meeting at 9, lunch with mom at 1, gym at 6',
      alarms: [
        { time: '7:00', label: 'Wake up', badge: 'daily', isHabit: true },
        { time: '8:30', label: 'Leave for meeting', badge: 'from you' },
        { time: '12:30', label: 'Lunch reminder', badge: 'from you' },
        { time: '17:45', label: 'Leave for gym', badge: 'from you' },
      ],
    },
    {
      id: 'hist-4',
      date: '19 May',
      countText: '2 alarms set',
      transcript: 'nothing special tomorrow, just college at the usual time',
      alarms: [
        { time: '7:00', label: 'Wake up', badge: 'daily', isHabit: true },
        { time: '8:20', label: 'Leave for college', badge: 'learned' },
      ],
    },
  ],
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
      // Validate and merge with defaults to handle any missing keys safely
      return {
        // Session-only UI fields: intentionally NOT restored from localStorage so
        // old experimental/previous-session text and pending events never reappear
        // when opening the app fresh.
        lastSubmittedText: null,
        pendingEvents: [],
        profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
        settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
        alarms: Array.isArray(parsed.alarms) ? parsed.alarms : DEFAULT_STATE.alarms,
        memory: {
          habits: Array.isArray(parsed.memory?.habits) ? parsed.memory.habits : DEFAULT_STATE.memory.habits,
          fixed: Array.isArray(parsed.memory?.fixed) ? parsed.memory.fixed : DEFAULT_STATE.memory.fixed,
        },
        history: Array.isArray(parsed.history) ? parsed.history : DEFAULT_STATE.history,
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
    this._notify();
    return this.state.settings;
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
      id: alarmData.id || `alarm-${Date.now()}`,
      time: alarmData.time || '7:00',
      label: alarmData.label || 'Alarm',
      category: alarmData.category || 'today',
      icon: alarmData.icon || 'clock',
      enabled: alarmData.enabled !== false,
    };
    this.state.alarms.push(newAlarm);
    this._notify();
    return newAlarm;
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
  snoozeAlarm(alarmId, minutes = 15) {
    const alarm = this.state.alarms.find((a) => a.id === alarmId);
    if (alarm) {
      const t = new Date(Date.now() + minutes * 60000);
      alarm.time = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
      alarm.lastFiredOn = null;
      alarm.enabled = true;
      this._notify();
    }
    return alarm;
  }

  addHistorySession(sessionData) {
    const session = {
      id: sessionData.id || `hist-${Date.now()}`,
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
