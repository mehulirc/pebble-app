/**
 * Watches the clock and actually fires alarms — the one piece that was
 * missing before: store.addAlarm() only ever added entries to a list, with
 * nothing anywhere checking "is it time yet?". This module is that check.
 */
import { store } from './store.js?v=4';
import { goScreen } from './navigation.js?v=4';

const CHECK_INTERVAL_MS = 15000;

let currentRingingAlarmId = null;
let beepTimer = null;
let audioCtx = null;

/** ISO "YYYY-MM-DD", matching the format parser.js produces for event dates. */
function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function timeStringToMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map((n) => parseInt(n, 10));
  if (isNaN(h)) return null;
  return h * 60 + (isNaN(m) ? 0 : m);
}

function checkAlarms() {
  if (currentRingingAlarmId) return; // one at a time — don't interrupt an active ring

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const today = todayKey(now);

  const match = store.getAlarms().find((alarm) => {
    if (!alarm.enabled) return false;
    if (alarm.lastFiredOn === today) return false;
    // "today" alarms carry the actual date they're for — a plan made for a
    // future day must not fire early just because the clock hits that time
    // today. Daily alarms have no date and always apply.
    if (alarm.category === 'today' && alarm.date && alarm.date !== today) return false;
    return timeStringToMinutes(alarm.time) === nowMinutes;
  });

  if (match) fireAlarm(match, today);
}

/**
 * A one-time "today" alarm shouldn't linger forever once it's done — this is
 * what was actually behind "the list just keeps growing": a dismissed alarm
 * only ever got disabled, never removed, so every past reminder (this
 * session's or an earlier one's) stayed visible indefinitely. Once its
 * scheduled moment has fully passed, it's removed outright rather than left
 * as a dead, toggled-off entry.
 */
function pruneExpiredTodayAlarms() {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const today = todayKey(now);

  // Collect IDs to remove first — removeAlarm() mutates the same array
  // store.getAlarms() returns, so splicing mid-iteration would skip entries.
  const idsToRemove = [];
  for (const alarm of store.getAlarms()) {
    if (alarm.category !== 'today') continue;
    if (alarm.id === currentRingingAlarmId) continue;
    // Alarms created before this field existed have no date — treat as
    // "today" so genuinely stale ones still get cleaned up.
    const alarmDate = alarm.date || today;
    const isPastDay = alarmDate < today;
    const isPastToday = alarmDate === today && timeStringToMinutes(alarm.time) < nowMinutes;
    if (isPastDay || isPastToday) {
      idsToRemove.push(alarm.id);
    }
  }
  idsToRemove.forEach((id) => store.removeAlarm(id));
}

function fireAlarm(alarm, today) {
  currentRingingAlarmId = alarm.id;
  store.markAlarmFired(alarm.id, today);

  const rTime = document.getElementById('ringing-time');
  const rLabel = document.getElementById('ringing-task-title');
  if (rTime) rTime.textContent = alarm.time;
  if (rLabel) rLabel.textContent = alarm.label;

  goScreen('ringing');
  startBeeping();
  notifyIfPermitted(alarm);
}

/** Short repeating beep via Web Audio — no external audio asset needed. */
function playBeep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, audioCtx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.35);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.4);
  } catch (e) {
    // Audio can fail (no user gesture yet, unsupported browser, …) — the
    // Ringing screen and notification are the real signal; sound is a bonus.
  }
}

function startBeeping() {
  stopBeeping();
  playBeep();
  beepTimer = setInterval(playBeep, 1500);
}

function stopBeeping() {
  clearInterval(beepTimer);
  beepTimer = null;
}

function notifyIfPermitted(alarm) {
  if (typeof Notification === 'undefined') return;
  try {
    if (Notification.permission === 'granted') {
      new Notification(alarm.label, { body: `Pebble — ${alarm.time}`, tag: `pebble-${alarm.id}` });
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  } catch (e) {
    // Notifications are a bonus signal, never required for the app to work.
  }
}

/** Called when the user taps an alarm card to preview the Ringing screen
 *  (not an actual firing) — Snooze/Dismiss should still act on that alarm. */
export function setPreviewRingingAlarm(alarmId) {
  currentRingingAlarmId = alarmId;
}

export function snoozeCurrentAlarm(minutes = 15) {
  if (currentRingingAlarmId) store.snoozeAlarm(currentRingingAlarmId, minutes);
  stopRinging();
}

export function dismissCurrentAlarm() {
  if (currentRingingAlarmId) store.markAlarmFired(currentRingingAlarmId, todayKey());
  stopRinging();
}

function stopRinging() {
  currentRingingAlarmId = null;
  stopBeeping();
  goScreen('home', 1);
}

function tick() {
  checkAlarms();
  pruneExpiredTodayAlarms();
}

export function startAlarmClock() {
  tick();
  setInterval(tick, CHECK_INTERVAL_MS);
}
